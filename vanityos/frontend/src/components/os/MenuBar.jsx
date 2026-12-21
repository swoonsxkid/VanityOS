import { useEffect, useState } from "react";
import { Bell, BellOff, LogOut, Radar } from "lucide-react";

const Clock = () => {
  const [t, setT] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span data-testid="menubar-clock">{t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>;
};

export const MenuBar = ({ stats, onLogout, soundOn, toggleSound }) => {
  const online = stats?.bot_online;
  return (
    <header className="sticky top-0 z-30 flex h-10 items-center gap-5 border-b border-[var(--os-line)] bg-[rgba(10,11,13,0.75)] px-4 text-xs backdrop-blur-xl mono" data-testid="menubar">
      <span className="flex items-center gap-2 font-bold text-[var(--os-text)]">
        <Radar size={14} className="text-[var(--os-accent)]" /> VanityOS
      </span>
      <span className="hidden text-[var(--os-dim)] sm:inline">scanner {stats?.scanner_enabled ? "running" : "stopped"}</span>
      <span className="flex items-center gap-2 text-[var(--os-dim)]" data-testid="menubar-bot-status">
        <span className={`h-2 w-2 rounded-full ${online ? "pulse" : ""}`} style={{ background: online ? "#d4ff3a" : stats?.token_set ? "#ff5a5f" : "#6b717c" }} />
        <span className="hidden sm:inline">{online ? `bot · ${stats.bot_user}` : stats?.token_set ? "bot offline" : "bot not connected"}</span>
      </span>
      <div className="ml-auto flex items-center gap-5 text-[var(--os-dim)]">
        <span className="hidden md:inline" data-testid="menubar-credits">made by <b className="text-[var(--os-accent)]">xpss</b></span>
        <button onClick={toggleSound} className="flex items-center gap-1 hover:text-[var(--os-text)]" title="Free-name alert sound" data-testid="sound-toggle">
          {soundOn ? <Bell size={13} className="text-[var(--os-accent)]" /> : <BellOff size={13} />}
        </button>
        <Clock />
        <button onClick={onLogout} className="flex items-center gap-1 hover:text-[var(--os-text)]" data-testid="logout-button">
          <LogOut size={13} /> lock
        </button>
      </div>
    </header>
  );
};
