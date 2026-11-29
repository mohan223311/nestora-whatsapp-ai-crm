"use client";

import { Building2, CalendarClock, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, ExternalLink, List, MapPin, Phone, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Async, Avatar, Empty, Field, Json, Kpi, Modal, PageHeader, Pill, Run, Skeleton, clock, label, one, useView } from "./ui";

const IST = "Asia/Kolkata";
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const TONE: Record<string, string> = { requested: "warn", confirmed: "ok", completed: "info", cancelled: "bad", no_show: "bad" };
const COLOR: Record<string, string> = { requested: "var(--warn)", confirmed: "var(--ok)", completed: "var(--info)", cancelled: "var(--faint)", no_show: "var(--bad)" };
const SOFT: Record<string, string> = { requested: "var(--warn-soft)", confirmed: "var(--ok-soft)", completed: "var(--info-soft)", cancelled: "var(--surface-3)", no_show: "var(--bad-soft)" };

/* ---- date helpers (all calendar days are India time) ---- */
const ymd = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: IST });
const hourIST = (iso: string) => Number(new Date(iso).toLocaleTimeString("en-GB", { timeZone: IST, hour: "2-digit", hour12: false }).slice(0, 2)) % 24;
const addDays = (key: string, n: number) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dowMon = (key: string) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
const monthLabel = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLong = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const monthGrid = (cursor: string) => { const first = `${cursor.slice(0, 7)}-01`; const start = addDays(first, -dowMon(first)); return Array.from({ length: 42 }, (_, i) => addDays(start, i)); };
const weekDays = (cursor: string) => Array.from({ length: 7 }, (_, i) => addDays(addDays(cursor, -dowMon(cursor)), i));
const startsISO = (key: string, hour: number) => `${key}T${String(hour).padStart(2, "0")}:00:00+05:30`;
const shortTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: IST, hour: "numeric", hour12: true }).replace(" ", "").toLowerCase();
const firstName = (v: Json) => String(one(v.contacts).full_name ?? one(v.contacts).phone_e164 ?? "Visit").split(" ")[0];

function VisitModal({ visit, run, onClose, onChanged, openLead }: { visit: Json; run: Run; onClose: () => void; onChanged: () => void; openLead: (id: string) => void }) {
  const c = one(visit.contacts); const p = one(visit.properties);
  const [resched, setResched] = useState(false);
  const [day, setDay] = useState(ymd(visit.starts_at));
  const [hour, setHour] = useState(hourIST(visit.starts_at));
  const active = ["requested", "confirmed"].includes(visit.status);
  const set = (status: string) => run({ action: "set_visit_status", appointmentId: visit.id, status }, () => { onChanged(); onClose(); });
  return (
    <Modal title="Site visit" onClose={onClose}>
      <div className="flex items-center gap-3"><Avatar name={c.full_name ?? c.phone_e164} size={48} seed={c.phone_e164} /><div className="min-w-0 flex-1"><p className="text-lg font-semibold leading-tight">{c.full_name ?? c.phone_e164}</p><p className="flex items-center gap-1.5 text-[13px] text-muted"><Phone size={12} />{c.phone_e164}</p></div><Pill tone={TONE[visit.status]} dot>{label(visit.status)}</Pill></div>
      <div className="mt-5 grid gap-3 rounded-2xl border border-line bg-surface2 p-4 text-sm">
        <div className="flex items-start gap-3"><CalendarClock size={17} className="mt-0.5 text-accent" /><div><p className="font-medium">{dayLong(ymd(visit.starts_at))}</p><p className="text-muted">{clock(visit.starts_at)} – {clock(visit.ends_at)} IST</p></div></div>
        <div className="flex items-start gap-3"><Building2 size={17} className="mt-0.5 text-accent" /><div><p className="font-medium">{p.title ?? "General consultation"}</p>{(p.locality || p.city) && <p className="flex items-center gap-1 text-muted"><MapPin size={12} />{[p.locality, p.city].filter(Boolean).join(", ")}</p>}</div></div>
      </div>
      {resched && <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_140px_auto]" onSubmit={(e) => { e.preventDefault(); run({ action: "reschedule_visit", appointmentId: visit.id, startsAt: startsISO(day, hour) }, () => { onChanged(); onClose(); }); }}>
        <input type="date" required className="input" value={day} onChange={(e) => setDay(e.target.value)} />
        <select className="input" value={hour} onChange={(e) => setHour(Number(e.target.value))}>{HOURS.slice(1, 9).map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select>
        <button className="btn btn-primary" type="submit">Move</button>
      </form>}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {visit.status === "requested" && <button className="btn btn-primary" onClick={() => set("confirmed")}><Check size={15} />Confirm</button>}
        {visit.status === "confirmed" && <button className="btn btn-primary" onClick={() => set("completed")}><Check size={15} />Mark done</button>}
        {active && <button className="btn" onClick={() => setResched((v) => !v)}><CalendarClock size={15} />Reschedule</button>}
        {visit.lead_id && <button className="btn" onClick={() => { openLead(visit.lead_id); onClose(); }}><ExternalLink size={15} />Open lead</button>}
        {active && <button className="btn btn-danger ml-auto" onClick={() => set("cancelled")}><X size={15} />Cancel visit</button>}
      </div>
    </Modal>
  );
}

