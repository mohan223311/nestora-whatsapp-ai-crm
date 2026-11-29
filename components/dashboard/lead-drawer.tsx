"use client";

import { Bell, MessageSquare, Plus, Save, StickyNote, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Async, Avatar, ConfirmDialog, Field, Json, MigrationBanner, Pill, Run, STAGES, Skeleton, StagePill, ago, label, money, one, useTeam, useView, when } from "./ui";

const ACT_TONE: Record<string, string> = { note: "accent", stage_change: "info", assignment: "warn", sequence_enrolled: "ok", ai_note: "accent" };

export function LeadDrawer({ leadId, onClose, run, openChat, onChanged }: { leadId: string; onClose: () => void; run: Run; openChat: (conversationId: string) => void; onChanged: () => void }) {
  const detail = useView<Json>("lead_detail", `&id=${leadId}`);
  const seqs = useView<Json>("sequences");
  const team = useTeam();
  const [tab, setTab] = useState("details");
  const [note, setNote] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [form, setForm] = useState<Json | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[data-confirm]")) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const d = detail.data;
  const lead = d?.lead;
  const contact = one(lead?.contacts);
  const f = form ?? (lead ? { name: contact.full_name ?? "", email: contact.email ?? "", intent: lead.intent ?? "buy", propertyType: lead.property_type ?? "", bedrooms: lead.bedrooms ?? "", budgetMin: lead.budget_min ?? "", budgetMax: lead.budget_max ?? "", city: lead.preferred_city ?? "", timeline: lead.timeline ?? "", stage: lead.stage } : {});
  const set = (k: string, v: string) => setForm({ ...f, [k]: v });
  const after = () => { detail.reload(); onChanged(); };
  const num = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));
  const assignee = team.members.find((m) => m.id === lead?.assigned_to);
  const enrolled = new Set((d?.followups ?? []).filter((x: Json) => x.sequence_id).map((x: Json) => x.sequence_id));

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Lead details">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <aside className="fade-in absolute inset-y-0 right-0 flex w-full max-w-[560px] flex-col border-l border-line bg-surface" style={{ boxShadow: "var(--shadow-lg)" }}>
        <div className="flex items-start justify-between gap-3 border-b border-line p-5">
          {lead ? <div className="flex items-center gap-3"><Avatar name={contact.full_name ?? contact.phone_e164} size={46} seed={contact.phone_e164} /><div><h3 className="text-lg font-semibold leading-tight">{contact.full_name ?? contact.phone_e164}</h3><p className="text-[13px] text-muted">{contact.phone_e164}{contact.email ? ` · ${contact.email}` : ""}</p><div className="mt-2 flex flex-wrap gap-1.5"><StagePill stage={lead.stage} />{assignee ? <Pill tone="info">👤 {assignee.name}</Pill> : <Pill>Unassigned</Pill>}{contact.source === "demo" && <Pill tone="warn">Demo</Pill>}</div></div></div> : <Skeleton style={{ height: 56, width: 260 }} />}
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="flex gap-1 border-b border-line px-4 pt-2 text-sm font-medium">
          {[["details", "Details"], ["notes", `Notes & activity`], ["followups", "Follow-ups"]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className="rounded-t-lg px-3 py-2.5" style={tab === k ? { color: "var(--accent)", boxShadow: "inset 0 -2px var(--accent)" } : { color: "var(--muted)" }}>{l}</button>)}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <Async loading={detail.loading && !d} error={detail.error} retry={detail.reload} skeleton={<Skeleton style={{ height: 320 }} />}>
            {d && tab === "details" && (
              <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run({ action: "update_lead", leadId, name: f.name, email: f.email, intent: f.intent, propertyType: f.propertyType || null, bedrooms: num(f.bedrooms), budgetMin: num(f.budgetMin), budgetMax: num(f.budgetMax), city: f.city, timeline: f.timeline, stage: f.stage }, () => { setForm(null); after(); }); }}>
                <Field label="Name"><input required className="input" value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
                <Field label="Email"><input type="email" className="input" value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="optional" /></Field>
                <Field label="Looking to"><select className="input" value={f.intent} onChange={(e) => set("intent", e.target.value)}>{["buy", "rent", "sell", "invest", "other"].map((i) => <option key={i} value={i}>{label(i)}</option>)}</select></Field>
                <Field label="Stage"><select className="input" value={f.stage} onChange={(e) => set("stage", e.target.value)}>{STAGES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
                <Field label="Property type"><select className="input" value={f.propertyType} onChange={(e) => set("propertyType", e.target.value)}><option value="">Any</option>{["apartment", "villa", "plot", "commercial", "office", "other"].map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></Field>
                <Field label="Bedrooms"><input type="number" min="0" max="20" className="input" value={f.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} /></Field>
                <Field label="Budget min (₹)"><input type="number" min="0" className="input" value={f.budgetMin} onChange={(e) => set("budgetMin", e.target.value)} /></Field>
                <Field label="Budget max (₹)"><input type="number" min="0" className="input" value={f.budgetMax} onChange={(e) => set("budgetMax", e.target.value)} /></Field>
                <Field label="City"><input className="input" value={f.city} onChange={(e) => set("city", e.target.value)} /></Field>
                <Field label="Timeline"><input className="input" value={f.timeline} onChange={(e) => set("timeline", e.target.value)} placeholder="e.g. within 3 months" /></Field>
                <div className="sm:col-span-2"><Field label="Assigned to">
                  {team.missing ? <MigrationBanner what="team assignment" /> : <select className="input" value={lead.assigned_to ?? ""} onChange={(e) => run({ action: "assign_lead", leadId, memberId: e.target.value || null }, after)}><option value="">Unassigned</option>{team.members.map((m) => <option key={m.id} value={m.id}>{m.name} · {label(m.role)}</option>)}</select>}
                </Field></div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                  <div className="flex gap-2">{d.conversationId && <button type="button" className="btn" onClick={() => { openChat(d.conversationId); onClose(); }}><MessageSquare size={15} />Open chat</button>}<button type="button" className="btn btn-danger" onClick={() => setConfirmDel(true)}><Trash2 size={15} />Delete</button></div>
                  <button className="btn btn-primary" type="submit"><Save size={15} />Save changes</button>
                </div>
                <p className="text-xs text-faint sm:col-span-2">Budget {lead.budget_max ? `up to ${money(lead.budget_max)}` : "not set"} · created {when(lead.created_at)}</p>
              </form>
            )}

            {d && tab === "notes" && <>
              <form className="mb-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!note.trim()) return; run({ action: "add_note", leadId, text: note }, () => { setNote(""); after(); }); }}>
                <textarea className="input !h-20 resize-none py-2.5" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note (not visible to the customer)…" maxLength={1000} />
                <button className="btn btn-primary self-end" type="submit"><Plus size={15} />Add</button>
              </form>
              {d.activities.length === 0 ? <p className="py-10 text-center text-sm text-muted">No notes or activity yet.</p> : (
                <ol className="space-y-4">{d.activities.map((a: Json) => <li key={a.id} className="flex gap-3"><span className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{a.activity_type === "note" ? <StickyNote size={14} /> : <Bell size={14} />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Pill tone={ACT_TONE[a.activity_type]}>{label(a.activity_type)}</Pill><span className="text-xs text-faint">{a.actor_type === "ai" ? "AI" : a.actor_type === "staff" ? "Team" : "System"} · {ago(a.created_at)} ago</span></div><p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{a.summary}</p></div></li>)}</ol>
              )}
            </>}

            {d && tab === "followups" && <>
              <div className="mb-5">
                <Field label="Enroll in a follow-up sequence">
                  {seqs.data?.missing ? <MigrationBanner what="sequences" /> : <select className="input" value="" onChange={(e) => e.target.value && run({ action: "enroll_lead", leadId, sequenceId: e.target.value }, after)}><option value="">Choose a sequence…</option>{(seqs.data?.sequences ?? []).filter((q: Json) => q.is_active).map((q: Json) => <option key={q.id} value={q.id} disabled={enrolled.has(q.id)}>{q.name} · {q.steps.length} steps{enrolled.has(q.id) ? " (enrolled)" : ""}</option>)}</select>}
                </Field>
                <p className="mt-2 text-xs text-faint">Messages stop automatically if the customer replies or opts out.</p>
              </div>
              {d.followups.length === 0 ? <p className="py-8 text-center text-sm text-muted">No follow-ups scheduled for this lead.</p> : (
                <ol className="space-y-3">{d.followups.map((x: Json) => <li key={x.id} className="card-flat p-3.5">
                  <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{when(x.due_at)}</span><Pill tone={{ pending: "warn", completed: "ok", failed: "bad" }[x.status as string]} dot>{label(x.status)}</Pill></div>
                  <p className="mt-1.5 text-[13px] text-muted">{x.reason}</p>
                  {x.message && <p className="mt-2 rounded-lg bg-surface3 p-2.5 text-[13px] leading-relaxed">{x.message}</p>}
                  {x.last_error && <p className="mt-2 text-xs text-bad">{label(String(x.last_error))}</p>}
                  {x.status === "pending" && x.sequence_id && <button className="btn btn-sm btn-danger mt-2" onClick={() => run({ action: "stop_sequence", leadId, sequenceId: x.sequence_id }, after)}>Stop this sequence</button>}
                </li>)}</ol>
              )}
              {d.appointments.length > 0 && <><p className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-wider text-muted">Site visits</p><ul className="space-y-2">{d.appointments.map((v: Json) => <li key={v.id} className="card-flat flex items-center justify-between p-3 text-sm"><span>{one(v.properties).title ?? "Site visit"} · {when(v.starts_at)}</span><Pill tone={{ requested: "warn", confirmed: "ok", completed: "info" }[v.status as string]}>{label(v.status)}</Pill></li>)}</ul></>}
            </>}
          </Async>
        </div>
      </aside>
      {confirmDel && <ConfirmDialog title="Delete this lead?" message="The lead, its notes and its scheduled follow-ups are removed permanently. The contact and the chat history stay." onClose={() => setConfirmDel(false)} onConfirm={() => run({ action: "delete_lead", leadId }, () => { setConfirmDel(false); onChanged(); onClose(); })} />}
    </div>
  );
}
