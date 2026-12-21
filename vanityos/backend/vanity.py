import asyncio
import random
import re
import string
import logging
from datetime import datetime, timezone, timedelta

import httpx

log = logging.getLogger("vanity")
API = "https://discord.com/api/v10"
API_V9 = "https://discord.com/api/v9"


def ratelimited(r) -> dict:
    try:
        retry = float(r.json().get("retry_after") or 5)
    except (ValueError, AttributeError, TypeError):
        try:
            retry = float(r.headers.get("retry-after", 30))
        except ValueError:
            retry = 30.0
    return {"status": "ratelimited", "retry_after": retry, "message": f"Rate limited, retry in {retry:.1f}s"}
CODE_RE = re.compile(r"^[a-z0-9-]{2,32}$")

WORDS = set("""
ace air ark art ash axe bay bee bit bot box buzz cat cave chaos chill city clan cloud code cold cool core crew crow cult cyber dark dawn day den dev dice dino dog doom dream drip drop duck dusk echo edge elite ember emo epic eve evil exe eye fade fame fan fate fire fish flex flow fly fog fox frog frost fun fury fuzz game gang gem ghost gift glow goat god gold goth grim gym hack halo haze heat hell hero hex hive holy home honey hood hub hype ice icon ink iron ivy jade jazz jet joy king kiss kit lab lady lake lava law leaf legend light lime link lion loft lord lost love luck luna lux mafia magic maze mint moon muse myth neon nest net nexus night ninja noir nova null oak ocean odd omega onyx orb owl pack palm peak pearl pixel play plug pop pulse punk queen quest rage rain rave raw realm red rift ring riot rock rose ruby rush sage saint salt sand sea shade shark sin sky slay smoke snow soul space spark spirit star storm sun swag talk tea tech tide tiger toxic tribe twin ultra vibe void volt wave web wild wing wolf world xp yeti zen zero zone
""".split())

RESERVED = set("""
discord discordapp discordgg nitro clyde wumpus admin administrator support help official staff moderator mod mods
everyone here system api app apps store shop invite invites server servers guild guilds billing safety security
status partners partner verified developers developer dev blog careers press merch gg login register terms privacy
""".split())

FILTERED = set("""
fuck shit bitch cunt nigger nigga fag faggot porn sex nsfw hentai rape nazi hitler kys cock dick pussy slut whore
""".split())

TIERS = [(80, "Legendary"), (60, "Epic"), (40, "Rare"), (20, "Uncommon"), (0, "Common")]


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def normalize(code: str) -> str:
    code = code.strip().lower()
    for p in ("https://", "http://", "discord.gg/", "discord.com/invite/", ".gg/"):
        code = code.replace(p, "")
    return code.strip("/ ")


USER_RE = re.compile(r"^[a-z0-9_.]{2,32}$")
ROBLOX_RE = re.compile(r"^[a-z0-9]+(_[a-z0-9]+)?$")
KINDS = {"vanity": ("names", "discord.gg/"), "username": ("usernames", "@"), "roblox": ("roblox_names", "roblox:")}


def coll_for(db, kind: str):
    return db[KINDS[kind][0]]


def clean(code: str, kind: str = "vanity") -> str:
    return normalize(code) if kind == "vanity" else code.strip().lower().lstrip("@")


def is_valid(code: str, kind: str = "vanity") -> bool:
    if kind == "username":
        return bool(USER_RE.match(code)) and ".." not in code
    if kind == "roblox":
        return 3 <= len(code) <= 20 and bool(ROBLOX_RE.match(code))
    return bool(CODE_RE.match(code)) and not code.startswith("-") and not code.endswith("-")


def label(code: str, kind: str = "vanity") -> str:
    return f"{KINDS[kind][1]}{code}"


