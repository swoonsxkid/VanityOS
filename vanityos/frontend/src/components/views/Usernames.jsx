import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, Sparkles, Timer } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window, RarityBadge, StatusPill, HealthBadge } from "../os/Window";
import { PageHeader } from "../os/PageHeader";
import { NameTable } from "./Watchlist";
import { Switch } from "../ui/switch";

const META = {
  username: { title: "Discord usernames", prefix: "@", hint: "e.g. xpss, void, n.ova", claim: "Discord → Settings → Account → Username", rules: "2-32 chars · a-z 0-9 _ ." },
  roblox: { title: "Roblox usernames", prefix: "", hint: "e.g. xpss, void_x", claim: "roblox.com → Settings → Account Info → Username (costs Robux)", rules: "3-20 chars · a-z 0-9 · one _ in the middle" },
};

const Cooldown = ({ limit }) => {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const left = limit?.until ? Math.max(0, Math.floor((new Date(limit.until) - Date.now()) / 1000)) : 0;
  return (
    <div className={`mono flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border px-5 py-3.5 text-xs ${left ? "border-[#ff5a5f44] text-[var(--os-red)]" : "border-[var(--os-line)] text-[var(--os-dim)]"}`} data-testid="cooldown-banner">
      <span className="flex items-center gap-2"><Timer size={13} />{left ? `Discord lockout — resuming in ${Math.floor(left / 60)}m ${String(left % 60).padStart(2, "0")}s` : "Scanner ready"}</span>
      <span>speed auto-adjusts · now {limit?.delay ? `${limit.delay}s` : "base"} between checks</span>
      <span>rarest & standby names go first</span>
    </div>
  );
};

const AddBox = ({ kind, onDone }) => {
  const m = META[kind];
  const [text, setText] = useState("");
  const [auto, setAuto] = useState(false);
  const [res, setRes] = useState(null);
  const add = async () => {
    try {
      const r = await api.post(`/names?kind=${kind}`, { codes: text.split(/[\s,]+/).filter(Boolean), source: "watch", auto_claim: auto });
      toast.success(`Added ${r.data.added.length} · ${r.data.skipped} already tracked${r.data.invalid.length ? ` · invalid: ${r.data.invalid.slice(0, 5).join(", ")}` : ""}`);
      setText("");
      setAuto(false);
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const check = async () => {
    try {
      const r = await api.post(`/names/${encodeURIComponent(text.trim().split(/[\s,]+/)[0].toLowerCase().replace(/^@/, ""))}/check?kind=${kind}`);
      setRes(r.data);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <Window title={`~/${kind}/add`} testId="username-add-window">
      <textarea className="os-input min-h-[110px] resize-y !rounded-none !border-0 !px-6 !py-5" value={text} onChange={(e) => setText(e.target.value)} placeholder={`one or many — ${m.hint}`} data-testid="username-input" />
      <div className="flex flex-wrap items-center gap-3 border-t border-[var(--os-line)] px-6 py-4">
        <button className="os-btn" onClick={check} disabled={!text.trim()} data-testid="username-check-button"><Search size={14} />Check first</button>
        <button className="os-btn os-btn-primary" onClick={add} disabled={!text.trim()} data-testid="username-add-button"><Plus size={14} />Track all</button>
        <label className="mono flex items-center gap-2 text-xs text-[var(--os-dim)]"><Switch checked={auto} onCheckedChange={setAuto} data-testid="username-standby-switch" /> standby</label>
        <span className="mono ml-auto text-[11px] text-[#5b606b]">{m.rules}</span>
      </div>
      {res && (
        <div className="mono flex flex-wrap items-center gap-3 border-t border-[var(--os-line)] px-6 py-4 text-sm fade-up" data-testid="username-check-result">
          <b>{m.prefix}{res.code}</b><StatusPill status={res.status} /><RarityBadge rarity={res.rarity} /><HealthBadge health={res.health} />
          <span className="text-xs text-[var(--os-dim)]">{res.message}</span>
        </div>
      )}
    </Window>
  );
};

const Gen = ({ kind, onDone }) => {
  const [f, setF] = useState({ length: 4, count: 40, charset: "letters", mode: "random" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const run = async () => {
    try {
      const len = kind === "roblox" ? Math.max(3, +f.length) : +f.length;
      const r = await api.post(`/generate?kind=${kind}`, { ...f, length: len, count: +f.count, add: true });
      toast.success(`Queued ${r.data.added.length} names`, { description: r.data.items.slice(0, 8).map((i) => i.code).join(" ") });
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const L = ({ t, children }) => <label className="block"><span className="mono mb-1.5 block text-[11px] uppercase tracking-widest text-[var(--os-dim)]">{t}</span>{children}</label>;
  return (
    <Window title={`~/${kind}/generate`} testId="username-gen-window" delay={60}>
      <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-4">
        <L t="Length"><input type="number" min={kind === "roblox" ? 3 : 2} max={8} className="os-input" value={f.length} onChange={set("length")} data-testid="ugen-length" /></L>
        <L t="Count"><input type="number" min={1} max={200} className="os-input" value={f.count} onChange={set("count")} data-testid="ugen-count" /></L>
        <L t="Chars"><select className="os-input os-select" value={f.charset} onChange={set("charset")} data-testid="ugen-charset"><option value="letters">a-z</option><option value="alnum">a-z 0-9</option><option value="digits">0-9</option></select></L>
        <L t="Style"><select className="os-input os-select" value={f.mode} onChange={set("mode")} data-testid="ugen-mode"><option value="random">random</option><option value="pronounceable">pronounceable</option><option value="repeat">repeated</option><option value="words">real words</option></select></L>
      </div>
      <div className="border-t border-[var(--os-line)] px-6 py-4">
        <button className="os-btn os-btn-primary" onClick={run} data-testid="ugen-run"><Sparkles size={14} />Generate & queue</button>
      </div>
    </Window>
  );
};

export const Usernames = ({ stats, refresh, kind = "username" }) => {
  const m = META[kind];
  const [key, setKey] = useState(0);
  const done = () => {
    setKey((k) => k + 1);
    refresh();
  };
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="usernames" title={m.title}>
        <span className="mono text-[var(--os-text)]">{stats?.[`${kind}_total`] ?? 0}</span> tracked · <span className="mono text-[var(--os-accent)]">{stats?.[`${kind}_available`] ?? 0}</span> free · <span className="mono">{stats?.[`${kind}_queued`] ?? 0}</span> queued.
        {" "}You claim free names yourself in {m.claim}.
      </PageHeader>
      <Cooldown limit={stats?.limits?.[kind]} />
      <div className="grid gap-8 xl:grid-cols-2">
        <AddBox kind={kind} onDone={done} />
        <Gen kind={kind} onDone={done} />
      </div>
      <NameTable key={`${kind}-${key}`} kind={kind} title={`~/${kind}`} testId="usernames-table" />
    </div>
  );
};
