export const Window = ({ title, right, children, className = "", testId, delay = 0 }) => (
  <section className={`os-window ${className}`} data-testid={testId} style={{ animationDelay: `${delay}ms` }}>
    <div className="os-titlebar">
      <span className="os-dot" style={{ background: "#ff5f57" }} />
      <span className="os-dot" style={{ background: "#febc2e" }} />
      <span className="os-dot" style={{ background: "#28c840" }} />
      <span className="ml-2 truncate">{title}</span>
      <div className="ml-auto flex items-center gap-2">{right}</div>
    </div>
    {children}
  </section>
);

const TIER_COLORS = {
  Legendary: "#d4ff3a",
  Epic: "#ffb547",
  Rare: "#5ee6ff",
  Uncommon: "#b9c0cc",
  Common: "#6b717c",
};

export const RarityBadge = ({ rarity, testId }) => {
  const c = TIER_COLORS[rarity?.tier] || "#6b717c";
  return (
    <span data-testid={testId} className="mono inline-flex items-center gap-2 text-xs" style={{ color: c }}>
      <span className="inline-block h-1.5 rounded-full" style={{ width: Math.max(6, (rarity?.score || 0) * 0.5), background: c }} />
      {rarity?.tier} <span className="text-[var(--os-dim)]">{rarity?.score}</span>
    </span>
  );
};

const STATUS = {
  available: ["FREE", "#d4ff3a"],
  taken: ["TAKEN", "#6b717c"],
  claimed: ["CLAIMED", "#5ee6ff"],
  unknown: ["QUEUED", "#ffb547"],
  error: ["ERROR", "#ff5a5f"],
  ratelimited: ["LIMITED", "#ff5a5f"],
  unavailable: ["UNAVAILABLE", "#ff5a5f"],
  banned: ["BANNED", "#ff5a5f"],
};

export const StatusPill = ({ status, testId }) => {
  const [label, c] = STATUS[status] || [status, "#8a8f9a"];
  return (
    <span data-testid={testId} className="mono inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider" style={{ color: c }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {label}
    </span>
  );
};

const HEALTH = { clear: ["CLEAR", "#d4ff3a"], caution: ["CAUTION", "#ffb547"], blocked: ["BLOCKED", "#ff5a5f"], banned: ["BANNED", "#ff5a5f"], unknown: ["—", "#6b717c"] };

export const HealthBadge = ({ health, testId }) => {
  if (!health) return null;
  const [label, c] = HEALTH[health.level] || HEALTH.clear;
  return (
    <span data-testid={testId} title={health.reasons.join("\n")} className="mono inline-flex cursor-help items-center gap-1.5 rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wider" style={{ color: c, borderColor: `${c}55` }}>
      {label}
    </span>
  );
};

export const DropBadge = ({ prediction, testId }) => {
  if (!prediction) return <span className="mono text-xs text-[var(--os-dim)]">—</span>;
  const c = { high: "#ff5a5f", medium: "#ffb547", low: "#6b717c" }[prediction.level];
  return (
    <span data-testid={testId} title={prediction.reasons.join("\n")} className="mono cursor-help text-xs font-bold" style={{ color: c }}>
      {prediction.score}%
    </span>
  );
};
