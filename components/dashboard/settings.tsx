"use client";

import { Bot, Database, MessageCircle, Moon, Sparkles, Workflow } from "lucide-react";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Async, Avatar, Json, MigrationBanner, PageHeader, Pill, Run, Skeleton, label, useTeam, useView } from "./ui";

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("ef-theme", next); } catch { /* ignore */ }
}

function Row({ icon, title, detail, ok, note }: { icon: React.ReactNode; title: string; detail: string; ok: boolean | null; note?: string }) {
  return (
    <div className="flex items-center gap-4 border-b border-linesoft py-4 last:border-0">
      <span className="kpi-icon" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{icon}</span>
      <div className="min-w-0 flex-1"><p className="text-sm font-medium">{title}</p><p className="text-[13px] text-muted">{detail}</p></div>
      {ok === null ? <Pill>{note ?? "Checking…"}</Pill> : <Pill tone={ok ? "ok" : "warn"} dot>{ok ? "Connected" : "Needs setup"}</Pill>}
    </div>
  );
}

export function Settings({ run }: { run: Run }) {
  const team = useTeam();
  const [nm, setNm] = useState("");
  const [em, setEm] = useState("");
  const [role, setRole] = useState("agent");
  const info = useView<Json>("settings");
  const health = useView<Json>("health");
  const s = health.data?.services;
  return (
    <>
      <PageHeader title="Settings" subtitle="Workspace details, integrations and appearance" />
      <Async loading={info.loading && !info.data} error={info.error} retry={info.reload} skeleton={<Skeleton style={{ height: 300 }} />}>
        <div className="grid gap-5 xl:grid-cols-2">
          <section className="card p-5">
            <p className="font-semibold">Workspace</p>
            <dl className="mt-4 space-y-3 text-sm">
              {[["Business", info.data?.org?.name ?? "—"], ["Timezone", info.data?.org?.timezone ?? "Asia/Kolkata"], ["Currency", info.data?.org?.default_currency ?? "INR"], ["Visit hours", "Mon–Sat, 10:00–17:00 IST (1 hour slots)"], ["AI model", "OpenAI gpt-4o-mini via n8n"]].map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-linesoft pb-3 last:border-0"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            </dl>
            <button className="btn mt-5" onClick={toggleTheme}><Moon size={15} className="theme-light-only" /><Sparkles size={15} className="theme-dark-only" />Switch light / dark theme</button>
          </section>
          <section className="card p-5">
            <p className="font-semibold">Integrations</p>
            <Row icon={<Database size={19} />} title="Supabase database" detail="Leads, chats, properties and visits are stored here" ok={s ? s.serverDatabase === "configured" : null} />
            <Row icon={<MessageCircle size={19} />} title="WhatsApp Cloud API" detail="Sends replies, photos and buttons" ok={s ? s.whatsapp === "configured" : null} />
            <Row icon={<Workflow size={19} />} title="n8n automations" detail="AI agent, follow-up scheduler, daily digest, error alerts" ok={null} note="Managed in n8n" />
            <Row icon={<Bot size={19} />} title="AI assistant" detail="Qualifies leads, searches inventory, sends photos, books visits" ok={null} note="Runs in n8n" />
          </section>
        </div>
      </Async>
      <section className="card mt-5 p-5">
        <div className="mb-4 flex items-center justify-between"><div><p className="font-semibold">Team</p><p className="mt-0.5 text-sm text-muted">People you can assign leads to</p></div></div>
        {team.missing ? <MigrationBanner what="team members" /> : <>
          <form className="mb-5 grid gap-3 sm:grid-cols-[1fr_1fr_140px_auto]" onSubmit={(e) => { e.preventDefault(); run({ action: "create_team_member", name: nm, email: em, role }, () => { setNm(""); setEm(""); team.reload(); }); }}>
            <input required className="input" placeholder="Name" value={nm} onChange={(e) => setNm(e.target.value)} /><input type="email" className="input" placeholder="Email (optional)" value={em} onChange={(e) => setEm(e.target.value)} />
            <select className="input" value={role} onChange={(e) => setRole(e.target.value)}><option value="agent">Agent</option><option value="manager">Manager</option><option value="owner">Owner</option></select>
            <button className="btn btn-primary" type="submit"><Plus size={15} />Add</button>
          </form>
          {team.members.length === 0 ? <p className="py-6 text-center text-sm text-muted">No team members yet.</p> : <ul className="divide-y divide-linesoft">{team.members.map((m) => <li key={m.id} className="flex items-center gap-3 py-3"><Avatar name={m.name} size={36} seed={m.id} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{m.name}</p><p className="text-xs text-muted">{m.email ?? "No email"}</p></div><Pill tone={m.role === "owner" ? "accent" : m.role === "manager" ? "info" : ""}>{label(m.role)}</Pill><button className="btn btn-sm btn-ghost btn-danger" onClick={() => run({ action: "delete_team_member", memberId: m.id }, team.reload)} aria-label={`Remove ${m.name}`}><Trash2 size={14} /></button></li>)}</ul>}
        </>}
      </section>
    </>
  );
}
