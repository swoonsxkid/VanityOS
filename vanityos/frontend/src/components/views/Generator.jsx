import { useState } from "react";
import { PageHeader } from "../os/PageHeader";
import { toast } from "sonner";
import { Sparkles, Plus } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window, RarityBadge } from "../os/Window";
import { NameTable } from "./Watchlist";

const Field = ({ label, children }) => (
  <label className="block">
    <span className="mono mb-1.5 block text-[11px] uppercase tracking-widest text-[var(--os-dim)]">{label}</span>
    {children}
  </label>
);

export const Generator = ({ refresh }) => {
  const [f, setF] = useState({ length: 3, count: 40, charset: "letters", mode: "random" });
  const [items, setItems] = useState([]);
  const [key, setKey] = useState(0);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const run = async (add) => {
    try {
      const r = await api.post("/generate", { ...f, length: +f.length, count: +f.count, add });
      setItems(r.data.items);
      if (add) {
        toast.success(`Queued ${r.data.added.length} new names for scanning`);
        setKey((k) => k + 1);
        refresh();
      }
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="vanity" title="Generator">Spin up short, rare candidates and let the scanner hunt for free ones.</PageHeader>
      <Window title="~/generator" testId="generator-window">
        <div className="grid gap-4 p-5 sm:grid-cols-4">
          <Field label="Length"><input type="number" min={2} max={8} className="os-input" value={f.length} onChange={set("length")} data-testid="gen-length-input" /></Field>
          <Field label="Count"><input type="number" min={1} max={200} className="os-input" value={f.count} onChange={set("count")} data-testid="gen-count-input" /></Field>
          <Field label="Characters">
            <select className="os-input os-select" value={f.charset} onChange={set("charset")} data-testid="gen-charset-select">
              <option value="letters">letters a-z</option><option value="alnum">letters + digits</option><option value="digits">digits only</option>
            </select>
          </Field>
          <Field label="Style">
            <select className="os-input os-select" value={f.mode} onChange={set("mode")} data-testid="gen-mode-select">
              <option value="random">random</option><option value="pronounceable">pronounceable</option><option value="repeat">repeated (aaa)</option><option value="words">real words</option>
            </select>
          </Field>
        </div>
        <div className="flex gap-2 border-t border-[var(--os-line)] px-5 py-4">
          <button className="os-btn" onClick={() => run(false)} data-testid="gen-preview-button"><Sparkles size={14} />Preview</button>
          <button className="os-btn os-btn-primary" onClick={() => run(true)} data-testid="gen-queue-button"><Plus size={14} />Generate & queue</button>
        </div>
        {!!items.length && (
          <div className="grid grid-cols-2 gap-px border-t border-[var(--os-line)] bg-[var(--os-line)] sm:grid-cols-4 lg:grid-cols-6" data-testid="gen-preview-grid">
            {items.map((i) => (
              <div key={i.code} className="bg-[var(--os-panel)] px-4 py-3">
                <p className="mono font-bold">{i.code}</p>
                <RarityBadge rarity={i.rarity} />
              </div>
            ))}
          </div>
        )}
      </Window>
      <NameTable key={key} source="generated" title="~/generated" testId="generated-table" />
    </div>
  );
};
