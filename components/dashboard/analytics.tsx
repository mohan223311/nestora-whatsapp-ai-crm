"use client";

import { BarChart3, MessagesSquare, Percent, Target } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisProps, tooltipStyle } from "./overview";
import { Async, Json, Kpi, PageHeader, STAGES, STAGE_COLOR, Skeleton, SkeletonGrid, dur, label, useView } from "./ui";

function HBars({ rows, color = "var(--accent)" }: { rows: { name: string; count: number }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">Not enough data yet.</p>;
  return <div className="space-y-3">{rows.map((r) => <div key={r.name}><div className="mb-1 flex justify-between text-[13px]"><span className="text-fg2">{label(r.name)}</span><b>{r.count}</b></div><div className="h-2 overflow-hidden rounded-full bg-surface3"><div className="h-full rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: color }} /></div></div>)}</div>;
}

export function Analytics() {
  const { data, error, loading, reload } = useView<Json>("overview", "", false, 60000);
  const stats = useView<Json>("chatstats", "", false, 60000);
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
  return (
    <>
      <PageHeader title="Analytics" subtitle="How leads, conversations and conversions are performing" />
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<div className="space-y-4"><SkeletonGrid /><Skeleton style={{ height: 300 }} /></div>}>
        {data && <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi title="Qualified rate" value={`${pct(data.totals.qualified + data.totals.won, data.totals.leads)}%`} hint={`${data.totals.qualified + data.totals.won} of ${data.totals.leads}`} icon={<Target size={19} />} tone="accent" />
            <Kpi title="Win rate" value={`${pct(data.totals.won, data.totals.won + data.totals.lost)}%`} hint={`${data.totals.won} won · ${data.totals.lost} lost`} icon={<Percent size={19} />} tone="ok" />
            <Kpi title="Messages (14 days)" value={data.messages14d.inbound + data.messages14d.outbound} hint={`${data.messages14d.inbound} in · ${data.messages14d.outbound} out`} icon={<MessagesSquare size={19} />} tone="info" />
            <Kpi title="Avg response time" value={dur(stats.data?.avgResponseSeconds ?? null)} hint="last 7 days" icon={<BarChart3 size={19} />} tone="warn" />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="card p-5"><p className="font-semibold">Leads by stage</p><p className="mb-3 mt-0.5 text-sm text-muted">Where every lead currently sits</p>
              <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={STAGES.map((s) => ({ key: s, name: label(s).replace("Property shared", "Shared").replace("Visit scheduled", "Visit"), count: data.byStage[s] ?? 0 }))} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--line-soft)" vertical={false} /><XAxis dataKey="name" {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--accent-soft)" }} />
                <Bar dataKey="count" name="Leads" radius={[6, 6, 0, 0]}>{STAGES.map((s) => <Cell key={s} fill={STAGE_COLOR[s]} />)}</Bar></BarChart></ResponsiveContainer></div></section>
            <section className="card p-5"><p className="font-semibold">New leads per day</p><p className="mb-3 mt-0.5 text-sm text-muted">Last 14 days</p>
              <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.leadsPerDay} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="var(--line-soft)" vertical={false} /><XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} {...axisProps} /><YAxis allowDecimals={false} {...axisProps} /><Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--accent-soft)" }} />
                <Bar dataKey="count" name="New leads" fill="var(--accent)" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <section className="card p-5"><p className="mb-4 font-semibold">Lead intent</p><HBars rows={data.byIntent} /></section>
            <section className="card p-5"><p className="mb-4 font-semibold">Top cities</p><HBars rows={data.byCity} color="var(--accent-2)" /></section>
            <section className="card p-5"><p className="mb-4 font-semibold">Lead sources</p><HBars rows={data.bySource} color="var(--ok)" /></section>
          </div>
        </div>}
      </Async>
    </>
  );
}