def rarity(code: str) -> dict:
    n = len(code)
    score = {2: 70, 3: 52, 4: 36, 5: 22, 6: 14, 7: 9, 8: 6}.get(n, 3)
    tags = []
    if code.isalpha():
        score += 8
        tags.append("letters")
    if code in WORDS:
        score += 22
        tags.append("word")
    if len(set(code)) == 1:
        score += 18
        tags.append("repeat")
    elif n >= 3 and code == code[::-1]:
        score += 8
        tags.append("palindrome")
    if code.isdigit():
        score += 6
        tags.append("numeric")
    if any(c in code for c in "-_."):
        score -= 10
    if any(c.isdigit() for c in code) and not code.isdigit():
        score -= 6
    score = max(1, min(100, score))
    tier = next(t for s, t in TIERS if score >= s)
    return {"score": score, "tier": tier, "tags": tags}


def assess(code: str, doc: dict | None = None, kind: str = "vanity") -> dict:
    doc = doc or {}
    reasons, level = [], "clear"
    if doc.get("status") in ("ratelimited", "error"):
        return {"level": "unknown", "reasons": ["Couldn't check right now — try again later"]}
    if doc.get("status") == "banned":
        old = f'"{doc["last_guild"]}" ' if doc.get("last_guild") else ""
        return {"level": "banned", "reasons": [f"Old server {old}no longer exists — it was banned or deleted, so Discord is holding this name. Skipped (re-checked every few hours)"]}
    if doc.get("claimable"):
        reasons.append(f"Old server {doc.get('last_guild') or ''} still exists and just dropped it — really claimable")
    if kind != "vanity":
        if any(w in code for w in FILTERED):
            reasons.append("Likely blocked by Discord's word filter")
            level = "blocked"
        if doc.get("status") == "unavailable":
            reasons.append("You marked this unavailable — scanner skips it")
            level = "blocked"
        if doc.get("status") == "available" and doc.get("freed_count"):
            reasons.append("Was taken before — the old account may have been deleted/banned; Discord can hold these names")
            if level == "clear":
                level = "caution"
        return {"level": level, "reasons": reasons or ["No red flags found" if doc.get("status") == "available" else "Nothing suspicious"]}
    if code in RESERVED or code.startswith("discord"):
        reasons.append("Reserved by Discord — can't be set as a vanity")
        level = "blocked"
    if any(w in code for w in FILTERED):
        reasons.append("Likely blocked by Discord's word filter")
        level = "blocked"
    if doc.get("status") == "available" and (doc.get("last_guild") or doc.get("freed_count")):
        who = f"\"{doc['last_guild']}\"" if doc.get("last_guild") else "a server"
        when = f" until {doc['released_at'][:16].replace('T', ' ')}" if doc.get("released_at") else ""
        reasons.append(f"Was used by {who}{when} — if that server was banned/deleted, Discord usually holds the name (shows free, but you can't set it)")
        if level == "clear":
            level = "caution"
    if doc.get("status") == "available" and (doc.get("freed_count") or 0) >= 3:
        reasons.append(f"Flipped free {doc['freed_count']}× — someone may be cycling it")
        if level == "clear":
            level = "caution"
    if doc.get("status") == "unavailable":
        reasons.append("You marked this unavailable (Discord refused it when you tried) — scanner skips it")
        level = "blocked"
    if doc.get("status") == "available" and not doc.get("last_guild") and rarity(code)["score"] >= 50:
        reasons.append("Rare name that has never been seen in use — short/rare names are almost always taken, so a free result often means Discord reserved or banned it")
        if level == "clear":
            level = "caution"
    if not reasons:
        reasons.append("No red flags found" if doc.get("status") == "available" else "Nothing suspicious")
    return {"level": level, "reasons": reasons}


