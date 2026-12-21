import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, X, Zap } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window, RarityBadge } from "../os/Window";
import { PageHeader } from "../os/PageHeader";

const PREFIX = { vanity: "discord.gg/", username: "@", roblox: "roblox:" };
const score = (c) => Math.min(100, ({ 2: 70, 3: 52, 4: 36, 5: 22 }[c.length] || 10) + (/^[a-z]+$/.test(c) ? 8 : 0));

export const Suggestions = ({ refresh }) => {
  const [items, setItems] = useState([]);
  const load = useCallback(() => api.get("/suggestions").then((r) => setItems(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const act = async (s, approve, standby = false) => {
    try {
      await api.post(`/suggestions/${s.id}`, { approve, standby });
      toast(approve ? `Added ${s.code}${standby ? " on standby" : ""}` : `Rejected ${s.code}`);
      load();
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="tools" title="Suggestions">People in your server can use <span className="mono text-[var(--os-text)]">/suggest</span> to send names. Approve them to start watching.</PageHeader>
      <Window title={`~/suggestions · ${items.length} pending`} testId="suggestions-window">
        <div className="divide-y divide-[#1a1d23]">
          {items.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-4 px-6 py-4" data-testid={`suggestion-${s.id}`}>
              <div className="min-w-0 flex-1">
                <p className="mono font-bold"><span className="text-[var(--os-dim)]">{PREFIX[s.kind]}</span>{s.code}</p>
                <p className="mt-1 text-xs text-[var(--os-dim)]">by {s.by}{s.reason ? ` — “${s.reason}”` : ""} · {new Date(s.at).toLocaleString()}</p>
              </div>
              <RarityBadge rarity={{ tier: "", score: score(s.code) }} />
              <div className="flex gap-2">
                <button className="os-btn" onClick={() => act(s, true)} data-testid={`suggestion-approve-${s.id}`}><Check size={13} />Watch</button>
                <button className="os-btn" onClick={() => act(s, true, true)} data-testid={`suggestion-standby-${s.id}`}><Zap size={13} />Standby</button>
                <button className="os-btn os-btn-ghost" onClick={() => act(s, false)} data-testid={`suggestion-reject-${s.id}`}><X size={13} /></button>
              </div>
            </div>
          ))}
          {!items.length && <p className="px-6 py-14 text-center text-sm text-[var(--os-dim)]" data-testid="suggestions-empty">No suggestions yet.</p>}
        </div>
      </Window>
    </div>
  );
};
