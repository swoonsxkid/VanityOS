import { useCallback, useEffect, useState } from "react";
import "@/App.css";
import { Toaster } from "sonner";
import { LayoutGrid, ListChecks, Sparkles, Settings as Cog, AtSign, MoreHorizontal, BarChart3, Crosshair } from "lucide-react";
import { Hub } from "./components/os/Hub";
import { VanityLab } from "./components/views/VanityLab";
import { SniperHub } from "./components/views/Sniper";
import { Unsure } from "./components/views/Unsure";
import { api } from "./lib/api";
import { LockScreen } from "./components/os/LockScreen";
import { MenuBar } from "./components/os/MenuBar";
import { useFreeAlerts, FreeAlert } from "./components/os/FreeAlert";
import { Overview } from "./components/views/Overview";
import { Watchlist } from "./components/views/Watchlist";
import { Radar } from "./components/views/Radar";
import { Banned } from "./components/views/Banned";
import { BulkCheck } from "./components/views/BulkCheck";
import { Usernames } from "./components/views/Usernames";
import { Stats } from "./components/views/Stats";
import { Suggestions } from "./components/views/Suggestions";
import { ShowcaseAdmin, ShowcasePublic } from "./components/views/Showcase";
import { Logs } from "./components/views/Logs";
import { Settings } from "./components/views/Settings";
import { HostGuide } from "./components/views/HostGuide";
import { About } from "./components/views/About";

const DiscordUsers = (p) => <Usernames {...p} kind="username" />;
const RobloxUsers = (p) => <Usernames {...p} kind="roblox" />;
const VanityHub = (p) => <Hub {...p} id="vanity" tabs={[["watchlist", "Watchlist", Watchlist], ["radar", "Radar", Radar], ["unsure", "Unsure", Unsure], ["banned", "Banned", Banned], ["bulk", "Bulk check", BulkCheck]]} />;
const UsersHub = (p) => <Hub {...p} id="users" tabs={[["discord", "Discord", DiscordUsers], ["roblox", "Roblox", RobloxUsers]]} />;
const ToolsHub = (p) => <Hub {...p} id="tools" tabs={[["stats", "Stats", Stats], ["suggestions", "Suggestions", Suggestions], ["showcase", "Showcase", ShowcaseAdmin], ["logs", "Activity log", Logs]]} />;
const SystemHub = (p) => <Hub {...p} id="system" tabs={[["settings", "Settings", Settings], ["host", "Host & download", HostGuide], ["about", "About · credits", About]]} />;

const NAV = [
  ["overview", "Home", LayoutGrid, Overview],
  ["lab", "Vanity Lab", Sparkles, VanityLab],
  ["vanity", "Vanity hub", ListChecks, VanityHub],
  ["usernames", "Usernames", AtSign, UsersHub],
  ["sniper", "Sniper", Crosshair, SniperHub],
  ["tools", "Tools", BarChart3, ToolsHub],
  ["settings", "Settings", Cog, SystemHub],
];
const PRIMARY = ["overview", "lab", "vanity", "sniper"];

const Sidebar = ({ view, setView, stats }) => (
  <nav className="sticky top-16 hidden h-fit w-52 shrink-0 space-y-1 md:block" data-testid="sidebar">
    {NAV.map(([id, label, Icon]) => (
      <button key={id} className={`os-nav-item ${view === id ? "active" : ""}`} onClick={() => setView(id)} data-testid={`nav-${id}`}>
        <Icon size={15} /> {label}
        {id === "sniper" && stats?.sniper?.active && <span className="pulse ml-auto h-2 w-2 rounded-full bg-[var(--os-accent)]" />}
        {id === "vanity" && stats?.unsure > 0 && <span className="mono ml-auto text-[10px] text-[var(--os-amber)]">{stats.unsure}?</span>}
        {id === "tools" && stats?.suggestions > 0 && <span className="mono ml-auto rounded bg-[var(--os-amber)] px-1.5 text-[10px] font-bold text-black">{stats.suggestions}</span>}
      </button>
    ))}
  </nav>
);