def predict(doc: dict) -> dict | None:
    if doc.get("status") != "taken":
        return None
    score, reasons = 0, []
    feats = doc.get("features") or []
    protected = "PARTNERED" in feats or "VERIFIED" in feats
    boosts = doc.get("boosts")
    if protected:
        reasons.append("Partnered/verified server — keeps vanity without boosts")
    elif boosts is not None:
        if boosts < 14:
            score += 55
            reasons.append(f"Only {boosts} boosts — below Level 3, Discord can remove the vanity")
        elif boosts < 17:
            score += 15
            reasons.append(f"Barely Level 3 ({boosts} boosts) — losing a few boosts drops it")
    members, online = doc.get("members"), doc.get("online")
    if members is not None:
        if members < 100:
            score += 20
            reasons.append(f"Tiny server ({members} members)")
        elif members < 1000:
            score += 8
            reasons.append(f"Small server ({members} members)")
        if members and online is not None and online / members < 0.03:
            score += 10
            reasons.append(f"Mostly inactive ({online} online)")
    if doc.get("freed_count"):
        score += min(20, 10 * doc["freed_count"])
        reasons.append(f"Has dropped {doc['freed_count']}× before")
    if doc.get("regular_invite"):
        score += 5
        reasons.append("Code is a normal invite, not a vanity — it dies if the invite is deleted/expires")
    score = min(95, score)
    level = "high" if score >= 50 else "medium" if score >= 25 else "low"
    return {"score": score, "level": level, "reasons": reasons or ["Healthy server — unlikely to drop soon"]}


def generate(length: int, count: int, charset: str, mode: str) -> list[str]:
    letters = string.ascii_lowercase
    chars = {"letters": letters, "alnum": letters + string.digits, "digits": string.digits}[charset]
    out: set[str] = set()
    if mode == "words":
        pool = [w for w in WORDS if len(w) <= length]
        random.shuffle(pool)
        return pool[:count]
    vowels, cons = "aeiou", "bcdfghjklmnprstvwxyz"
    tries = 0
    while len(out) < count and tries < count * 50:
        tries += 1
        if mode == "repeat":
            c = random.choice(chars)
            out.add(c * length)
        elif mode == "pronounceable":
            out.add("".join(random.choice(cons if i % 2 == 0 else vowels) for i in range(length)))
        else:
            out.add("".join(random.choice(chars) for _ in range(length)))
    return list(out)


class Discord:
    def __init__(self, token: str | None):
        self.token = token
        self.client = httpx.AsyncClient(timeout=15)

    def headers(self):
        h = {"User-Agent": "VanityOS (by xpss, 1.1)"}
        if self.token:
            h["Authorization"] = f"Bot {self.token}"
        return h

    async def check(self, code: str) -> dict:
        r = await self.client.get(f"{API}/invites/{code}", params={"with_counts": "true"}, headers=self.headers())
        if r.status_code == 429:
            return ratelimited(r)
        if r.status_code == 200:
            try:
                d = r.json()
            except ValueError:
                return {"status": "error", "message": "Bad response from Discord"}
            g = d.get("guild") or {}
            regular = g.get("vanity_url_code") != code
            return {"status": "taken", "guild": g.get("name"), "guild_id": g.get("id"), "boosts": g.get("premium_subscription_count"),
                    "members": d.get("approximate_member_count"), "online": d.get("approximate_presence_count"),
                    "features": g.get("features") or [], "regular_invite": regular,
                    "message": f"Used by {g.get('name') or 'a server'}{' (regular invite)' if regular else ''}"}
        if r.status_code == 404:
            return {"status": "available", "guild": None, "message": "Not in use"}
        return {"status": "error", "message": f"HTTP {r.status_code}"}

    async def guild_exists(self, gid: str | None):
        if not gid:
            return None
        r = await self.client.get(f"{API}/guilds/{gid}/widget.json", headers={"User-Agent": "VanityOS"})
        try:
            code = r.json().get("code")
        except (ValueError, AttributeError):
            return None
        if r.status_code == 200 or code == 50004:
            return True
        if code == 10004:
            return False
        return None

    async def check_roblox(self, name: str) -> dict:
        r = await self.client.get("https://auth.roblox.com/v1/usernames/validate",
                                  params={"Username": name, "Birthday": "2000-01-01T00:00:00.000Z"})
        if r.status_code == 429:
            return ratelimited(r)
        try:
            d = r.json()
        except ValueError:
            return {"status": "error", "message": f"HTTP {r.status_code}"}
        c = d.get("code")
        if c == 0:
            return {"status": "available", "message": "Roblox username looks free"}
        if c == 1:
            return {"status": "taken", "message": "Roblox username is taken"}
        if c == 2:
            return {"status": "unavailable", "message": "Roblox filters this name"}
        return {"status": "error", "message": d.get("message") or f"HTTP {r.status_code}"}

    async def check_username(self, name: str) -> dict:
        r = await self.client.post(f"{API_V9}/unique-username/username-attempt-unauthed", json={"username": name},
                                   headers={"User-Agent": "Mozilla/5.0 VanityOS"})
        if r.status_code == 429:
            return ratelimited(r)
        try:
            d = r.json()
        except ValueError:
            return {"status": "error", "message": f"HTTP {r.status_code}"}
        if r.status_code == 200 and "taken" in d:
            return {"status": "taken", "message": "Username is taken"} if d["taken"] else {"status": "available", "message": "Username looks free"}
        return {"status": "error", "message": d.get("message") or f"HTTP {r.status_code}"}

    async def claim(self, guild_id: str, code: str) -> dict:
        if not self.token:
            return {"ok": False, "message": "No bot token configured"}
        r = await self.client.patch(f"{API}/guilds/{guild_id}/vanity-url", headers=self.headers(), json={"code": code})
        if r.status_code in (200, 204):
            return {"ok": True, "message": f"Claimed discord.gg/{code}"}
        try:
            body = r.json()
            msg = body.get("message", r.text)
            if body.get("code") == 20001:
                msg = "Discord doesn't let bots set vanities — claim it manually in Server Settings > Vanity URL now"
        except Exception:
            msg = r.text
        return {"ok": False, "message": f"Discord refused ({r.status_code}): {msg}"}

    async def send(self, channel_id: str, content: str):
        if not self.token or not channel_id:
            return
        await self.client.post(f"{API}/channels/{channel_id}/messages", headers=self.headers(),
                               json={"content": content, "allowed_mentions": {"parse": ["users"]}})

    async def webhook(self, url: str, content: str):
        if not url:
            return
        await self.client.post(url, json={"content": content, "username": "VanityOS", "allowed_mentions": {"parse": ["users"]}})


