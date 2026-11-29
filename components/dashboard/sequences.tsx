"use client";

import { Pencil, Plus, Repeat2, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { Async, ConfirmDialog, Empty, Field, Json, MigrationBanner, Modal, PageHeader, Pill, Run, Skeleton, Switch, one, useView } from "./ui";

type Step = { delay_hours: number; message: string; value: number; unit: "hours" | "days" };

const toStep = (s: { delay_hours: number; message: string }): Step => s.delay_hours >= 24 && s.delay_hours % 24 === 0 ? { ...s, value: s.delay_hours / 24, unit: "days" } : { ...s, value: s.delay_hours, unit: "hours" };
const hours = (s: Step) => Math.round(Number(s.value) * (s.unit === "days" ? 24 : 1));
const delayText = (h: number) => (h === 0 ? "Immediately" : h < 24 ? `After ${h}h` : h % 24 === 0 ? `After ${h / 24} day${h / 24 > 1 ? "s" : ""}` : `After ${h}h`);

function SequenceForm({ initial, onSubmit, onCancel }: { initial?: Json; onSubmit: (v: Json) => void; onCancel: () => void }) {
  const [name, setName] = useState<string>(initial?.name ?? "");
  const [description, setDescription] = useState<string>(initial?.description ?? "");
  const [steps, setSteps] = useState<Step[]>(initial?.steps?.length ? initial.steps.map(toStep) : [{ delay_hours: 24, value: 1, unit: "days", message: "Hi {{name}}, just checking in on your property search. Shall I share a few more options?" }]);
  const [isActive, setActive] = useState<boolean>(initial?.is_active ?? true);
  const [autoEnroll, setAuto] = useState<boolean>(initial?.auto_enroll ?? false);
  const patch = (i: number, p: Partial<Step>) => setSteps((all) => all.map((s, j) => (j === i ? { ...s, ...p } : s)));
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ name, description, steps: steps.map((s) => ({ delay_hours: hours(s), message: s.message })), isActive, autoEnroll }); }}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Sequence name"><input required className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New lead nurture" /></Field><Field label="Description"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" /></Field></div>
      <div>
        <p className="mb-2 text-xs font-medium text-muted">Steps — each message is sent after its delay, counted from when the lead is enrolled</p>
        <div className="space-y-3">{steps.map((s, i) => (
          <div key={i} className="card-flat p-3.5">
            <div className="mb-2.5 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-accentsoft text-xs font-bold text-accent">{i + 1}</span><span className="text-[13px] text-muted">Send after</span>
              <input type="number" min="0" className="input input-sm !w-20" value={s.value} onChange={(e) => patch(i, { value: Number(e.target.value) })} />
              <select className="input input-sm !w-24" value={s.unit} onChange={(e) => patch(i, { unit: e.target.value as "hours" | "days" })}><option value="hours">hours</option><option value="days">days</option></select>
              {steps.length > 1 && <button type="button" className="btn btn-sm btn-ghost btn-danger ml-auto" onClick={() => setSteps((all) => all.filter((_, j) => j !== i))} aria-label="Remove step"><Trash2 size={14} /></button>}</div>
            <textarea required className="input !h-20 resize-none py-2.5" value={s.message} onChange={(e) => patch(i, { message: e.target.value })} maxLength={600} placeholder="Message text — use {{name}} for the customer's first name" />
          </div>))}</div>
        {steps.length < 10 && <button type="button" className="btn btn-sm mt-3" onClick={() => setSteps((all) => [...all, { delay_hours: 72, value: (all[all.length - 1]?.unit === "days" ? all[all.length - 1].value : 1) + 2, unit: "days", message: "" }])}><Plus size={14} />Add step</button>}
      </div>
      <div className="grid gap-3 rounded-xl border border-line p-3.5 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Active</p><p className="text-xs text-muted">Inactive sequences can&apos;t be enrolled</p></div><Switch checked={isActive} onChange={setActive} label="Active" /></div>
        <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Auto-enroll</p><p className="text-xs text-muted">New leads finishing the WhatsApp questions join automatically</p></div><Switch checked={autoEnroll} onChange={setAuto} label="Auto-enroll" /></div>
      </div>
      <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onCancel}>Cancel</button><button className="btn btn-primary" type="submit">Save sequence</button></div>
    </form>
  );
}

