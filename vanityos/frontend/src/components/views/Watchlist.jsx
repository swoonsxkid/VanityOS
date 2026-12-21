import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, RefreshCw, Trash2, Zap, FileDown, Ban, Tag, Search, Undo2 } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window, RarityBadge, StatusPill, HealthBadge, DropBadge } from "../os/Window";
import { Switch } from "../ui/switch";
import { PageHeader } from "../os/PageHeader";

const Tags = ({ n, act }) => {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  const save = (e) => {
    e.preventDefault();
    act(() => api.patch(`/names/${n.code}?kind=${n.kind}`, { tags: [...(n.tags || []), ...val.split(",")] }));
    setVal("");
    setEdit(false);
  };
  return (
    <span className="flex flex-wrap items-center gap-1">
      {(n.tags || []).map((t) => (
        <button key={t} title="remove tag" onClick={() => act(() => api.patch(`/names/${n.code}?kind=${n.kind}`, { tags: n.tags.filter((x) => x !== t) }))} className="mono rounded bg-[#1c2029] px-1.5 text-[10px] text-[var(--os-cyan)] hover:line-through" data-testid={`tag-${n.code}-${t}`}>#{t}</button>
      ))}
      {edit ? (
        <form onSubmit={save}><input autoFocus className="os-input !w-20 !px-1.5 !py-0 !text-[11px]" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => setEdit(false)} placeholder="og, sell" data-testid={`tag-input-${n.code}`} /></form>
      ) : (
        <button onClick={() => setEdit(true)} className="text-[var(--os-dim)] transition-opacity md:opacity-0 md:group-hover:opacity-100" data-testid={`tag-add-${n.code}`}><Tag size={11} /></button>
      )}
    </span>
  );
};

