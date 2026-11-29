import { createServiceClient, getSupabaseConfiguration } from "@/lib/supabase/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { sendWhatsAppMessage } from "@/lib/whatsapp/meta";

export const ORG_ID = process.env.ESTATEFLOW_ORG_ID ?? "a14997e9-f623-40ca-85fa-8bf8437218ec";
export const STAGES = ["new", "contacted", "qualified", "property_shared", "visit_scheduled", "negotiation", "won", "lost"] as const;
const PROPERTY_STATUSES = ["available", "reserved", "sold", "rented", "inactive"] as const;
const VISIT_STATUSES = ["confirmed", "cancelled", "completed", "no_show"] as const;
const AI_MODES = ["active", "paused", "human"] as const;

/** Staff access: a signed-in user whose email is in DASHBOARD_ALLOWED_EMAILS (comma separated). Denies everyone when unset. */
export async function requireStaff() {
  const user = await getChatGPTUser();
  if (!user) return { ok: false as const, status: 401, message: "Sign in required" };
  const allowed = (process.env.DASHBOARD_ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  // Dev convenience: the loopback mock sign-in user is accepted outside production builds only.
  const devMock = process.env.NODE_ENV !== "production" && user.email.toLowerCase() === "seedy@sites.test";
  if (!devMock && !allowed.includes(user.email.toLowerCase())) return { ok: false as const, status: 403, message: "Your account is not allowed to use this dashboard" };
  return { ok: true as const, user };
}

const isMissing = (m: string) => /does not exist|could not find the table|schema cache/i.test(m);
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const db = () => createServiceClient();
const unwrap = <T>(res: { data: T | null; error: { message: string } | null }) => {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
};

export async function loadView(view: string, params: URLSearchParams) {
  const sb = db();
  switch (view) {
    case "overview": {
      const since = new Date(Date.now() - 14 * 86400000).toISOString();
      const [leads, visits, followups, waiting, messages] = await Promise.all([
        sb.from("leads").select("id,stage,created_at,budget_max,source,preferred_city,intent").eq("organization_id", ORG_ID).limit(2000),
        sb.from("appointments").select("id,status,starts_at,contacts(full_name,phone_e164),properties(title)").eq("organization_id", ORG_ID).eq("status", "requested").order("starts_at", { ascending: true }).limit(50),
        sb.from("followups").select("id").eq("organization_id", ORG_ID).eq("status", "pending"),
        sb.from("conversations").select("id,contacts(full_name,phone_e164)").eq("organization_id", ORG_ID).eq("ai_mode", "human").eq("status", "pending"),
        sb.from("messages").select("id,direction,created_at").eq("organization_id", ORG_ID).gte("created_at", since).limit(5000),
      ]);
      const l = unwrap<Array<{ stage: string; created_at: string; budget_max: number | null; source: string | null; preferred_city: string | null; intent: string | null }>>(leads);
      const byStage: Record<string, number> = {};
      for (const st of STAGES) byStage[st] = 0;
      for (const x of l) byStage[x.stage] = (byStage[x.stage] ?? 0) + 1;
      const dayKeys: string[] = [];
      for (let i = 13; i >= 0; i -= 1) dayKeys.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
      const perDay: Record<string, number> = Object.fromEntries(dayKeys.map((d) => [d, 0]));
      for (const x of l) { const d = x.created_at.slice(0, 10); if (d in perDay) perDay[d] += 1; }
      const m = unwrap<Array<{ direction: string; created_at: string }>>(messages);
      const msgDay: Record<string, { inbound: number; outbound: number }> = Object.fromEntries(dayKeys.map((d) => [d, { inbound: 0, outbound: 0 }]));
      for (const x of m) { const d = x.created_at.slice(0, 10); if (d in msgDay) msgDay[d][x.direction as "inbound" | "outbound"] += 1; }
      const tally = (f: (r: (typeof l)[number]) => string | null) => { const t: Record<string, number> = {}; for (const r of l) { const k = f(r); if (k) t[k] = (t[k] ?? 0) + 1; } return Object.entries(t).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([name, count]) => ({ name, count })); };
      const open = l.filter((x) => !["won", "lost"].includes(x.stage));
      const v = unwrap<Array<{ id: string; starts_at: string; contacts: unknown; properties: unknown }>>(visits);
      const w = unwrap<Array<{ id: string; contacts: unknown }>>(waiting);
      const convs = (await loadView("conversations", new URLSearchParams())) as Array<{ id: string; contacts: unknown; last: { direction: string; body: string | null; created_at: string } | null }>;
      return {
        totals: { leads: l.length, open: open.length, qualified: byStage.qualified + byStage.property_shared + byStage.visit_scheduled + byStage.negotiation, won: byStage.won, lost: byStage.lost, pipelineValue: open.reduce((t, x) => t + Number(x.budget_max ?? 0), 0) },
        byStage, leadsPerDay: dayKeys.map((date) => ({ date, count: perDay[date] })),
        messagesPerDay: dayKeys.map((date) => ({ date, ...msgDay[date] })),
        bySource: tally((r) => r.source), byCity: tally((r) => r.preferred_city), byIntent: tally((r) => r.intent),
        pendingVisits: v.length, pendingFollowups: unwrap<unknown[]>(followups).length, waitingHandoffs: w.length,
        messages14d: { inbound: m.filter((x) => x.direction === "inbound").length, outbound: m.filter((x) => x.direction === "outbound").length },
        attention: {
          visits: v.slice(0, 5),
          handoffs: w.slice(0, 5),
          unanswered: convs.filter((c) => c.last?.direction === "inbound").slice(0, 5).map((c) => ({ id: c.id, contacts: c.contacts, body: c.last?.body ?? null, at: c.last?.created_at ?? null })),
        },
      };
    }
    case "leads":
      return unwrap(await sb.from("leads").select("*, contacts(full_name,phone_e164,email)").eq("organization_id", ORG_ID).order("updated_at", { ascending: false }).limit(500));
    case "lead_detail": {
      const id = params.get("id") ?? "";
      if (!isId(id)) throw new Error("Invalid lead id");
      const lead = unwrap<{ contact_id: string }>(await sb.from("leads").select("*, contacts(id,full_name,phone_e164,wa_id,email,do_not_contact,consent_status,source)").eq("id", id).eq("organization_id", ORG_ID).single());
      const [activities, followups, appointments, convo] = await Promise.all([
        sb.from("activities").select("id,activity_type,actor_type,summary,created_at").eq("organization_id", ORG_ID).eq("lead_id", id).order("created_at", { ascending: false }).limit(80),
        sb.from("followups").select("*").eq("organization_id", ORG_ID).eq("lead_id", id).order("due_at", { ascending: true }),
        sb.from("appointments").select("id,status,starts_at,properties(title)").eq("organization_id", ORG_ID).eq("lead_id", id).order("starts_at", { ascending: false }),
        sb.from("conversations").select("id").eq("organization_id", ORG_ID).eq("contact_id", lead.contact_id).limit(1).maybeSingle(),
      ]);
      return { lead, activities: unwrap(activities), followups: unwrap(followups), appointments: unwrap(appointments), conversationId: convo.data?.id ?? null };
    }
    case "team": {
      const r = await sb.from("team_members").select("*").eq("organization_id", ORG_ID).order("created_at", { ascending: true });
      if (r.error) return { missing: isMissing(r.error.message), members: [] };
      return { missing: false, members: r.data ?? [] };
    }
    case "sequences": {
      const r = await sb.from("followup_sequences").select("*").eq("organization_id", ORG_ID).order("created_at", { ascending: true });
      if (r.error) return { missing: isMissing(r.error.message), sequences: [] };
      const f = await sb.from("followups").select("sequence_id,status,lead_id").eq("organization_id", ORG_ID).not("sequence_id", "is", null).limit(5000);
      const rows = (f.data ?? []) as Array<{ sequence_id: string; status: string; lead_id: string }>;
      return { missing: false, sequences: (r.data ?? []).map((q: { id: string }) => {
        const mine = rows.filter((x) => x.sequence_id === q.id);
        return { ...q, stats: { enrolled: new Set(mine.map((x) => x.lead_id)).size, pending: mine.filter((x) => x.status === "pending").length, sent: mine.filter((x) => x.status === "completed").length, stopped: mine.filter((x) => x.status === "cancelled").length, failed: mine.filter((x) => x.status === "failed").length } };
      }) };
    }
    case "conversations": {
      type Conv = { id: string; contact_id: string; contacts: unknown } & Record<string, unknown>;
      const convs = unwrap<Conv[]>(await sb.from("conversations").select("id,contact_id,status,ai_mode,last_message_at,contacts(full_name,phone_e164,wa_id,do_not_contact)").eq("organization_id", ORG_ID).order("last_message_at", { ascending: false, nullsFirst: false }).limit(100));
      if (convs.length === 0) return [];
      const msgs = unwrap<Array<{ conversation_id: string; direction: string; body: string | null; message_type: string; status: string; created_at: string }>>(await sb.from("messages").select("conversation_id,direction,body,message_type,status,created_at").eq("organization_id", ORG_ID).in("conversation_id", convs.map((c) => c.id)).order("created_at", { ascending: false }).limit(1500));
      const last: Record<string, (typeof msgs)[number]> = {};
      const counts: Record<string, number> = {};
      for (const m of msgs) { if (!last[m.conversation_id]) last[m.conversation_id] = m; counts[m.conversation_id] = (counts[m.conversation_id] ?? 0) + 1; }
      const leads = unwrap<Array<{ contact_id: string }>>(await sb.from("leads").select("id,contact_id,stage,intent,property_type,budget_max,preferred_city,bedrooms,assigned_to").eq("organization_id", ORG_ID).in("contact_id", convs.map((c) => c.contact_id)).order("created_at", { ascending: false }));
      const leadBy: Record<string, (typeof leads)[number]> = {};
      for (const l of leads) if (!leadBy[l.contact_id]) leadBy[l.contact_id] = l;
      return convs.map((c) => ({ ...c, last: last[c.id] ?? null, messageCount: counts[c.id] ?? 0, lead: leadBy[c.contact_id] ?? null }));
    }
    case "chatstats": {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const rows = unwrap<Array<{ conversation_id: string; direction: string; created_at: string; status: string; metadata: Record<string, unknown> | null }>>(await sb.from("messages").select("conversation_id,direction,created_at,status,metadata").eq("organization_id", ORG_ID).gte("created_at", since).order("created_at", { ascending: true }).limit(5000));
      let inbound = 0, ai = 0, staff = 0, failed = 0;
      const waiting: Record<string, number> = {};
      const gaps: number[] = [];
      for (const m of rows) {
        if (m.direction === "inbound") { inbound += 1; if (!(m.conversation_id in waiting)) waiting[m.conversation_id] = new Date(m.created_at).getTime(); continue; }
        const src = String(m.metadata?.source ?? "");
        if (src.startsWith("dashboard")) staff += 1; else ai += 1;
        if (m.status === "failed") failed += 1;
        if (m.conversation_id in waiting) { gaps.push(new Date(m.created_at).getTime() - waiting[m.conversation_id]); delete waiting[m.conversation_id]; }
      }
      const avg = gaps.length ? Math.round(gaps.reduce((x, y) => x + y, 0) / gaps.length / 1000) : null;
      return { days: 7, inbound, aiReplies: ai, staffReplies: staff, failed, avgResponseSeconds: avg, unanswered: Object.keys(waiting).length };
    }
    case "thread": {
      const id = params.get("id") ?? "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid conversation id");
      return unwrap(await sb.from("messages").select("id,direction,message_type,body,media_url,status,created_at").eq("organization_id", ORG_ID).eq("conversation_id", id).order("created_at", { ascending: true }).limit(200));
    }
    case "properties":
      return unwrap(await sb.from("properties").select("*").eq("organization_id", ORG_ID).order("created_at", { ascending: false }).limit(200));
    case "visits":
      return unwrap(await sb.from("appointments").select("id,status,starts_at,ends_at,lead_id,property_id,contacts(full_name,phone_e164),properties(title,locality,city,image_url)").eq("organization_id", ORG_ID).order("starts_at", { ascending: true }).limit(500));
    case "followups":
      return unwrap(await sb.from("followups").select("*, contacts(full_name,phone_e164)").eq("organization_id", ORG_ID).order("due_at", { ascending: false }).limit(200));
    case "activity":
      return unwrap(await sb.from("activities").select("id,activity_type,actor_type,summary,created_at,contacts(full_name,phone_e164)").eq("organization_id", ORG_ID).order("created_at", { ascending: false }).limit(60));
    case "contacts": {
      const contacts = unwrap<Array<{ id: string }>>(await sb.from("contacts").select("id,full_name,phone_e164,wa_id,do_not_contact,consent_status,source,created_at").eq("organization_id", ORG_ID).order("created_at", { ascending: false }).limit(500));
      const [leads, convs] = await Promise.all([
        sb.from("leads").select("id,contact_id,stage,intent").eq("organization_id", ORG_ID).order("created_at", { ascending: false }),
        sb.from("conversations").select("id,contact_id,ai_mode,last_message_at").eq("organization_id", ORG_ID),
      ]);
      const lb: Record<string, unknown> = {}; for (const x of unwrap<Array<{ contact_id: string }>>(leads)) if (!lb[x.contact_id]) lb[x.contact_id] = x;
      const cb: Record<string, unknown> = {}; for (const x of unwrap<Array<{ contact_id: string }>>(convs)) if (!cb[x.contact_id]) cb[x.contact_id] = x;
      return contacts.map((c) => ({ ...c, lead: lb[c.id] ?? null, conversation: cb[c.id] ?? null }));
    }
    case "health": {
      const c = getSupabaseConfiguration();
      return { services: { database: c.configured ? "configured" : "needs_configuration", serverDatabase: c.serviceRoleConfigured ? "configured" : "needs_configuration", whatsapp: process.env.WHATSAPP_ACCESS_TOKEN ? "configured" : "needs_configuration" } };
    }
    case "settings": {
      const org = await sb.from("organizations").select("name,timezone,default_currency").eq("id", ORG_ID).maybeSingle();
      return { org: org.data ?? null, orgId: ORG_ID };
    }
    default:
      throw new Error("Unknown view");
  }
}