class Scanner:
    def __init__(self, db, discord: Discord, kind: str = "vanity"):
        self.db = db
        self.discord = discord
        self.kind = kind
        self.coll = coll_for(db, kind)
        self.checker = {"vanity": discord.check, "username": discord.check_username, "roblox": discord.check_roblox}[kind]
        self.limited_until = None
        self.cur_delay = None
        self.task: asyncio.Task | None = None
        self.last_cycle = None
        self.running = False

    async def settings(self):
        return await get_settings(self.db)

    async def notify(self, s, content):
        for fn, target in ((self.discord.send, s.get("alert_channel_id")), (self.discord.webhook, s.get("webhook_url"))):
            try:
                await fn(target, content)
            except Exception as e:
                log.warning("notify failed: %s", e)

    async def log(self, code, status, message, **extra):
        await self.db.logs.insert_one({"code": code, "status": status, "message": message, "at": now_iso(), "kind": self.kind, **extra})

    async def check_one(self, code: str, s: dict | None = None) -> dict:
        s = s or await self.settings()
        now = datetime.now(timezone.utc)
        if self.limited_until and now < self.limited_until:
            wait = (self.limited_until - now).total_seconds()
            return {"status": "ratelimited", "retry_after": wait, "message": f"Cooling down, {int(wait)}s left"}
        res = await self.checker(code)
        base = self.base_delay(s)
        if res["status"] == "ratelimited":
            self.limited_until = now + timedelta(seconds=res.get("retry_after", 5))
            self.cur_delay = min(60.0, (self.cur_delay or base) * 2)
            await self.log(code, "ratelimited", res["message"])
            return res
        self.cur_delay = max(base, (self.cur_delay or base) * 0.9)
        prev = await self.coll.find_one({"code": code}, {"_id": 0})
        update = {"status": res["status"], "guild": res.get("guild"), "last_checked": now_iso(), "message": res["message"]}
        if prev and prev.get("status") == "claimed" and res["status"] == "taken":
            update["status"] = "claimed"
        if res["status"] == "taken":
            update["claimable"] = False
            update.update({"last_guild": res.get("guild"), "last_guild_id": res.get("guild_id"), "last_taken_at": now_iso(), "boosts": res.get("boosts"),
                           "members": res.get("members"), "online": res.get("online"),
                           "features": [f for f in res.get("features", []) if f in ("PARTNERED", "VERIFIED", "VANITY_URL")],
                           "regular_invite": res.get("regular_invite")})
        if prev and prev.get("status") in ("unavailable", "banned", "unsure") and res["status"] == "available":
            update["status"] = prev["status"]
        if (prev and prev.get("status") in ("taken", "claimed") and res["status"] == "available" and self.kind == "vanity"
                and await self.discord.guild_exists(prev.get("last_guild_id")) is False):
            update.update({"status": "banned", "banned_at": now_iso()})
        elif res["status"] == "available" and prev and prev.get("status") == "taken":
            update["released_at"] = now_iso()
        await self.coll.update_one({"code": code}, {"$set": update, "$inc": {"checks": 1}})
        changed = not prev or prev.get("status") != update["status"]
        if update["status"] in ("unavailable", "unsure"):
            return res
        if update["status"] == "banned":
            if changed:
                await self.log(code, "banned", f"Freed, but old server \"{prev.get('last_guild')}\" is gone (banned/deleted) — Discord holds it. Moved to Banned list")
                return {**res, "status": "banned"}
            return res
        dropped = bool(prev) and prev.get("status") in ("taken", "claimed") and res["status"] == "available"
        if dropped and self.kind == "vanity":
            alive = await self.discord.guild_exists(prev.get("last_guild_id"))
            if alive:
                await self.coll.update_one({"code": code}, {"$set": {"claimable": True}})
                prev = {**prev, "claimable": True}
        if changed and res["status"] == "available":
            r = (prev or {}).get("rarity") or rarity(code)
            await self.log(code, "available", res["message"], score=r["score"], tier=r["tier"], first=not dropped,
                           claimable=bool((prev or {}).get("claimable")),
                           standby=bool((prev or {}).get("auto_claim")), was=(prev or {}).get("last_guild"))
        elif changed:
            await self.log(code, res["status"], res["message"])
        if dropped:
            await self.on_free(code, prev, s)
        elif prev and res["status"] == "available" and prev.get("auto_claim") and s.get("auto_claim_enabled") and self.kind == "vanity":
            await self.try_claim(code, s)
        return res

    async def on_free(self, code, doc, s):
        r = doc.get("rarity", {})
        ping = f"<@{s['alert_user_id']}> " if s.get("alert_user_id") else ""
        await self.coll.update_one({"code": code}, {"$set": {"last_freed": now_iso()}, "$inc": {"freed_count": 1}})
        tag = ("  ·  STANDBY" if doc.get("auto_claim") else "") + ("  ·  ✅ CLAIMABLE (old server still exists)" if doc.get("claimable") else "")
        await self.notify(s, f"{ping}**{label(code, self.kind)}** is free  ·  {r.get('tier', '?')} ({r.get('score', '?')}/100){tag}")
        if doc.get("auto_claim") and s.get("auto_claim_enabled") and self.kind == "vanity":
            await self.try_claim(code, s)

    async def try_claim(self, code, s):
        if not s.get("guild_id"):
            await self.log(code, "claim_failed", "No server ID set in Settings")
            return {"ok": False, "message": "No server ID set in Settings"}
        res = await self.discord.claim(s["guild_id"], code)
        prev = await self.coll.find_one({"code": code}, {"_id": 0, "last_claim_msg": 1}) or {}
        await self.coll.update_one({"code": code}, {"$set": {"last_claim_msg": res["message"]}})
        if res["ok"]:
            await self.coll.update_one({"code": code}, {"$set": {"status": "claimed", "auto_claim": False}})
        elif prev.get("last_claim_msg") == res["message"]:
            return res
        await self.log(code, "claimed" if res["ok"] else "claim_failed", res["message"])
        await self.notify(s, f"{'Claimed' if res['ok'] else 'Claim failed'}: discord.gg/{code} · {res['message']}")
        return res

    def enabled(self, s):
        flag = {"vanity": True, "username": s.get("username_enabled"), "roblox": s.get("roblox_enabled")}[self.kind]
        return s.get("scanner_enabled") and flag

    def base_delay(self, s):
        if self.kind != "vanity":
            return max(2000, int(s.get("username_delay_ms", 4000))) / 1000
        return max(250, int(s.get("request_delay_ms", 1500))) / 1000

    def delay(self, s):
        return self.cur_delay or self.base_delay(s)

    async def cycle(self):
        s = await self.settings()
        if not self.enabled(s):
            return
        stale = (datetime.now(timezone.utc) - timedelta(hours=int(s.get("banned_recheck_hours", 6)))).isoformat()
        q = {"$or": [{"status": {"$nin": ["claimed", "unavailable", "banned"]}}, {"status": "banned", "last_checked": {"$lt": stale}}]}
        batch = int(s.get("batch_size", 25)) if self.kind == "vanity" else 6
        names = await self.coll.find(q, {"_id": 0}).sort(
            [("auto_claim", -1), ("last_checked", 1), ("rarity.score", -1)]).limit(batch).to_list(None)
        for n in names:
            if not self.enabled(await self.settings()):
                break
            res = await self.check_one(n["code"], s)
            if res["status"] == "ratelimited":
                if self.kind != "vanity":
                    break
                await asyncio.sleep(res.get("retry_after", 5) + 0.5)
            await asyncio.sleep(self.delay(s))
        self.last_cycle = now_iso()

    async def loop(self):
        self.running = True
        while True:
            try:
                await self.cycle()
            except Exception as e:
                log.exception("scanner cycle failed: %s", e)
            s = await self.settings()
            await asyncio.sleep(max(10, int(s.get("interval_seconds", 60))))

    async def fast_loop(self):
        while True:
            try:
                s = await self.settings()
                if self.enabled(s) and s.get("standby_fast"):
                    names = await self.coll.find({"auto_claim": True, "status": {"$nin": ["claimed", "unavailable", "banned"]}}, {"_id": 0, "code": 1}).to_list(50)
                    for n in names:
                        if not self.enabled(await self.settings()):
                            break
                        res = await self.check_one(n["code"], s)
                        if res["status"] == "ratelimited":
                            if self.kind != "vanity":
                                break
                            await asyncio.sleep(res.get("retry_after", 5) + 0.5)
                        await asyncio.sleep(self.delay(s) if self.kind != "vanity" else 0.4)
                await asyncio.sleep(max(10 if self.kind != "vanity" else 2, int(s.get("standby_interval_seconds", 5))))
            except Exception as e:
                log.exception("standby loop failed: %s", e)
                await asyncio.sleep(5)

    async def summary_loop(self):
        while True:
            try:
                s = await self.settings()
                now = datetime.now(timezone.utc)
                today = now.date().isoformat()
                if s.get("daily_summary") and now.hour == int(s.get("summary_hour", 18)) and s.get("last_summary_date") != today:
                    await self.db.settings.update_one({"_id": "main"}, {"$set": {"last_summary_date": today}})
                    await self.notify(s, await build_summary(self.db))
            except Exception as e:
                log.exception("summary loop failed: %s", e)
            await asyncio.sleep(60)

    def start(self):
        self.task = asyncio.create_task(self.loop())
        self.fast_task = asyncio.create_task(self.fast_loop())
        if self.kind == "vanity":
            self.summary_task = asyncio.create_task(self.summary_loop())


