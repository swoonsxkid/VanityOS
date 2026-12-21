import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Ban, X, ExternalLink } from "lucide-react";
import { api } from "../../lib/api";
import { RarityBadge } from "./Window";

const beep = () => {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  [880, 1320, 880, 1760].forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    o.type = "square";
    g.gain.setValueAtTime(0.06, ctx.currentTime + i * 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.14 + 0.12);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + i * 0.14);
    o.stop(ctx.currentTime + i * 0.14 + 0.13);
  });
};

export const useFreeAlerts = (soundOn, onFree) => {
  const since = useRef(new Date().toISOString());
  const [alert, setAlert] = useState(null);
  useEffect(() => {
    const tick = async () => {
      const all = await api.get(`/feed?since=${encodeURIComponent(since.current)}&limit=20`);
      if (!all.data.length) return;
      since.current = all.data[0].at;
      const r = { data: all.data.filter((f) => !f.first) };
      if (!r.data.length) return;
      const standby = r.data.find((f) => f.standby);
      r.data.filter((f) => !f.standby).forEach((f) => toast.success(`${f.kind === "username" ? "@" : "discord.gg/"}${f.code} is FREE`, { description: f.tier ? `${f.tier} · ${f.score}/100` : "", duration: 10000 }));
      if (standby) setAlert(standby);
      else if (soundOn) beep();
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("VanityOS — name free", { body: r.data.map((f) => `${f.kind === "username" ? "@" : "discord.gg/"}${f.code}`).join(", ") });
      }
      document.title = `● ${(standby || r.data[0]).code} is free — VanityOS`;
      onFree?.();
    };
    const id = setInterval(() => tick().catch(() => {}), 4000);
    return () => clearInterval(id);
  }, [soundOn, onFree]);
  return [alert, () => { setAlert(null); document.title = "VanityOS — by xpss"; }];
};

const Elapsed = ({ at }) => {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((Date.now() - new Date(at)) / 1000));
  return <span data-testid="alert-elapsed">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</span>;
};

export const FreeAlert = ({ alert, onClose, soundOn }) => {
  useEffect(() => {
    if (!alert || !soundOn) return;
    beep();
    const id = setInterval(beep, 2500);
    return () => clearInterval(id);
  }, [alert, soundOn]);
  if (!alert) return null;
  const copy = () => {
    navigator.clipboard?.writeText(alert.code);
    toast(alert.kind === "username" ? "Copied — Discord → Settings → Account → Username" : "Copied — paste it in Server Settings → Vanity URL");
  };
  const markUnavailable = async () => {
    await api.patch(`/names/${alert.code}?kind=${alert.kind || "vanity"}`, { status: "unavailable" });
    toast(`${alert.code} marked unavailable`);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[rgba(5,6,8,0.88)] px-6 backdrop-blur-md" data-testid="free-alert-overlay">
      <div className="w-full max-w-xl fade-up text-center">
        <p className="mono text-xs uppercase tracking-[0.3em] text-[var(--os-amber)]"><span className="blink">●</span> standby name is free</p>
        <p className="mono mt-6 text-sm text-[var(--os-dim)]">{alert.kind === "username" ? "discord username" : "discord.gg/"}</p>
        <h1 className="mono mt-1 break-all text-4xl font-bold text-[var(--os-accent)] sm:text-5xl lg:text-6xl" data-testid="alert-code">{alert.code}</h1>
        <div className="mt-5 flex items-center justify-center gap-5 text-sm">
          {alert.tier && <RarityBadge rarity={{ tier: alert.tier, score: alert.score }} />}
          <span className="mono text-[var(--os-dim)]">free for <Elapsed at={alert.at} /></span>
        </div>
        {alert.was && <p className="mt-3 text-xs text-[var(--os-dim)]">was used by {alert.was} — if Discord says it's unavailable, it's being held</p>}
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <button className="os-btn os-btn-primary !px-6 !py-3" onClick={copy} data-testid="alert-copy-button"><Copy size={15} />Copy name</button>
          <a className="os-btn !px-6 !py-3" href="https://discord.com/app" target="_blank" rel="noreferrer" data-testid="alert-open-discord"><ExternalLink size={15} />Open Discord</a>
          <button className="os-btn !px-6 !py-3" onClick={markUnavailable} data-testid="alert-unavailable-button"><Ban size={15} />It's unavailable</button>
          <button className="os-btn os-btn-ghost !px-6 !py-3" onClick={onClose} data-testid="alert-dismiss-button"><X size={15} />Dismiss</button>
        </div>
      </div>
    </div>
  );
};
