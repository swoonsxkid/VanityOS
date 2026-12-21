import asyncio
import csv
import json
import re
import io
import os
import logging
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import List, Optional

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header, Query, Response
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from vanity import Discord, Scanner, add_names, generate, get_settings, normalize, is_valid, rarity, now_iso, assess, coll_for, clean, KINDS, stop_scanner, start_scanner, predict, build_summary, sort_unsure, Sniper  # noqa: E402

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
JWT_SECRET = os.environ['JWT_SECRET']
BOT_TOKEN = os.environ.get('DISCORD_BOT_TOKEN')

INDEXES = {
    "names": [IndexModel([("code", ASCENDING)], unique=True), IndexModel([("last_checked", ASCENDING)]),
              IndexModel([("rarity.score", DESCENDING)])],
    "logs": [IndexModel([("at", DESCENDING)])],
    "roblox_names": [IndexModel([("code", ASCENDING)], unique=True), IndexModel([("last_checked", ASCENDING)])],
    "suggestions": [IndexModel([("status", ASCENDING), ("at", DESCENDING)])],
    "usernames": [IndexModel([("code", ASCENDING)], unique=True), IndexModel([("last_checked", ASCENDING)]),
                  IndexModel([("rarity.score", DESCENDING)])],
}

app = FastAPI()
api = APIRouter(prefix="/api")
discord_rest = Discord(BOT_TOKEN)
scanner = Scanner(db, discord_rest)
uscanner = Scanner(db, discord_rest, "username")
rscanner = Scanner(db, discord_rest, "roblox")
SC = {"vanity": scanner, "username": uscanner, "roblox": rscanner}
sniper = Sniper(db, SC)
KIND = Query("vanity", pattern="^(vanity|username|roblox)$")


def C(kind):
    return coll_for(db, kind)
state = {
    "bot": None,
    "bot_task": None,
    "bot_error": None,
    "bot_status": "stopped",
    "bot_retry_after": None,
}
BOT_CONTROL_LOCK = asyncio.Lock()


def get_bot_status() -> str:
    bot = state.get("bot")
    task = state.get("bot_task")
    if bot and bot.is_ready():
        return "online"
    if state.get("bot_status") == "stopping":
        return "stopping"
    if task is not None and not task.done():
        return "starting"
    if state.get("bot_error"):
        return "error"
    return "stopped"


def bot_retry_seconds() -> int:
    retry_after = state.get("bot_retry_after")
    if not retry_after:
        return 0
    return max(0, int((retry_after - datetime.now(timezone.utc)).total_seconds() + 0.999))


