"use client";

import { AlarmClock, CircleCheck, CircleX, Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Async, Avatar, Empty, Field, Json, Kpi, Modal, PageHeader, Pill, Run, Skeleton, label, one, useView, when } from "./ui";

const TONE: Record<string, string> = { pending: "warn", processing: "info", completed: "ok", cancelled: "", failed: "bad" };
const REASON: Record<string, string> = { customer_replied: "Customer replied — sequence stopped", opted_out: "Customer opted out", lead_closed: "Lead closed", stopped_by_staff: "Stopped by team", demo_contact: "Demo contact — never sent", sequence_deleted: "Sequence deleted" };

export function Followups({ run }: { run: Run }) {
  const { data, error, loading, reload } = useView<Json[]>("followups", "", false, 20000);
  const leads = useView<Json[]>("leads");
  const seqs = useView<Json>("sequences");
  const seqName: Record<string, string> = Object.fromEntries((seqs.data?.sequences ?? []).map((q: Json) => [q.id, q.name]));
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Json>({});
  const count = (s: string) => (data ?? []).filter((x) => x.status === s).length;
  return (
    <>
      <PageHeader title="Follow-ups" subtitle="Scheduled WhatsApp nudges. The scheduler checks every 5 minutes and sends when a follow-up is due." actions={<button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} />Schedule follow-up</button>} />
      {open && <Modal title="Schedule a follow-up" onClose={() => setOpen(false)}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run({ action: "create_followup", leadId: f.leadId, dueAt: new Date(f.dueAt).toISOString(), reason: f.reason }, () => { setOpen(false); setF({}); reload(); }); }}>
          <Field label="Lead"><select required className="input" value={f.leadId ?? ""} onChange={(e) => setF({ ...f, leadId: e.target.value })}><option value="">Choose a lead…</option>{leads.data?.map((l) => <option key={l.id} value={l.id}>{one(l.contacts).full_name ?? one(l.contacts).phone_e164 ?? l.id}</option>)}</select></Field>
          <Field label="Send at"><input required type="datetime-local" className="input" value={f.dueAt ?? ""} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></Field>
          <Field label="Reason (internal)"><input required className="input" maxLength={300} value={f.reason ?? ""} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Check if they liked the villas" /></Field>
          <p className="text-xs text-muted">For a multi-step drip, enroll the lead in a sequence instead (Sequences page). WhatsApp only delivers free-form text within 24 hours of the customer&apos;s last message.</p>
          <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit">Schedule</button></div>
        </form>
      </Modal>}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi title="Pending" value={count("pending")} icon={<AlarmClock size={19} />} tone="warn" />
        <Kpi title="Sent" value={count("completed")} icon={<CircleCheck size={19} />} tone="ok" />
        <Kpi title="Failed" value={count("failed")} icon={<TriangleAlert size={19} />} tone="bad" />
        <Kpi title="Stopped / cancelled" value={count("cancelled")} icon={<CircleX size={19} />} tone="info" />
      </div>
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<Skeleton style={{ height: 280 }} />}>
        {data && data.length === 0 ? <Empty icon={<AlarmClock size={24} />} title="No follow-ups yet" hint="The AI creates them when a customer agrees to be contacted later, or schedule one yourself." action={<button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} />Schedule follow-up</button>} /> : (
          <section className="card table-wrap">
            <table className="tbl">
              <thead><tr><th>Due</th><th>Contact</th><th>Message</th><th>Status</th><th>Details</th><th /></tr></thead>
              <tbody>{data?.map((x) => { const c = one(x.contacts); return (
                <tr key={x.id}>
                  <td className="whitespace-nowrap">{when(x.due_at)}</td>
                  <td><div className="flex items-center gap-2.5"><Avatar name={c.full_name ?? c.phone_e164} size={30} seed={c.phone_e164} /><span className="font-medium">{c.full_name ?? c.phone_e164}</span></div></td>
                  <td className="max-w-[340px] text-fg2"><div className="flex items-center gap-2">{x.sequence_id && <Pill tone="accent">{seqName[x.sequence_id] ?? "Sequence"} · step {(x.step_index ?? 0) + 1}</Pill>}<p className="min-w-0 truncate" title={x.message ?? x.reason}>{x.sequence_id ? x.message : x.reason}</p></div></td>
                  <td><Pill tone={TONE[x.status]} dot>{label(x.status)}</Pill></td>
                  <td className="max-w-[240px] truncate text-xs text-muted" title={x.last_error ?? ""}>{x.last_error ? (REASON[x.last_error] ?? x.last_error) : x.attempts ? `${x.attempts} attempt${x.attempts > 1 ? "s" : ""}` : ""}</td>
                  <td className="whitespace-nowrap text-right">{x.status === "pending" ? <button className="btn btn-sm btn-danger" onClick={() => run({ action: "cancel_followup", followupId: x.id }, reload)}>Cancel</button> : <button className="btn btn-sm btn-ghost btn-danger" onClick={() => run({ action: "delete_followup", followupId: x.id }, reload)} aria-label="Delete follow-up">✕</button>}</td>
                </tr>); })}</tbody>
            </table>
          </section>)}
      </Async>
    </>
  );
}