const MobileNav = ({ view, setView }) => {
  const [more, setMore] = useState(false);
  const go = (id) => {
    setView(id);
    setMore(false);
  };
  const Tab = ({ id, label, Icon, active, onClick }) => (
    <button onClick={onClick} className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] transition-colors ${active ? "text-[var(--os-accent)]" : "text-[var(--os-dim)]"}`} data-testid={`mnav-${id}`}>
      <Icon size={18} />{label}
    </button>
  );
  return (
    <>
      {more && (
        <div className="fixed inset-x-3 bottom-20 z-40 grid grid-cols-2 gap-1 rounded-xl border border-[var(--os-line)] bg-[var(--os-panel)] p-2 shadow-2xl fade-up md:hidden" data-testid="mobile-more-menu">
          {NAV.filter((n) => !PRIMARY.includes(n[0])).map(([id, label, Icon]) => (
            <button key={id} onClick={() => go(id)} className={`os-nav-item ${view === id ? "active" : ""}`} data-testid={`mnav-${id}`}><Icon size={15} />{label}</button>
          ))}
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--os-line)] bg-[rgba(10,11,13,0.92)] px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" data-testid="mobile-nav">
        {NAV.filter((n) => PRIMARY.includes(n[0])).map(([id, label, Icon]) => (
          <Tab key={id} id={id} label={{ lab: "Lab", vanity: "Vanity" }[id] || label.split(" ")[0]} Icon={Icon} active={view === id && !more} onClick={() => go(id)} />
        ))}
        <Tab id="more" label="More" Icon={MoreHorizontal} active={more || !PRIMARY.includes(view)} onClick={() => setMore(!more)} />
      </nav>
    </>
  );
};

const Desktop = ({ onLogout }) => {
  const [view, setView] = useState(NAV.some((n) => n[0] === localStorage.getItem("vx_view")) ? localStorage.getItem("vx_view") : "overview");
  const [stats, setStats] = useState(null);
  const refresh = useCallback(() => api.get("/stats").then((r) => setStats(r.data)), []);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 6000);
    return () => clearInterval(id);
  }, [refresh]);
  const [soundOn, setSoundOn] = useState(localStorage.getItem("vx_sound") !== "off");
  const toggleSound = () => {
    const v = !soundOn;
    setSoundOn(v);
    localStorage.setItem("vx_sound", v ? "on" : "off");
    if (v && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
  };
  const [alert, closeAlert] = useFreeAlerts(soundOn, refresh);
  const go = (id) => {
    setView(id);
    localStorage.setItem("vx_view", id);
    window.scrollTo({ top: 0 });
  };
  const View = (NAV.find((n) => n[0] === view) || NAV[0])[3];

  return (
    <div className="os-desktop" data-testid="desktop">
      <MenuBar stats={stats} onLogout={onLogout} soundOn={soundOn} toggleSound={toggleSound} />
      <div className="relative z-10 mx-auto flex max-w-[1360px] gap-10 px-5 py-10 sm:px-10">
        <Sidebar view={view} setView={go} stats={stats} />
        <main className="min-w-0 flex-1 pb-28">
          <View key={view} stats={stats} refresh={refresh} go={go} />
        </main>
      </div>
      <MobileNav view={view} setView={go} />
      <FreeAlert alert={alert} onClose={closeAlert} soundOn={soundOn} />
    </div>
  );
};

export default function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem("vx_token"));
  const logout = () => {
    localStorage.removeItem("vx_token");
    setAuthed(false);
  };
  const toaster = <Toaster theme="dark" position="bottom-right" toastOptions={{ style: { background: "#111317", border: "1px solid #23262e", color: "#e8e9ec", fontFamily: "JetBrains Mono, monospace", fontSize: 12 } }} />;
  if (window.location.pathname.startsWith("/showcase")) return <>{toaster}<ShowcasePublic /></>;
  return (
    <>
      {toaster}
      {authed ? <Desktop onLogout={logout} /> : <LockScreen onUnlock={() => setAuthed(true)} />}
    </>
  );
}
