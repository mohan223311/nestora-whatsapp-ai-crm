"use client";

import { BarChart3, Building2, CalendarDays, Clock3, Funnel, Inbox, LayoutDashboard, Menu, Moon, Repeat2, Send, Settings as SettingsIcon, Sun, UsersRound, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Analytics } from "@/components/dashboard/analytics";
import { BRAND, Logo } from "@/components/dashboard/brand";
import { ChatsView } from "@/components/dashboard/chats";
import { Contacts } from "@/components/dashboard/contacts";
import { Followups } from "@/components/dashboard/followups";
import { Overview } from "@/components/dashboard/overview";
import { Pipeline } from "@/components/dashboard/pipeline";
import { Properties } from "@/components/dashboard/properties";
import { LeadDrawer } from "@/components/dashboard/lead-drawer";
import { Sequences } from "@/components/dashboard/sequences";
import { Settings } from "@/components/dashboard/settings";
import { Avatar, Json, act, useView } from "@/components/dashboard/ui";
import { Visits } from "@/components/dashboard/visits";

type NavItem = { name: string; icon: LucideIcon; badge?: number };

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("ef-theme", next); } catch { /* ignore */ }
}

export default function Dashboard() {
  const [tab, setTab] = useState("Overview");
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [leadId, setLeadId] = useState("");
  const [chatFocus, setChatFocus] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const summary = useView<Json>("overview", "", false, 30000);
  const me = useView<Json>("me");
  const run = async (payload: Json, after: () => void) => { try { await act(payload); after(); } catch (e) { setNotice(e instanceof Error ? e.message : "Failed"); } };

  // mouse-following spotlight on cards
  useEffect(() => {
    const move = (e: PointerEvent) => { const c = (e.target as HTMLElement | null)?.closest?.(".card") as HTMLElement | null; if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty("--mx", `${e.clientX - r.left}px`); c.style.setProperty("--my", `${e.clientY - r.top}px`); };
    document.addEventListener("pointermove", move, { passive: true });
    return () => document.removeEventListener("pointermove", move);
  }, []);

  const d = summary.data;
  const groups: { title: string; items: NavItem[] }[] = [
    { title: "Workspace", items: [
      { name: "Overview", icon: LayoutDashboard },
      { name: "Chats", icon: Inbox, badge: d?.attention?.unanswered?.length },
      { name: "Pipeline", icon: Funnel },
      { name: "Contacts", icon: UsersRound },
    ] },
    { title: "Operations", items: [
      { name: "Properties", icon: Building2 },
      { name: "Site visits", icon: CalendarDays, badge: d?.pendingVisits },
      { name: "Follow-ups", icon: Clock3, badge: d?.pendingFollowups },
      { name: "Sequences", icon: Repeat2 },
    ] },
    { title: "Insights", items: [{ name: "Analytics", icon: BarChart3 }, { name: "Settings", icon: SettingsIcon }] },
  ];
  const go = (t: string) => { setTab(t); setOpen(false); window.scrollTo({ top: 0 }); };

  return (
    <main className="min-h-screen bg-bg text-fg">
      <div className="ambient" aria-hidden="true"><i className="orb orb-a" /><i className="orb orb-b" /><i className="orb orb-c" /></div>
      {open && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="app-layer mx-auto flex min-h-screen max-w-[1760px]">
        <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
          <div className="flex h-[72px] items-center justify-between px-5">
            <div className="flex items-center gap-3"><Logo size={40} /><div className="leading-tight"><p className="brand-text text-[16px] font-bold tracking-tight">{BRAND.name}</p><p className="text-[11px] text-muted">{BRAND.tagline}</p></div></div>
            <button className="btn btn-ghost btn-icon btn-sm lg:hidden" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={18} /></button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
            {groups.map((g) => <div key={g.title} className="mt-4 first:mt-2"><p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[.14em] text-faint">{g.title}</p>
              {g.items.map(({ name, icon: Icon, badge }) => <button key={name} onClick={() => go(name)} className={`nav-link ${tab === name ? "nav-active" : ""}`} aria-current={tab === name ? "page" : undefined}><Icon size={18} /><span>{name}</span>{badge ? <b className="nav-badge">{badge}</b> : null}</button>)}</div>)}
          </nav>
          <div className="border-t border-line p-3">
            <div className="flex items-center gap-3 rounded-xl bg-surface2 p-2.5"><Avatar name={me.data?.name ?? me.data?.email} size={36} ring /><div className="min-w-0"><p className="truncate text-[13px] font-semibold">{me.data?.name ?? "Staff"}</p><p className="truncate text-[11px] text-muted">{me.data?.email ?? ""}</p></div></div>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="topbar">
            <button className="btn btn-icon lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
            <div className="min-w-0"><p className="text-[11px] font-medium uppercase tracking-[.14em] text-faint">{BRAND.name}</p><h1 className="truncate text-[17px] font-semibold tracking-tight">{tab}</h1></div>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted sm:flex"><i className="dot live-dot" style={{ color: "var(--ok)" }} />Live</span>
              <button className="btn btn-icon" onClick={toggleTheme} aria-label="Toggle light or dark theme" title="Toggle theme"><Moon size={17} className="theme-light-only" /><Sun size={17} className="theme-dark-only" /></button>
            </div>
          </header>
          <div key={tab} className="fade-in mx-auto max-w-[1480px] p-4 sm:p-6 lg:p-8">
            {tab === "Overview" && <Overview go={go} />}
            {tab === "Chats" && <ChatsView run={run} setNotice={setNotice} focusId={chatFocus} openLead={setLeadId} />}
            {tab === "Pipeline" && <Pipeline run={run} openLead={setLeadId} refreshKey={refreshKey} />}
            {tab === "Contacts" && <Contacts run={run} openLead={setLeadId} />}
            {tab === "Properties" && <Properties run={run} />}
            {tab === "Site visits" && <Visits run={run} openLead={setLeadId} />}
            {tab === "Follow-ups" && <Followups run={run} />}
            {tab === "Sequences" && <Sequences run={run} />}
            {tab === "Analytics" && <Analytics />}
            {tab === "Settings" && <Settings run={run} />}
          </div>
        </section>
      </div>
      {leadId && <LeadDrawer leadId={leadId} run={run} onClose={() => setLeadId("")} openChat={(id) => { setChatFocus(id); go("Chats"); }} onChanged={() => setRefreshKey((k) => k + 1)} />}
      {notice && <div className="toast" role="status"><Send size={16} className="text-accent" /><span>{notice}</span><button className="btn btn-ghost btn-icon btn-sm" onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
    </main>
  );
}
