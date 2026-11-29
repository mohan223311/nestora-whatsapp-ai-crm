"use client";

import { Activity, ArrowUpRight, CalendarCheck, Handshake, IndianRupee, MessageCircle, RefreshCw, Users } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Async, Avatar, Empty, Json, Kpi, PageHeader, Pill, Skeleton, SkeletonGrid, STAGES, STAGE_COLOR, ago, label, money, one, useHydrated, useView, when } from "./ui";

export const tooltipStyle = { background: "var(--surface-3)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--fg)", fontSize: 12, boxShadow: "var(--shadow-lg)" };
export const axisProps = { tick: { fill: "var(--muted)", fontSize: 11 }, axisLine: false, tickLine: false } as const;

const ACTIVITY_ICON: Record<string, string> = { stage_change: "Stage", ai_note: "AI note", daily_digest: "Digest", workflow_error: "Error" };

function greeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }

export function Overview({ go }: { go: (t: string) => void }) {
  const { data, error, loading, reload, at } = useView<Json>("overview", "", false, 30000);
  const activity = useView<Json[]>("activity", "", false, 30000);
  const hydrated = useHydrated();
  const total = data ? STAGES.reduce((t, s) => t + (data.byStage[s] ?? 0), 0) : 0;
  const donut = data ? STAGES.map((s) => ({ name: label(s), key: s, value: data.byStage[s] ?? 0 })).filter((d) => d.value > 0) : [];
  const att = data?.attention;
  const attentionCount = att ? att.visits.length + att.handoffs.length + att.unanswered.length : 0;
  return (
    <>
      <PageHeader
        title={hydrated ? `${greeting()} 👋` : "Welcome back 👋"}
        subtitle={(hydrated ? new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }) + " · " : "") + "here's what needs your attention"}
        actions={<button className="btn" onClick={reload}><RefreshCw size={15} />Refresh{at ? <span className="text-xs text-faint">· {ago(new Date(at).toISOString())}</span> : null}</button>}
      />
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<div className="space-y-4"><SkeletonGrid /><div className="grid gap-4 xl:grid-cols-3"><Skeleton className="xl:col-span-2" style={{ height: 320 }} /><Skeleton style={{ height: 320 }} /></div></div>}>
        {data && <div className="space-y-5">
          <div className="stagger grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi title="Total leads" value={data.totals.leads} hint={`${data.totals.won} won · ${data.totals.lost} lost`} icon={<Users size={19} />} tone="accent" onClick={() => go("Pipeline")} />
            <Kpi title="Open pipeline value" value={money(data.totals.pipelineValue)} hint={`${data.totals.open} open leads`} icon={<IndianRupee size={19} />} tone="ok" onClick={() => go("Pipeline")} />
            <Kpi title="Visit requests" value={data.pendingVisits} hint="awaiting confirmation" icon={<CalendarCheck size={19} />} tone="warn" onClick={() => go("Site visits")} />
            <Kpi title="Waiting for a human" value={data.waitingHandoffs} hint={`${data.pendingFollowups} follow-ups pending`} icon={<Handshake size={19} />} tone="bad" onClick={() => go("Chats")} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
            <section className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="font-semibold">Conversation volume</p><p className="mt-0.5 text-sm text-muted">Customer messages vs replies, last 14 days</p></div>
                <div className="flex items-center gap-4 text-xs text-muted"><span className="flex items-center gap-1.5"><i className="dot" style={{ color: "var(--accent)" }} />Customer</span><span className="flex items-center gap-1.5"><i className="dot" style={{ color: "var(--accent-2)" }} />Replies</span></div>
              </div>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.messagesPerDay} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gIn" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0} /></linearGradient>
                      <linearGradient id="gOut" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--accent-2)" stopOpacity={0.3} /><stop offset="100%" stopColor="var(--accent-2)" stopOpacity={0} /></linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--line-soft)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} {...axisProps} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "var(--line)" }} labelFormatter={(d) => new Date(String(d)).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} />
                    <Area type="monotone" dataKey="inbound" name="Customer" stroke="var(--accent)" strokeWidth={2.2} fill="url(#gIn)" />
                    <Area type="monotone" dataKey="outbound" name="Replies" stroke="var(--accent-2)" strokeWidth={2.2} fill="url(#gOut)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card p-5">
              <p className="font-semibold">Pipeline</p><p className="mt-0.5 text-sm text-muted">{total} leads by stage</p>
              {total === 0 ? <p className="py-16 text-center text-sm text-muted">No leads yet.</p> : <>
                <div className="relative mx-auto mt-2 h-48 w-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={donut} dataKey="value" innerRadius={62} outerRadius={86} paddingAngle={3} stroke="none" cornerRadius={4}>{donut.map((d) => <Cell key={d.key} fill={STAGE_COLOR[d.key]} />)}</Pie><Tooltip contentStyle={tooltipStyle} /></PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><p className="text-3xl font-semibold leading-none">{total}</p><p className="mt-1 text-xs text-muted">leads</p></div></div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                  {STAGES.map((s) => <div key={s} className="flex items-center gap-2"><i className="dot" style={{ color: STAGE_COLOR[s] }} /><span className="text-muted">{label(s)}</span><b className="ml-auto font-semibold">{data.byStage[s] ?? 0}</b></div>)}
                </div>
              </>}
            </section>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <section className="card p-5">
              <div className="mb-4 flex items-center justify-between"><div><p className="font-semibold">Needs your attention</p><p className="mt-0.5 text-sm text-muted">{attentionCount === 0 ? "You're all caught up" : `${attentionCount} item${attentionCount > 1 ? "s" : ""} waiting`}</p></div></div>
              {attentionCount === 0 ? <Empty icon={<ArrowUpRight size={22} />} title="Nothing waiting" hint="New customer messages, handoffs and visit requests will show up here." /> : <div className="space-y-2">
                {att.handoffs.map((h: Json) => <Row key={h.id} tone="bad" tag="Human needed" name={one(h.contacts).full_name ?? one(h.contacts).phone_e164} text="Asked for a team member" onClick={() => go("Chats")} />)}
                {att.unanswered.map((u: Json) => <Row key={u.id} tone="accent" tag="Awaiting reply" name={one(u.contacts).full_name ?? one(u.contacts).phone_e164} text={u.body ?? "[media]"} time={ago(u.at)} onClick={() => go("Chats")} />)}
                {att.visits.map((v: Json) => <Row key={v.id} tone="warn" tag="Visit request" name={one(v.contacts).full_name ?? one(v.contacts).phone_e164} text={`${one(v.properties).title ?? "Site visit"} · ${when(v.starts_at)}`} onClick={() => go("Site visits")} />)}
              </div>}
            </section>

            <section className="card p-5">
              <div className="mb-4"><p className="font-semibold">Recent activity</p><p className="mt-0.5 text-sm text-muted">Stage changes, AI notes and system events</p></div>
              {!activity.data ? <Skeleton style={{ height: 220 }} /> : activity.data.length === 0 ? <Empty icon={<Activity size={22} />} title="No activity yet" hint="Actions taken by the AI and your team are logged here." /> : (
                <ol className="relative max-h-[340px] space-y-4 overflow-y-auto pr-1">
                  {activity.data.slice(0, 12).map((a) => <li key={a.id} className="flex gap-3"><span className="mt-1 grid h-7 w-7 flex-none place-items-center rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><MessageCircle size={13} /></span><div className="min-w-0 text-sm"><p className="leading-5">{a.summary}</p><p className="mt-0.5 text-xs text-faint">{ACTIVITY_ICON[a.activity_type] ?? label(a.activity_type)}{one(a.contacts).full_name ? ` · ${one(a.contacts).full_name}` : ""} · {ago(a.created_at)} ago</p></div></li>)}
                </ol>
              )}
            </section>
          </div>
        </div>}
      </Async>
    </>
  );
}

function Row({ tone, tag, name, text, time, onClick }: { tone: string; tag: string; name?: string; text: string; time?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="card-flat hover-lift flex w-full items-center gap-3 p-3 text-left">
      <Avatar name={name} size={36} />
      <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><strong className="truncate text-sm">{name ?? "Unknown"}</strong><Pill tone={tone}>{tag}</Pill></div><p className="mt-0.5 truncate text-[13px] text-muted">{text}</p></div>
      {time && <span className="text-xs text-faint">{time}</span>}
    </button>
  );
}