def require_auth(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        jwt.decode(authorization[7:], JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired")


def make_token():
    return jwt.encode({"sub": "admin", "exp": datetime.now(timezone.utc) + timedelta(days=7)}, JWT_SECRET, algorithm="HS256")


class PasswordIn(BaseModel):
    password: str = Field(min_length=6)


class CodesIn(BaseModel):
    codes: List[str]
    source: str = "watch"
    auto_claim: bool = False


class NamePatch(BaseModel):
    auto_claim: Optional[bool] = None
    tags: Optional[List[str]] = None
    status: Optional[str] = Field(None, pattern="^(unavailable|unknown|claimed|banned|unsure)$")
    showcase: Optional[bool] = None
    price: Optional[str] = Field(None, max_length=40)
    note: Optional[str] = Field(None, max_length=120)


class GenerateIn(BaseModel):
    length: int = Field(3, ge=2, le=8)
    count: int = Field(30, ge=1, le=200)
    charset: str = Field("letters", pattern="^(letters|alnum|digits)$")
    mode: str = Field("random", pattern="^(random|pronounceable|repeat|words)$")
    add: bool = False


class SettingsIn(BaseModel):
    guild_id: str = ""
    alert_channel_id: str = ""
    alert_user_id: str = ""
    interval_seconds: int = Field(60, ge=10, le=3600)
    request_delay_ms: int = Field(1500, ge=250, le=60000)
    batch_size: int = Field(25, ge=1, le=200)
    scanner_enabled: bool = True
    auto_claim_enabled: bool = False
    standby_fast: bool = True
    standby_interval_seconds: int = Field(5, ge=2, le=600)
    daily_summary: bool = False
    summary_hour: int = Field(18, ge=0, le=23)
    username_enabled: bool = True
    username_delay_ms: int = Field(4000, ge=2000, le=120000)
    roblox_enabled: bool = True
    banned_recheck_hours: int = Field(6, ge=1, le=168)
    showcase_title: str = Field("Names for sale", max_length=60)
    showcase_contact: str = Field("Discord: xpss", max_length=80)
    antinuke_enabled: bool = False
    antinuke_threshold: int = Field(3, ge=2, le=20)
    antinuke_window: int = Field(10, ge=3, le=120)
    antinuke_action: str = Field("strip", pattern="^(strip|kick|ban)$")
    antinuke_whitelist: str = Field("", max_length=500)
    webhook_url: str = Field("", pattern=r"^(|https://(ptb\.|canary\.)?discord(app)?\.com/api/webhooks/\S+)$")


@api.get("/")
async def root():
    return {"app": "VanityOS", "by": "xpss"}


@api.get("/auth/status")
async def auth_status():
    return {"setup_required": await db.admin.count_documents({}) == 0}


@api.post("/auth/setup")
async def auth_setup(body: PasswordIn):
    if await db.admin.count_documents({}):
        raise HTTPException(400, "Already set up")
    h = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    await db.admin.insert_one({"_id": "admin", "hash": h, "created_at": now_iso()})
    return {"token": make_token()}


@api.post("/auth/login")
async def auth_login(body: PasswordIn):
    a = await db.admin.find_one({"_id": "admin"})
    if not a or not bcrypt.checkpw(body.password.encode(), a["hash"].encode()):
        raise HTTPException(401, "Wrong password")
    return {"token": make_token()}


@api.post("/auth/password", dependencies=[Depends(require_auth)])
async def change_password(body: PasswordIn):
    h = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    await db.admin.update_one({"_id": "admin"}, {"$set": {"hash": h}})
    return {"ok": True}


@api.get("/names", dependencies=[Depends(require_auth)])
async def list_names(source: Optional[str] = None, status: Optional[str] = None, sort: str = "rarity",
                     q_: Optional[str] = Query(None, alias="q"), tag: Optional[str] = None, min_score: int = 0, kind: str = KIND):
    q = {}
    if q_:
        q["code"] = {"$regex": re.escape(clean(q_, kind))}
    if tag:
        q["tags"] = tag
    if min_score:
        q["rarity.score"] = {"$gte": min_score}
    if source:
        q["source"] = source
    if status:
        q["status"] = status
    order = [("rarity.score", -1)] if sort == "rarity" else [("created_at", -1)]
    rows = await C(kind).find(q, {"_id": 0}).sort(order).limit(1000).to_list(None)
    out = [{**r, "health": assess(r["code"], r, kind), "prediction": predict(r) if kind == "vanity" else None} for r in rows]
    if sort == "drop":
        out = sorted([r for r in out if r["prediction"]], key=lambda r: -r["prediction"]["score"])
    return out


@api.get("/tags", dependencies=[Depends(require_auth)])
async def tags(kind: str = KIND):
    return sorted(t for t in await C(kind).distinct("tags") if t)


@api.get("/feed", dependencies=[Depends(require_auth)])
async def feed(since: Optional[str] = None, min_score: int = 0, limit: int = 50, kind: Optional[str] = None):
    q = {"status": "available"}
    if kind:
        q["kind"] = kind
    if since:
        q["at"] = {"$gt": since}
    if min_score:
        q["score"] = {"$gte": min_score}
    return await db.logs.find(q, {"_id": 0}).sort("at", -1).limit(min(limit, 200)).to_list(None)


@api.post("/summary/send", dependencies=[Depends(require_auth)])
async def summary_send():
    s = await get_settings(db)
    text = await build_summary(db)
    if s.get("alert_channel_id") or s.get("webhook_url"):
        await scanner.notify(s, text)
    return {"text": text, "sent": bool(s.get("alert_channel_id") or s.get("webhook_url"))}


@api.post("/names", dependencies=[Depends(require_auth)])
async def create_names(body: CodesIn, kind: str = KIND):
    if body.source not in ("watch", "bulk", "generated"):
        raise HTTPException(400, "Bad source")
    return await add_names(db, body.codes, body.source, body.auto_claim, kind)


@api.patch("/names/{code}", dependencies=[Depends(require_auth)])
async def patch_name(code: str, body: NamePatch, kind: str = KIND):
    upd = {}
    if body.auto_claim is not None:
        upd["auto_claim"] = body.auto_claim
    if body.tags is not None:
        upd["tags"] = sorted({t.strip().lower()[:20] for t in body.tags if t.strip()})[:10]
    if body.status:
        upd["status"] = body.status
    for f in ("showcase", "price", "note"):
        if getattr(body, f) is not None:
            upd[f] = getattr(body, f)
    r = await C(kind).update_one({"code": code}, {"$set": upd})
    if not r.matched_count:
        raise HTTPException(404, "Not found")
    if body.auto_claim is not None:
        await SC[kind].log(code, "standby", "Standby armed" if body.auto_claim else "Standby disarmed")
    if body.status == "unavailable":
        await SC[kind].log(code, "unavailable", "Marked unavailable — Discord won't give it out")
    doc = await C(kind).find_one({"code": code}, {"_id": 0})
    return {**doc, "health": assess(code, doc, kind), "prediction": predict(doc) if kind == "vanity" else None}


@api.delete("/names/{code}", dependencies=[Depends(require_auth)])
async def delete_name(code: str, kind: str = KIND):
    await C(kind).delete_one({"code": code})
    return {"ok": True}


@api.delete("/names", dependencies=[Depends(require_auth)])
async def clear_names(source: str = Query(...), kind: str = KIND):
    r = await C(kind).delete_many({"source": source, "auto_claim": {"$ne": True}})
    return {"deleted": r.deleted_count}


@api.post("/names/{code}/check", dependencies=[Depends(require_auth)])
async def check_name(code: str, kind: str = KIND):
    code = clean(code, kind)
    if not is_valid(code, kind):
        raise HTTPException(400, f"Invalid {kind}")
    sc = SC[kind]
    if not await C(kind).find_one({"code": code}):
        now = datetime.now(timezone.utc)
        if sc.limited_until and now < sc.limited_until:
            wait = int((sc.limited_until - now).total_seconds())
            res = {"status": "ratelimited", "retry_after": wait, "message": f"Cooling down, {wait}s left"}
        else:
            res = await sc.checker(code)
            if res["status"] == "ratelimited":
                sc.limited_until = now + timedelta(seconds=res.get("retry_after", 5))
        return {**res, "code": code, "rarity": rarity(code), "health": assess(code, {"status": res["status"]}, kind)}
    res = await sc.check_one(code)
    doc = await C(kind).find_one({"code": code}, {"_id": 0})
    h = assess(code, {"status": res["status"]}, kind) if res["status"] in ("ratelimited", "error") else assess(code, doc, kind)
    return {**res, "code": code, "rarity": rarity(code), "health": h}


class StopIn(BaseModel):
    clear_queue: bool = False


@api.post("/scanner/stop", dependencies=[Depends(require_auth)])
async def scanner_stop(body: StopIn):
    return await stop_scanner(db, body.clear_queue)


@api.post("/scanner/start", dependencies=[Depends(require_auth)])
async def scanner_start():
    return await start_scanner(db)


@api.post("/names/{code}/claim", dependencies=[Depends(require_auth)])
async def claim_name(code: str):
    return await scanner.try_claim(normalize(code), await get_settings(db))


@api.get("/rarity/{code}")
async def rarity_of(code: str):
    return rarity(normalize(code))


@api.post("/generate", dependencies=[Depends(require_auth)])
async def gen(body: GenerateIn, kind: str = KIND):
    codes = generate(body.length, body.count, body.charset, body.mode)
    items = sorted([{"code": c, "rarity": rarity(c)} for c in codes], key=lambda x: -x["rarity"]["score"])
    added = (await add_names(db, codes, "generated", False, kind))["added"] if body.add else []
    return {"items": items, "added": added}


@api.get("/logs", dependencies=[Depends(require_auth)])
async def logs(limit: int = 200, code: Optional[str] = None, since: Optional[str] = None, status: Optional[str] = None):
    q = {"code": code} if code else {}
    if since:
        q["at"] = {"$gt": since}
    if status:
        q["status"] = status
    return await db.logs.find(q, {"_id": 0}).sort("at", -1).limit(min(limit, 1000)).to_list(None)


@api.delete("/logs", dependencies=[Depends(require_auth)])
async def clear_logs():
    await db.logs.delete_many({})
    return {"ok": True}


@api.get("/settings", dependencies=[Depends(require_auth)])
async def read_settings():
    return await get_settings(db)


@api.put("/settings", dependencies=[Depends(require_auth)])
async def write_settings(body: SettingsIn):
    await db.settings.update_one({"_id": "main"}, {"$set": body.model_dump()}, upsert=True)
    return await get_settings(db)


@api.post("/alerts/test", dependencies=[Depends(require_auth)])
async def test_alert():
    s = await get_settings(db)
    if not s.get("alert_channel_id") and not s.get("webhook_url"):
        raise HTTPException(400, "Set an alert channel ID or webhook URL first")
    ping = f"<@{s['alert_user_id']}> " if s.get("alert_user_id") else ""
    await scanner.notify(s, f"{ping}Test alert from VanityOS — alerts are working")
    return {"ok": True}


@api.get("/export", dependencies=[Depends(require_auth)])
async def export(source: Optional[str] = None, status: Optional[str] = None, q_: Optional[str] = Query(None, alias="q"),
                 tag: Optional[str] = None, kind: str = KIND):
    q = {k: v for k, v in (("source", source), ("status", status), ("tags", tag)) if v}
    if q_:
        q["code"] = {"$regex": re.escape(q_.strip().lower().lstrip("@"))}
    rows = await C(kind).find(q, {"_id": 0}).sort("rarity.score", -1).to_list(5000)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([kind, "status", "tier", "score", "source", "standby", "freed_count", "last_freed", "last_checked", "used_by"])
    for n in rows:
        r = n.get("rarity", {})
        w.writerow([n["code"], n.get("status"), r.get("tier"), r.get("score"), n.get("source"), n.get("auto_claim"),
                    n.get("freed_count", 0), n.get("last_freed") or "", n.get("last_checked") or "", n.get("guild") or ""])
    return Response(buf.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=vanityos-{kind}-export.csv"})


class RestoreIn(BaseModel):
    data: dict


@api.get("/backup", dependencies=[Depends(require_auth)])
async def backup():
    out = {"app": "VanityOS", "at": now_iso(), "settings": await get_settings(db)}
    for k in KINDS:
        out[k] = await C(k).find({}, {"_id": 0}).to_list(20000)
    return Response(json.dumps(out), media_type="application/json",
                    headers={"Content-Disposition": "attachment; filename=vanityos-backup.json"})


@api.post("/restore", dependencies=[Depends(require_auth)])
async def restore(body: RestoreIn):
    d = body.data
    if d.get("app") != "VanityOS":
        raise HTTPException(400, "Not a VanityOS backup file")
    counts = {}
    for k in KINDS:
        n = 0
        for row in d.get(k) or []:
            if isinstance(row, dict) and is_valid(str(row.get("code", "")), k):
                await C(k).update_one({"code": row["code"]}, {"$set": row}, upsert=True)
                n += 1
        counts[k] = n
    if isinstance(d.get("settings"), dict):
        allowed = set(SettingsIn.model_fields)
        await db.settings.update_one({"_id": "main"}, {"$set": {k: v for k, v in d["settings"].items() if k in allowed}}, upsert=True)
    return {"restored": counts}


@api.get("/stats/history", dependencies=[Depends(require_auth)])
async def stats_history(days: int = 14):
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    rows = await db.logs.find({"status": {"$in": ["available", "banned"]}, "at": {"$gt": since}}, {"_id": 0, "at": 1, "status": 1, "kind": 1, "first": 1}).to_list(50000)
    per_day, per_hour = {}, [0] * 24
    for r in rows:
        day = r["at"][:10]
        e = per_day.setdefault(day, {"day": day, "vanity": 0, "username": 0, "roblox": 0, "banned": 0})
        if r["status"] == "banned":
            e["banned"] += 1
        elif not r.get("first"):
            e[r.get("kind") or "vanity"] = e.get(r.get("kind") or "vanity", 0) + 1
            per_hour[int(r["at"][11:13])] += 1
    status = {}
    for k in KINDS:
        status[k] = {x["_id"]: x["n"] async for x in C(k).aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])}
    return {"days": sorted(per_day.values(), key=lambda x: x["day"]), "hours": [{"hour": h, "frees": n} for h, n in enumerate(per_hour)], "status": status}


@api.get("/suggestions", dependencies=[Depends(require_auth)])
async def list_suggestions(status: str = "pending"):
    return await db.suggestions.find({"status": status}, {"_id": 0}).sort("at", -1).limit(200).to_list(None)


class SuggestionAct(BaseModel):
    approve: bool
    standby: bool = False


@api.post("/suggestions/{sid}", dependencies=[Depends(require_auth)])
async def act_suggestion(sid: str, body: SuggestionAct):
    sg = await db.suggestions.find_one({"id": sid, "status": "pending"})
    if not sg:
        raise HTTPException(404, "Not found")
    if body.approve:
        await add_names(db, [sg["code"]], "watch", body.standby, sg["kind"])
    await db.suggestions.update_one({"id": sid}, {"$set": {"status": "approved" if body.approve else "rejected"}})
    return {"ok": True}


@api.get("/public/showcase")
async def public_showcase():
    s = await get_settings(db)
    items = []
    for k in KINDS:
        for n in await C(k).find({"showcase": True}, {"_id": 0, "code": 1, "rarity": 1, "price": 1, "note": 1, "tags": 1}).to_list(500):
            items.append({**n, "kind": k})
    items.sort(key=lambda x: -(x.get("rarity") or {}).get("score", 0))
    return {"title": s.get("showcase_title"), "contact": s.get("showcase_contact"), "items": items, "by": "xpss"}


@api.post("/sort-unsure", dependencies=[Depends(require_auth)])
async def sort_unsure_route():
    return await sort_unsure(db)


@api.get("/unsure", dependencies=[Depends(require_auth)])
async def unsure_list():
    out = []
    for k in KINDS:
        for n in await C(k).find({"status": "unsure"}, {"_id": 0}).sort("rarity.score", -1).to_list(2000):
            out.append({**n, "kind": k})
    return out


class SniperIn(BaseModel):
    code: Optional[str] = None
    kind: str = Field("vanity", pattern="^(vanity|username|roblox)$")
    mode: Optional[str] = Field(None, pattern="^(safe|fast)$")
    active: Optional[bool] = None


@api.get("/sniper", dependencies=[Depends(require_auth)])
async def sniper_get():
    return sniper.state


@api.post("/sniper", dependencies=[Depends(require_auth)])
async def sniper_set(body: SniperIn):
    code = None
    if body.code is not None:
        code = clean(body.code, body.kind)
        if not is_valid(code, body.kind):
            raise HTTPException(400, f"Invalid {body.kind}")
    return await sniper.configure(code, body.kind, body.mode, body.active)


@api.get("/stats", dependencies=[Depends(require_auth)])
async def stats():
    bot = state["bot"]
    return {
        "total": await db.names.count_documents({}),
        "available": await db.names.count_documents({"status": "available"}),
        "taken": await db.names.count_documents({"status": "taken"}),
        "standby": await db.names.count_documents({"auto_claim": True}),
        "claimed": await db.names.count_documents({"status": "claimed"}),
        "queued": await db.names.count_documents({"status": "unknown"}),
        "banned": await db.names.count_documents({"status": "banned"}),
        "unsure": sum([await C(k).count_documents({"status": "unsure"}) for k in KINDS]),
        "sniper": {k: sniper.state.get(k) for k in ("active", "code", "kind", "last_status")},
        "suggestions": await db.suggestions.count_documents({"status": "pending"}),
        **{f"{k}_{m}": await C(k).count_documents(q) for k in ("username", "roblox")
           for m, q in (("total", {}), ("available", {"status": "available"}), ("queued", {"status": "unknown"}))},
        "u_total": await db.usernames.count_documents({}),
        "u_available": await db.usernames.count_documents({"status": "available"}),
        "limits": {k: {"until": SC[k].limited_until.isoformat() if SC[k].limited_until and SC[k].limited_until > datetime.now(timezone.utc) else None,
                       "delay": round(SC[k].cur_delay or 0, 1)} for k in SC},
        "scanner_enabled": (await get_settings(db)).get("scanner_enabled"),
        "last_cycle": scanner.last_cycle,
        "scanner_running": scanner.running,
        "token_set": bool(BOT_TOKEN),
        "bot_status": get_bot_status(),
        "bot_online": bool(bot and bot.is_ready()),
        "bot_user": str(bot.user) if bot and bot.user else None,
        "bot_error": state["bot_error"],
        "bot_retry_seconds": bot_retry_seconds(),
    }


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True,
                   allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','), allow_methods=["*"], allow_headers=["*"])