const MEDIA_BUCKET = "chat-media";
const mediaPrefix = () => `${(process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/${MEDIA_BUCKET}/`;

class MetaRejected extends Error {}

/** Sends through the n8n "Dashboard Send" workflow (n8n's WhatsApp credential). If n8n itself is unreachable
 *  (e.g. its execution quota is used up) it falls back to a direct Graph API call when WHATSAPP_ACCESS_TOKEN is set. */
async function sendOutbound(sb: ReturnType<typeof db>, waId: string, msg: { text?: string; imageUrl?: string }): Promise<string> {
  const base = process.env.N8N_BASE_URL?.replace(/\/$/, "");
  const secret = process.env.N8N_WEBHOOK_SHARED_SECRET;
  let n8nProblem = "";
  if (base && secret) {
    try {
      const res = await fetch(`${base}/webhook/estateflow-dashboard-send`, { method: "POST", headers: { "Content-Type": "application/json", "x-estateflow-secret": secret }, body: JSON.stringify(msg.imageUrl ? { to: waId, kind: "image", imageUrl: msg.imageUrl, caption: msg.text ?? "", text: msg.text || "image" } : { to: waId, kind: "text", text: msg.text }), signal: AbortSignal.timeout(30000) });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; messageId?: string; error?: string } | null;
      if (body?.ok && body.messageId) return body.messageId;
      if (body && body.ok === false && res.status === 502) throw new MetaRejected(body.error ?? "WhatsApp rejected the message");
      n8nProblem = body?.error ?? `n8n returned ${res.status}`;
    } catch (error) {
      if (error instanceof MetaRejected) throw error;
      n8nProblem = error instanceof Error ? error.message : "n8n unreachable";
    }
  }
  if (process.env.WHATSAPP_ACCESS_TOKEN) {
    const integration = await sb.from("integration_settings").select("external_phone_number_id").eq("organization_id", ORG_ID).eq("provider", "whatsapp").maybeSingle();
    const phoneId = integration.data?.external_phone_number_id ?? process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (phoneId) {
      try { return await sendWhatsAppMessage(phoneId, waId, msg.imageUrl ? { kind: "image", link: msg.imageUrl, caption: msg.text } : { kind: "text", text: msg.text ?? "" }); }
      catch (error) { throw new MetaRejected(error instanceof Error ? error.message : "WhatsApp rejected the message"); }
    }
  }
  throw new Error(`n8n unavailable: ${n8nProblem || "not configured"}`);
}

