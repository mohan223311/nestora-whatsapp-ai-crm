"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = Record<string, any>;
export type Run = (payload: Json, after: () => void) => Promise<void>;

export const STAGES = ["new", "contacted", "qualified", "property_shared", "visit_scheduled", "negotiation", "won", "lost"];
export const STAGE_TONE: Record<string, string> = { new: "info", contacted: "info", qualified: "accent", property_shared: "accent", visit_scheduled: "warn", negotiation: "warn", won: "ok", lost: "bad" };
export const STAGE_COLOR: Record<string, string> = { new: "var(--info)", contacted: "#38bdf8", qualified: "var(--accent)", property_shared: "#c084fc", visit_scheduled: "var(--warn)", negotiation: "#fb923c", won: "var(--ok)", lost: "var(--bad)" };

export const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
export const one = (v: any) => (Array.isArray(v) ? v[0] : v) ?? {};
export const money = (n: number | null | undefined) => !n ? "—" : n >= 1e7 ? `₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1).replace(/\.0$/, "")} L` : `₹${Number(n).toLocaleString("en-IN")}`;
export const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export const clock = (iso?: string | null) => iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
export const ago = (iso?: string | null) => { if (!iso) return ""; const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
export const dayLabel = (iso: string) => { const d = new Date(iso); const t = new Date(); const y = new Date(Date.now() - 86400000); const same = (a: Date, b: Date) => a.toDateString() === b.toDateString(); return same(d, t) ? "Today" : same(d, y) ? "Yesterday" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }); };
export const dur = (sec: number | null) => sec == null ? "—" : sec < 90 ? `${sec}s` : sec < 5400 ? `${Math.round(sec / 60)} min` : `${(sec / 3600).toFixed(1)} h`;
export const initials = (name?: string | null) => (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const PALETTE = ["#7c6cf0", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#14b8a6", "#f97316", "#6366f1"];
export const colorFor = (key?: string | null) => { let h = 0; for (const c of key ?? "x") h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };

/* ---------------- data access ---------------- */
function goSignIn() {
  try {
    const last = Number(sessionStorage.getItem("ef-signin") ?? 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem("ef-signin", String(Date.now()));
  } catch { /* storage unavailable */ }
  window.location.assign("/signin-with-chatgpt?return_to=/"); // eslint-disable-line @next/next/no-location-assign-relative-destination
  return true;
}
async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = (await res.json().catch(() => ({ ok: false, error: { message: `Request failed (${res.status})` } }))) as Json;
  if (res.status === 401 && goSignIn()) return new Promise<T>(() => {});
  if (!body.ok) throw new Error(res.status === 401 ? "Sign-in required. Open /signin-with-chatgpt?return_to=/ and try again." : body.error?.message ?? "Request failed");
  return body.data as T;
}
export const api = (view: string, extra = "") => call<any>(`/api/crm?view=${view}${extra}`, { cache: "no-store" });
export const act = (payload: Json) => call<unknown>("/api/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

export function useView<T = any>(view: string, extra = "", skip = false, pollMs = 0, bump = 0) {
  const [tick, setTick] = useState(0);
  const key = `${view}${extra}`;
  const [result, setResult] = useState<{ key: string; data: T | null; error: string; at: number }>({ key: "", data: null, error: "", at: 0 });
  useEffect(() => {
    if (skip) return;
    let cancelled = false;
    api(view, extra).then(
      (data) => { if (!cancelled) setResult({ key, data, error: "", at: Date.now() }); },
      (e) => { if (!cancelled) setResult((r) => ({ key, data: r.key === key ? r.data : null, error: e instanceof Error ? e.message : "Failed", at: r.at })); },
    );
    return () => { cancelled = true; };
  }, [view, extra, skip, key, tick, bump]);
  useEffect(() => {
    if (skip || !pollMs) return;
    const id = setInterval(() => setTick((t) => t + 1), pollMs);
    return () => clearInterval(id);
  }, [skip, pollMs]);
  const settled = result.key === key;
  return { data: skip || !settled ? null : result.data, error: skip || !settled ? "" : result.error, loading: !skip && !settled, reload: () => setTick((t) => t + 1), at: result.at };
}

/* ---------------- small components ---------------- */
/** Demo-customer portraits (randomuser.me). Real WhatsApp contacts have no photo, so they keep their initials. */
const P = (g: "men" | "women", n: number) => `https://randomuser.me/api/portraits/${g}/${n}.jpg`;
export const PORTRAITS: Record<string, string> = {
  "Aarav Mehta": P("men", 32), "Sneha Reddy": P("women", 44), "Vikram Singh": P("men", 75), "Ananya Iyer": P("women", 68),
  "Rohit Sharma": P("men", 46), "Kavya Nair": P("women", 65), "Imran Khan": P("men", 22), "Meera Joshi": P("women", 26),
  "Karthik Rao": P("men", 52), "Divya Pillai": P("women", 90), "Arjun Patel": P("men", 85), "Pooja Gupta": P("women", 12),
  "Suresh Babu": P("men", 61), "Lakshmi Prasad": P("women", 79),
  "Priya Sharma": P("women", 33), "Rahul Verma": P("men", 18), "Neha Kapoor": P("women", 57),
};
export function Avatar({ name, size = 36, seed, ring }: { name?: string | null; size?: number; seed?: string | null; ring?: boolean }) {
  const src = name ? PORTRAITS[name] : undefined;
  const [bad, setBad] = useState(false);
  const showImg = !!src && !bad;
  return (
    <span className={`avatar ${ring ? "avatar-ring" : ""}`} style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36), background: showImg ? "var(--surface-3)" : colorFor(seed ?? name) }}>
      {showImg ? <img src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} style={{ width: "100%", height: "100%", borderRadius: "inherit", objectFit: "cover" }} /> : initials(name)}
    </span>
  );
}
export function Pill({ tone, children, dot }: { tone?: string; children: React.ReactNode; dot?: boolean }) {
  return <span className={`pill ${tone ? `pill-${tone}` : ""}`}>{dot && <i className="dot" />}{children}</span>;
}
export function StagePill({ stage }: { stage: string }) { return <Pill tone={STAGE_TONE[stage]}>{label(stage)}</Pill>; }

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="page-title text-[22px] font-semibold tracking-tight">{title}</h2>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Kpi({ title, value, hint, icon, tone = "accent", onClick, trend }: { title: string; value: React.ReactNode; hint?: string; icon: React.ReactNode; tone?: "accent" | "info" | "ok" | "warn" | "bad"; onClick?: () => void; trend?: React.ReactNode }) {
  const bg: Record<string, string> = { accent: "var(--accent-soft)", info: "var(--info-soft)", ok: "var(--ok-soft)", warn: "var(--warn-soft)", bad: "var(--bad-soft)" };
  const fg: Record<string, string> = { accent: "var(--accent)", info: "var(--info)", ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)" };
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} className={`card hover-lift p-4 text-left sm:p-5 ${onClick ? "" : "!transform-none"}`}>
      <div className="flex items-start justify-between"><span className="kpi-icon" style={{ background: bg[tone], color: fg[tone] }}>{icon}</span>{trend}</div>
      <p className="mt-3 text-[13px] text-muted">{title}</p>
      <div className="mt-1.5 flex items-baseline gap-2"><strong className="text-2xl font-semibold leading-none sm:text-[28px] tracking-tight">{value}</strong>{hint && <span className="text-xs text-faint">{hint}</span>}</div>
    </Tag>
  );
}