function ScheduleModal({ run, onClose, onChanged, visits, day0 }: { run: Run; onClose: () => void; onChanged: () => void; visits: Json[]; day0: string }) {
  const leads = useView<Json[]>("leads");
  const props = useView<Json[]>("properties");
  const [f, setF] = useState<Json>({ day: day0, hour: 11 });
  const taken = new Set(visits.filter((v) => ["requested", "confirmed"].includes(v.status) && ymd(v.starts_at) === f.day).map((v) => hourIST(v.starts_at)));
  return (
    <Modal title="Schedule a site visit" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run({ action: "create_visit", leadId: f.leadId, propertyId: f.propertyId || null, startsAt: startsISO(f.day, Number(f.hour)) }, () => { onChanged(); onClose(); }); }}>
        <Field label="Lead"><select required className="input" value={f.leadId ?? ""} onChange={(e) => setF({ ...f, leadId: e.target.value })}><option value="">Choose a lead…</option>{(leads.data ?? []).filter((l) => !["won", "lost"].includes(l.stage)).map((l) => <option key={l.id} value={l.id}>{one(l.contacts).full_name ?? one(l.contacts).phone_e164}</option>)}</select></Field>
        <Field label="Property"><select className="input" value={f.propertyId ?? ""} onChange={(e) => setF({ ...f, propertyId: e.target.value })}><option value="">General consultation</option>{(props.data ?? []).filter((p) => p.status === "available").map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date"><input required type="date" className="input" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} /></Field>
          <Field label="Time (IST)"><select className="input" value={f.hour} onChange={(e) => setF({ ...f, hour: Number(e.target.value) })}>{HOURS.slice(1, 9).map((h) => <option key={h} value={h} disabled={taken.has(h)}>{String(h).padStart(2, "0")}:00{taken.has(h) ? " — booked" : ""}</option>)}</select></Field>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit"><Plus size={15} />Schedule</button></div>
      </form>
    </Modal>
  );
}