DEFAULT_SETTINGS = {
    "_id": "main", "guild_id": "", "alert_channel_id": "", "alert_user_id": "",
    "interval_seconds": 60, "request_delay_ms": 1500, "batch_size": 25,
    "scanner_enabled": True, "auto_claim_enabled": False,
    "standby_fast": True, "standby_interval_seconds": 5, "webhook_url": "",
    "daily_summary": False, "summary_hour": 18, "username_enabled": True, "username_delay_ms": 4000,
    "roblox_enabled": True, "banned_recheck_hours": 6, "showcase_title": "Names for sale", "showcase_contact": "Discord: xpss",
    "antinuke_enabled": False, "antinuke_threshold": 3, "antinuke_window": 10, "antinuke_action": "strip", "antinuke_whitelist": "",
}


async def get_settings(db) -> dict:
    # Atomically create the settings document if it does not exist.
    # This avoids duplicate-key races when multiple requests start together.
    await db.settings.update_one(
        {"_id": "main"},
        {"$setOnInsert": dict(DEFAULT_SETTINGS)},
        upsert=True,
    )
    s = await db.settings.find_one({"_id": "main"})
    s = {**DEFAULT_SETTINGS, **(s or {})}
    s.pop("_id", None)
    return s


async def stop_scanner(db, clear_queue: bool) -> dict:
    await db.settings.update_one({"_id": "main"}, {"$set": {"scanner_enabled": False}}, upsert=True)
    cleared = 0
    if clear_queue:
        for c in (coll_for(db, k) for k in KINDS):
            cleared += (await c.delete_many({"status": "unknown", "auto_claim": {"$ne": True}})).deleted_count
    await db.logs.insert_one({"code": "scanner", "status": "stopped", "message": f"Scanner stopped{f', cleared {cleared} queued names' if clear_queue else ''}", "at": now_iso()})
    return {"stopped": True, "cleared": cleared}


