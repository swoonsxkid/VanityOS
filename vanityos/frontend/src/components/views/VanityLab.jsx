import { useRef, useState } from "react";
import { toast } from "sonner";
import { Search, Sparkles, Square, Eye, Zap, Crosshair } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { RarityBadge, StatusPill, HealthBadge } from "../os/Window";

const Chips = ({ value, options, onChange, testId }) => (
  <div className="flex flex-wrap gap-1.5" data-testid={testId}>
    {options.map(([v, l]) => (
      <button key={v} onClick={() => onChange(v)} data-testid={`${testId}-${v}`}
        className={`mono rounded-full border px-3.5 py-1.5 text-xs transition-colors ${value === v ? "border-[var(--os-accent)] bg-[rgba(212,255,58,0.1)] text-[var(--os-accent)]" : "border-[var(--os-line)] text-[var(--os-dim)] hover:text-[var(--os-text)]"}`}>
        {l}
      </button>
    ))}
  </div>
);

const Label = ({ children }) => <p className="mono mb-2.5 text-[10px] uppercase tracking-[0.22em] text-[#5b606b]">{children}</p>;

const act = async (fn, msg) => {
  try {
    await fn();
    toast.success(msg);
  } catch (e) {
    toast.error(errMsg(e));
  }
};

const Card = ({ r, go }) => (
  <div className={`group relative rounded-xl border bg-[var(--os-panel)] p-5 transition-colors fade-up ${r.status === "available" ? "border-[#d4ff3a66]" : "border-[var(--os-line)]"}`} data-testid={`lab-card-${r.code}`}>
    <p className="mono break-all text-xl font-bold">{r.code}</p>
    <div className="mt-3 flex flex-wrap items-center gap-2.5">
      {r.status ? <StatusPill status={r.status} /> : <span className="mono text-[11px] text-[#5b606b]">waiting…</span>}
      <RarityBadge rarity={r.rarity} />
    </div>
    {r.health && r.status === "available" && <div className="mt-2.5"><HealthBadge health={r.health} /></div>}
    <div className="mt-4 flex gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100">
      <button className="os-btn os-btn-ghost !px-2 !py-1 !text-xs" title="track" onClick={() => act(() => api.post("/names", { codes: [r.code], source: "generated" }), `Tracking ${r.code}`)} data-testid={`lab-track-${r.code}`}><Eye size={12} /></button>
      <button className="os-btn os-btn-ghost !px-2 !py-1 !text-xs" title="standby" onClick={() => act(() => api.post("/names", { codes: [r.code], source: "watch", auto_claim: true }), `Standby on ${r.code}`)} data-testid={`lab-standby-${r.code}`}><Zap size={12} /></button>
      <button className="os-btn os-btn-ghost !px-2 !py-1 !text-xs" title="snipe" onClick={() => act(async () => { await api.post("/sniper", { code: r.code, kind: "vanity", active: true }); go?.("sniper"); }, `Sniper locked on ${r.code}`)} data-testid={`lab-snipe-${r.code}`}><Crosshair size={12} /></button>
    </div>
  </div>
);

