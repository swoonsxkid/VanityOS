import logging
import time
import uuid
from collections import defaultdict, deque

import discord
from discord import app_commands

from vanity import (add_names, clean, is_valid, rarity, get_settings, generate, assess, stop_scanner, start_scanner,
                    predict, build_summary, coll_for, label, now_iso)

log = logging.getLogger("bot")
COLOR = 0xD4FF3A
TIER_COLOR = {"Legendary": 0xD4FF3A, "Epic": 0xFFB547, "Rare": 0x5EE6FF, "Uncommon": 0xB9C0CC, "Common": 0x6B717C}
PLATFORM_ICON = {"vanity": "🔗 Vanity", "username": "💬 Discord", "roblox": "🎮 Roblox"}
STATUS_ICON = {"unsure": "❓ UNSURE", "available": "🟢 FREE", "taken": "⚫ TAKEN", "banned": "⛔ BANNED / HELD", "unavailable": "🚫 UNAVAILABLE",
               "claimed": "💎 CLAIMED", "unknown": "🟡 QUEUED", "ratelimited": "⏳ COOLING DOWN", "error": "⚠️ ERROR"}
HEALTH_ICON = {"clear": "✅", "caution": "⚠️", "blocked": "🚫", "banned": "⛔", "unknown": "❔"}
NUKE_ACTIONS = {
    discord.AuditLogAction.channel_delete: "deleted a channel", discord.AuditLogAction.channel_create: "created a channel",
    discord.AuditLogAction.role_delete: "deleted a role", discord.AuditLogAction.ban: "banned a member",
    discord.AuditLogAction.kick: "kicked a member", discord.AuditLogAction.webhook_create: "created a webhook",
    discord.AuditLogAction.member_prune: "pruned members",
}


def bar(score, n=10):
    full = round(score / 100 * n)
    return "▰" * full + "▱" * (n - full)


def embed(title, desc="", color=COLOR):
    e = discord.Embed(title=title, description=desc, color=color)
    e.set_footer(text="VanityOS · made by xpss")
    return e


def name_embed(code, kind, res, doc):
    r, h = rarity(code), assess(code, doc or {"status": res["status"]}, kind)
    status = (doc or {}).get("status") or res["status"]
    e = discord.Embed(title=label(code, kind), color=TIER_COLOR.get(r["tier"], COLOR),
                      description=f"### {STATUS_ICON.get(status, status.upper())}\n{res.get('message', '')}")
    e.set_author(name={"vanity": "Vanity scan", "username": "Discord username scan", "roblox": "Roblox username scan"}[kind])
    e.add_field(name="Rarity", value=f"`{bar(r['score'])}` **{r['tier']}** · {r['score']}/100", inline=False)
    e.add_field(name=f"{HEALTH_ICON.get(h['level'], '')} Ban check · {h['level'].upper()}", value="\n".join(h["reasons"])[:1000], inline=False)
    p = predict(doc) if kind == "vanity" and doc else None
    if p:
        e.add_field(name=f"📉 Drop chance · {p['score']}%", value=f"`{bar(p['score'])}`\n" + "\n".join(p["reasons"])[:900], inline=False)
    if doc and doc.get("auto_claim"):
        e.add_field(name="Standby", value="⚡ armed", inline=True)
    e.set_footer(text="VanityOS · made by xpss")
    return e


def is_admin(i: discord.Interaction):
    return isinstance(i.user, discord.Member) and i.user.guild_permissions.manage_guild


