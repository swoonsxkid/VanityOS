import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, Radar, Trash2 } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window, RarityBadge } from "../os/Window";
import { PageHeader } from "../os/PageHeader";

const PREFIX = { vanity: "discord.gg/", username: "@", roblox: "roblox · " };
const KIND_LABEL = { vanity: "Vanity", username: "Discord", roblox: "Roblox" };

const AddForm = ({ onDone }) => {
  const [f, setF] = useState({ code: "", kind: "vanity", price: "", note: "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const add = async (e) => {
    e.preventDefault();
    try {
      const code = f.code.trim().toLowerCase().replace(/^@/, "");
      const r = await api.post(`/names?kind=${f.kind}`, { codes: [code], source: "watch" });
      if (r.data.invalid.length) throw new Error(`Invalid name: ${code}`);
      const fresh = r.data.added.includes(code);
      await api.patch(`/names/${code}?kind=${f.kind}`, { showcase: true, price: f.price, note: f.note, ...(fresh ? { status: "claimed" } : {}) });
      toast.success(`${code} is on your showcase`);
      setF({ ...f, code: "", price: "", note: "" });
      onDone();
    } catch (e2) {
      toast.error(errMsg(e2));
    }
  };
  return (
    <form onSubmit={add} className="grid gap-3 p-6 sm:grid-cols-[1.2fr_0.8fr_0.7fr_1.3fr_auto]" data-testid="showcase-add-form">
      <input className="os-input" value={f.code} onChange={set("code")} placeholder="name you own" data-testid="showcase-code-input" />
      <select className="os-input os-select" value={f.kind} onChange={set("kind")} data-testid="showcase-kind-select">
        <option value="vanity">vanity</option><option value="username">discord user</option><option value="roblox">roblox</option>
      </select>
      <input className="os-input" value={f.price} onChange={set("price")} placeholder="price (e.g. $40)" data-testid="showcase-price-input" />
      <input className="os-input" value={f.note} onChange={set("note")} placeholder="note (optional)" data-testid="showcase-note-input" />
      <button className="os-btn os-btn-primary justify-center" disabled={!f.code.trim()} data-testid="showcase-add-button">List it</button>
    </form>
  );
};

export const ShowcaseAdmin = () => {
  const [data, setData] = useState(null);
  const load = useCallback(() => api.get("/public/showcase").then((r) => setData(r.data)), []);
  useEffect(() => { load(); }, [load]);
  const url = `${window.location.origin}/showcase`;
  const remove = async (n) => {
    try {
      await api.patch(`/names/${n.code}?kind=${n.kind}`, { showcase: false });
      toast(`${n.code} removed from showcase`);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="tools" title="Showcase"
        right={<div className="flex gap-2">
          <button className="os-btn" onClick={() => { navigator.clipboard?.writeText(url); toast("Link copied"); }} data-testid="showcase-copy-link"><Copy size={13} />Copy link</button>
          <a className="os-btn" href="/showcase" target="_blank" rel="noreferrer" data-testid="showcase-open-link"><ExternalLink size={13} />Open</a>
        </div>}>
        A public page listing names you own, with prices. Share <span className="mono text-[var(--os-text)]">{url}</span> — no login needed to view it. Title and contact are set in Settings.
      </PageHeader>
      <Window title="~/showcase/add" testId="showcase-add-window"><AddForm onDone={load} /></Window>
      <Window title={`~/showcase · ${data?.items.length ?? 0} listed`} testId="showcase-list-window" delay={60}>
        <div className="divide-y divide-[#1a1d23]">
          {data?.items.map((n) => (
            <div key={`${n.kind}-${n.code}`} className="flex flex-wrap items-center gap-4 px-6 py-4" data-testid={`showcase-item-${n.code}`}>
              <span className="mono font-bold"><span className="text-[var(--os-dim)]">{PREFIX[n.kind]}</span>{n.code}</span>
              <RarityBadge rarity={n.rarity} />
              <span className="text-xs text-[var(--os-dim)]">{n.note}</span>
              <span className="mono ml-auto font-bold text-[var(--os-accent)]">{n.price || "—"}</span>
              <button className="os-btn os-btn-ghost" onClick={() => remove(n)} data-testid={`showcase-remove-${n.code}`}><Trash2 size={13} /></button>
            </div>
          ))}
          {!data?.items.length && <p className="px-6 py-14 text-center text-sm text-[var(--os-dim)]">Nothing listed yet.</p>}
        </div>
      </Window>
    </div>
  );
};

export const ShowcasePublic = () => {
  const [data, setData] = useState(null);
  const [kind, setKind] = useState("all");
  useEffect(() => { api.get("/public/showcase").then((r) => setData(r.data)); }, []);
  const items = (data?.items || []).filter((n) => kind === "all" || n.kind === kind);
  return (
    <div className="os-desktop" data-testid="showcase-public">
      <div className="relative z-10 mx-auto max-w-5xl px-6 py-16 sm:px-10 sm:py-24">
        <p className="mono flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-[var(--os-accent)]"><Radar size={13} />VanityOS showcase</p>
        <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl" data-testid="showcase-title">{data?.title || "Names for sale"}</h1>
        <p className="mono mt-4 text-sm text-[var(--os-dim)]" data-testid="showcase-contact">{data?.contact}</p>
        <div className="mt-12 flex flex-wrap gap-2">
          {["all", "vanity", "username", "roblox"].map((k) => (
            <button key={k} onClick={() => setKind(k)} className={`os-btn ${kind === k ? "os-btn-primary" : ""}`} data-testid={`showcase-filter-${k}`}>{k === "all" ? "All" : KIND_LABEL[k]}</button>
          ))}
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((n, i) => (
            <div key={`${n.kind}-${n.code}`} className="os-window p-6" style={{ animationDelay: `${i * 40}ms` }} data-testid={`showcase-card-${n.code}`}>
              <p className="mono text-[11px] uppercase tracking-widest text-[var(--os-dim)]">{KIND_LABEL[n.kind]}</p>
              <p className="mono mt-3 break-all text-2xl font-bold"><span className="text-base text-[var(--os-dim)]">{PREFIX[n.kind]}</span>{n.code}</p>
              <div className="mt-4"><RarityBadge rarity={n.rarity} /></div>
              {n.note && <p className="mt-3 text-sm text-[var(--os-dim)]">{n.note}</p>}
              <p className="mono mt-5 text-xl font-bold text-[var(--os-accent)]">{n.price || "Make an offer"}</p>
            </div>
          ))}
        </div>
        {!items.length && <p className="mt-16 text-[var(--os-dim)]">Nothing listed right now — check back soon.</p>}
        <p className="mono mt-20 text-xs text-[#5b606b]">made by xpss</p>
      </div>
    </div>
  );
};
