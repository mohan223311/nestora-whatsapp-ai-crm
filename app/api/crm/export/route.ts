import { ORG_ID, requireStaff } from "@/lib/crm";
import { createServiceClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
const esc = (v: unknown) => {
  let t = v === null || v === undefined ? "" : Array.isArray(v) ? v.join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Neutralise spreadsheet formula injection, but keep plain phone numbers (+91…) and negative numbers readable.
  if (/^[=+\-@\t\r]/.test(t) && !/^[+-]?\d[\d\s().-]*$/.test(t)) t = `'${t}`;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const toCsv = (cols: string[], rows: Row[]) => [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\r\n");
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as Row | undefined;
const fail = (message: string, status = 400) => Response.json({ ok: false, error: { message } }, { status });

export async function GET(request: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return fail(auth.message, auth.status);
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "";
  const sb = createServiceClient();
  let csv = "";
  if (type === "leads") {
    const { data, error } = await sb.from("leads").select("*, contacts(full_name,phone_e164,email)").eq("organization_id", ORG_ID).order("created_at", { ascending: false }).limit(5000);
    if (error) return fail(error.message);
    csv = toCsv(["name", "phone", "email", "stage", "intent", "property_type", "bedrooms", "budget_min", "budget_max", "city", "timeline", "source", "created_at"], (data ?? []).map((l: Row) => ({ ...l, name: one(l.contacts)?.full_name, phone: one(l.contacts)?.phone_e164, email: one(l.contacts)?.email, city: l.preferred_city })));
  } else if (type === "contacts") {
    const { data, error } = await sb.from("contacts").select("full_name,phone_e164,email,source,consent_status,do_not_contact,created_at").eq("organization_id", ORG_ID).order("created_at", { ascending: false }).limit(5000);
    if (error) return fail(error.message);
    csv = toCsv(["full_name", "phone_e164", "email", "source", "consent_status", "do_not_contact", "created_at"], (data ?? []) as Row[]);
  } else if (type === "properties") {
    const { data, error } = await sb.from("properties").select("*").eq("organization_id", ORG_ID).order("created_at", { ascending: false }).limit(5000);
    if (error) return fail(error.message);
    csv = toCsv(["title", "property_type", "listing_type", "status", "price", "currency", "city", "locality", "bedrooms", "bathrooms", "area_value", "area_unit", "amenities", "image_url", "created_at"], (data ?? []) as Row[]);
  } else if (type === "chat") {
    const id = url.searchParams.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Invalid conversation id");
    const { data, error } = await sb.from("messages").select("created_at,direction,message_type,body,status").eq("organization_id", ORG_ID).eq("conversation_id", id).order("created_at", { ascending: true }).limit(5000);
    if (error) return fail(error.message);
    csv = toCsv(["created_at", "direction", "message_type", "body", "status"], (data ?? []) as Row[]);
  } else {
    return fail("Unknown export type");
  }
  return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="estateflow-${type}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
}
