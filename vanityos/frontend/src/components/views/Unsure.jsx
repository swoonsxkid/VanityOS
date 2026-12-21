import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Link2, MessageCircle, Gamepad2, Check, ShieldBan, Trash2, Wand2 } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { RarityBadge } from "../os/Window";
import { PageHeader } from "../os/PageHeader";

const PLATFORM = {
  vanity: ["Vanity", Link2, "#d4ff3a", "discord.gg/"],
  username: ["Discord", MessageCircle, "#5ee6ff", "@"],
  roblox: ["Roblox", Gamepad2, "#ffb547", ""],
};

export const Unsure = ({ refresh }) => {
  const [items, setItems] = useState([]);
  const [plat, setPlat] = useState("all");
  const load = useCallback(() => api.get("/unsure").then((r) => setItems(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn, msg) => {
    try {
      const r = await fn();
      toast(typeof msg === "function" ? msg(r.data) : msg);
      load();
      refresh?.();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const set = (n, status, msg) => run(() => api.patch(`/names/${n.code}?kind=${n.kind}`, { status }), msg);
  const shown = items.filter((n) => plat === "all" || n.kind === plat);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="vanity" title="Unsure"
        right={<button className="os-btn" onClick={() => run(() => api.post("/sort-unsure"), (d) => `Sorted: ${Object.entries(d).map(([k, v]) => `${v} ${k}`).join(" · ")}`)} data-testid="unsure-sort-button"><Wand2 size={14} />Re-sort free names</button>}>
        Names that show free, but we can't confirm they're actually claimable. Old free names with no record of their previous owner land here. Rare ones are almost always held or banned by Discord. If you try one and it works, mark it claimable.
      </PageHeader>
      <div className="flex flex-wrap gap-1.5" data-testid="unsure-platform-filter">
        {["all", "vanity", "username", "roblox"].map((p) => (
          <button key={p} onClick={() => setPlat(p)} data-testid={`unsure-filter-${p}`}
            className={`mono rounded-full border px-3.5 py-1.5 text-xs ${plat === p ? "border-[var(--os-accent)] text-[var(--os-accent)]" : "border-[var(--os-line)] text-[var(--os-dim)]"}`}>
            {p === "all" ? `all · ${items.length}` : `${PLATFORM[p][0]} · ${items.filter((n) => n.kind === p).length}`}
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-[var(--os-line)] bg-[var(--os-panel)]" data-testid="unsure-list">
        <div className="max-h-[66vh] divide-y divide-[#1a1d23] overflow-auto">
          {shown.map((n) => {
            const [pl, Icon, c, pre] = PLATFORM[n.kind];
            return (
              <div key={`${n.kind}-${n.code}`} className="flex flex-wrap items-center gap-4 px-6 py-3.5" data-testid={`unsure-row-${n.code}`}>
                <span className="mono flex w-24 items-center gap-2 text-xs" style={{ color: c }}><Icon size={14} />{pl}</span>
                <span className="mono min-w-[120px] flex-1 font-bold"><span className="font-normal text-[#5b606b]">{pre}</span>{n.code}</span>
                <RarityBadge rarity={n.rarity} />
                <span className="hidden text-xs text-[var(--os-dim)] lg:inline">{n.last_guild ? `was ${n.last_guild}` : "owner unknown"}</span>
                <div className="flex gap-1">
                  <button className="os-btn os-btn-ghost !px-2.5" title="it's claimable — scan normally" onClick={() => set(n, "unknown", `${n.code} back in the scanner`)} data-testid={`unsure-claimable-${n.code}`}><Check size={13} /></button>
                  <button className="os-btn os-btn-ghost !px-2.5" title="it's banned / held" onClick={() => set(n, "banned", `${n.code} moved to Banned`)} data-testid={`unsure-banned-${n.code}`}><ShieldBan size={13} /></button>
                  <button className="os-btn os-btn-ghost !px-2.5" title="delete" onClick={() => run(() => api.delete(`/names/${n.code}?kind=${n.kind}`), `Deleted ${n.code}`)} data-testid={`unsure-delete-${n.code}`}><Trash2 size={13} /></button>
                </div>
              </div>
            );
          })}
          {!shown.length && <p className="px-6 py-14 text-center text-sm text-[var(--os-dim)]">Nothing unsure right now.</p>}
        </div>
      </div>
    </div>
  );
};
