# System Architecture

## High-level components

```mermaid
flowchart LR
  C[Customer WhatsApp] <--> M[Meta WhatsApp Cloud API]
  M -->|Webhook| W[Webhook Receiver / n8n]
  W <--> N[n8n Orchestration]
  N <--> AI[LLM + Tool Router]
  N <--> DB[(Supabase PostgreSQL)]
  N <--> M
  U[Sales Team Browser] --> FE[Next.js CRM]
  FE -->|Auth + RLS| DB
  FE -->|Server actions/API| BE[Next.js Server]
  BE --> DB
  DB -->|Realtime| FE
  S[Supabase Storage] <--> FE
  S <--> N
```

## Responsibility boundaries
### Next.js
- UI, authentication-aware server components/actions, API routes.
- Validate user actions and authorize membership/role.
- Provide secure endpoints for operations that should not be exposed to the browser.
- Do not become a second workflow engine.

### Supabase
- Canonical data store.
- Auth and organization membership.
- RLS tenant isolation.
- Storage for property media.
- Realtime for selected dashboard updates.

### n8n
- Receive/process WhatsApp events (or call a secure webhook receiver).
- AI orchestration and tool workflows.
- Scheduled follow-up processing.
- Notifications and reporting.
- Retries and operational workflow logs.

### Meta
- WhatsApp transport, message templates and status callbacks.
- Keep phone number ID, WABA ID and access token server-side.

### AI provider
- Intent extraction, conversational response and tool selection.
- No direct unrestricted database access. All actions go through validated tools.

## Recommended request paths
- Browser reads: Supabase client with user JWT + RLS, or server-side queries.
- Sensitive writes: Next.js server route/action or n8n tool endpoint with authenticated service-to-service secret.
- Meta inbound webhook: dedicated endpoint verifies signature, stores raw event safely, then queues/forwards processing.
- n8n tool execution: call narrow internal API endpoints; do not expose a generic SQL endpoint.

## Event processing pattern
1. Verify provider signature.
2. Persist event to `webhook_events` with unique provider event/message ID.
3. Return HTTP 200 quickly after durable acceptance.
4. Process asynchronously.
5. Mark event processed/failed and retain redacted error details.
6. Retry transient failures without duplicating messages or side effects.

## Environments
- Local development: local Next.js, Supabase local or dev project, n8n dev instance, Meta test number.
- Staging: separate Supabase project, n8n credentials, Meta test configuration.
- Production: isolated project/secrets, verified domain, production WhatsApp number.
- Never reuse production customer data in development.

## Suggested repository layout

```text
src/
  app/
    (auth)/
    (dashboard)/
      overview/
      inbox/
      contacts/
      leads/
      pipeline/
      properties/
      appointments/
      follow-ups/
      analytics/
      settings/
    api/
      webhooks/whatsapp/
      integrations/whatsapp/
  components/
    ui/
    layout/
    inbox/
    contacts/
    leads/
    kanban/
    properties/
    appointments/
  lib/
    supabase/
    auth/
    permissions/
    validation/
    whatsapp/
    analytics/
  features/
    contacts/
    conversations/
    leads/
    properties/
    followups/
    appointments/
  types/
supabase/
  migrations/
  seed.sql
n8n/
  workflows/
docs/
```

## Key design choices
- Use UUID primary keys.
- Store UTC `timestamptz`; store organization timezone separately.
- Use numeric for money, never floating point.
- Store provider payloads only as needed; redact secrets and minimize PII.
- Prefer database constraints and transactions for invariants.
- Use an outbox/queue pattern for reliable outbound sends if throughput grows.