class NameView(discord.ui.View):
    def __init__(self, bot, code, kind):
        super().__init__(timeout=600)
        self.bot, self.code, self.kind = bot, code, kind

    async def guard(self, i):
        if not is_admin(i):
            await i.response.send_message("Only server admins can do that.", ephemeral=True)
            return False
        return True

    async def refresh(self, i, note=None):
        doc = await coll_for(self.bot.db, self.kind).find_one({"code": self.code}, {"_id": 0})
        e = name_embed(self.code, self.kind, {"status": (doc or {}).get("status", "unknown"), "message": note or (doc or {}).get("message", "")}, doc)
        await i.response.edit_message(embed=e, view=self)

    @discord.ui.button(label="Watch", emoji="👁️", style=discord.ButtonStyle.secondary)
    async def watch(self, i, _):
        if await self.guard(i):
            await add_names(self.bot.db, [self.code], "watch", False, self.kind)
            await self.refresh(i, "Added to watchlist")

    @discord.ui.button(label="Standby", emoji="⚡", style=discord.ButtonStyle.success)
    async def standby(self, i, _):
        if await self.guard(i):
            await add_names(self.bot.db, [self.code], "watch", True, self.kind)
            await coll_for(self.bot.db, self.kind).update_one({"code": self.code}, {"$set": {"auto_claim": True}})
            await self.refresh(i, "Standby armed — you'll be pinged the second it frees")

    @discord.ui.button(label="Re-check", emoji="🔄", style=discord.ButtonStyle.primary)
    async def recheck(self, i, _):
        if await self.guard(i):
            if not await coll_for(self.bot.db, self.kind).find_one({"code": self.code}):
                await add_names(self.bot.db, [self.code], "watch", False, self.kind)
            res = await self.bot.sc[self.kind].check_one(self.code)
            await self.refresh(i, res.get("message"))


class PanelView(discord.ui.View):
    def __init__(self, bot):
        super().__init__(timeout=900)
        self.bot = bot

    async def render(self):
        db = self.bot.db
        s = await get_settings(db)
        n = db.names
        e = discord.Embed(title="VanityOS control panel", color=COLOR,
                          description=f"Scanner: **{'🟢 running' if s.get('scanner_enabled') else '🔴 stopped'}**")
        e.add_field(name="Vanities", value=f"Tracked **{await n.count_documents({})}**\nFree **{await n.count_documents({'status': 'available'})}**\nBanned/held **{await n.count_documents({'status': 'banned'})}**\nStandby **{await n.count_documents({'auto_claim': True})}**")
        e.add_field(name="Discord usernames", value=f"Tracked **{await db.usernames.count_documents({})}**\nFree **{await db.usernames.count_documents({'status': 'available'})}**")
        e.add_field(name="Roblox", value=f"Tracked **{await db.roblox_names.count_documents({})}**\nFree **{await db.roblox_names.count_documents({'status': 'available'})}**")
        e.add_field(name="Anti-nuke", value="🛡️ on" if s.get("antinuke_enabled") else "off")
        e.set_footer(text=f"VanityOS · made by xpss · updated {time.strftime('%H:%M:%S')}")
        return e

    async def guard(self, i):
        if not is_admin(i):
            await i.response.send_message("Only server admins can do that.", ephemeral=True)
            return False
        return True

    @discord.ui.button(label="Refresh", emoji="🔄", style=discord.ButtonStyle.secondary)
    async def refresh(self, i, _):
        await i.response.edit_message(embed=await self.render(), view=self)

    @discord.ui.button(label="Stop", emoji="⏹️", style=discord.ButtonStyle.danger)
    async def stop_btn(self, i, _):
        if await self.guard(i):
            await stop_scanner(self.bot.db, False)
            await i.response.edit_message(embed=await self.render(), view=self)

    @discord.ui.button(label="Resume", emoji="▶️", style=discord.ButtonStyle.success)
    async def resume_btn(self, i, _):
        if await self.guard(i):
            await start_scanner(self.bot.db)
            await i.response.edit_message(embed=await self.render(), view=self)


