"use client";

import { BellOff, Search, UsersRound } from "lucide-react";
import { useState } from "react";
import { Async, Avatar, Empty, ExportButton, Json, PageHeader, Pill, Run, Skeleton, StagePill, ago, label, useView, when } from "./ui";

export function Contacts({ run, openLead }: { run: Run; openLead: (id: string) => void }) {
  const { data, error, loading, reload } = useView<Json[]>("contacts");
  const [q, setQ] = useState("");
  const shown = (data ?? []).filter((c) => !q || `${c.full_name ?? ""} ${c.phone_e164 ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title="Contacts" subtitle={data ? `${data.length} people who have messaged you or were added manually` : "Everyone you talk to"} actions={<><ExportButton type="contacts" /><div className="relative w-64"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number…" /></div></>} />
      <Async loading={loading && !data} error={error} retry={reload} skeleton={<Skeleton style={{ height: 320 }} />}>
        {data && data.length === 0 ? <Empty icon={<UsersRound size={24} />} title="No contacts yet" hint="Contacts are created automatically from WhatsApp messages." /> : (
          <section className="card table-wrap"><table className="tbl"><thead><tr><th>Contact</th><th>Stage</th><th>Handled by</th><th>Last message</th><th>Source</th><th>Messages allowed</th></tr></thead>
            <tbody>{shown.map((c) => (
              <tr key={c.id} onClick={() => c.lead && openLead(c.lead.id)} style={{ cursor: c.lead ? "pointer" : "default" }}>
                <td><div className="flex items-center gap-3"><Avatar name={c.full_name ?? c.phone_e164} size={36} seed={c.wa_id} /><div><strong className="block">{c.full_name ?? "Unknown"}</strong><span className="text-xs text-muted">{c.phone_e164}</span></div></div></td>
                <td>{c.lead ? <StagePill stage={c.lead.stage} /> : <span className="text-faint">—</span>}</td>
                <td>{c.conversation ? <Pill tone={c.conversation.ai_mode === "active" ? "ok" : "warn"} dot>{c.conversation.ai_mode === "active" ? "AI" : "Team"}</Pill> : <span className="text-faint">—</span>}</td>
                <td className="whitespace-nowrap text-muted">{c.conversation?.last_message_at ? `${ago(c.conversation.last_message_at)} ago` : when(c.created_at)}</td>
                <td className="text-muted">{label(c.source ?? "whatsapp")}</td>
                <td>
                  <button role="switch" aria-checked={!c.do_not_contact} aria-label={c.do_not_contact ? "Opted out — allow messages" : "Opt out"} onClick={(e) => { e.stopPropagation(); run({ action: "set_do_not_contact", contactId: c.id, value: !c.do_not_contact }, reload); }} className="flex items-center gap-2 text-[13px]">
                    <span className="relative h-5 w-9 rounded-full transition-colors" style={{ background: c.do_not_contact ? "var(--surface-3)" : "var(--ok)" }}><i className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all" style={{ left: c.do_not_contact ? 2 : 18 }} /></span>
                    {c.do_not_contact ? <span className="flex items-center gap-1 text-bad"><BellOff size={13} />Opted out</span> : <span className="text-muted">Allowed</span>}
                  </button>
                </td></tr>))}</tbody></table></section>)}
      </Async>
    </>
  );
}
