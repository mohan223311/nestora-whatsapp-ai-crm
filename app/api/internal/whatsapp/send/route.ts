import { createServiceClient } from "@/lib/supabase/server";
import { sendWhatsAppMessage } from "@/lib/whatsapp/meta";

type Payload = { organizationId?: string; toWaId?: string; kind?: "text" | "template"; text?: string; templateName?: string; languageCode?: string; components?: unknown[]; correlationId?: string };

function authorized(request: Request) {
  const secret = process.env.N8N_WEBHOOK_SHARED_SECRET;
  return Boolean(secret && request.headers.get("x-estateflow-internal-secret") === secret);
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ ok: false, error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401 });
  const input = await request.json() as Payload;
  if (!input.organizationId || !input.toWaId || !input.kind || !input.correlationId) return Response.json({ ok: false, error: { code: "invalid_input", message: "Missing required fields" } }, { status: 400 });
  if (input.kind === "text" && !input.text) return Response.json({ ok: false, error: { code: "invalid_input", message: "Text is required" } }, { status: 400 });
  if (input.kind === "template" && (!input.templateName || !input.languageCode)) return Response.json({ ok: false, error: { code: "invalid_input", message: "Template name and language are required" } }, { status: 400 });

  const db = createServiceClient();
  const { data: integration } = await db.from("integration_settings").select("external_phone_number_id").eq("organization_id", input.organizationId).eq("provider", "whatsapp").maybeSingle();
  if (!integration?.external_phone_number_id) return Response.json({ ok: false, error: { code: "integration_missing", message: "WhatsApp integration is not configured" } }, { status: 409 });
  const { data: contact } = await db.from("contacts").select("id,do_not_contact").eq("organization_id", input.organizationId).eq("wa_id", input.toWaId).maybeSingle();
  if (!contact) return Response.json({ ok: false, error: { code: "contact_missing", message: "Contact must exist before sending" } }, { status: 404 });
  if (contact?.do_not_contact) return Response.json({ ok: false, error: { code: "suppressed", message: "Contact has opted out" } }, { status: 409 });
  const { data: existingConversation } = await db.from("conversations").select("id").eq("organization_id", input.organizationId).eq("contact_id", contact.id).eq("status", "open").maybeSingle();
  const conversationId = existingConversation?.id ?? (await db.from("conversations").insert({ organization_id: input.organizationId, contact_id: contact.id }).select("id").single()).data?.id;
  if (!conversationId) throw new Error("Unable to create conversation");
  if (input.kind === "text") {
    const { data: latestInbound } = await db.from("messages").select("created_at").eq("conversation_id", conversationId).eq("direction", "inbound").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!latestInbound || Date.now() - new Date(latestInbound.created_at).getTime() > 24 * 60 * 60 * 1000) return Response.json({ ok: false, error: { code: "outside_service_window", message: "Use an approved template outside the service window" } }, { status: 409 });
  }
  const { data: queued, error: queueError } = await db.from("messages").insert({ organization_id: input.organizationId, conversation_id: conversationId, contact_id: contact.id, direction: "outbound", message_type: input.kind, body: input.text ?? null, status: "queued", metadata: { correlation_id: input.correlationId } }).select("id").single();
  if (queueError || !queued) throw queueError ?? new Error("Unable to queue message");
  try {
    const providerMessageId = await sendWhatsAppMessage(integration.external_phone_number_id, input.toWaId, input.kind === "text" ? { kind: "text", text: input.text! } : { kind: "template", templateName: input.templateName!, languageCode: input.languageCode!, components: input.components });
    await db.from("messages").update({ provider_message_id: providerMessageId, status: "sent" }).eq("id", queued.id);
    return Response.json({ ok: true, data: { messageId: queued.id, providerMessageId: providerMessageId } });
  } catch (error) {
    await db.from("messages").update({ status: "failed", error_code: error instanceof Error ? error.message.slice(0, 300) : "meta_send_failed" }).eq("id", queued.id);
    return Response.json({ ok: false, error: { code: "meta_send_failed", message: "Message could not be sent" } }, { status: 502 });
  }
}