async def start_scanner(db) -> dict:
    await db.settings.update_one({"_id": "main"}, {"$set": {"scanner_enabled": True}}, upsert=True)
    await db.logs.insert_one({"code": "scanner", "status": "started", "message": "Scanner resumed", "at": now_iso()})
    return {"stopped": False}


async def add_names(db, codes, source: str, auto_claim: bool = False, kind: str = "vanity") -> dict:
    coll = coll_for(db, kind)
    added, skipped, invalid = [], 0, []
    for raw in codes:
        code = clean(raw, kind)
        if not code:
            continue
        if not is_valid(code, kind):
            invalid.append(code)
            continue
        res = await coll.update_one(
            {"code": code},
            {"$setOnInsert": {"code": code, "source": source, "status": "unknown", "auto_claim": auto_claim,
                              "rarity": rarity(code), "checks": 0, "last_checked": None, "guild": None,
                              "message": "Queued", "created_at": now_iso()}},
            upsert=True)
        if res.upserted_id:
            added.append(code)
        else:
            skipped += 1
    return {"added": added, "skipped": skipped, "invalid": invalid}


async def build_summary(db) -> str:
    since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    frees = await db.logs.find({"status": "available", "kind": "vanity", "first": {"$ne": True}, "at": {"$gt": since}}, {"_id": 0}).sort("score", -1).to_list(500)
    rare = [f for f in frees if (f.get("score") or 0) >= 60]
    total = await db.names.count_documents({})
    free_now = await db.names.count_documents({"status": "available"})
    standby = await db.names.count_documents({"auto_claim": True})
    taken = await db.names.find({"status": "taken"}, {"_id": 0}).to_list(5000)
    hot = sorted([(n["code"], predict(n)) for n in taken], key=lambda x: -x[1]["score"])[:5]
    lines = [
        "**VanityOS · daily summary**",
        f"Tracked **{total}** · free now **{free_now}** · on standby **{standby}**",
        f"Frees in the last 24h: **{len(frees)}** (rare: **{len(rare)}**)",
    ]
    if rare:
        lines.append("Rare frees: " + " ".join(f"`{f['code']}` ({f.get('tier')})" for f in rare[:10]))
    if hot and hot[0][1]["score"] > 0:
        lines.append("Most likely to drop: " + " ".join(f"`{c}` {p['score']}%" for c, p in hot if p["score"] > 0))
    u_free = await db.usernames.count_documents({"status": "available"})
    if await db.usernames.count_documents({}):
        lines.insert(3, f"Usernames free now: **{u_free}**")
    banned = await db.names.count_documents({"status": "banned"})
    if banned:
        lines.insert(3, f"Held (old server banned/deleted): **{banned}** — skipped")
    lines.append("_made by xpss_")
    return "\n".join(lines)