function explainSendError(message: string) {
  if (/n8n unavailable|execution limit|n8n returned|fetch failed|timed? ?out|aborted/i.test(message)) return "The n8n automation service isn't responding (on n8n cloud this usually means the monthly execution limit is used up). Upgrade or wait for the reset — or set a permanent WHATSAPP_ACCESS_TOKEN so the dashboard can send directly.";
  if (/access token|session has expired|authentication|oauth|\(#190\)|invalid token/i.test(message)) return "WhatsApp rejected the access token (expired or invalid). Refresh the token in n8n's WhatsApp credential (or WHATSAPP_ACCESS_TOKEN if n8n isn't configured).";
  if (/131047|131026|re-engagement|24 ?h|outside.*window|window/i.test(message)) return "WhatsApp only allows free-form text within 24 hours of the customer's last message. Ask the customer to message you first, then reply.";
  return `WhatsApp did not accept the message: ${message || "unknown error"}`;
}

export type Action =
  | { action: "move_lead"; leadId: string; stage: string }
  | { action: "set_ai_mode"; conversationId: string; mode: string }
  | { action: "reply"; conversationId: string; text?: string; imageUrl?: string }
  | { action: "set_property_status"; propertyId: string; status: string }
  | { action: "set_visit_status"; appointmentId: string; status: string }
  | { action: "create_followup"; leadId: string; dueAt: string; reason: string }
  | { action: "cancel_followup"; followupId: string }
  | { action: "update_property"; propertyId: string; title: string; propertyType: string; listingType: string; price: number; city: string; locality?: string; bedrooms?: number | null; imageUrl?: string }
  | { action: "update_lead"; leadId: string; name?: string; email?: string; intent?: string; propertyType?: string | null; bedrooms?: number | null; budgetMin?: number | null; budgetMax?: number | null; city?: string; timeline?: string; stage?: string }
  | { action: "add_note"; leadId: string; text: string }
  | { action: "assign_lead"; leadId: string; memberId: string | null }
  | { action: "delete_lead"; leadId: string }
  | { action: "delete_followup"; followupId: string }
  | { action: "delete_property"; propertyId: string }
  | { action: "save_sequence"; sequenceId?: string; name: string; description?: string; steps: Array<{ delay_hours: number; message: string }>; isActive: boolean; autoEnroll: boolean }
  | { action: "delete_sequence"; sequenceId: string }
  | { action: "enroll_lead"; leadId: string; sequenceId: string }
  | { action: "stop_sequence"; leadId: string; sequenceId: string }
  | { action: "create_team_member"; name: string; email?: string; role?: string }
  | { action: "delete_team_member"; memberId: string }
  | { action: "create_visit"; leadId: string; propertyId: string | null; startsAt: string }
  | { action: "reschedule_visit"; appointmentId: string; startsAt: string }
  | { action: "set_do_not_contact"; contactId: string; value: boolean }
  | { action: "create_lead"; name: string; phone: string; intent: string; city?: string; budgetMax?: number | null }
  | { action: "create_property"; title: string; propertyType: string; listingType: string; price: number; city: string; locality?: string; bedrooms?: number | null; imageUrl?: string };


function cleanProperty(a: { title: string; propertyType: string; listingType: string; price: number; city: string; locality?: string; bedrooms?: number | null; imageUrl?: string }) {
  const title = typeof a.title === "string" ? a.title.trim().slice(0, 150) : "";
  const city = typeof a.city === "string" ? a.city.trim().slice(0, 80) : "";
  const price = Number(a.price);
  const types = ["apartment", "villa", "plot", "commercial", "office", "other"];
  if (!title || !city || !Number.isFinite(price) || price < 0 || !types.includes(a.propertyType) || !["sale", "rent"].includes(a.listingType)) throw new Error("Invalid input");
  let image: string | null = null;
  if (a.imageUrl) { try { const u = new URL(a.imageUrl); if (u.protocol !== "https:") throw new Error(); image = u.toString(); } catch { throw new Error("Image URL must be a valid https link"); } }
  const beds = a.bedrooms == null || a.bedrooms === ("" as unknown) ? null : Number(a.bedrooms);
  if (beds !== null && (!Number.isInteger(beds) || beds < 0 || beds > 20)) throw new Error("Invalid bedrooms");
  return { title, property_type: a.propertyType, listing_type: a.listingType, price, currency: "INR", city, locality: a.locality?.toString().trim().slice(0, 80) || null, bedrooms: beds, image_url: image, images: image ? [image] : [] };
}

/** A closed lead (won/lost) must not receive any more automated follow-ups. */
async function stopFollowupsIfClosed(sb: ReturnType<typeof db>, leadId: string, stage: string | undefined) {
  if (stage === "won" || stage === "lost") await sb.from("followups").update({ status: "cancelled", last_error: "lead_closed" }).eq("organization_id", ORG_ID).eq("lead_id", leadId).eq("status", "pending");
}

const IST = "Asia/Kolkata";
function istParts(d: Date) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  return { hour: Number(p.find((x) => x.type === "hour")?.value ?? 0) % 24, minute: Number(p.find((x) => x.type === "minute")?.value ?? 0) };
}
function checkVisitTime(startsAt: string) {
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) throw new Error("Pick a valid date and time");
  if (d.getTime() < Date.now() - 3600000) throw new Error("That time is in the past");
  const { hour, minute } = istParts(d);
  if (minute !== 0 || hour < 8 || hour > 19) throw new Error("Visits start on the hour between 08:00 and 19:00 (India time)");
  return d;
}
const slotError = (m: string) => (/duplicate|unique/i.test(m) ? "That time slot is already booked for another visit" : m);

