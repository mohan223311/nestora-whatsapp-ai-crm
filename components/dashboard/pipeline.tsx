"use client";

import { GripVertical, Plus, UserPlus } from "lucide-react";
import { useState } from "react";
import { Async, Avatar, Empty, ExportButton, Field, Json, Modal, PageHeader, Pill, Run, STAGES, STAGE_COLOR, Skeleton, ago, label, money, one, useTeam, useView } from "./ui";

function AddLead({ run, onClose, done }: { run: Run; onClose: () => void; done: () => void }) {
  const [f, setF] = useState<Json>({ intent: "buy" });
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Modal title="Add a lead" onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run({ action: "create_lead", name: f.name, phone: f.phone, intent: f.intent, city: f.city, budgetMax: f.budget ? Number(f.budget) : null }, done); }}>
        <Field label="Name"><input required className="input" value={f.name ?? ""} onChange={(e) => set("name", e.target.value)} placeholder="Customer name" /></Field>
        <Field label="WhatsApp number"><input required className="input" inputMode="tel" value={f.phone ?? ""} onChange={(e) => set("phone", e.target.value)} placeholder="919876543210 (with country code)" /></Field>
        <Field label="Looking to"><select className="input" value={f.intent} onChange={(e) => set("intent", e.target.value)}>{["buy", "rent", "sell", "invest", "other"].map((i) => <option key={i} value={i}>{label(i)}</option>)}</select></Field>
        <Field label="City"><input className="input" value={f.city ?? ""} onChange={(e) => set("city", e.target.value)} placeholder="Hyderabad" /></Field>
        <Field label="Max budget (₹)"><input type="number" min="0" className="input" value={f.budget ?? ""} onChange={(e) => set("budget", e.target.value)} placeholder="5000000" /></Field>
        <div className="flex items-end justify-end gap-2 sm:col-span-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" type="submit"><UserPlus size={16} />Save lead</button></div>
      </form>
    </Modal>
  );
}

export function Pipeline({ run, openLead, refreshKey }: { run: Run; openLead: (id: string) => void; refreshKey: number }) {
  const { data, error, loading, reload } = useView<Json[]>("leads", "", false, 15000, refreshKey);
  const [adding, setAdding] = useState(false);
  const [over, setOver] = useState("");
  const [drag, setDrag] = useState("");
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const team = useTeam();
  const move = (id: string, stage: string) => run({ action: "move_lead", leadId: id, stage }, reload);
  const byId = Object.fromEntries(team.members.map((m) => [m.id, m]));
  const visible = (data ?? []).filter((l) => (!who || (who === "none" ? !l.assigned_to : l.assigned_to === who)) && (!q || `${one(l.contacts).full_name ?? ""} ${one(l.contacts).phone_e164 ?? ""} ${l.preferred_city ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader title="Pipeline" subtitle="Drag a card to another column to move a lead between stages"
        actions={<><input className="input !w-48" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leads…" />{team.members.length > 0 && <select className="input !w-40" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by assignee"><option value="">Everyone</option><option value="none">Unassigned</option>{team.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}<ExportButton type="leads" /><button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} />Add lead</button></>} />
      {adding && <AddLead run={run} onClose={() => setAdding(false)} done={() => { setAdding(false); reload(); }} />}
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<div className="flex gap-4 overflow-hidden">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="w-72 shrink-0" style={{ height: 420 }} />)}</div>}>
        {data && data.length === 0 ? <Empty icon={<UserPlus size={24} />} title="No leads yet" hint="Leads are created automatically when customers message you on WhatsApp, or add one manually." action={<button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} />Add lead</button>} /> : (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {STAGES.map((stage) => {
              const items = visible.filter((l) => l.stage === stage);
              const value = items.reduce((t, l) => t + Number(l.budget_max ?? 0), 0);
              return (
                <section key={stage} onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver("")} onDrop={(e) => { e.preventDefault(); setOver(""); setDrag(""); const id = e.dataTransfer.getData("text/plain"); const lead = data?.find((l) => l.id === id); if (lead && lead.stage !== stage) move(id, stage); }}
                  className="flex w-[290px] shrink-0 flex-col rounded-2xl border bg-soft p-2.5 transition-colors" style={{ borderColor: over === stage ? STAGE_COLOR[stage] : "var(--line)", background: over === stage ? "var(--accent-soft)" : undefined, maxHeight: "calc(100vh - 220px)" }}>
                  <div className="mb-2.5 flex items-center justify-between px-1.5 pt-1">
                    <div className="flex items-center gap-2"><i className="dot" style={{ color: STAGE_COLOR[stage] }} /><span className="text-sm font-semibold">{label(stage)}</span><span className="rounded-full bg-surface3 px-2 py-0.5 text-[11px] font-semibold text-muted">{items.length}</span></div>
                    {value > 0 && <span className="text-xs text-muted">{money(value)}</span>}
                  </div>
                  <div className="min-h-24 flex-1 space-y-2.5 overflow-y-auto">
                    {items.length === 0 && <div className="grid h-24 place-items-center rounded-xl border border-dashed border-line text-xs text-faint">Drop leads here</div>}
                    {items.map((l) => { const c = one(l.contacts); return (
                      <div key={l.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", l.id); setDrag(l.id); }} onDragEnd={() => { setDrag(""); setOver(""); }}
                        onClick={() => openLead(l.id)} className="card hover-lift cursor-grab p-3.5 active:cursor-grabbing" style={{ opacity: drag === l.id ? 0.4 : 1, borderLeft: `3px solid ${STAGE_COLOR[stage]}` }}>
                        <div className="flex items-start gap-3"><Avatar name={c.full_name ?? c.phone_e164} size={34} seed={c.phone_e164} />
                          <div className="min-w-0 flex-1"><strong className="block truncate text-sm">{c.full_name ?? c.phone_e164 ?? "Unknown"}</strong><span className="text-xs text-muted">{c.phone_e164}</span></div>
                          <GripVertical size={15} className="mt-0.5 text-faint" /></div>
                        <div className="mt-3 flex flex-wrap gap-1.5">{l.intent && <Pill tone="accent">{label(l.intent)}</Pill>}{l.property_type && <Pill>{label(l.property_type)}</Pill>}{l.bedrooms ? <Pill>{l.bedrooms} BHK</Pill> : null}{l.preferred_city && <Pill>{l.preferred_city}</Pill>}</div>
                        <div className="mt-3 flex items-center justify-between text-xs"><span className="font-semibold">{l.budget_max ? `up to ${money(l.budget_max)}` : <span className="font-normal text-faint">No budget yet</span>}</span><span className="flex items-center gap-1.5 text-faint">{l.assigned_to && byId[l.assigned_to] && <Avatar name={byId[l.assigned_to].name} size={20} seed={l.assigned_to} />}{ago(l.updated_at)} ago</span></div>
                        <select className="input input-sm mt-3" value={l.stage} onClick={(e) => e.stopPropagation()} onChange={(e) => move(l.id, e.target.value)} aria-label="Move to stage">{STAGES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
                      </div>); })}
                  </div>
                </section>);
            })}
          </div>
        )}
      </Async>
    </>
  );
}