export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) { return <div className={`skeleton ${className}`} style={style} />; }
export function SkeletonGrid({ n = 4, h = 110 }: { n?: number; h?: number }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{Array.from({ length: n }, (_, i) => <Skeleton key={i} style={{ height: h }} />)}</div>;
}

export function Empty({ icon, title, hint, action }: { icon: React.ReactNode; title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="card fade-in grid place-items-center px-6 py-16 text-center">
      <span className="kpi-icon mb-4" style={{ background: "var(--accent-soft)", color: "var(--accent)", width: 52, height: 52 }}>{icon}</span>
      <p className="text-base font-semibold">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-sm text-muted">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="card fade-in flex flex-wrap items-center justify-between gap-3 p-5" style={{ borderColor: "var(--bad)" }}>
      <div><p className="font-semibold text-bad">Something went wrong</p><p className="mt-1 text-sm text-muted">{message}</p></div>
      {retry && <button className="btn" onClick={retry}>Try again</button>}
    </div>
  );
}

/** Wraps a view: skeleton while loading, error box, optional empty state, else children. */
export function Async({ loading, error, retry, skeleton, children }: { loading: boolean; error: string; retry?: () => void; skeleton?: React.ReactNode; children: React.ReactNode }) {
  if (error) return <ErrorBox message={error} retry={retry} />;
  if (loading) return <>{skeleton ?? <SkeletonGrid />}</>;
  return <div className="fade-in">{children}</div>;
}

export function Spinner() { return <Loader2 size={16} className="animate-spin" />; }

export function Field({ label: l, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-xs font-medium text-muted">{l}{children}</label>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
      <div className={`card fade-in relative w-full ${wide ? "max-w-3xl" : "max-w-lg"} p-6`} style={{ boxShadow: "var(--shadow-lg)" }}>
        <div className="mb-5 flex items-center justify-between"><h3 className="text-lg font-semibold">{title}</h3><button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

/** false on the server and during hydration, true afterwards — for anything that depends on the viewer's clock or locale. */
export function useHydrated() {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}

export function ConfirmDialog({ title, message, confirmLabel = "Delete", onConfirm, onClose }: { title: string; message: string; confirmLabel?: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-fg2">{message}</p>
      <div className="mt-6 flex justify-end gap-2"><button className="btn" onClick={onClose}>Cancel</button><button className="btn" style={{ background: "var(--bad)", color: "#fff", borderColor: "transparent" }} onClick={onConfirm}>{confirmLabel}</button></div>
    </Modal>
  );
}

export function ExportButton({ type, id, label: l = "Export CSV" }: { type: string; id?: string; label?: string }) {
  return <a className="btn" href={`/api/crm/export?type=${type}${id ? `&id=${id}` : ""}`} download>{"⬇ "}{l}</a>;
}

export function MigrationBanner({ what }: { what: string }) {
  return (
    <div className="card mb-5 p-5" style={{ borderColor: "var(--warn)", background: "var(--warn-soft)" }}>
      <p className="font-semibold text-warn">One-time database step needed for {what}</p>
      <p className="mt-1 text-sm text-fg2">Run <code className="rounded bg-surface3 px-1.5 py-0.5 text-[12.5px]">supabase/migrations/20261120230000_team_sequences_and_delete.sql</code> in the Supabase SQL editor, then refresh this page.</p>
    </div>
  );
}

export type TeamMember = { id: string; name: string; email?: string | null; role: string };
export function useTeam() {
  const t = useView<{ missing: boolean; members: TeamMember[] }>("team");
  return { members: t.data?.members ?? [], missing: !!t.data?.missing, reload: t.reload, loading: t.loading };
}

export function Switch({ checked, onChange, label: l }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={l} onClick={() => onChange(!checked)} className="relative h-6 w-11 flex-none rounded-full transition-colors" style={{ background: checked ? "var(--ok)" : "var(--surface-3)", border: "1px solid var(--line)" }}>
      <i className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left: checked ? 21 : 2 }} />
    </button>
  );
}
