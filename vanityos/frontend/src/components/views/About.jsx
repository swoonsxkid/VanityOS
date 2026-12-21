import { Radar } from "lucide-react";
import { Window } from "../os/Window";

const CMDS = [
  ["/check <code>", "Is a vanity free + its rarity"],

  ["/standby <code> [on]", "Arm / disarm auto-claim"],
  ["/unwatch <code>", "Remove from watchlist"],
  ["/watchlist", "Top 25 tracked names"],
  ["/stats", "Scanner numbers"],
  ["/free", "Names free right now"],
  ["/rarity <code>", "Rarity score of any name"],
  ["/generate [length] [count] [style]", "Generate & queue rare candidates"],
  ["/stop [clear_queue]", "Stop scanning, optionally wipe the queue"],
  ["/resume", "Start scanning again"],
  ["/drops", "Taken names most likely to drop"],
  ["/unavailable <code>", "Mark a name Discord refused"],
  ["/summary", "Post the daily summary now"],
  ["/ucheck <name>", "Scan a Discord username"],
  ["/rcheck <name>", "Scan a Roblox username"],
  ["/watch <name> [kind] [standby]", "Track any vanity / username"],
  ["/banned", "Vanities held because their server was banned"],
  ["/panel", "Live control panel with buttons"],
  ["/suggest <name>", "Anyone can suggest a name to watch"],
  ["/antinuke", "Anti-nuke status"],
  ["/credits", "Who made this"],
];

export const About = () => (
  <div className="space-y-6">
    <Window title="about-this-os" testId="about-window">
      <div className="flex flex-col gap-8 p-8 sm:flex-row sm:items-center">
        <div className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl border border-[var(--os-line)] bg-[#0b0c0f]">
          <Radar size={40} className="text-[var(--os-accent)]" />
        </div>
        <div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">VanityOS</h1>
          <p className="mono mt-2 text-sm text-[var(--os-dim)]">version 2.0 · rare vanity scanner & auto-claimer</p>
          <p className="mt-5 text-lg" data-testid="credits-text">Designed & owned by <b className="text-[var(--os-accent)]">xpss</b></p>
          <p className="mono mt-1 text-xs text-[var(--os-dim)]" data-testid="credits-discord">discord · xpss</p>
        </div>
      </div>
    </Window>
    <Window title="~/commands" testId="commands-window" delay={80}>
      <div className="divide-y divide-[var(--os-line)]">
        {CMDS.map(([c, d]) => (
          <div key={c} className="flex flex-wrap gap-4 px-5 py-3 text-sm">
            <span className="mono w-64 text-[var(--os-accent)]">{c}</span>
            <span className="text-[var(--os-dim)]">{d}</span>
          </div>
        ))}
      </div>
    </Window>
    <Window title="~/notes" testId="notes-window" delay={160}>
      <ul className="list-disc space-y-2 p-5 pl-10 text-sm text-[var(--os-dim)]">
        <li>Standby names are checked first every cycle and ping you the second they free up.</li>
        <li>Discord blocks bots from setting vanity URLs, so the bot's claim attempt will be refused — when pinged, claim it in Server Settings → Vanity URL (needs Boost Level 3).</li>
        <li>Ban check is a best-effort estimate: Discord's API returns the same "not found" for free, reserved and held names. BLOCKED = reserved/filtered word, CAUTION = recently used by a server that vanished (often banned/deleted — Discord may hold it).</li>
        <li>Keep the delay per check reasonable; hammering Discord gets you rate limited.</li>
      </ul>
    </Window>
  </div>
);
