import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "../os/PageHeader";
import { Flame, TrendingDown } from "lucide-react";
import { api } from "../../lib/api";
import { Window, RarityBadge, DropBadge } from "../os/Window";

const ago = (iso) => {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

const RareFeed = () => {
  const [min, setMin] = useState(60);
  const [items, setItems] = useState([]);
  const load = useCallback(() => api.get(`/feed?min_score=${min}&limit=60`).then((r) => setItems(r.data)), [min]);
  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);
  const picker = (
    <select className="os-input os-select !w-auto !py-1 !text-xs" value={min} onChange={(e) => setMin(+e.target.value)} data-testid="feed-min-select">
      <option value={80}>Legendary</option><option value={60}>Epic+</option><option value={40}>Rare+</option><option value={0}>everything</option>
    </select>
  );
  return (
    <Window title="~/feed/rare-frees" right={picker} testId="rare-feed-window">
      <div className="max-h-[60vh] divide-y divide-[#1a1d23] overflow-auto" data-testid="rare-feed-list">
        {items.map((f, i) => (
          <div key={`${f.code}-${i}`} className="flex items-center gap-4 px-5 py-3 fade-up" data-testid="feed-item">
            <Flame size={14} className={f.standby ? "text-[var(--os-amber)]" : "text-[var(--os-accent)]"} />
            <span className="mono font-bold">{f.kind === "username" ? "@" : ""}{f.code}</span>
            {f.kind === "username" && <span className="mono rounded bg-[#1c2029] px-1.5 text-[10px] text-[var(--os-cyan)]">user</span>}
            {f.first && <span className="mono text-[10px] text-[var(--os-dim)]">found</span>}
            {f.claimable && <span className="mono rounded border border-[#d4ff3a55] px-1.5 text-[10px] text-[var(--os-accent)]">claimable</span>}
            {f.tier && <RarityBadge rarity={{ tier: f.tier, score: f.score }} />}
            {f.was && <span className="hidden text-xs text-[var(--os-dim)] sm:inline">was {f.was}</span>}
            <span className="mono ml-auto text-xs text-[var(--os-dim)]">{ago(f.at)}</span>
          </div>
        ))}
        {!items.length && <p className="px-5 py-10 text-center text-sm text-[var(--os-dim)]">No rare frees yet — they'll stream in here live.</p>}
      </div>
    </Window>
  );
};

const Drops = () => {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const load = () => api.get("/names?sort=drop").then((r) => setItems(r.data.slice(0, 40)));
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <Window title="~/predict/likely-to-drop" testId="drops-window" delay={80}>
      <div className="max-h-[60vh] divide-y divide-[#1a1d23] overflow-auto" data-testid="drops-list">
        {items.map((n) => (
          <div key={n.code} className="flex items-start gap-4 px-5 py-3" data-testid={`drop-item-${n.code}`}>
            <TrendingDown size={14} className="mt-1 text-[var(--os-dim)]" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="mono font-bold">{n.code}</span>
                <RarityBadge rarity={n.rarity} />
                <span className="truncate text-xs text-[var(--os-dim)]">{n.last_guild}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--os-dim)]">{n.prediction.reasons.join(" · ")}</p>
            </div>
            <DropBadge prediction={n.prediction} />
          </div>
        ))}
        {!items.length && <p className="px-5 py-10 text-center text-sm text-[var(--os-dim)]">Add names that are taken — predictions appear after they're checked.</p>}
      </div>
    </Window>
  );
};

export const Radar = () => (
  <div className="space-y-8">
    <PageHeader eyebrow="vanity" title="Radar">Live feed of rare frees, and taken names that look ready to drop (low boosts, tiny or dead servers).</PageHeader>
    <div className="grid gap-6 xl:grid-cols-2">
      <RareFeed />
      <Drops />
    </div>
  </div>
);