export function Sequences({ run }: { run: Run }) {
  const { data, error, loading, reload } = useView<Json>("sequences", "", false, 20000);
  const leads = useView<Json[]>("leads");
  const [modal, setModal] = useState<Json | "new" | null>(null);
  const [enroll, setEnroll] = useState<Json | null>(null);
  const [leadId, setLeadId] = useState("");
  const [del, setDel] = useState<Json | null>(null);
  return (
    <>
      <PageHeader title="Follow-up sequences" subtitle="Multi-step WhatsApp nudges that run automatically and stop the moment the customer replies" actions={<button className="btn btn-primary" onClick={() => setModal("new")} disabled={data?.missing}><Plus size={16} />New sequence</button>} />
      {data?.missing && <MigrationBanner what="sequences" />}
      {modal && <Modal title={modal === "new" ? "New sequence" : "Edit sequence"} onClose={() => setModal(null)} wide>
        <SequenceForm initial={modal === "new" ? undefined : modal} onCancel={() => setModal(null)} onSubmit={(v) => run({ action: "save_sequence", sequenceId: modal === "new" ? undefined : (modal as Json).id, ...v }, () => { setModal(null); reload(); })} />
      </Modal>}
      {enroll && <Modal title={`Enroll a lead in “${enroll.name}”`} onClose={() => setEnroll(null)}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run({ action: "enroll_lead", leadId, sequenceId: enroll.id }, () => { setEnroll(null); setLeadId(""); reload(); }); }}>
          <Field label="Lead"><select required className="input" value={leadId} onChange={(e) => setLeadId(e.target.value)}><option value="">Choose a lead…</option>{(leads.data ?? []).filter((l) => !["won", "lost"].includes(l.stage)).map((l) => <option key={l.id} value={l.id}>{one(l.contacts).full_name ?? one(l.contacts).phone_e164}</option>)}</select></Field>
          <p className="text-xs text-muted">{enroll.steps.length} message{enroll.steps.length > 1 ? "s" : ""} will be scheduled. They stop automatically if the customer replies or opts out.</p>
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setEnroll(null)}>Cancel</button><button className="btn btn-primary" type="submit"><UserPlus size={15} />Enroll</button></div>
        </form>
      </Modal>}
      {del && <ConfirmDialog title={`Delete “${del.name}”?`} message="Pending messages from this sequence are cancelled. Already-sent messages stay in the history." onClose={() => setDel(null)} onConfirm={() => run({ action: "delete_sequence", sequenceId: del.id }, () => { setDel(null); reload(); })} />}
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<Skeleton style={{ height: 300 }} />}>
        {data && !data.missing && data.sequences.length === 0 ? <Empty icon={<Repeat2 size={24} />} title="No sequences yet" hint="Create a drip — e.g. day 1 check-in, day 3 new listings, day 7 last nudge." action={<button className="btn btn-primary" onClick={() => setModal("new")}><Plus size={16} />New sequence</button>} /> : (
          <div className="grid gap-5 xl:grid-cols-2">
            {(data?.sequences ?? []).map((q: Json) => (
              <article key={q.id} className="card p-5" style={{ opacity: q.is_active ? 1 : 0.7 }}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="text-[17px] font-semibold">{q.name}</h3>{q.description && <p className="mt-0.5 text-[13px] text-muted">{q.description}</p>}<div className="mt-2 flex flex-wrap gap-1.5"><Pill tone={q.is_active ? "ok" : ""} dot>{q.is_active ? "Active" : "Paused"}</Pill>{q.auto_enroll && <Pill tone="accent">Auto-enroll new leads</Pill>}<Pill>{q.steps.length} steps</Pill></div></div>
                  <div className="flex gap-2"><button className="btn btn-sm" onClick={() => { setEnroll(q); setLeadId(""); }} disabled={!q.is_active}><UserPlus size={14} />Enroll</button><button className="btn btn-sm" onClick={() => setModal(q)}><Pencil size={13} />Edit</button><button className="btn btn-sm btn-danger" onClick={() => setDel(q)} aria-label="Delete sequence"><Trash2 size={14} /></button></div>
                </div>
                <ol className="relative mt-5 space-y-4 pl-7 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-line">
                  {q.steps.map((st: { delay_hours: number; message: string }, i: number) => <li key={i} className="relative"><span className="absolute -left-7 top-0.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-accent text-[11px] font-bold text-white">{i + 1}</span><p className="text-xs font-semibold uppercase tracking-wide text-accent">{delayText(st.delay_hours)}</p><p className="mt-1 rounded-xl bg-surface2 p-3 text-[13px] leading-relaxed text-fg2">{st.message}</p></li>)}
                </ol>
                <div className="mt-5 grid grid-cols-4 gap-2 border-t border-line pt-4 text-center">{[["Enrolled", q.stats.enrolled], ["Waiting", q.stats.pending], ["Sent", q.stats.sent], ["Stopped", q.stats.stopped + q.stats.failed]].map(([k, v]) => <div key={k}><p className="text-lg font-semibold">{v}</p><p className="text-[11px] text-muted">{k}</p></div>)}</div>
              </article>))}
          </div>)}
      </Async>
      <p className="mt-6 text-xs text-faint">Sequences stop automatically when the customer replies, opts out, or the lead is won or lost. WhatsApp only delivers free-form text within 24 hours of the customer&apos;s last message — outside that window Meta may refuse a step and the reason is shown on the follow-up.</p>
    </>
  );
}