export const VanityLab = ({ go }) => {
  const [f, setF] = useState({ length: 3, mode: "random", charset: "letters", count: 24 });
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [progress, setProgress] = useState(null);
  const [one, setOne] = useState("");
  const [oneRes, setOneRes] = useState(null);
  const stop = useRef(false);
  const set = (k) => (v) => setF({ ...f, [k]: v });

  const checkAll = async (list) => {
    stop.current = false;
    for (let i = 0; i < list.length; i++) {
      if (stop.current) break;
      setProgress({ done: i, total: list.length });
      try {
        const r = await api.post(`/names/${list[i].code}/check`);
        setItems((cur) => cur.map((x) => (x.code === list[i].code ? { ...x, ...r.data } : x)));
        if (r.data.status === "ratelimited") await new Promise((res) => setTimeout(res, (r.data.retry_after || 5) * 1000));
      } catch {
        /* skip one bad check */
      }
      await new Promise((res) => setTimeout(res, 700));
    }
    setProgress(null);
  };

  const generate = async () => {
    try {
      const r = await api.post("/generate", { ...f, add: false });
      setItems(r.data.items);
      checkAll(r.data.items);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const checkOne = async (e) => {
    e.preventDefault();
    if (!one.trim()) return;
    try {
      setOneRes((await api.post(`/names/${encodeURIComponent(one.trim().toLowerCase())}/check`)).data);
    } catch (e2) {
      toast.error(errMsg(e2));
    }
  };

  const shown = items.filter((x) => filter === "all" || (filter === "free" ? x.status === "available" : x.status === "taken"));
  const free = items.filter((x) => x.status === "available").length;

  return (
    <div className="space-y-12" data-testid="vanity-lab">
      <header className="fade-up">
        <p className="mono mb-3 text-[11px] uppercase tracking-[0.25em] text-[var(--os-accent)]">vanity lab</p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">Find it. Check it.</h1>
        <form onSubmit={checkOne} className="mt-8 flex max-w-2xl items-center gap-2 rounded-2xl border border-[var(--os-line)] bg-[var(--os-panel)] p-2 focus-within:border-[var(--os-accent)]" data-testid="lab-check-form">
          <span className="mono pl-3 text-sm text-[var(--os-dim)]">discord.gg/</span>
          <input className="mono min-w-0 flex-1 bg-transparent py-2.5 text-lg outline-none" value={one} onChange={(e) => setOne(e.target.value)} placeholder="anything" data-testid="lab-check-input" />
          <button className="os-btn os-btn-primary !rounded-xl !px-5 !py-2.5" data-testid="lab-check-button"><Search size={15} />Check</button>
        </form>
        {oneRes && (
          <div className="mono mt-4 flex flex-wrap items-center gap-3 text-sm fade-up" data-testid="lab-check-result">
            <b>{oneRes.code}</b><StatusPill status={oneRes.status} /><RarityBadge rarity={oneRes.rarity} /><HealthBadge health={oneRes.health} />
            <span className="text-xs text-[var(--os-dim)]">{oneRes.message}</span>
          </div>
        )}
      </header>

      <section className="grid gap-8 rounded-2xl border border-[var(--os-line)] bg-[var(--os-panel)] p-6 sm:p-8 lg:grid-cols-[1fr_1fr_auto]" data-testid="lab-generator">
        <div className="space-y-6">
          <div><Label>Length</Label><Chips value={f.length} onChange={set("length")} options={[2, 3, 4, 5, 6].map((n) => [n, `${n}`])} testId="lab-length" /></div>
          <div><Label>Characters</Label><Chips value={f.charset} onChange={set("charset")} options={[["letters", "a-z"], ["alnum", "a-z 0-9"], ["digits", "0-9"]]} testId="lab-chars" /></div>
        </div>
        <div className="space-y-6">
          <div><Label>Style</Label><Chips value={f.mode} onChange={set("mode")} options={[["random", "random"], ["pronounceable", "say-able"], ["repeat", "aaa"], ["words", "words"]]} testId="lab-style" /></div>
          <div><Label>How many</Label><Chips value={f.count} onChange={set("count")} options={[[12, "12"], [24, "24"], [48, "48"]]} testId="lab-count" /></div>
        </div>
        <div className="flex flex-col justify-end gap-3">
          {progress ? (
            <button className="os-btn !py-3" onClick={() => { stop.current = true; }} data-testid="lab-stop-button"><Square size={14} />Stop · {progress.done}/{progress.total}</button>
          ) : (
            <button className="os-btn os-btn-primary !rounded-xl !px-6 !py-3 text-base" onClick={generate} data-testid="lab-generate-button"><Sparkles size={16} />Generate & check</button>
          )}
        </div>
        {progress && <div className="h-1 overflow-hidden rounded-full bg-[#1a1d23] lg:col-span-3"><div className="h-full bg-[var(--os-accent)] transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>}
      </section>

      {!!items.length && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="mono text-sm text-[var(--os-dim)]" data-testid="lab-summary"><span className="text-[var(--os-accent)]">{free}</span> free of {items.length}</p>
            <Chips value={filter} onChange={setFilter} options={[["all", "all"], ["free", "free"], ["taken", "taken"]]} testId="lab-filter" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" data-testid="lab-results">
            {shown.map((r) => <Card key={r.code} r={r} go={go} />)}
          </div>
        </section>
      )}
    </div>
  );
};
