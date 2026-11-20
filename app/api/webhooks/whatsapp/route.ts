import { createServiceClient } from "@/lib/supabase/server";

function hexToBytes(hex: string) {
  if (!/^[a-f\d]{64}$/i.test(hex)) return null;
  return Uint8Array.from(hex.match(/.{1,2}/g)!.map((part) => Number.parseInt(part, 16)));
}

async function isValidSignature(rawBody: ArrayBuffer, signature: string | null) {
  const secret = process.env.META_APP_SECRET;
  if (!secret || !signature?.startsWith("sha256=")) return false;
  const received = hexToBytes(signature.slice(7));
  if (!received) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, rawBody));
  let mismatch = expected.length ^ received.length;
  for (let index = 0; index < Math.min(expected.length, received.length); index += 1) mismatch |= expected[index] ^ received[index];
  return mismatch === 0;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("hub.mode") !== "subscribe" || url.searchParams.get("hub.verify_token") !== process.env.META_VERIFY_TOKEN) {
    return new Response("Forbidden", { status: 403 });
  }
  return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
}

export async function POST(request: Request) {
  const raw = await request.arrayBuffer();
  if (!(await isValidSignature(raw, request.headers.get("x-hub-signature-256")))) return new Response("Invalid signature", { status: 401 });
  const payload = JSON.parse(new TextDecoder().decode(raw)) as { entry?: Array<{ changes?: Array<{ value?: { metadata?: { phone_number_id?: string }; messages?: Array<{ id?: string; from?: string; timestamp?: string; type?: string; text?: { body?: string } }> } }> }> };
  const changeValue = payload.entry?.flatMap((entry) => entry.changes ?? []).map((change) => change.value)[0];
  const message = changeValue?.messages?.[0];
  const status = (changeValue as { statuses?: Array<{ id?: string; status?: "sent" | "delivered" | "read" | "failed"; errors?: Array<{ code?: number }> }> } | undefined)?.statuses?.[0];
  const phoneNumberId = payload.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id;
  if (!phoneNumberId) return Response.json({ ok: true });

  const db = createServiceClient();
  const { data: integration } = await db.from("integration_settings").select("organization_id").eq("external_phone_number_id", phoneNumberId).maybeSingle();
  if (!integration) return Response.json({ ok: true });
  const organizationId = integration.organization_id;
  if (status?.id && status.status) {
    await db.from("messages").update({ status: status.status, error_code: status.errors?.[0]?.code?.toString() ?? null }).eq("organization_id", organizationId).eq("provider_message_id", status.id);
    return Response.json({ ok: true });
  }
  if (!message?.id || !message.from) return Response.json({ ok: true });
  const { data: event, error: eventError } = await db.from("webhook_events").upsert({ organization_id: organizationId, provider: "whatsapp", provider_event_id: message.id, event_type: "message", payload, status: "processing" }, { onConflict: "provider,provider_event_id", ignoreDuplicates: true }).select("id").maybeSingle();
  if (eventError || !event) return Response.json({ ok: true }); // duplicate events are intentionally ignored
  const { data: contact, error: contactError } = await db.from("contacts").upsert({ organization_id: organizationId, wa_id: message.from, phone_e164: `+${message.from}`, source: "whatsapp" }, { onConflict: "organization_id,wa_id" }).select("id").single();
  if (contactError) throw contactError;
  const { data: conversation } = await db.from("conversations").select("id").eq("organization_id", organizationId).eq("contact_id", contact.id).eq("status", "open").maybeSingle();
  const conversationId = conversation?.id ?? (await db.from("conversations").insert({ organization_id: organizationId, contact_id: contact.id }).select("id").single()).data?.id;
  if (!conversationId) throw new Error("Unable to create conversation");
  await db.from("messages").insert({ organization_id: organizationId, conversation_id: conversationId, contact_id: contact.id, direction: "inbound", message_type: message.type ?? "unknown", body: message.text?.body ?? null, provider_message_id: message.id, status: "received", metadata: { timestamp: message.timestamp } });
  await db.from("conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
  await db.from("webhook_events").update({ status: "processed", processed_at: new Date().toISOString() }).eq("id", event.id);
  return Response.json({ ok: true });
}