export async function runAction(a: Action) {
  const sb = db();
  switch (a.action) {
    case "move_lead": {
      if (!isId(a.leadId) || !(STAGES as readonly string[]).includes(a.stage)) throw new Error("Invalid input");
      const patch: Record<string, unknown> = { stage: a.stage, updated_at: new Date().toISOString() };
      if (a.stage === "lost") patch.lost_reason = "Marked lost from dashboard";
      unwrap(await sb.from("leads").update(patch).eq("id", a.leadId).eq("organization_id", ORG_ID).select("id").single());
      await stopFollowupsIfClosed(sb, a.leadId, a.stage);
      await sb.from("activities").insert({ organization_id: ORG_ID, lead_id: a.leadId, actor_type: "staff", activity_type: "stage_change", summary: `Stage changed to ${a.stage}` });
      return { ok: true };
    }
    case "set_ai_mode": {
      if (!isId(a.conversationId) || !(AI_MODES as readonly string[]).includes(a.mode)) throw new Error("Invalid input");
      unwrap(await sb.from("conversations").update({ ai_mode: a.mode, status: a.mode === "active" ? "open" : "pending", updated_at: new Date().toISOString() }).eq("id", a.conversationId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "reply": {
      const text = typeof a.text === "string" ? a.text.trim() : "";
      const imageUrl = typeof a.imageUrl === "string" && a.imageUrl ? a.imageUrl : "";
      if (!isId(a.conversationId) || (!text && !imageUrl) || text.length > 1500) throw new Error("Write a message or attach an image");
      if (imageUrl && (!imageUrl.startsWith(mediaPrefix()) || imageUrl.length > 400)) throw new Error("Attach the image again — that link isn't one of ours");
      if (imageUrl && text.length > 1000) throw new Error("Image captions can be up to 1000 characters");
      const conv = unwrap<{ id: string; contact_id: string; contacts: { wa_id: string | null; do_not_contact: boolean; source?: string | null } | { wa_id: string | null; do_not_contact: boolean; source?: string | null }[] | null }>(await sb.from("conversations").select("id,contact_id,contacts(wa_id,do_not_contact,source)").eq("id", a.conversationId).eq("organization_id", ORG_ID).single());
      const contact = Array.isArray(conv.contacts) ? conv.contacts[0] : conv.contacts;
      if (!contact?.wa_id) throw new Error("Contact has no WhatsApp number");
      if (contact.do_not_contact) throw new Error("Contact has opted out");
      if (contact.source === "demo") throw new Error("This is a demo contact — messages are not sent to demo contacts.");
      let providerId: string;
      try { providerId = await sendOutbound(sb, contact.wa_id, { text: text || undefined, imageUrl: imageUrl || undefined }); }
      catch (error) { throw new Error(explainSendError(error instanceof Error ? error.message : "")); }
      await sb.from("messages").insert({ organization_id: ORG_ID, conversation_id: conv.id, contact_id: conv.contact_id, direction: "outbound", message_type: imageUrl ? "image" : "text", body: text || null, media_url: imageUrl || null, provider_message_id: providerId, status: "sent", metadata: { source: "dashboard_staff" } });
      await sb.from("conversations").update({ ai_mode: "human", status: "open", last_message_at: new Date().toISOString() }).eq("id", conv.id);
      return { ok: true };
    }
    case "set_property_status": {
      if (!isId(a.propertyId) || !(PROPERTY_STATUSES as readonly string[]).includes(a.status)) throw new Error("Invalid input");
      unwrap(await sb.from("properties").update({ status: a.status, updated_at: new Date().toISOString() }).eq("id", a.propertyId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "set_visit_status": {
      if (!isId(a.appointmentId) || !(VISIT_STATUSES as readonly string[]).includes(a.status)) throw new Error("Invalid input");
      unwrap(await sb.from("appointments").update({ status: a.status }).eq("id", a.appointmentId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "create_followup": {
      const reason = typeof a.reason === "string" ? a.reason.trim().slice(0, 300) : "";
      const due = new Date(a.dueAt);
      if (!isId(a.leadId) || !reason || Number.isNaN(due.getTime())) throw new Error("Invalid input");
      const lead = unwrap<{ contact_id: string }>(await sb.from("leads").select("contact_id").eq("id", a.leadId).eq("organization_id", ORG_ID).single());
      unwrap(await sb.from("followups").insert({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, due_at: due.toISOString(), reason }).select("id").single());
      return { ok: true };
    }
    case "cancel_followup": {
      if (!isId(a.followupId)) throw new Error("Invalid input");
      unwrap(await sb.from("followups").update({ status: "cancelled" }).eq("id", a.followupId).eq("organization_id", ORG_ID).eq("status", "pending").select("id").single());
      return { ok: true };
    }
    case "create_property": {
      unwrap(await sb.from("properties").insert({ organization_id: ORG_ID, status: "available", ...cleanProperty(a) }).select("id").single());
      return { ok: true };
    }
    case "update_property": {
      if (!isId(a.propertyId)) throw new Error("Invalid input");
      unwrap(await sb.from("properties").update({ ...cleanProperty(a), updated_at: new Date().toISOString() }).eq("id", a.propertyId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "update_lead": {
      if (!isId(a.leadId)) throw new Error("Invalid input");
      const lead = unwrap<{ contact_id: string }>(await sb.from("leads").select("contact_id").eq("id", a.leadId).eq("organization_id", ORG_ID).single());
      const num = (v: unknown) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Error("Invalid number"); return n; };
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (a.intent !== undefined) { if (!["buy", "rent", "sell", "invest", "other"].includes(a.intent)) throw new Error("Invalid intent"); patch.intent = a.intent; }
      if (a.propertyType !== undefined) { if (a.propertyType !== null && !["apartment", "villa", "plot", "commercial", "office", "other"].includes(a.propertyType)) throw new Error("Invalid property type"); patch.property_type = a.propertyType || null; }
      if (a.stage !== undefined) { if (!(STAGES as readonly string[]).includes(a.stage)) throw new Error("Invalid stage"); patch.stage = a.stage; if (a.stage === "lost") patch.lost_reason = "Marked lost from dashboard"; }
      if (a.bedrooms !== undefined) { const n = num(a.bedrooms); if (n !== null && (!Number.isInteger(n) || n > 20)) throw new Error("Invalid bedrooms"); patch.bedrooms = n; }
      if (a.budgetMin !== undefined) patch.budget_min = num(a.budgetMin);
      if (a.budgetMax !== undefined) patch.budget_max = num(a.budgetMax);
      if (a.city !== undefined) patch.preferred_city = String(a.city).trim().slice(0, 80) || null;
      if (a.timeline !== undefined) patch.timeline = String(a.timeline).trim().slice(0, 120) || null;
      unwrap(await sb.from("leads").update(patch).eq("id", a.leadId).eq("organization_id", ORG_ID).select("id").single());
      await stopFollowupsIfClosed(sb, a.leadId, a.stage);
      const cp: Record<string, unknown> = {};
      if (a.name !== undefined) { const n = String(a.name).trim().slice(0, 120); if (!n) throw new Error("Name is required"); cp.full_name = n; }
      if (a.email !== undefined) { const e = String(a.email).trim().slice(0, 160); if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error("Invalid email"); cp.email = e || null; }
      if (Object.keys(cp).length) unwrap(await sb.from("contacts").update({ ...cp, updated_at: new Date().toISOString() }).eq("id", lead.contact_id).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "add_note": {
      const text = typeof a.text === "string" ? a.text.trim().slice(0, 1000) : "";
      if (!isId(a.leadId) || !text) throw new Error("Write a note first");
      const lead = unwrap<{ contact_id: string }>(await sb.from("leads").select("contact_id").eq("id", a.leadId).eq("organization_id", ORG_ID).single());
      unwrap(await sb.from("activities").insert({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, actor_type: "staff", activity_type: "note", summary: text }).select("id").single());
      return { ok: true };
    }
    case "assign_lead": {
      if (!isId(a.leadId) || (a.memberId !== null && !isId(a.memberId))) throw new Error("Invalid input");
      let who = "Unassigned";
      if (a.memberId) who = unwrap<{ name: string }>(await sb.from("team_members").select("name").eq("id", a.memberId).eq("organization_id", ORG_ID).single()).name;
      const lead = unwrap<{ contact_id: string }>(await sb.from("leads").update({ assigned_to: a.memberId, updated_at: new Date().toISOString() }).eq("id", a.leadId).eq("organization_id", ORG_ID).select("contact_id").single());
      await sb.from("activities").insert({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, actor_type: "staff", activity_type: "assignment", summary: a.memberId ? `Assigned to ${who}` : "Unassigned" });
      return { ok: true };
    }
    case "delete_lead": {
      if (!isId(a.leadId)) throw new Error("Invalid input");
      unwrap(await sb.from("leads").delete().eq("id", a.leadId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "delete_followup": {
      if (!isId(a.followupId)) throw new Error("Invalid input");
      unwrap(await sb.from("followups").delete().eq("id", a.followupId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "delete_property": {
      if (!isId(a.propertyId)) throw new Error("Invalid input");
      unwrap(await sb.from("properties").delete().eq("id", a.propertyId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "save_sequence": {
      const name = String(a.name ?? "").trim().slice(0, 80);
      const steps = Array.isArray(a.steps) ? a.steps : [];
      if (!name || steps.length === 0 || steps.length > 10) throw new Error("A sequence needs a name and 1–10 steps");
      const clean = steps.map((st) => {
        const delay = Number(st.delay_hours); const message = String(st.message ?? "").trim().slice(0, 600);
        if (!Number.isFinite(delay) || delay < 0 || delay > 24 * 60 || !message) throw new Error("Each step needs a delay and a message");
        return { delay_hours: delay, message };
      }).sort((x, y) => x.delay_hours - y.delay_hours);
      const row = { organization_id: ORG_ID, name, description: a.description ? String(a.description).slice(0, 300) : null, steps: clean, is_active: !!a.isActive, auto_enroll: !!a.autoEnroll };
      if (a.sequenceId) { if (!isId(a.sequenceId)) throw new Error("Invalid input"); unwrap(await sb.from("followup_sequences").update(row).eq("id", a.sequenceId).eq("organization_id", ORG_ID).select("id").single()); }
      else unwrap(await sb.from("followup_sequences").insert(row).select("id").single());
      if (row.auto_enroll) await sb.from("followup_sequences").update({ auto_enroll: false }).eq("organization_id", ORG_ID).neq("name", name); // only one auto-enroll sequence
      return { ok: true };
    }
    case "delete_sequence": {
      if (!isId(a.sequenceId)) throw new Error("Invalid input");
      await sb.from("followups").update({ status: "cancelled", last_error: "sequence_deleted" }).eq("organization_id", ORG_ID).eq("sequence_id", a.sequenceId).eq("status", "pending");
      unwrap(await sb.from("followup_sequences").delete().eq("id", a.sequenceId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "enroll_lead": {
      if (!isId(a.leadId) || !isId(a.sequenceId)) throw new Error("Invalid input");
      const seq = unwrap<{ name: string; steps: Array<{ delay_hours: number; message: string }>; is_active: boolean }>(await sb.from("followup_sequences").select("name,steps,is_active").eq("id", a.sequenceId).eq("organization_id", ORG_ID).single());
      if (!seq.is_active) throw new Error("This sequence is switched off");
      const lead = unwrap<{ contact_id: string; stage: string }>(await sb.from("leads").select("contact_id,stage").eq("id", a.leadId).eq("organization_id", ORG_ID).single());
      if (["won", "lost"].includes(lead.stage)) throw new Error("This lead is closed — reopen it before enrolling");
      const now = Date.now();
      const rows = seq.steps.map((st, i) => ({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, sequence_id: a.sequenceId, step_index: i, message: st.message, reason: `Sequence: ${seq.name} · step ${i + 1}`, due_at: new Date(now + st.delay_hours * 3600000).toISOString(), status: "pending" }));
      const res = await sb.from("followups").insert(rows).select("id");
      if (res.error) throw new Error(/duplicate|unique/i.test(res.error.message) ? "This lead is already enrolled in that sequence" : res.error.message);
      await sb.from("activities").insert({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, actor_type: "staff", activity_type: "sequence_enrolled", summary: `Enrolled in sequence “${seq.name}” (${rows.length} steps)` });
      return { ok: true };
    }
    case "stop_sequence": {
      if (!isId(a.leadId) || !isId(a.sequenceId)) throw new Error("Invalid input");
      await sb.from("followups").update({ status: "cancelled", last_error: "stopped_by_staff" }).eq("organization_id", ORG_ID).eq("lead_id", a.leadId).eq("sequence_id", a.sequenceId).eq("status", "pending");
      return { ok: true };
    }
    case "create_team_member": {
      const name = String(a.name ?? "").trim().slice(0, 80);
      if (!name) throw new Error("Name is required");
      const email = a.email ? String(a.email).trim().slice(0, 160) : null;
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Invalid email");
      unwrap(await sb.from("team_members").insert({ organization_id: ORG_ID, name, email, role: ["owner", "manager", "agent"].includes(a.role ?? "") ? a.role : "agent" }).select("id").single());
      return { ok: true };
    }
    case "delete_team_member": {
      if (!isId(a.memberId)) throw new Error("Invalid input");
      unwrap(await sb.from("team_members").delete().eq("id", a.memberId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "create_visit": {
      if (!isId(a.leadId) || (a.propertyId !== null && !isId(a.propertyId))) throw new Error("Choose a lead and a time");
      const start = checkVisitTime(a.startsAt);
      const lead = unwrap<{ contact_id: string; stage: string }>(await sb.from("leads").select("contact_id,stage").eq("id", a.leadId).eq("organization_id", ORG_ID).single());
      const res = await sb.from("appointments").insert({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, property_id: a.propertyId, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600000).toISOString(), status: "confirmed" }).select("id").single();
      if (res.error) throw new Error(slotError(res.error.message));
      if (["new", "contacted", "qualified", "property_shared"].includes(lead.stage)) { await sb.from("leads").update({ stage: "visit_scheduled", updated_at: new Date().toISOString() }).eq("id", a.leadId); }
      await sb.from("activities").insert({ organization_id: ORG_ID, lead_id: a.leadId, contact_id: lead.contact_id, actor_type: "staff", activity_type: "visit_scheduled", summary: `Site visit scheduled for ${start.toLocaleString("en-IN", { timeZone: IST, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` });
      return { ok: true };
    }
    case "reschedule_visit": {
      if (!isId(a.appointmentId)) throw new Error("Invalid input");
      const start = checkVisitTime(a.startsAt);
      const res = await sb.from("appointments").update({ starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600000).toISOString() }).eq("id", a.appointmentId).eq("organization_id", ORG_ID).in("status", ["requested", "confirmed"]).select("id").single();
      if (res.error) throw new Error(slotError(res.error.message));
      return { ok: true };
    }
    case "set_do_not_contact": {
      if (!isId(a.contactId) || typeof a.value !== "boolean") throw new Error("Invalid input");
      unwrap(await sb.from("contacts").update({ do_not_contact: a.value, consent_status: a.value ? "opted_out" : "unknown", consent_source: "dashboard", consent_recorded_at: new Date().toISOString() }).eq("id", a.contactId).eq("organization_id", ORG_ID).select("id").single());
      return { ok: true };
    }
    case "create_lead": {
      const digits = String(a.phone ?? "").replace(/\D/g, "");
      const name = String(a.name ?? "").trim().slice(0, 120);
      if (digits.length < 8 || digits.length > 15 || !name || !["buy", "rent", "sell", "invest", "other"].includes(a.intent)) throw new Error("Enter a name, a phone number with country code, and an intent");
      const budget = a.budgetMax == null || (a.budgetMax as unknown) === "" ? null : Number(a.budgetMax);
      if (budget !== null && (!Number.isFinite(budget) || budget < 0)) throw new Error("Invalid budget");
      let contact = (await sb.from("contacts").select("id").eq("organization_id", ORG_ID).eq("wa_id", digits).maybeSingle()).data;
      if (!contact) contact = unwrap<{ id: string }>(await sb.from("contacts").insert({ organization_id: ORG_ID, wa_id: digits, phone_e164: `+${digits}`, full_name: name, source: "manual" }).select("id").single());
      unwrap(await sb.from("leads").insert({ organization_id: ORG_ID, contact_id: contact.id, title: `Manual lead – ${name}`, intent: a.intent, preferred_city: a.city?.toString().trim().slice(0, 80) || null, budget_max: budget, source: "manual" }).select("id").single());
      return { ok: true };
    }
    default:
      throw new Error("Unknown action");
  }
}
