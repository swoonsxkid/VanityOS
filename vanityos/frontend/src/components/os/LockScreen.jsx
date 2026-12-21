import { useEffect, useState } from "react";
import { Lock, Radar } from "lucide-react";
import { api, errMsg } from "../../lib/api";

export const LockScreen = ({ onUnlock }) => {
  const [setup, setSetup] = useState(null);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/auth/status").then((r) => setSetup(r.data.setup_required));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api.post(setup ? "/auth/setup" : "/auth/login", { password: pw });
      localStorage.setItem("vx_token", r.data.token);
      onUnlock();
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="os-desktop flex items-center justify-center px-6" data-testid="lock-screen">
      <div className="relative z-10 w-full max-w-sm fade-up">
        <div className="mb-10 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl border border-[var(--os-line)] bg-[var(--os-panel)]">
            <Radar className="text-[var(--os-accent)]" />
          </div>
          <div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">VanityOS</h1>
            <p className="mono text-xs text-[var(--os-dim)]">rare vanity scanner · by xpss</p>
          </div>
        </div>
        <form onSubmit={submit} className="os-window p-6" data-testid="lock-form">
          <p className="mono mb-4 text-xs text-[var(--os-dim)]">
            {setup === null ? "booting..." : setup ? "> first boot — create your admin password" : "> locked — enter password"}
            <span className="blink">_</span>
          </p>
          <input
            type="password"
            className="os-input"
            placeholder={setup ? "new password (6+ chars)" : "password"}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoFocus
            data-testid="lock-password-input"
          />
          {err && <p className="mono mt-3 text-xs text-[var(--os-red)]" data-testid="lock-error">{err}</p>}
          <button className="os-btn os-btn-primary mt-4 w-full justify-center" disabled={busy || setup === null} data-testid="lock-submit-button">
            <Lock size={14} /> {setup ? "Create & unlock" : "Unlock"}
          </button>
        </form>
      </div>
    </div>
  );
};