async def sort_unsure(db) -> dict:
    moved = {}
    for kind in KINDS:
        q = {"status": "available", "claimable": {"$ne": True}, "auto_claim": {"$ne": True}}
        if kind == "vanity":
            q["last_guild_id"] = {"$in": [None, ""]}
        else:
            q["freed_count"] = {"$gt": 0}
        r = await coll_for(db, kind).update_many(q, {"$set": {"status": "unsure", "unsure_at": now_iso()}})
        moved[kind] = r.modified_count
    await db.logs.insert_one({"code": "sorter", "status": "unsure", "kind": "vanity", "at": now_iso(),
                              "message": "Sorted old free names into Unsure: " + ", ".join(f"{v} {k}" for k, v in moved.items())})
    return moved


class Sniper:
    def __init__(self, db, scanners):
        self.db = db
        self.sc = scanners
        self.task = None
        self.state = {"active": False}

    async def load(self):
        self.state = await self.db.sniper.find_one({"_id": "main"}, {"_id": 0}) or {"active": False}
        if self.state.get("active"):
            self.start()

    async def save(self):
        await self.db.sniper.update_one({"_id": "main"}, {"$set": self.state}, upsert=True)

    def start(self):
        if not self.task or self.task.done():
            self.task = asyncio.create_task(self.run())

    async def configure(self, code=None, kind=None, mode=None, active=None):
        if code is not None:
            self.state.update({"code": code, "kind": kind or "vanity", "checks": 0, "started_at": now_iso(), "last_status": None, "result": None})
        if mode:
            self.state["mode"] = mode
        if active is not None:
            self.state["active"] = active
            if active:
                self.state["result"] = None
        await self.save()
        if self.state.get("active"):
            self.start()
        return self.state

    async def run(self):
        while self.state.get("active") and self.state.get("code"):
            kind, code = self.state.get("kind", "vanity"), self.state["code"]
            fast = self.state.get("mode") == "fast"
            try:
                res = await self.sc[kind].checker(code)
            except Exception as e:
                res = {"status": "error", "message": str(e)}
            self.state.update({"checks": self.state.get("checks", 0) + 1, "last_status": res["status"],
                               "last_checked": now_iso(), "message": res.get("message")})
            if res["status"] == "ratelimited":
                self.state["backoff_until"] = (datetime.now(timezone.utc) + timedelta(seconds=res.get("retry_after", 5))).isoformat()
                await self.save()
                await asyncio.sleep(res.get("retry_after", 5) + 0.3)
                continue
            if res["status"] == "taken":
                self.state["last_guild"] = res.get("guild")
                self.state["last_guild_id"] = res.get("guild_id") or self.state.get("last_guild_id")
            if res["status"] == "available":
                held = kind == "vanity" and await self.sc[kind].discord.guild_exists(self.state.get("last_guild_id")) is False
                s = await get_settings(self.db)
                ping = f"<@{s['alert_user_id']}> " if s.get("alert_user_id") else ""
                verdict = "but its old server was banned/deleted — Discord is probably holding it" if held else "GO CLAIM IT NOW"
                self.state.update({"active": False, "result": "held" if held else "free", "freed_at": now_iso()})
                await self.db.logs.insert_one({"code": code, "status": "available", "kind": kind, "at": now_iso(), "standby": True,
                                               "sniper": True, "claimable": not held, "message": f"Sniper: free {verdict}",
                                               "score": rarity(code)["score"], "tier": rarity(code)["tier"]})
                await self.sc["vanity"].notify(s, f"🎯 {ping}**Sniper hit · {label(code, kind)}** is free — {verdict}")
                await self.save()
                break
            if self.state["checks"] % 10 == 0:
                await self.save()
            await asyncio.sleep(0.6 if fast else 2.0)
        await self.save()
