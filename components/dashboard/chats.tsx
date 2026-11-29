"use client";

import { Bot, Check, CheckCheck, Clock, Image as ImageIcon, Loader2, MessageSquare, Paperclip, Search, Send, TriangleAlert, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Async, Avatar, Empty, ExportButton, Json, Kpi, PageHeader, Pill, Run, Skeleton, StagePill, act, ago, clock, dayLabel, dur, label, money, one, useView } from "./ui";

function Ticks({ status }: { status: string }) {
  if (status === "read") return <CheckCheck size={14} style={{ color: "var(--accent-2)" }} aria-label="read" />;
  if (status === "delivered") return <CheckCheck size={14} className="text-faint" aria-label="delivered" />;
  if (status === "sent") return <Check size={14} className="text-faint" aria-label="sent" />;
  if (status === "failed") return <TriangleAlert size={13} className="text-bad" aria-label="failed" />;
  if (status === "queued") return <Clock size={12} className="text-faint" aria-label="queued" />;
  return null;
}

export function ChatsView({ run, setNotice, focusId, openLead }: { run: Run; setNotice: (s: string) => void; focusId?: string; openLead: (id: string) => void }) {
  const list = useView<Json[]>("conversations", "", false, 8000);
  const stats = useView<Json>("chatstats", "", false, 30000);
  const [picked, setPicked] = useState("");
  const sel = picked || focusId || list.data?.find((c) => c.messageCount >= 5)?.id || list.data?.[0]?.id || "";
  const setSel = setPicked;
  const thread = useView<Json[]>("thread", `&id=${sel}`, !sel, 5000);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = (f: File | null | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setNotice("Only JPG, PNG or WebP images can be sent."); return; }
    if (f.size > 5 * 1024 * 1024) { setNotice("Image is larger than 5 MB."); return; }
    setFile(f); setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
  };
  const clearFile = () => { setFile(null); setPreview((old) => { if (old) URL.revokeObjectURL(old); return ""; }); if (fileRef.current) fileRef.current.value = ""; };
  const send = async () => {
    const t = text.trim();
    if ((!t && !file) || sending || !sel) return;
    setSending(true);
    try {
      let imageUrl: string | undefined;
      if (file) {
        const fd = new FormData(); fd.append("file", file);
        const r = await fetch("/api/crm/upload", { method: "POST", body: fd });
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; data?: { url: string } };
        if (!r.ok || !j.ok) throw new Error(j.error ?? "Image upload failed");
        imageUrl = j.data?.url;
      }
      await act({ action: "reply", conversationId: sel, text: t || undefined, imageUrl });
      setText(""); clearFile(); thread.reload(); list.reload(); setNotice(imageUrl ? "Image sent. AI is paused for this conversation." : "Sent. AI is paused for this conversation.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Could not send"); }
    finally { setSending(false); }
  };
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const endRef = useRef<HTMLDivElement>(null);
  const count = thread.data?.length ?? 0;
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [count, sel]);

  const conv = list.data?.find((c) => c.id === sel);
  const contact = one(conv?.contacts);
  const lead = conv?.lead;
  const needsReply = (c: Json) => c.last?.direction === "inbound";
  const shown = (list.data ?? []).filter((c) => {
    const ct = one(c.contacts);
    if (q && !`${ct.full_name ?? ""} ${ct.phone_e164 ?? ""} ${c.last?.body ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "ai") return c.ai_mode === "active";
    if (filter === "human") return c.ai_mode !== "active";
    if (filter === "reply") return needsReply(c);
    if (filter === "optout") return !!ct.do_not_contact;
    return true;
  });
  const FILTERS: [string, string, number][] = [["all", "All", list.data?.length ?? 0], ["reply", "Needs reply", list.data?.filter(needsReply).length ?? 0], ["ai", "AI", list.data?.filter((c) => c.ai_mode === "active").length ?? 0], ["human", "Human", list.data?.filter((c) => c.ai_mode !== "active").length ?? 0], ["optout", "Opted out", list.data?.filter((c) => one(c.contacts).do_not_contact).length ?? 0]];

  // group messages by day
  const groups: { day: string; items: Json[] }[] = [];
  for (const m of thread.data ?? []) { const d = dayLabel(m.created_at); const g = groups[groups.length - 1]; if (g && g.day === d) g.items.push(m); else groups.push({ day: d, items: [m] }); }

  return (
    <>
      <PageHeader title="Chats" subtitle="Follow every customer conversation live — AI replies, team replies and delivery status" />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi title="Conversations" value={list.data?.length ?? "—"} hint={`${list.data?.filter((c) => c.ai_mode === "active").length ?? 0} AI-handled`} icon={<MessageSquare size={19} />} />
        <Kpi title="Awaiting reply" value={stats.data?.unanswered ?? "—"} hint="last 7 days" icon={<Clock size={19} />} tone="warn" />
        <Kpi title="Avg response time" value={dur(stats.data?.avgResponseSeconds ?? null)} hint="last 7 days" icon={<Clock size={19} />} tone="info" />
        <Kpi title="AI vs team replies" value={`${stats.data?.aiReplies ?? 0} / ${stats.data?.staffReplies ?? 0}`} hint={stats.data?.failed ? `${stats.data.failed} failed` : "no failures"} icon={<Bot size={19} />} tone={stats.data?.failed ? "bad" : "ok"} />
      </div>

      <Async loading={list.loading && !list.data} error={list.error} retry={list.reload} skeleton={<Skeleton style={{ height: 560 }} />}>
        {list.data && list.data.length === 0 ? <Empty icon={<MessageSquare size={24} />} title="No conversations yet" hint="Customer chats will appear here as soon as someone messages your WhatsApp number." /> : (
          <div className="grid h-[calc(100vh-330px)] min-h-[520px] gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_290px]">
            {/* list */}
            <section className="card flex min-h-0 flex-col overflow-hidden">
              <div className="space-y-3 border-b border-line p-3">
                <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" /><input className="input !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, number, message…" /></div>
                <div className="flex flex-wrap gap-1.5">{FILTERS.map(([k, l, n]) => <button key={k} onClick={() => setFilter(k)} className={`pill !h-7 ${filter === k ? "pill-accent" : ""}`}>{l}<span className="opacity-60">{n}</span></button>)}</div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {shown.length === 0 && <p className="p-6 text-center text-sm text-muted">No chats match your filters.</p>}
                {shown.map((c) => { const ct = one(c.contacts); const active = sel === c.id; const unread = needsReply(c); return (
                  <button key={c.id} onClick={() => setSel(c.id)} className="flex w-full gap-3 border-b border-linesoft p-3.5 text-left transition-colors hover:bg-surface2" style={active ? { background: "var(--accent-soft)", boxShadow: "inset 3px 0 var(--accent)" } : undefined}>
                    <Avatar name={ct.full_name ?? ct.phone_e164} size={42} seed={ct.wa_id} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2"><strong className="truncate text-[14px]">{ct.full_name ?? ct.phone_e164 ?? "Unknown"}</strong><span className={`shrink-0 text-[11px] ${unread ? "font-semibold text-accent" : "text-faint"}`}>{ago(c.last?.created_at ?? c.last_message_at)}</span></div>
                      <div className="mt-0.5 flex items-center gap-1.5"><p className={`min-w-0 flex-1 truncate text-[13px] ${unread ? "font-medium text-fg" : "text-muted"}`}>{c.last ? `${c.last.direction === "outbound" ? "You: " : ""}${c.last.message_type === "image" ? "📷 Photo" : c.last.body ?? `[${c.last.message_type}]`}` : "No messages"}</p>{unread && <i className="dot" style={{ color: "var(--accent)" }} />}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5"><Pill tone={c.ai_mode === "active" ? "ok" : "warn"} dot>{c.ai_mode === "active" ? "AI" : c.ai_mode === "human" ? "Human" : "Paused"}</Pill>{c.lead && <StagePill stage={c.lead.stage} />}{ct.do_not_contact && <Pill tone="bad">Opted out</Pill>}</div>
                    </div>
                  </button>); })}
              </div>
            </section>

            {/* thread */}
            <section className="card flex min-h-0 flex-col overflow-hidden">
              {!sel ? <div className="grid flex-1 place-items-center p-8 text-center"><div><span className="kpi-icon mx-auto mb-4" style={{ background: "var(--accent-soft)", color: "var(--accent)", width: 56, height: 56 }}><MessageSquare size={24} /></span><p className="font-semibold">Select a conversation</p><p className="mt-1 text-sm text-muted">Messages update live — no need to refresh.</p></div></div> : <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                  <div className="flex items-center gap-3"><Avatar name={contact.full_name ?? contact.phone_e164} size={40} seed={contact.wa_id} /><div><strong className="block text-[15px] leading-tight">{contact.full_name ?? contact.phone_e164}</strong><span className="text-xs text-muted">{contact.phone_e164}{contact.do_not_contact ? " · opted out" : ""}</span></div></div>
                  <div className="flex items-center gap-2"><ExportButton type="chat" id={sel} label="Export" /><div className="flex rounded-lg border border-line bg-surface2 p-0.5 text-[13px] font-medium" role="group" aria-label="Who is replying">
                    <button onClick={() => conv?.ai_mode !== "active" && run({ action: "set_ai_mode", conversationId: sel, mode: "active" }, list.reload)} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors" style={conv?.ai_mode === "active" ? { background: "var(--ok-soft)", color: "var(--ok)" } : { color: "var(--muted)" }}><Bot size={14} />AI</button>
                    <button onClick={() => conv?.ai_mode === "active" && run({ action: "set_ai_mode", conversationId: sel, mode: "human" }, list.reload)} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors" style={conv?.ai_mode !== "active" ? { background: "var(--warn-soft)", color: "var(--warn)" } : { color: "var(--muted)" }}><UserRound size={14} />Team</button>
                  </div></div>
                </div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-4" style={{ background: "var(--bg-soft)" }}>
                  {thread.loading && !thread.data && <Skeleton style={{ height: 120 }} />}
                  {groups.map((g) => <div key={g.day} className="space-y-1.5">
                    <div className="sticky top-0 z-10 my-3 flex justify-center"><span className="rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-muted shadow-sm">{g.day}</span></div>
                    {g.items.map((m) => { const out = m.direction === "outbound"; return (
                      <div key={m.id} className={`flex ${out ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[78%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed ${out ? "bubble-out" : "bubble-in"}`}>
                          {m.message_type === "image" && (m.media_url ? <a href={m.media_url} target="_blank" rel="noreferrer"><img className="bubble-img" src={m.media_url} alt={m.body ?? "Photo"} loading="lazy" /></a> : <span className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted"><ImageIcon size={12} />Photo</span>)}
                          {m.body ?? (m.message_type === "image" && m.media_url ? null : `[${m.message_type}]`)}
                          <span className="mt-1 flex items-center justify-end gap-1 text-[10.5px] text-muted">{clock(m.created_at)}{out && <Ticks status={m.status} />}</span>
                        </div>
                      </div>); })}
                  </div>)}
                  <div ref={endRef} />
                </div>
                <form className="space-y-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                  {preview && <div className="attach-chip"><img src={preview} alt="Selected" className="h-14 w-14 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{file?.name}</p><p className="text-xs text-muted">{file ? `${(file.size / 1024).toFixed(0)} KB` : ""} · add a caption below (optional)</p></div><button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={clearFile} aria-label="Remove image"><X size={15} /></button></div>}
                  <div className="flex items-center gap-2">
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
                    <button type="button" className="btn btn-icon" onClick={() => fileRef.current?.click()} aria-label="Attach image" title="Attach image" disabled={sending}><Paperclip size={17} /></button>
                    <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={file ? "Add a caption…" : "Reply as a team member (pauses the AI)…"} maxLength={1500} onPaste={(e) => { const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); pick(f); } }} />
                    <button className="btn btn-primary btn-icon" type="submit" aria-label="Send message" disabled={sending || (!text.trim() && !file)}>{sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}</button>
                  </div>
                </form>
              </>}
            </section>

            {/* customer panel */}
            <section className="card hidden min-h-0 overflow-y-auto p-5 xl:block">
              {!sel ? <p className="text-sm text-muted">Customer details appear here.</p> : <>
                <div className="flex flex-col items-center text-center"><Avatar name={contact.full_name ?? contact.phone_e164} size={64} seed={contact.wa_id} /><p className="mt-3 font-semibold">{contact.full_name ?? "Customer"}</p><p className="text-xs text-muted">{contact.phone_e164}</p>{lead && <div className="mt-3"><StagePill stage={lead.stage} /></div>}</div>
                <p className="mb-3 mt-6 text-[11px] font-semibold uppercase tracking-wider text-muted">Requirements</p>
                {lead ? <dl className="space-y-3 text-[13px]">
                  {[["Intent", label(lead.intent ?? "—")], ["Property", lead.property_type ? label(lead.property_type) : "—"], ["Bedrooms", lead.bedrooms ? `${lead.bedrooms} BHK` : "—"], ["Budget", lead.budget_max ? `up to ${money(lead.budget_max)}` : "—"], ["City", lead.preferred_city ?? "—"]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-linesoft pb-2.5"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
                </dl> : <p className="text-sm text-muted">No lead yet.</p>}
                <p className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-wider text-muted">Conversation</p>
                <p className="text-[13px] text-muted">{conv?.messageCount ?? 0} messages · {conv?.ai_mode === "active" ? "AI is replying automatically" : "Handled by your team"}</p>
                {lead?.id && <button className="btn mt-5 w-full" onClick={() => openLead(lead.id)}>Open lead details</button>}
              </>}
            </section>
          </div>
        )}
      </Async>
    </>
  );
}