class ListView(discord.ui.View):
    def __init__(self, title, lines, per=15):
        super().__init__(timeout=600)
        self.title, self.lines, self.per, self.page = title, lines, per, 0

    def render(self):
        pages = max(1, -(-len(self.lines) // self.per))
        chunk = self.lines[self.page * self.per:(self.page + 1) * self.per]
        e = embed(self.title, "\n".join(chunk) or "Nothing here yet")
        e.set_footer(text=f"VanityOS · made by xpss · page {self.page + 1}/{pages} · {len(self.lines)} total")
        return e

    @discord.ui.button(emoji="◀️", style=discord.ButtonStyle.secondary)
    async def prev(self, i, _):
        self.page = max(0, self.page - 1)
        await i.response.edit_message(embed=self.render(), view=self)

    @discord.ui.button(emoji="▶️", style=discord.ButtonStyle.secondary)
    async def next(self, i, _):
        self.page = min(max(0, -(-len(self.lines) // self.per) - 1), self.page + 1)
        await i.response.edit_message(embed=self.render(), view=self)


class VanityBot(discord.Client):
    def __init__(self, db, scanners, sniper=None):
        super().__init__(intents=discord.Intents.default())
        self.sniper = sniper
        self.db = db
        self.sc = scanners
        self.scanner = scanners["vanity"]
        self.tree = app_commands.CommandTree(self)
        self.nuke = defaultdict(deque)
        self.register()

    async def setup_hook(self):
        self.loop.create_task(self.sync_commands())

    async def sync_commands(self):
        await self.wait_until_ready()
        try:
            remote = {c.name for c in await self.tree.fetch_commands()}
            local = {c.name for c in self.tree.get_commands()}
            if remote != local:
                await self.tree.sync()
                log.info("Slash commands synced")
        except Exception as e:
            log.warning("Command sync skipped: %s", e)

    async def on_ready(self):
        log.info("Bot ready as %s", self.user)
        await self.change_presence(activity=discord.Activity(type=discord.ActivityType.watching, name="rare names · /panel"))

    async def on_audit_log_entry_create(self, entry: discord.AuditLogEntry):
        if entry.action not in NUKE_ACTIONS or not entry.user_id:
            return
        s = await get_settings(self.db)
        g = entry.guild
        white = {w.strip() for w in s.get("antinuke_whitelist", "").split(",") if w.strip()}
        if not s.get("antinuke_enabled") or entry.user_id in (g.owner_id, self.user.id) or str(entry.user_id) in white:
            return
        q = self.nuke[(g.id, entry.user_id)]
        now = time.monotonic()
        q.append(now)
        while q and now - q[0] > int(s.get("antinuke_window", 10)):
            q.popleft()
        if len(q) < int(s.get("antinuke_threshold", 3)):
            return
        q.clear()
        action = s.get("antinuke_action", "strip")
        try:
            m = g.get_member(entry.user_id) or await g.fetch_member(entry.user_id)
            if action == "ban":
                await g.ban(m, reason="VanityOS anti-nuke")
            elif action == "kick":
                await g.kick(m, reason="VanityOS anti-nuke")
            else:
                await m.edit(roles=[r for r in m.roles if r.is_default() or r.managed], reason="VanityOS anti-nuke")
            result = {"ban": "banned", "kick": "kicked", "strip": "stripped of roles"}[action]
        except Exception as e:
            result = f"could NOT be stopped ({e}) — move the bot's role above theirs"
        msg = f"🛡️ **Anti-nuke** · <@{entry.user_id}> {NUKE_ACTIONS[entry.action]} too fast in **{g.name}** and was {result}."
        await self.db.logs.insert_one({"code": str(entry.user_id), "status": "antinuke", "message": msg, "at": now_iso(), "kind": "antinuke"})
        await self.scanner.notify(s, msg)

    def register(self):
        admin = app_commands.default_permissions(manage_guild=True)
        kinds = [app_commands.Choice(name=n, value=v) for n, v in (("Vanity", "vanity"), ("Discord username", "username"), ("Roblox username", "roblox"))]

        async def run_check(i, code, kind):
            code = clean(code, kind)
            if not is_valid(code, kind):
                return await i.response.send_message(embed=embed("Invalid name", "Check the allowed characters for this type."), ephemeral=True)
            await i.response.defer(ephemeral=True)
            coll = coll_for(self.db, kind)
            doc = await coll.find_one({"code": code}, {"_id": 0})
            res = await (self.sc[kind].check_one(code) if doc else self.sc[kind].checker(code))
            doc = await coll.find_one({"code": code}, {"_id": 0})
            await i.followup.send(embed=name_embed(code, kind, res, doc), view=NameView(self, code, kind), ephemeral=True)

        @self.tree.command(name="check", description="Scan a vanity — status, rarity, ban check, drop chance")
        @admin
        async def check(i: discord.Interaction, code: str):
            await run_check(i, code, "vanity")

        @self.tree.command(name="ucheck", description="Scan a Discord username")
        @admin
        async def ucheck(i: discord.Interaction, name: str):
            await run_check(i, name, "username")

        @self.tree.command(name="rcheck", description="Scan a Roblox username")
        @admin
        async def rcheck(i: discord.Interaction, name: str):
            await run_check(i, name, "roblox")

        @self.tree.command(name="watch", description="Track a name (vanity, Discord or Roblox username)")
        @admin
        @app_commands.choices(kind=kinds)
        async def watch(i: discord.Interaction, name: str, kind: str = "vanity", standby: bool = False):
            res = await add_names(self.db, [name], "watch", standby, kind)
            if res["invalid"]:
                return await i.response.send_message(embed=embed("Invalid name"), ephemeral=True)
            code = clean(name, kind)
            await coll_for(self.db, kind).update_one({"code": code}, {"$set": {"auto_claim": standby}})
            await i.response.send_message(embed=embed("👁️ Watching", f"**{label(code, kind)}** · standby {'⚡ ON' if standby else 'off'}"), ephemeral=True)

        @self.tree.command(name="unwatch", description="Stop tracking a name")
        @admin
        @app_commands.choices(kind=kinds)
        async def unwatch(i: discord.Interaction, name: str, kind: str = "vanity"):
            r = await coll_for(self.db, kind).delete_one({"code": clean(name, kind)})
            await i.response.send_message(embed=embed("Removed" if r.deleted_count else "Not found", label(clean(name, kind), kind)), ephemeral=True)

        @self.tree.command(name="standby", description="Arm / disarm standby alerts for a name")
        @admin
        @app_commands.choices(kind=kinds)
        async def standby(i: discord.Interaction, name: str, on: bool = True, kind: str = "vanity"):
            code = clean(name, kind)
            await add_names(self.db, [code], "watch", on, kind)
            await coll_for(self.db, kind).update_one({"code": code}, {"$set": {"auto_claim": on}})
            await i.response.send_message(embed=embed("⚡ Standby " + ("armed" if on else "off"), label(code, kind)), ephemeral=True)

        @self.tree.command(name="watchlist", description="Browse tracked names")
        @admin
        @app_commands.choices(kind=kinds)
        async def watchlist(i: discord.Interaction, kind: str = "vanity"):
            rows = await coll_for(self.db, kind).find({}, {"_id": 0}).sort("rarity.score", -1).to_list(1000)
            lines = [f"`{n['code']}` · {STATUS_ICON.get(n['status'], n['status'])} · {n['rarity']['tier']}{' · ⚡' if n.get('auto_claim') else ''}" for n in rows]
            v = ListView(f"Watchlist · {kind}", lines)
            await i.response.send_message(embed=v.render(), view=v, ephemeral=True)

        @self.tree.command(name="free", description="Names that are free and claimable right now")
        @admin
        @app_commands.choices(kind=kinds)
        async def free(i: discord.Interaction, kind: str = "vanity"):
            rows = await coll_for(self.db, kind).find({"status": "available"}, {"_id": 0}).sort("rarity.score", -1).to_list(500)
            lines = [f"`{n['code']}` · {n['rarity']['tier']} {n['rarity']['score']}{' · ✅ claimable' if n.get('claimable') else ''}" for n in rows]
            v = ListView(f"🟢 Free right now · {kind}", lines)
            await i.response.send_message(embed=v.render(), view=v, ephemeral=True)

        @self.tree.command(name="banned", description="Vanities held because their old server was banned/deleted")
        @admin
        async def banned(i: discord.Interaction):
            rows = await self.db.names.find({"status": "banned"}, {"_id": 0}).sort("rarity.score", -1).to_list(500)
            lines = [f"`{n['code']}` · was **{n.get('last_guild') or '?'}**" for n in rows]
            v = ListView("⛔ Banned / held vanities", lines)
            await i.response.send_message(embed=v.render(), view=v, ephemeral=True)

        @self.tree.command(name="drops", description="Taken vanities most likely to drop soon")
        @admin
        async def drops(i: discord.Interaction):
            taken = await self.db.names.find({"status": "taken"}, {"_id": 0}).to_list(5000)
            hot = sorted([(n["code"], predict(n)) for n in taken], key=lambda x: -x[1]["score"])
            lines = [f"`{c}` · **{p['score']}%** `{bar(p['score'], 6)}` · {p['reasons'][0]}" for c, p in hot if p["score"] > 0]
            v = ListView("📉 Likely to drop", lines, per=10)
            await i.response.send_message(embed=v.render(), view=v, ephemeral=True)

        @self.tree.command(name="rarity", description="Rarity score of any name")
        async def rarity_cmd(i: discord.Interaction, name: str):
            code = name.strip().lower()
            r = rarity(code)
            e = embed(code, f"`{bar(r['score'])}`\n**{r['tier']}** · {r['score']}/100\n{', '.join(r['tags']) or 'no special traits'}", TIER_COLOR.get(r["tier"], COLOR))
            await i.response.send_message(embed=e, ephemeral=True)

        @self.tree.command(name="generate", description="Generate rare candidates and queue them")
        @admin
        @app_commands.choices(kind=kinds, style=[app_commands.Choice(name=n, value=n) for n in ("random", "pronounceable", "repeat", "words")])
        async def generate_cmd(i: discord.Interaction, kind: str = "vanity", length: app_commands.Range[int, 2, 8] = 4,
                               count: app_commands.Range[int, 1, 50] = 15, style: str = "random"):
            codes = generate(max(length, 3) if kind == "roblox" else length, count, "letters", style)
            res = await add_names(self.db, codes, "generated", False, kind)
            top = sorted(codes, key=lambda c: -rarity(c)["score"])[:20]
            await i.response.send_message(embed=embed(f"✨ Queued {len(res['added'])} {kind} names", " ".join(f"`{c}`" for c in top)), ephemeral=True)

        @self.tree.command(name="panel", description="Live control panel with buttons")
        @admin
        async def panel(i: discord.Interaction):
            v = PanelView(self)
            await i.response.send_message(embed=await v.render(), view=v)

        @self.tree.command(name="stats", description="Scanner numbers")
        @admin
        async def stats(i: discord.Interaction):
            v = PanelView(self)
            await i.response.send_message(embed=await v.render(), ephemeral=True)

        @self.tree.command(name="stop", description="Stop the scanner (optionally clear the queue)")
        @admin
        async def stop_cmd(i: discord.Interaction, clear_queue: bool = False):
            res = await stop_scanner(self.db, clear_queue)
            extra = f" Cleared **{res['cleared']}** queued names." if clear_queue else ""
            await i.response.send_message(embed=embed("⏹️ Stopped", f"Scanner stopped.{extra} Standby names were kept.\nUse /resume to start again.", 0xFF5A5F), ephemeral=True)

        @self.tree.command(name="resume", description="Start the scanner again")
        @admin
        async def resume_cmd(i: discord.Interaction):
            await start_scanner(self.db)
            await i.response.send_message(embed=embed("▶️ Scanner running"), ephemeral=True)

        @self.tree.command(name="unavailable", description="Mark a vanity Discord refused")
        @admin
        async def unavailable_cmd(i: discord.Interaction, code: str):
            r = await self.db.names.update_one({"code": clean(code)}, {"$set": {"status": "unavailable"}})
            await i.response.send_message(embed=embed("🚫 Marked unavailable" if r.matched_count else "Not tracked", clean(code)), ephemeral=True)

        @self.tree.command(name="summary", description="Post the daily summary now")
        @admin
        async def summary_cmd(i: discord.Interaction):
            await i.response.send_message(embed=embed("📰 Daily summary", await build_summary(self.db)))

        @self.tree.command(name="suggest", description="Suggest a name for the admins to watch")
        @app_commands.choices(kind=kinds)
        async def suggest(i: discord.Interaction, name: str, kind: str = "vanity", reason: str = ""):
            code = clean(name, kind)
            if not is_valid(code, kind):
                return await i.response.send_message(embed=embed("Invalid name"), ephemeral=True)
            await self.db.suggestions.insert_one({"id": str(uuid.uuid4()), "code": code, "kind": kind, "reason": reason[:200],
                                                  "by": str(i.user), "by_id": str(i.user.id), "status": "pending", "at": now_iso()})
            await i.response.send_message(embed=embed("💡 Suggestion sent", f"**{label(code, kind)}** — the admins will review it."), ephemeral=True)

        @self.tree.command(name="antinuke", description="Show anti-nuke status")
        @admin
        async def antinuke(i: discord.Interaction):
            s = await get_settings(self.db)
            e = embed("🛡️ Anti-nuke", f"Status: **{'ON' if s.get('antinuke_enabled') else 'OFF'}**\nTrigger: **{s.get('antinuke_threshold')}** actions in **{s.get('antinuke_window')}s**\nAction: **{s.get('antinuke_action')}**\nWatches: channel/role deletes, bans, kicks, webhooks, prunes.\nChange it in the dashboard → Settings.")
            await i.response.send_message(embed=e, ephemeral=True)

        @self.tree.command(name="unsure", description="Free names we can't verify — probably held/banned")
        @admin
        async def unsure_cmd(i: discord.Interaction):
            lines = []
            for k in ("vanity", "username", "roblox"):
                for n in await coll_for(self.db, k).find({"status": "unsure"}, {"_id": 0}).sort("rarity.score", -1).to_list(1000):
                    lines.append(f"{PLATFORM_ICON[k].split()[0]} `{n['code']}` · {PLATFORM_ICON[k].split()[1]} · {n['rarity']['tier']} {n['rarity']['score']}")
            v = ListView("❓ Unsure — free but can't be verified", lines)
            await i.response.send_message(embed=v.render(), view=v, ephemeral=True)

        @self.tree.command(name="snipe", description="Watch ONE name non-stop and ping you the instant it frees")
        @admin
        @app_commands.choices(kind=kinds, mode=[app_commands.Choice(name="Fast & safe (~2s)", value="safe"), app_commands.Choice(name="As fast as possible", value="fast")])
        async def snipe(i: discord.Interaction, name: str, kind: str = "vanity", mode: str = "safe"):
            code = clean(name, kind)
            if not is_valid(code, kind):
                return await i.response.send_message(embed=embed("Invalid name"), ephemeral=True)
            await self.sniper.configure(code, kind, mode, True)
            await i.response.send_message(embed=embed("🎯 Sniper locked", f"**{label(code, kind)}** · mode **{mode}**\nYou'll be pinged the second it frees. `/snipe_stop` to stop."), ephemeral=True)

        @self.tree.command(name="snipe_stop", description="Stop the sniper")
        @admin
        async def snipe_stop(i: discord.Interaction):
            st = await self.sniper.configure(active=False)
            await i.response.send_message(embed=embed("⏹️ Sniper stopped", f"{st.get('code') or '—'} · {st.get('checks', 0)} checks"), ephemeral=True)

        @self.tree.command(name="credits", description="Who made this bot")
        async def credits(i: discord.Interaction):
            await i.response.send_message(embed=embed("VanityOS", "Vanity, username & Roblox name scanner · anti-nuke\nDesigned & owned by **xpss** (Discord: xpss)"))
