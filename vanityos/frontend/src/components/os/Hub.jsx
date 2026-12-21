import { useState } from "react";

export const Hub = ({ id, tabs, ...props }) => {
  const key = `vx_tab_${id}`;
  const [tab, setTab] = useState(tabs.some((t) => t[0] === localStorage.getItem(key)) ? localStorage.getItem(key) : tabs[0][0]);
  const pick = (t) => {
    setTab(t);
    localStorage.setItem(key, t);
  };
  const View = tabs.find((t) => t[0] === tab)[2];
  return (
    <div className="space-y-8">
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-[var(--os-line)] bg-[var(--os-panel)] p-1 fade-up" data-testid={`hub-${id}-tabs`}>
        {tabs.map(([t, label]) => (
          <button key={t} onClick={() => pick(t)} data-testid={`tab-${t}`}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm transition-colors ${tab === t ? "bg-[var(--os-panel-2)] text-[var(--os-text)] shadow-[inset_0_0_0_1px_var(--os-line)]" : "text-[var(--os-dim)] hover:text-[var(--os-text)]"}`}>
            {label}
          </button>
        ))}
      </div>
      <View key={tab} {...props} />
    </div>
  );
};
