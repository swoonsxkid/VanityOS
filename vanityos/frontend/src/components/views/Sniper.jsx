import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Crosshair, Play, Square } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { StatusPill } from "../os/Window";
import { PageHeader } from "../os/PageHeader";

const PREFIX = { vanity: "discord.gg/", username: "@", roblox: "roblox · " };

const since = (iso) => {
  if (!iso) return "—";
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 1000));
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
};

export const SniperHub = ({ refresh }) => {
  const [st, setSt] = useState({});
  const [code, setCode] = useState("");
  const [kind, setKind] = useState("vanity");
  useEffect(() => {
    const load = () => api.get("/sniper").then((r) => setSt(r.data));
    load();
    const id = setInterval(load, 1500);
    return () => clearInterval(id);
  }, []);
  const send = async (body, msg) => {
    try {
      setSt((await api.post("/sniper", body)).data);
      if (msg) toast(msg);
      refresh?.();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const mode = st.mode || "safe";
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="sniper" title="One-name sniper">Locks onto a single name and checks it non-stop. The second it frees you get the full-screen alert + a Discord ping. Vanities whose old server got banned are flagged as held.</PageHeader>

      <form onSubmit={(e) => { e.preventDefault(); send({ code, kind, mode, active: true }, `Sniper locked on ${code}`); }} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--os-line)] bg-[var(--os-panel)] p-3" data-testid="sniper-form">
        <select className="os-input os-select !w-auto" value={kind} onChange={(e) => setKind(e.target.value)} data-testid="sniper-kind-select">
          <option value="vanity">Vanity</option><option value="username">Discord user</option><option value="roblox">Roblox</option>
        </select>
        <input className="os-input min-w-0 flex-1 !text-base" value={code} onChange={(e) => setCode(e.target.value)} placeholder="target name" data-testid="sniper-code-input" />
        <button className="os-btn os-btn-primary !px-5 !py-2.5" disabled={!code.trim()} data-testid="sniper-lock-button"><Crosshair size={15} />Lock on</button>
      </form>

      <div className="flex flex-wrap items-center gap-3" data-testid="sniper-mode">
        <span className="mono text-[10px] uppercase tracking-[0.22em] text-[#5b606b]">speed</span>
        {[["safe", "Fast & safe · ~2s"], ["fast", "As fast as possible"]].map(([m, l]) => (
          <button key={m} onClick={() => send({ mode: m, kind: st.kind || kind })} data-testid={`sniper-mode-${m}`}
            className={`mono rounded-full border px-4 py-1.5 text-xs transition-colors ${mode === m ? "border-[var(--os-accent)] bg-[rgba(212,255,58,0.1)] text-[var(--os-accent)]" : "border-[var(--os-line)] text-[var(--os-dim)] hover:text-[var(--os-text)]"}`}>{l}</button>
        ))}
      </div>

      <section className={`rounded-2xl border p-8 sm:p-12 ${st.active ? "border-[#d4ff3a55]" : "border-[var(--os-line)]"} bg-[var(--os-panel)]`} data-testid="sniper-panel">
        {st.code ? (
          <>
            <p className="mono flex items-center gap-2 text-xs uppercase tracking-[0.25em]" style={{ color: st.active ? "var(--os-accent)" : "var(--os-dim)" }}>
              {st.active ? <><span className="pulse h-2 w-2 rounded-full bg-[var(--os-accent)]" />locked · scanning</> : st.result ? `result · ${st.result === "free" ? "FREE — go claim" : "freed but held (banned server)"}` : "idle"}
            </p>
            <p className="mono mt-6 break-all text-4xl font-bold sm:text-5xl lg:text-6xl" data-testid="sniper-target"><span className="text-xl text-[var(--os-dim)] sm:text-2xl">{PREFIX[st.kind || "vanity"]}</span>{st.code}</p>
            <div className="mono mt-8 grid grid-cols-2 gap-6 text-sm sm:grid-cols-4">
              <div><p className="text-[10px] uppercase tracking-widest text-[#5b606b]">status</p><div className="mt-2">{st.last_status ? <StatusPill status={st.last_status} testId="sniper-status" /> : "—"}</div></div>
              <div><p className="text-[10px] uppercase tracking-widest text-[#5b606b]">checks</p><p className="mt-2 text-lg" data-testid="sniper-checks">{st.checks || 0}</p></div>
              <div><p className="text-[10px] uppercase tracking-widest text-[#5b606b]">running for</p><p className="mt-2">{since(st.started_at)}</p></div>
              <div><p className="text-[10px] uppercase tracking-widest text-[#5b606b]">held by</p><p className="mt-2 truncate">{st.last_guild || "—"}</p></div>
            </div>
            <div className="mt-10 flex gap-2">
              {st.active ? (
                <button className="os-btn" onClick={() => send({ active: false, kind: st.kind }, "Sniper stopped")} data-testid="sniper-stop-button"><Square size={14} />Stop</button>
              ) : (
                <button className="os-btn os-btn-primary" onClick={() => send({ active: true, kind: st.kind }, "Sniper resumed")} data-testid="sniper-start-button"><Play size={14} />Resume</button>
              )}
            </div>
          </>
        ) : (
          <p className="text-center text-sm text-[var(--os-dim)]">No target yet — lock onto a name above, or hit the crosshair on any card in Vanity Lab.</p>
        )}
      </section>
    </div>
  );
};
