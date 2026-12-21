import { useEffect, useState } from "react";
import { PageHeader } from "../os/PageHeader";
import { toast } from "sonner";
import { Save, KeyRound, BellRing, Newspaper, Download, Upload } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { Window } from "../os/Window";
import { Switch } from "../ui/switch";

const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="mono mb-1.5 block text-[11px] uppercase tracking-widest text-[var(--os-dim)]">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-[var(--os-dim)]">{hint}</span>}
  </label>
);

const Toggle = ({ label, hint, checked, onChange, testId }) => (
  <div className="flex items-start justify-between gap-6 py-3">
    <div><p className="text-sm font-semibold">{label}</p><p className="text-xs text-[var(--os-dim)]">{hint}</p></div>
    <Switch checked={checked} onCheckedChange={onChange} data-testid={testId} />
  </div>
);

const NUMS = ["interval_seconds", "request_delay_ms", "batch_size", "standby_interval_seconds", "summary_hour", "username_delay_ms", "banned_recheck_hours", "antinuke_threshold", "antinuke_window"];
const payload = (s) => ({ ...s, ...Object.fromEntries(NUMS.map((k) => [k, +s[k]])) });

const Backup = () => {
  const download = async () => {
    const r = await api.get("/backup", { responseType: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(r.data);
    a.download = `vanityos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const restore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const r = await api.post("/restore", { data });
      toast.success(`Restored ${Object.entries(r.data.restored).map(([k, v]) => `${v} ${k}`).join(" · ")}`);
    } catch (err) {
      toast.error(errMsg(err));
    }
    e.target.value = "";
  };
  return (
    <Window title="~/backup" testId="backup-window" delay={200}>
      <div className="flex flex-wrap items-center gap-3 p-6">
        <button className="os-btn" onClick={download} data-testid="backup-download-button"><Download size={14} />Download backup</button>
        <label className="os-btn cursor-pointer" data-testid="restore-label"><Upload size={14} />Restore from file<input type="file" accept="application/json" className="hidden" onChange={restore} data-testid="restore-file-input" /></label>
        <span className="text-xs text-[var(--os-dim)]">All vanity, username & Roblox lists + settings in one file. Restore merges — nothing is deleted.</span>
      </div>
    </Window>
  );
};

const Password = () => {
  const [pw, setPw] = useState("");
  const save = async () => {
    try {
      await api.post("/auth/password", { password: pw });
      toast.success("Password updated");
      setPw("");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <Window title="~/security" testId="password-window" delay={160}>
      <div className="flex gap-2 p-5">
        <input type="password" className="os-input" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="new admin password" data-testid="new-password-input" />
        <button className="os-btn" onClick={save} disabled={pw.length < 6} data-testid="change-password-button"><KeyRound size={14} />Change</button>
      </div>
    </Window>
  );
};

export const Settings = ({ stats }) => {
  const [s, setS] = useState(null);
  useEffect(() => { api.get("/settings").then((r) => setS(r.data)); }, []);
  if (!s) return null;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });

  const save = async () => {
    try {
      const r = await api.put("/settings", payload(s));
      setS(r.data);
      toast.success("Settings saved");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const sendSummary = async () => {
    try {
      const r = await api.post("/summary/send");
      toast(r.data.sent ? "Summary posted to Discord" : "Set an alert channel or webhook first", { description: r.data.text.split("\n").slice(1, 3).join(" · ") });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const testAlert = async () => {
    try {
      await api.put("/settings", payload(s));
      await api.post("/alerts/test");
      toast.success("Test alert sent — check Discord");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="system" title="Settings">Bot: {stats?.bot_online ? `online as ${stats.bot_user}` : stats?.token_set ? `offline ${stats?.bot_error ? `(${stats.bot_error})` : ""}` : "no bot token added yet — checks still run without it"}</PageHeader>
      <Window title="~/discord" testId="discord-settings-window">
        <div className="grid gap-5 p-6 sm:grid-cols-3">
          <Field label="Your server ID" hint="Boost Level 3 server the vanity goes on"><input className="os-input" value={s.guild_id} onChange={set("guild_id")} data-testid="setting-guild-id" /></Field>
          <Field label="Alert channel ID" hint="Where free-name alerts are posted"><input className="os-input" value={s.alert_channel_id} onChange={set("alert_channel_id")} data-testid="setting-channel-id" /></Field>
          <Field label="Ping user ID" hint="Your Discord user ID to get pinged"><input className="os-input" value={s.alert_user_id} onChange={set("alert_user_id")} data-testid="setting-user-id" /></Field>
          <div className="sm:col-span-2"><Field label="Webhook URL (optional)" hint="Channel Settings → Integrations → Webhooks. Works even without the bot in that server"><input className="os-input" value={s.webhook_url} onChange={set("webhook_url")} placeholder="https://discord.com/api/webhooks/..." data-testid="setting-webhook-url" /></Field></div>
          <div className="flex items-end"><button className="os-btn w-full justify-center" onClick={testAlert} data-testid="test-alert-button"><BellRing size={14} />Send test alert</button></div>
        </div>
      </Window>
      <Window title="~/scanner" testId="scanner-settings-window" delay={80}>
        <div className="grid gap-5 p-6 sm:grid-cols-3">
          <Field label="Cycle every (sec)" hint="Min 10"><input type="number" className="os-input" value={s.interval_seconds} onChange={set("interval_seconds")} data-testid="setting-interval" /></Field>
          <Field label="Delay per check (ms)" hint="Higher = safer from rate limits"><input type="number" className="os-input" value={s.request_delay_ms} onChange={set("request_delay_ms")} data-testid="setting-delay" /></Field>
          <Field label="Names per cycle" hint="Standby names are always first"><input type="number" className="os-input" value={s.batch_size} onChange={set("batch_size")} data-testid="setting-batch" /></Field>
          <Field label="Username delay (ms)" hint="Min 2000 — raise it if you see rate limits"><input type="number" className="os-input" value={s.username_delay_ms} onChange={set("username_delay_ms")} data-testid="setting-username-delay" /></Field>
          <Field label="Summary hour (UTC 0-23)" hint={`That's ${new Date(Date.UTC(2000, 0, 1, +s.summary_hour || 0)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} your time`}><input type="number" min={0} max={23} className="os-input" value={s.summary_hour} onChange={set("summary_hour")} data-testid="setting-summary-hour" /></Field>
          <Field label="Re-check banned every (hours)" hint="Held names are re-scanned this often"><input type="number" min={1} max={168} className="os-input" value={s.banned_recheck_hours} onChange={set("banned_recheck_hours")} data-testid="setting-banned-recheck" /></Field>
          <Field label="Standby check every (sec)" hint="Fast lane just for standby names, min 2"><input type="number" className="os-input" value={s.standby_interval_seconds} onChange={set("standby_interval_seconds")} data-testid="setting-standby-interval" /></Field>
        </div>
        <div className="divide-y divide-[var(--os-line)] border-t border-[var(--os-line)] px-6">
          <Toggle label="Scanner enabled" hint="Background checking of all tracked names" checked={s.scanner_enabled} onChange={(v) => setS({ ...s, scanner_enabled: v })} testId="setting-scanner-enabled" />
          <Toggle label="Standby fast lane" hint="Check standby names on their own quick timer" checked={s.standby_fast} onChange={(v) => setS({ ...s, standby_fast: v })} testId="setting-standby-fast" />
          <Toggle label="Username scanner" hint="Check tracked usernames in the background (slower, Discord limits it hard)" checked={s.username_enabled} onChange={(v) => setS({ ...s, username_enabled: v })} testId="setting-username-enabled" />
          <Toggle label="Roblox scanner" hint="Check tracked Roblox usernames in the background" checked={s.roblox_enabled} onChange={(v) => setS({ ...s, roblox_enabled: v })} testId="setting-roblox-enabled" />
          <Toggle label="Daily summary" hint="Bot posts a recap (frees, rare finds, likely drops) once a day" checked={s.daily_summary} onChange={(v) => setS({ ...s, daily_summary: v })} testId="setting-daily-summary" />
          <Toggle label="Auto-claim enabled" hint="Bot attempts a claim on standby names when they free up (Discord currently refuses bots — you'll still get pinged)" checked={s.auto_claim_enabled} onChange={(v) => setS({ ...s, auto_claim_enabled: v })} testId="setting-autoclaim-enabled" />
        </div>
      </Window>
      <Window title="~/anti-nuke" testId="antinuke-window" delay={120}>
        <div className="px-6">
          <Toggle label="Anti-nuke protection" hint="Stops anyone who deletes channels/roles, bans, kicks, prunes or makes webhooks too fast. The bot needs View Audit Log + a role above theirs." checked={s.antinuke_enabled} onChange={(v) => setS({ ...s, antinuke_enabled: v })} testId="setting-antinuke-enabled" />
        </div>
        <div className="grid gap-4 border-t border-[var(--os-line)] p-6 sm:grid-cols-4">
          <Field label="Trigger after"><input type="number" min={2} max={20} className="os-input" value={s.antinuke_threshold} onChange={set("antinuke_threshold")} data-testid="setting-antinuke-threshold" /></Field>
          <Field label="Within (sec)"><input type="number" min={3} max={120} className="os-input" value={s.antinuke_window} onChange={set("antinuke_window")} data-testid="setting-antinuke-window" /></Field>
          <Field label="Then">
            <select className="os-input os-select" value={s.antinuke_action} onChange={set("antinuke_action")} data-testid="setting-antinuke-action">
              <option value="strip">remove their roles</option><option value="kick">kick them</option><option value="ban">ban them</option>
            </select>
          </Field>
          <Field label="Whitelist user IDs" hint="Comma separated. Server owner is always safe"><input className="os-input" value={s.antinuke_whitelist} onChange={set("antinuke_whitelist")} data-testid="setting-antinuke-whitelist" /></Field>
        </div>
      </Window>
      <Window title="~/showcase" testId="showcase-settings-window" delay={160}>
        <div className="grid gap-4 p-6 sm:grid-cols-2">
          <Field label="Showcase title"><input className="os-input" value={s.showcase_title} onChange={set("showcase_title")} data-testid="setting-showcase-title" /></Field>
          <Field label="Contact line"><input className="os-input" value={s.showcase_contact} onChange={set("showcase_contact")} data-testid="setting-showcase-contact" /></Field>
        </div>
      </Window>
      <div className="sticky bottom-20 z-20 flex flex-wrap gap-2 rounded-xl border border-[var(--os-line)] bg-[rgba(17,19,23,0.85)] p-3 backdrop-blur-xl md:bottom-6" data-testid="settings-save-bar">
        <button className="os-btn os-btn-primary" onClick={save} data-testid="settings-save-button"><Save size={14} />Save settings</button>
        <button className="os-btn" onClick={sendSummary} data-testid="summary-send-button"><Newspaper size={14} />Send summary now</button>
      </div>
      <Backup />
      <Password />
    </div>
  );
};