STATIC_DIR = ROOT_DIR / "static"
if STATIC_DIR.exists():
    from fastapi.responses import FileResponse

    @app.get("/{path:path}", include_in_schema=False)
    async def site(path: str):
        f = (STATIC_DIR / path).resolve()
        if path and f.is_file() and STATIC_DIR.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(STATIC_DIR / "index.html")


async def run_bot(bot):
    try:
        await bot.start(BOT_TOKEN)
    except asyncio.CancelledError:
        raise
    except Exception as e:
        state["bot_error"] = str(e)
        if getattr(e, "status", None) == 429 or "429 Too Many Requests" in str(e):
            retry_seconds = 60
            response = getattr(e, "response", None)
            headers = getattr(response, "headers", {}) or {}
            try:
                retry_seconds = float(headers.get("Retry-After", retry_seconds))
            except (TypeError, ValueError):
                pass
            retry_seconds = min(max(retry_seconds, 1), 3600)
            state["bot_retry_after"] = datetime.now(timezone.utc) + timedelta(seconds=retry_seconds)
        logger.exception("Bot failed: %s", e)
    finally:
        with suppress(Exception):
            await bot.close()
        if state.get("bot") is bot:
            state["bot"] = None
        state["bot_status"] = "error" if state.get("bot_error") else "stopped"


