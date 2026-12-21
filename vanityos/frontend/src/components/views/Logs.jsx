import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "../os/PageHeader";
import { Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { Window, StatusPill } from "../os/Window";

const EXTRA = { claim_failed: "#ff5a5f", standby: "#ffb547", stopped: "#ff5a5f", started: "#d4ff3a", banned: "#ff5a5f", antinuke: "#ff5a5f", unavailable: "#ff8a8d" };

export const Logs = () => {
  const [logs, setLogs] = useState([]);
  const load = useCallback(() => api.get("/logs?limit=300").then((r) => setLogs(r.data)), []);
  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const clear = async () => {
    await api.delete("/logs");
    load();
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="tools" title="Activity log">Status changes, frees, claims and rate limits. Refreshes every 5s.</PageHeader>
      <Window title="/var/log/vanity.log" right={<button className="os-btn os-btn-ghost !py-0.5" onClick={clear} data-testid="logs-clear-button"><Trash2 size={12} />clear</button>} testId="logs-window">
        <div className="mono max-h-[65vh] overflow-auto bg-[#0b0c0f] p-4 text-xs leading-6" data-testid="logs-list">
          {logs.map((l, i) => (
            <div key={i} className="flex gap-4" data-testid="log-entry">
              <span className="shrink-0 text-[var(--os-dim)]">{new Date(l.at).toLocaleString()}</span>
              <span className="w-24 shrink-0">
                {EXTRA[l.status] ? <span style={{ color: EXTRA[l.status] }} className="font-bold uppercase">{l.status.replace("_", " ")}</span> : <StatusPill status={l.status} />}
              </span>
              <span className="w-40 shrink-0 font-bold">{l.code}</span>
              <span className="text-[var(--os-dim)]">{l.message}</span>
            </div>
          ))}
          {!logs.length && <p className="text-[var(--os-dim)]">no events yet<span className="blink">_</span></p>}
        </div>
      </Window>
    </div>
  );
};
