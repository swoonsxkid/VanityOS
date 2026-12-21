import { useState } from "react";
import { PageHeader } from "../os/PageHeader";
import { toast } from "sonner";
import { Upload, Trash2 } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window } from "../os/Window";
import { NameTable } from "./Watchlist";

export const BulkCheck = ({ refresh }) => {
  const [text, setText] = useState("");
  const [key, setKey] = useState(0);
  const [summary, setSummary] = useState(null);

  const submit = async () => {
    try {
      const r = await api.post("/names", { codes: text.split(/[\s,]+/).filter(Boolean), source: "bulk" });
      setSummary(r.data);
      setText("");
      setKey((k) => k + 1);
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const clear = async () => {
    const r = await api.delete("/names?source=bulk");
    toast(`Cleared ${r.data.deleted} bulk names`);
    setKey((k) => k + 1);
    refresh();
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="vanity" title="Bulk check">Paste a big list — one per line or comma separated. Links like discord.gg/name work too.</PageHeader>
      <Window title="~/bulk/import.txt" testId="bulk-window">
        <textarea className="os-input min-h-[160px] resize-y !rounded-none !border-0" value={text} onChange={(e) => setText(e.target.value)} placeholder={"neon\nvoid\ndiscord.gg/abc"} data-testid="bulk-textarea" />
        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--os-line)] px-5 py-4">
          <button className="os-btn os-btn-primary" onClick={submit} disabled={!text.trim()} data-testid="bulk-submit-button"><Upload size={14} />Queue for scanning</button>
          <button className="os-btn" onClick={clear} data-testid="bulk-clear-button"><Trash2 size={14} />Clear bulk list</button>
          {summary && (
            <span className="mono text-xs text-[var(--os-dim)]" data-testid="bulk-summary">
              +{summary.added.length} added · {summary.skipped} already tracked · {summary.invalid.length} invalid
            </span>
          )}
        </div>
      </Window>
      <NameTable key={key} source="bulk" title="~/bulk" testId="bulk-table" />
    </div>
  );
};