async def start_bot_locked():
    if not BOT_TOKEN:
        raise HTTPException(503, "Discord bot token is not configured")
    retry_seconds = bot_retry_seconds()
    if retry_seconds > 0:
        raise HTTPException(429, f"Discord rate-limit cooldown is active. Try again in about {retry_seconds} seconds.")

    task = state.get("bot_task")
    if task is not None and not task.done():
        return {"status": get_bot_status(), "message": "The Discord bot is already starting or online."}

    state["bot_error"] = None
    state["bot_retry_after"] = None
    state["bot_status"] = "starting"
    try:
        from bot import VanityBot
        bot = VanityBot(db, SC, sniper)
        state["bot"] = bot
        state["bot_task"] = asyncio.create_task(run_bot(bot))
    except Exception as e:
        state["bot"] = None
        state["bot_error"] = str(e)
        state["bot_status"] = "error"
        logger.exception("Unable to create Discord bot: %s", e)
        raise HTTPException(500, "Unable to initialize the Discord bot")
    return {"status": "starting", "message": "Discord bot start requested."}


async def stop_bot_locked():
    task = state.get("bot_task")
    if task is None or task.done():
        return {"status": get_bot_status(), "message": "The Discord bot is not running."}

    state["bot_status"] = "stopping"
    bot = state.get("bot")
    if bot:
        with suppress(Exception):
            await bot.close()
    try:
        await asyncio.wait_for(asyncio.shield(task), timeout=10)
    except asyncio.TimeoutError:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
    state["bot_status"] = "stopped"
    return {"status": "stopped", "message": "Discord bot stopped."}


