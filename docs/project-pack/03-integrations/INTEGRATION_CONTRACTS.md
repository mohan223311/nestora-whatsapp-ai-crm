# Integration Contracts

## Environment variables
Create `.env.example`; do not commit secrets.

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
META_APP_SECRET=
META_VERIFY_TOKEN=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_ACCOUNT_ID=
WHATSAPP_API_VERSION=
N8N_BASE_URL=
N8N_WEBHOOK_SHARED_SECRET=
OPENAI_API_KEY=
```

## Meta webhook
### GET `/api/webhooks/whatsapp`
- Validate `hub.mode`, `hub.verify_token`, `hub.challenge`.
- Return challenge only when verify token matches.
- Never expose the verify token.

### POST `/api/webhooks/whatsapp`
- Read raw body bytes.
- Verify `X-Hub-Signature-256` using HMAC SHA-256 and Meta app secret.
- Parse only after verification.
- Normalize supported message/status events.
- Persist event with provider ID/idempotency key.
- Return quickly; process asynchronously.

### Normalized inbound event
```ts
type InboundWhatsAppMessage = {
  provider: "whatsapp";
  providerMessageId: string;
  phoneNumberId: string;
  waId: string;
  displayPhoneNumber?: string;
  timestamp: string;
  messageType: "text" | "image" | "audio" | "document" | "interactive" | "unknown";
  text?: string;
  mediaId?: string;
  mimeType?: string;
  caption?: string;
};
```

## Outbound messaging service
Input:
```ts
type SendWhatsAppMessageInput = {
  organizationId: string;
  toWaId: string;
  kind: "text" | "template";
  text?: string;
  templateName?: string;
  languageCode?: string;
  components?: unknown[];
  correlationId: string;
};
```
Rules:
- Validate organization integration and destination.
- Check opt-out/suppression and policy eligibility before send.
- Use text only when allowed by current customer-service-window rules.
- Otherwise require an approved template.
- Persist queued state before network call.
- Persist provider message ID/status after response.
- Never log bearer token.

## n8n internal endpoints
Prefer narrow endpoints protected by a shared secret or signed service identity:
- `POST /api/internal/whatsapp/process-inbound`
- `POST /api/internal/ai/search-properties`
- `POST /api/internal/ai/upsert-lead`
- `POST /api/internal/ai/create-followup`
- `POST /api/internal/ai/request-appointment`
- `POST /api/internal/ai/handoff`
- `POST /api/internal/whatsapp/send`

All endpoints validate payloads with Zod (or equivalent), derive organization scope from trusted integration mapping, and return typed results.

## Suggested API response envelope
```ts
type ApiResult<T> =
  | { ok: true; data: T; requestId: string }
  | { ok: false; error: { code: string; message: string }; requestId: string };
```

## Property search contract
```ts
type PropertySearchInput = {
  organizationId: string; // resolved by trusted server, not AI/browser
  city?: string;
  localities?: string[];
  propertyType?: "apartment" | "villa" | "plot" | "commercial" | "office" | "other";
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  limit?: number; // clamp to 1..10
};
```
Return only active properties, scoped to organization. Include verified price, currency, locality, bedrooms, amenities and approved media URLs.

## Appointment booking contract
- Require a specific property or explicitly mark general consultation.
- Check staff availability and conflicts transactionally.
- Reject past times and invalid duration.
- Return offered slots; do not let the model invent availability.
- Booking is confirmed only after customer confirmation and successful database commit.
