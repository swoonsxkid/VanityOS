import { useState } from "react";
import { toast } from "sonner";
import { Search, Square, Play, Eraser } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window, RarityBadge, StatusPill, HealthBadge } from "../os/Window";
import { PageHeader } from "../os/PageHeader";

const Tile = ({ label, value, accent, testId }) => (
  <div className="rounded-xl border border-[var(--os-line)] bg-[var(--os-panel)] px-6 py-5 transition-colors hover:border-[#33373f]" data-testid={testId}>
    <p className="mono text-[11px] uppercase tracking-widest text-[var(--os-dim)]">{label}</p>
    <p className="mt-4 text-3xl font-bold sm:text-4xl" style={{ color: accent || "var(--os-text)" }}>{value ?? "—"}</p>
  </div>
);

const QuickCheck = ({ onAdded }) => {
  const [code, setCode] = useState("");
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  const check = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    try {
      const r = await api.post(`/names/${encodeURIComponent(code.trim().toLowerCase())}/check`);
      setRes(r.data);
    } catch (e2) {
      toast.error(errMsg(e2));
    } finally {
      setBusy(false);
    }
  };

  const watch = async (auto) => {
    await api.post("/names", { codes: [res.code], source: "watch", auto_claim: auto });
    toast.success(auto ? `Standby armed for ${res.code}` : `Watching ${res.code}`);
    onAdded();
  };

  return (
    <Window title="~/quick-check" testId="quick-check-window" delay={80}>
      <form onSubmit={check} className="flex gap-2 p-5">
        <div className="relative flex-1">
          <span className="mono absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[var(--os-dim)]">discord.gg/</span>
          <input className="os-input" style={{ paddingLeft: 92 }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="vanity" data-testid="quick-check-input" />
        </div>
        <button className="os-btn os-btn-primary" disabled={busy} data-testid="quick-check-button"><Search size={14} />{busy ? "Checking" : "Check"}</button>
      </form>
      {res && (
        <div className="mono flex flex-wrap items-center gap-4 border-t border-[var(--os-line)] px-5 py-4 text-sm fade-up" data-testid="quick-check-result">
          <span className="font-bold">{res.code}</span>
          <StatusPill status={res.status} testId="quick-check-status" />
          <RarityBadge rarity={res.rarity} testId="quick-check-rarity" />
          <HealthBadge health={res.health} testId="quick-check-health" />
          <span className="text-xs text-[var(--os-dim)]">{res.message}</span>
          <div className="ml-auto flex gap-2">
            <button className="os-btn" onClick={() => watch(false)} data-testid="quick-check-watch-button">Watch</button>
            <button className="os-btn" onClick={() => watch(true)} data-testid="quick-check-standby-button">Standby</button>
          </div>
          {res.health && (
            <ul className="w-full space-y-1 text-xs text-[var(--os-dim)]" data-testid="quick-check-health-reasons">
              {res.health.reasons.map((r) => <li key={r}>› {r}</li>)}
            </ul>
          )}
        </div>
      )}
    </Window>
  );
};

const Control = ({ stats, refresh }) => {
  const run = async (path, body, msg) => {
    try {
      const r = await api.post(path, body);
      toast(msg(r.data));
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const on = stats?.scanner_enabled;
  return (
    <Window title="~/scanner-control" testId="scanner-control-window" delay={40}
      right={<span className="mono text-[11px]" style={{ color: on ? "var(--os-accent)" : "var(--os-red)" }} data-testid="scanner-state">{on ? "● running" : "■ stopped"}</span>}>
      <div className="flex flex-wrap items-center gap-2 p-5">
        <button className="os-btn" disabled={!on} onClick={() => run("/scanner/stop", { clear_queue: false }, () => "Scanner stopped")} data-testid="scanner-stop-button"><Square size={13} />Stop</button>
        <button className="os-btn" onClick={() => run("/scanner/stop", { clear_queue: true }, (d) => `Stopped · cleared ${d.cleared} queued`)} data-testid="scanner-stop-clear-button"><Eraser size={13} />Stop & clear queue</button>
        <button className="os-btn os-btn-primary" disabled={on} onClick={() => run("/scanner/start", {}, () => "Scanner running")} data-testid="scanner-start-button"><Play size={13} />Resume</button>
        <span className="mono ml-auto text-xs text-[var(--os-dim)]" data-testid="queue-count">{stats?.queued ?? 0} in queue · standby names are never cleared</span>
      </div>
    </Window>
  );
};

const Section = ({ label, action, children }) => (
  <section className="space-y-4">
    <div className="flex items-center justify-between">
      <p className="mono text-[11px] uppercase tracking-[0.25em] text-[#5b606b]">{label}</p>
      {action}
    </div>
    {children}
  </section>
);

const Jump = ({ to, go, children }) => (
  <button className="mono text-xs text-[var(--os-dim)] transition-colors hover:text-[var(--os-accent)]" onClick={() => go(to)} data-testid={`jump-${to}`}>{children} →</button>
);

export const Overview = ({ stats, refresh, go }) => (
  <div className="space-y-10">
    <PageHeader eyebrow={`last scan · ${stats?.last_cycle ? new Date(stats.last_cycle).toLocaleTimeString() : "pending"}`} title="Overview" />
    <Section label="Vanity" action={<Jump to="vanity" go={go}>open vanity hub</Jump>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Tracked" value={stats?.total} testId="stat-total" />
        <Tile label="Free now" value={stats?.available} accent="var(--os-accent)" testId="stat-available" />
        <Tile label="Banned / held" value={stats?.banned} accent="var(--os-red)" testId="stat-banned" />
        <Tile label="Unsure" value={stats?.unsure} accent="var(--os-amber)" testId="stat-unsure" />
      </div>
    </Section>
    <Section label="Usernames" action={<Jump to="usernames" go={go}>open usernames</Jump>}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Discord tracked" value={stats?.username_total} testId="stat-u-total" />
        <Tile label="Discord free" value={stats?.username_available} accent="var(--os-cyan)" testId="stat-u-available" />
        <Tile label="Roblox tracked" value={stats?.roblox_total} testId="stat-r-total" />
        <Tile label="Roblox free" value={stats?.roblox_available} accent="var(--os-amber)" testId="stat-r-available" />
      </div>
    </Section>
    <Section label="Sniper" action={<Jump to="sniper" go={go}>open sniper</Jump>}>
      <button onClick={() => go("sniper")} className="flex w-full items-center gap-4 rounded-xl border border-[var(--os-line)] bg-[var(--os-panel)] px-6 py-5 text-left transition-colors hover:border-[#33373f]" data-testid="overview-sniper">
        <span className={`h-2.5 w-2.5 rounded-full ${stats?.sniper?.active ? "pulse bg-[var(--os-accent)]" : "bg-[#3a3e48]"}`} />
        <span className="mono font-bold">{stats?.sniper?.code || "no target"}</span>
        <span className="mono text-xs text-[var(--os-dim)]">{stats?.sniper?.active ? `scanning · ${stats.sniper.last_status || "…"}` : "idle"}</span>
      </button>
    </Section>
    <Section label="Control">
      <Control stats={stats} refresh={refresh} />
      <QuickCheck onAdded={refresh} />
    </Section>
  </div>
);
