# VanityOS — rare Discord vanity scanner

Made by **xpss** (Discord: xpss)

## What it does
- **Vanity Lab**: one clean screen to generate rare vanities and check them all live
- **Vanity hub**: Watchlist · Radar (rare-free feed + drop predictions) · Unsure · Banned · Bulk check
- **Banned detection**: when a vanity frees up, its old server is looked up. If that server is gone (banned/deleted), Discord is holding the name, so it goes to Banned. If the server still exists, the name is marked CLAIMABLE
- **Unsure**: free names that can't be verified (no record of the old owner). Rare ones are usually held
- **Sniper**: lock onto ONE name (vanity, Discord or Roblox username) and check it non-stop, safe (~2s) or as fast as possible
- **Usernames hub**: Discord + Roblox username hunter, speed adjusts itself, live lockout countdown, rarest first
- **Tools**: stats charts, member suggestions, showcase page, activity log
- Anti-nuke, backup/restore, daily summary, webhook alerts, CSV export
- Slash commands: /check /ucheck /rcheck /watch /unwatch /standby /watchlist /free /unsure /banned /drops /snipe /snipe_stop /panel /stats /generate /rarity /stop /resume /summary /suggest /antinuke /credits

Discord does not let bots set vanities, so you claim them yourself in Server Settings → Vanity URL (needs Boost Level 3).

## Run it (one server serves both the website and the bot)
```
cd backend
pip install -r requirements-selfhost.txt
cp .env.example .env     # fill in MONGO_URL, JWT_SECRET, DISCORD_BOT_TOKEN
uvicorn server:app --host 0.0.0.0 --port 8001
```
Open http://localhost:8001. On first visit you create the admin password.

`backend/static` is the ready-built website. To rebuild it from `frontend/`: `yarn install && REACT_APP_BACKEND_URL= yarn build`, then copy `frontend/build` to `backend/static`.

## Free hosting
The website's "Host & download" page has step-by-step guides for:
- Render + MongoDB Atlas, kept awake with UptimeRobot
- Android phone with Termux