const useAct = (reload) => {
  const [busy, setBusy] = useState(false);
  const act = async (fn, okMsg) => {
    setBusy(true);
    try {
      const r = await fn();
      if (okMsg) toast(okMsg(r.data));
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return [busy, act];
};

const Actions = ({ n, busy, act }) => (
  <div className="flex justify-end gap-0.5">
    <button className="os-btn os-btn-ghost !px-2" title="check now" disabled={busy} onClick={() => act(() => api.post(`/names/${n.code}/check?kind=${n.kind}`), (d) => `${n.code}: ${d.status}`)} data-testid={`name-check-${n.code}`}><RefreshCw size={13} /></button>
    {n.status === "available" && n.kind === "vanity" && (
      <button className="os-btn os-btn-ghost !px-2 text-[var(--os-accent)]" title="try claim" disabled={busy} onClick={() => act(() => api.post(`/names/${n.code}/claim`), (d) => d.message)} data-testid={`name-claim-${n.code}`}><Zap size={13} /></button>
    )}
    {n.status === "available" && (
      <button className="os-btn os-btn-ghost !px-2" title="mark unavailable (Discord refused it)" disabled={busy} onClick={() => act(() => api.patch(`/names/${n.code}?kind=${n.kind}`, { status: "unavailable" }), () => `${n.code} marked unavailable`)} data-testid={`name-unavailable-${n.code}`}><Ban size={13} /></button>
    )}
    {(n.status === "unavailable" || n.status === "banned") && (
      <button className="os-btn os-btn-ghost !px-2" title="re-queue" disabled={busy} onClick={() => act(() => api.patch(`/names/${n.code}?kind=${n.kind}`, { status: "unknown" }), () => `${n.code} re-queued`)} data-testid={`name-requeue-${n.code}`}><Undo2 size={13} /></button>
    )}
    <button className="os-btn os-btn-ghost !px-2" title="delete" disabled={busy} onClick={() => act(() => api.delete(`/names/${n.code}?kind=${n.kind}`))} data-testid={`name-delete-${n.code}`}><Trash2 size={13} /></button>
  </div>
);

const StandbySwitch = ({ n, act }) => (
  <Switch checked={!!n.auto_claim} onCheckedChange={(v) => act(() => api.patch(`/names/${n.code}?kind=${n.kind}`, { auto_claim: v }), () => (v ? `Standby armed: ${n.code}` : `Standby off: ${n.code}`))} data-testid={`name-standby-${n.code}`} />
);

const Row = ({ n, reload }) => {
  const [busy, act] = useAct(reload);
  return (
    <tr className="group" data-testid={`name-row-${n.code}`}>
      <td><div className="mono font-bold">{n.kind === "username" ? "@" : ""}{n.code}</div><Tags n={n} act={act} /></td>
      <td><StatusPill status={n.status} testId={`name-status-${n.code}`} /></td>
      <td><RarityBadge rarity={n.rarity} /></td>
      <td><HealthBadge health={n.health} testId={`name-health-${n.code}`} /></td>
      {n.kind === "vanity" && <td><DropBadge prediction={n.prediction} testId={`name-drop-${n.code}`} /></td>}
      <td className="mono text-xs text-[var(--os-dim)]" title={n.last_freed ? `last freed ${new Date(n.last_freed).toLocaleString()}` : ""}>{n.freed_count || 0}×</td>
      <td className="mono text-xs text-[var(--os-dim)]">{n.last_checked ? new Date(n.last_checked).toLocaleTimeString() : "—"}</td>
      <td><StandbySwitch n={n} act={act} /></td>
      <td className="text-right"><Actions n={n} busy={busy} act={act} /></td>
    </tr>
  );
};

const Card = ({ n, reload }) => {
  const [busy, act] = useAct(reload);
  return (
    <div className="group space-y-2 border-b border-[#1a1d23] px-4 py-3" data-testid={`name-card-${n.code}`}>
      <div className="flex items-center gap-3">
        <span className="mono font-bold">{n.code}</span>
        <StatusPill status={n.status} />
        <span className="ml-auto"><StandbySwitch n={n} act={act} /></span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <RarityBadge rarity={n.rarity} />
        <HealthBadge health={n.health} />
        {n.prediction && <span className="mono text-[11px] text-[var(--os-dim)]">drop <DropBadge prediction={n.prediction} /></span>}
        <Tags n={n} act={act} />
      </div>
      <Actions n={n} busy={busy} act={act} />
    </div>
  );
};

export const NameTable = ({ source, title, testId, kind = "vanity", status: initialStatus = "", lockStatus = false }) => {
  const [names, setNames] = useState([]);
  const [status, setStatus] = useState(initialStatus);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [allTags, setAllTags] = useState([]);
  const params = useCallback(() => {
    const p = new URLSearchParams({ kind });
    if (source) p.set("source", source);
    if (status) p.set("status", status);
    if (q) p.set("q", q);
    if (tag) p.set("tag", tag);
    return p;
  }, [source, status, q, tag, kind]);
  const load = useCallback(() => {
    api.get(`/names?${params()}`).then((r) => setNames(r.data.map((n) => ({ ...n, kind }))));
    api.get(`/tags?kind=${kind}`).then((r) => setAllTags(r.data));
  }, [params]);

  useEffect(() => {
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load]);

  const exportCsv = async () => {
    const r = await api.get(`/export?${params()}`, { responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(r.data);
    a.download = `vanityos-${kind}-${source || "all"}${status ? `-${status}` : ""}.csv`;
    a.click();
  };

  const tools = (
    <>
      <button className="os-btn os-btn-ghost !py-0.5 !text-xs" onClick={exportCsv} data-testid={`${testId}-export-button`}><FileDown size={12} />csv</button>
      {!!allTags.length && (
        <select className="os-input os-select !w-auto !py-1 !text-xs" value={tag} onChange={(e) => setTag(e.target.value)} data-testid={`${testId}-tag-filter`}>
          <option value="">#any</option>
          {allTags.map((t) => <option key={t} value={t}>#{t}</option>)}
        </select>
      )}
      {!lockStatus && (
        <select className="os-input os-select !w-auto !py-1 !text-xs" value={status} onChange={(e) => setStatus(e.target.value)} data-testid={`${testId}-status-filter`}>
          <option value="">all</option><option value="available">free</option><option value="taken">taken</option><option value="unknown">queued</option><option value="banned">banned</option><option value="unavailable">unavailable</option><option value="claimed">claimed / owned</option>
        </select>
      )}
    </>
  );

  return (
    <Window title={`${title} · ${names.length}`} right={tools} testId={testId} delay={120}>
      <div className="relative border-b border-[var(--os-line)]">
        <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--os-dim)]" />
        <input className="os-input !rounded-none !border-0 !bg-transparent !pl-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder="search names..." data-testid={`${testId}-search`} />
      </div>
      <div className="max-h-[64vh] overflow-auto">
        <table className="os-table hidden w-full md:table">
          <thead><tr><th>{kind === "vanity" ? "Vanity" : "Username"}</th><th>Status</th><th>Rarity</th><th title="Is it really free, or reserved/banned/held?">Ban check</th>{kind === "vanity" && <th title="Chance a taken name drops soon">Drop</th>}<th>Freed</th><th>Checked</th><th>Standby</th><th /></tr></thead>
          <tbody>{names.map((n) => <Row key={n.code} n={n} reload={load} />)}</tbody>
        </table>
        <div className="md:hidden">{names.map((n) => <Card key={n.code} n={n} reload={load} />)}</div>
        {!names.length && <p className="py-10 text-center text-sm text-[var(--os-dim)]" data-testid={`${testId}-empty`}>Nothing here yet</p>}
      </div>
    </Window>
  );
};

export const Watchlist = ({ refresh }) => {
  const [code, setCode] = useState("");
  const [auto, setAuto] = useState(false);
  const [key, setKey] = useState(0);

  const add = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post("/names", { codes: code.split(/[\s,]+/), source: "watch", auto_claim: auto });
      if (r.data.invalid.length) toast.error(`Invalid: ${r.data.invalid.join(", ")}`);
      if (r.data.added.length) toast.success(`Added ${r.data.added.join(", ")}`);
      setCode("");
      setAuto(false);
      setKey((k) => k + 1);
      refresh();
    } catch (e2) {
      toast.error(errMsg(e2));
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="vanity" title="Watchlist">Vanities you want. <b className="text-[var(--os-amber)]">Standby</b> = priority checks + a full-screen alert the moment one frees up. Names whose old server was banned are moved to Banned automatically.</PageHeader>
      <form onSubmit={add} className="flex flex-wrap items-center gap-3" data-testid="watch-add-form">
        <input className="os-input max-w-md flex-1" value={code} onChange={(e) => setCode(e.target.value)} placeholder="vanity (comma separate for many)" data-testid="watch-add-input" />
        <label className="mono flex items-center gap-2 text-xs text-[var(--os-dim)]">
          <Switch checked={auto} onCheckedChange={setAuto} data-testid="watch-add-standby-switch" /> standby
        </label>
        <button className="os-btn os-btn-primary" data-testid="watch-add-button"><Plus size={14} />Add</button>
      </form>
      <NameTable key={key} source="watch" title="~/watchlist" testId="watchlist-table" />
    </div>
  );
};