@api.get("/bot/status", dependencies=[Depends(require_auth)])
async def bot_status_route():
    bot = state.get("bot")
    return {
        "status": get_bot_status(),
        "online": bool(bot and bot.is_ready()),
        "user": str(bot.user) if bot and bot.user else None,
        "error": state.get("bot_error"),
        "retry_seconds": bot_retry_seconds(),
        "token_set": bool(BOT_TOKEN),
    }


@api.post("/bot/start", dependencies=[Depends(require_auth)])
async def bot_start():
    async with BOT_CONTROL_LOCK:
        return await start_bot_locked()


@api.post("/bot/stop", dependencies=[Depends(require_auth)])
async def bot_stop():
    async with BOT_CONTROL_LOCK:
        return await stop_bot_locked()


@api.post("/bot/restart", dependencies=[Depends(require_auth)])
async def bot_restart():
    async with BOT_CONTROL_LOCK:
        await stop_bot_locked()
        return await start_bot_locked()


@app.on_event("startup")
async def startup():
    for coll, idx in INDEXES.items():
        with suppress(Exception):
            await db[coll].create_indexes(idx)
    scanner.start()
    uscanner.start()
    rscanner.start()
    await sniper.load()
    if BOT_TOKEN:
        async with BOT_CONTROL_LOCK:
            try:
                await start_bot_locked()
            except Exception:
                logger.exception("Automatic Discord bot startup failed")


@app.on_event("shutdown")
async def shutdown():
    async with BOT_CONTROL_LOCK:
        await stop_bot_locked()
    client.close()