export function Visits({ run, openLead }: { run: Run; openLead: (id: string) => void }) {
  const { data, error, loading, reload, at } = useView<Json[]>("visits", "", false, 20000);
  const [mode, setMode] = useState<"month" | "week" | "list">("month");
  const [cursor, setCursor] = useState(() => ymd(new Date()));
  const [selected, setSelected] = useState(() => ymd(new Date()));
  const [open, setOpen] = useState<Json | null>(null);
  const [adding, setAdding] = useState(false);
  const today = ymd(new Date());
  const visits = useMemo(() => data ?? [], [data]);
  const byDay = useMemo(() => { const m: Record<string, Json[]> = {}; for (const v of visits) (m[ymd(v.starts_at)] ??= []).push(v); for (const k of Object.keys(m)) m[k].sort((a, b) => a.starts_at.localeCompare(b.starts_at)); return m; }, [visits]);
  const count = (s: string) => visits.filter((v) => v.status === s).length;
  const step = (dir: number) => setCursor((c) => (mode === "month" ? addDays(`${c.slice(0, 7)}-15`, dir * 31).slice(0, 7) + "-15" : addDays(c, dir * 7)));
  const days = mode === "month" ? monthGrid(cursor) : weekDays(cursor);
  const title = mode === "month" ? monthLabel(cursor) : `${new Date(`${weekDays(cursor)[0]}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })} – ${new Date(`${weekDays(cursor)[6]}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;
  const agenda = byDay[selected] ?? [];
  const upcoming = visits.filter((v) => ["requested", "confirmed"].includes(v.status) && new Date(v.ends_at).getTime() >= at - 3600000);
  const history = visits.filter((v) => !upcoming.includes(v)).slice().reverse();
  const [listTab, setListTab] = useState("upcoming");

  const chip = (v: Json) => <button key={v.id} onClick={(e) => { e.stopPropagation(); setOpen(v); }} className="flex w-full items-center gap-1.5 truncate rounded-md px-1.5 py-[3px] text-left text-[11px] font-medium leading-tight transition-transform hover:scale-[1.02]" style={{ background: SOFT[v.status], color: COLOR[v.status], borderLeft: `3px solid ${COLOR[v.status]}`, textDecoration: v.status === "cancelled" ? "line-through" : undefined }} title={`${clock(v.starts_at)} · ${one(v.contacts).full_name}`}><span className="font-semibold tabular-nums">{shortTime(v.starts_at)}</span><span className="truncate text-fg2">{firstName(v)}</span></button>;

  return (
    <>
      <PageHeader title="Site visits" subtitle="Plan, confirm and track every property visit in one calendar"
        actions={<>
          <div className="flex rounded-xl border border-line bg-surface p-1 text-sm font-medium" role="group" aria-label="Calendar view">
            {([["month", "Month", CalendarDays], ["week", "Week", CalendarClock], ["list", "List", List]] as const).map(([k, l, Icon]) => <button key={k} onClick={() => setMode(k)} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors" style={mode === k ? { background: "var(--accent-soft)", color: "var(--accent)" } : { color: "var(--muted)" }}><Icon size={14} />{l}</button>)}
          </div>
          <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} />Schedule visit</button>
        </>} />
      {open && <VisitModal visit={open} run={run} onClose={() => setOpen(null)} onChanged={reload} openLead={openLead} />}
      {adding && <ScheduleModal run={run} onClose={() => setAdding(false)} onChanged={reload} visits={visits} day0={selected} />}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi title="Awaiting confirmation" value={count("requested")} icon={<Clock size={19} />} tone="warn" />
        <Kpi title="Confirmed" value={count("confirmed")} icon={<Check size={19} />} tone="ok" />
        <Kpi title="Completed" value={count("completed")} icon={<CalendarDays size={19} />} tone="info" />
        <Kpi title="This week" value={weekDays(today).reduce((t, d) => t + (byDay[d] ?? []).filter((v) => ["requested", "confirmed"].includes(v.status)).length, 0)} hint="active visits" icon={<CalendarClock size={19} />} tone="accent" />
      </div>

      <Async loading={loading && !data} error={error} retry={reload} skeleton={<Skeleton style={{ height: 520 }} />}>
        {mode === "list" ? (
          <>
            <div className="mb-4 inline-flex rounded-xl border border-line bg-surface p-1 text-sm font-medium">{[["upcoming", `Upcoming (${upcoming.length})`], ["history", `History (${history.length})`]].map(([k, l]) => <button key={k} onClick={() => setListTab(k)} className="rounded-lg px-4 py-1.5" style={listTab === k ? { background: "var(--accent-soft)", color: "var(--accent)" } : { color: "var(--muted)" }}>{l}</button>)}</div>
            {(listTab === "upcoming" ? upcoming : history).length === 0 ? <Empty icon={<CalendarDays size={24} />} title="No visits here" hint="When a customer picks a slot with the AI assistant, it shows up on the calendar for you to confirm." /> : (
              <div className="space-y-2.5">{(listTab === "upcoming" ? upcoming : history).map((v) => { const c = one(v.contacts); const p = one(v.properties); return (
                <button key={v.id} onClick={() => setOpen(v)} className="card hover-lift flex w-full flex-wrap items-center gap-4 p-4 text-left">
                  <div className="w-24 text-center"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{new Date(`${ymd(v.starts_at)}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</p><p className="text-lg font-semibold leading-tight">{clock(v.starts_at)}</p></div>
                  <div className="flex min-w-0 flex-1 items-center gap-3"><Avatar name={c.full_name ?? c.phone_e164} size={38} seed={c.phone_e164} /><div className="min-w-0"><strong className="block truncate text-sm">{c.full_name ?? c.phone_e164}</strong><span className="flex items-center gap-1.5 truncate text-[13px] text-muted"><Building2 size={12} />{p.title ?? "General consultation"}</span></div></div>
                  <Pill tone={TONE[v.status]} dot>{label(v.status)}</Pill></button>); })}</div>)}
          </>
        ) : (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
            <section className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
                <div className="flex items-center gap-2"><button className="btn btn-icon btn-sm" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft size={16} /></button><button className="btn btn-icon btn-sm" onClick={() => step(1)} aria-label="Next"><ChevronRight size={16} /></button><button className="btn btn-sm" onClick={() => { setCursor(today); setSelected(today); }}>Today</button><h3 className="ml-2 text-[17px] font-semibold tracking-tight">{title}</h3></div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">{["requested", "confirmed", "completed", "cancelled"].map((s) => <span key={s} className="flex items-center gap-1.5"><i className="dot" style={{ color: COLOR[s] }} />{label(s)}</span>)}</div>
              </div>

              {mode === "month" && <>
                <div className="grid grid-cols-7 border-b border-line bg-surface2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">{WEEKDAYS.map((w) => <div key={w} className="py-2.5">{w}</div>)}</div>
                <div className="grid grid-cols-7">
                  {days.map((d, i) => { const list = byDay[d] ?? []; const inMonth = d.slice(0, 7) === cursor.slice(0, 7); const sunday = i % 7 === 6; return (
                    <div key={d} role="button" tabIndex={0} onClick={() => setSelected(d)} onKeyDown={(e) => e.key === "Enter" && setSelected(d)} className="min-h-[112px] cursor-pointer border-b border-r border-linesoft p-1.5 text-left transition-colors hover:bg-surface2" style={{ background: selected === d ? "var(--accent-soft)" : sunday ? "var(--bg-soft)" : undefined, opacity: inMonth ? 1 : 0.45 }}>
                      <div className="mb-1 flex items-center justify-between px-0.5"><span className="grid h-6 min-w-6 place-items-center rounded-full px-1 text-[12px] font-semibold" style={d === today ? { background: "var(--accent)", color: "#fff" } : { color: "var(--fg-2)" }}>{Number(d.slice(8))}</span>{list.length > 0 && <span className="text-[10px] text-faint">{list.length}</span>}</div>
                      <div className="space-y-1">{list.slice(0, 3).map(chip)}{list.length > 3 && <p className="px-1 text-[11px] font-medium text-accent">+{list.length - 3} more</p>}</div>
                    </div>); })}
                </div>
              </>}

              {mode === "week" && (
                <div className="overflow-x-auto"><div className="min-w-[760px]">
                  <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))] border-b border-line bg-surface2">
                    <div />{days.map((d) => <button key={d} onClick={() => setSelected(d)} className="py-2.5 text-center"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{WEEKDAYS[dowMon(d)]}</p><p className="mx-auto mt-0.5 grid h-7 w-7 place-items-center rounded-full text-sm font-semibold" style={d === today ? { background: "var(--accent)", color: "#fff" } : selected === d ? { background: "var(--accent-soft)", color: "var(--accent)" } : {}}>{Number(d.slice(8))}</p></button>)}
                  </div>
                  {HOURS.map((h) => <div key={h} className="grid min-h-[68px] grid-cols-[58px_repeat(7,minmax(0,1fr))] border-b border-linesoft">
                    <div className="pr-2 pt-1.5 text-right text-[11px] tabular-nums text-faint">{String(h).padStart(2, "0")}:00</div>
                    {days.map((d, i) => { const list = (byDay[d] ?? []).filter((v) => hourIST(v.starts_at) === h); return (
                      <div key={d} className="space-y-1 border-l border-linesoft p-1" style={{ background: i === 6 ? "var(--bg-soft)" : undefined }}>
                        {list.map((v) => <button key={v.id} onClick={() => setOpen(v)} className="w-full rounded-lg px-2 py-1.5 text-left text-[11.5px] font-medium leading-tight transition-transform hover:scale-[1.02]" style={{ background: SOFT[v.status], color: COLOR[v.status], borderLeft: `3px solid ${COLOR[v.status]}` }}><p className="truncate font-semibold text-fg">{firstName(v)}</p><p className="truncate text-[10.5px] text-muted">{one(v.properties).title ?? "Consultation"}</p></button>)}
                      </div>); })}
                  </div>)}
                </div></div>
              )}
            </section>

            {/* day agenda */}
            <aside className="card p-5 xl:sticky xl:top-24 xl:self-start">
              <div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{selected === today ? "Today" : "Agenda"}</p><h3 className="mt-0.5 text-[17px] font-semibold leading-tight">{dayLong(selected)}</h3></div><button className="btn btn-sm btn-icon" onClick={() => setAdding(true)} aria-label="Schedule a visit on this day"><Plus size={15} /></button></div>
              {agenda.length === 0 ? <div className="mt-6 grid place-items-center rounded-xl border border-dashed border-line px-4 py-10 text-center"><CalendarDays size={26} className="text-faint" /><p className="mt-2 text-sm font-medium">No visits this day</p><p className="mt-0.5 text-xs text-muted">Click + to schedule one</p></div> : (
                <ol className="mt-5 space-y-3">{agenda.map((v) => { const c = one(v.contacts); const p = one(v.properties); return (
                  <li key={v.id}><button onClick={() => setOpen(v)} className="card-flat hover-lift flex w-full items-start gap-3 p-3 text-left" style={{ borderLeft: `3px solid ${COLOR[v.status]}` }}>
                    <div className="w-14 flex-none"><p className="text-[15px] font-semibold leading-none tabular-nums">{clock(v.starts_at)}</p><p className="mt-1 text-[10.5px] text-muted">1 hour</p></div>
                    <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><Avatar name={c.full_name ?? c.phone_e164} size={22} seed={c.phone_e164} /><strong className="truncate text-[13px]">{c.full_name ?? c.phone_e164}</strong></div><p className="mt-1.5 truncate text-[12px] text-muted">{p.title ?? "General consultation"}</p><div className="mt-2"><Pill tone={TONE[v.status]} dot>{label(v.status)}</Pill></div></div>
                  </button></li>); })}</ol>)}
            </aside>
          </div>
        )}
      </Async>
    </>
  );
}
