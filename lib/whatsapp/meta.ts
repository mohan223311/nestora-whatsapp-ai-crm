type WhatsAppMessage =
  | { kind: "text"; text: string }
  | { kind: "image"; link: string; caption?: string }
  | { kind: "template"; templateName: string; languageCode: string; components?: unknown[] };

function config() {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN ?? process.env.ACCESS_TOKEN;
  const apiVersion = process.env.WHATSAPP_API_VERSION ?? "v23.0";
  if (!accessToken) throw new Error("WhatsApp access token is not configured.");
  return { accessToken, apiVersion };
}

/** Sends only after the caller has checked consent and Meta messaging-window policy. */
export async function sendWhatsAppMessage(phoneNumberId: string, toWaId: string, message: WhatsAppMessage) {
  const { accessToken, apiVersion } = config();
  const payload = message.kind === "text"
    ? { messaging_product: "whatsapp", to: toWaId, type: "text", text: { body: message.text } }
    : message.kind === "image"
    ? { messaging_product: "whatsapp", to: toWaId, type: "image", image: message.caption ? { link: message.link, caption: message.caption } : { link: message.link } }
    : { messaging_product: "whatsapp", to: toWaId, type: "template", template: { name: message.templateName, language: { code: message.languageCode }, components: message.components ?? [] } };
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json() as { messages?: Array<{ id?: string }>; error?: { message?: string; code?: number } };
  if (!response.ok || !body.messages?.[0]?.id) throw new Error(body.error?.message ?? "Meta rejected the WhatsApp message.");
  return body.messages[0].id;
}
