import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../../lib/api";
import { Window } from "../os/Window";
import { PageHeader } from "../os/PageHeader";

const TIP = { contentStyle: { background: "#111317", border: "1px solid #23262e", borderRadius: 8, fontFamily: "JetBrains Mono", fontSize: 12 }, cursor: { fill: "rgba(255,255,255,0.03)" } };
const AX = { stroke: "#5b606b", fontSize: 11, fontFamily: "JetBrains Mono", tickLine: false, axisLine: false };
const COLORS = { available: "#d4ff3a", taken: "#6b717c", banned: "#ff5a5f", unavailable: "#ff8a8d", unknown: "#ffb547", claimed: "#5ee6ff", error: "#ff5a5f" };

const Breakdown = ({ kind, data }) => {
  const total = Object.values(data || {}).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="space-y-3" data-testid={`breakdown-${kind}`}>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-[#1a1d23]">
        {Object.entries(data || {}).map(([k, v]) => <div key={k} style={{ width: `${(v / total) * 100}%`, background: COLORS[k] || "#444" }} title={`${k}: ${v}`} />)}
      </div>
      <div className="mono flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--os-dim)]">
        {Object.entries(data || {}).map(([k, v]) => <span key={k}><span style={{ color: COLORS[k] }}>●</span> {k} {v}</span>)}
      </div>
    </div>
  );
};

export const Stats = () => {
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/stats/history?days=14").then((r) => setD(r.data)).catch(() => setD({ days: [], hours: [], status: {} })); }, []);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="tools" title="Stats">Real drops per day (first-time finds excluded), the hours names usually free up, and where every list stands.</PageHeader>
      <Window title="~/stats/frees-per-day" testId="chart-days">
        <div className="h-72 p-6">
          <ResponsiveContainer>
            <BarChart data={d?.days || []}>
              <CartesianGrid stroke="#1a1d23" vertical={false} />
              <XAxis dataKey="day" {...AX} tickFormatter={(v) => v.slice(5)} />
              <YAxis {...AX} allowDecimals={false} />
              <Tooltip {...TIP} />
              <Legend wrapperStyle={{ fontFamily: "JetBrains Mono", fontSize: 11 }} />
              <Bar dataKey="vanity" stackId="a" fill="#d4ff3a" radius={[0, 0, 0, 0]} />
              <Bar dataKey="username" stackId="a" fill="#5ee6ff" />
              <Bar dataKey="roblox" stackId="a" fill="#ffb547" />
              <Bar dataKey="banned" stackId="a" fill="#ff5a5f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Window>
      <div className="grid gap-8 xl:grid-cols-2">
        <Window title="~/stats/best-hours (your time)" testId="chart-hours" delay={60}>
          <div className="h-64 p-6">
            <ResponsiveContainer>
              <BarChart data={(d?.hours || []).map((h) => ({ ...h, label: new Date(Date.UTC(2000, 0, 1, h.hour)).getHours() }))}>
                <CartesianGrid stroke="#1a1d23" vertical={false} />
                <XAxis dataKey="label" {...AX} />
                <YAxis {...AX} allowDecimals={false} />
                <Tooltip {...TIP} />
                <Bar dataKey="frees" fill="#d4ff3a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Window>
        <Window title="~/stats/status" testId="status-window" delay={120}>
          <div className="space-y-7 p-6">
            {["vanity", "username", "roblox"].map((k) => (
              <div key={k}>
                <p className="mb-3 text-sm font-semibold capitalize">{k === "username" ? "Discord usernames" : k}</p>
                <Breakdown kind={k} data={d?.status?.[k]} />
              </div>
            ))}
          </div>
        </Window>
      </div>
    </div>
  );
};
