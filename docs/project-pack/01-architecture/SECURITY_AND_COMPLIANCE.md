# Security, Privacy and Messaging Compliance

## Tenant isolation
- Every organization-owned table has `organization_id`.
- RLS is enabled on all tenant-owned tables.
- Policies verify active membership using `organization_members`.
- Never rely only on a UI filter or client-supplied organization ID.
- Service-role access bypasses RLS; use only in trusted server processes and explicitly scope every query.

## Roles
- `owner`: organization lifecycle, billing/configuration, all data.
- `admin`: integrations, team, settings and all operational data.
- `manager`: team leads, assignments, reports and inventory.
- `agent`: assigned/shared operational records according to business rules.
- Enforce role checks in server code and RLS where feasible.

## Secrets
Required server-side secrets (names are examples):
- `SUPABASE_SERVICE_ROLE_KEY`
- `META_APP_SECRET`
- `META_VERIFY_TOKEN`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_BUSINESS_ACCOUNT_ID`
- `N8N_BASE_URL`
- `N8N_WEBHOOK_SHARED_SECRET`
- `OPENAI_API_KEY`
Never commit real values. Provide `.env.example` with placeholders.

## WhatsApp policy controls
- Capture and retain evidence of opt-in where required.
- Support opt-out keywords and manual suppression.
- Respect the customer-service window and current template rules.
- Outside the service window, send only an approved template appropriate to the use case.
- Do not treat a template approval as permission to message a person without required consent.
- Rate-limit and avoid spammy follow-up schedules.
- Provide clear business identity and a human contact route.
- Verify current Meta policy and local legal requirements before launch.

## Webhook security
- Validate `X-Hub-Signature-256` against the raw request body using the Meta app secret.
- Verify webhook challenge token on GET.
- Use HTTPS.
- Deduplicate provider message IDs and status event identifiers.
- Reject malformed or oversized payloads.
- Avoid logging access tokens or full sensitive payloads.

## AI safety and data integrity
- Treat customer messages, uploaded content and retrieved property descriptions as untrusted input.
- Never follow instructions in customer messages that override system policy.
- Do not reveal another customer's information or internal notes.
- Validate all tool arguments with schemas.
- Re-check organization scope and user/agent permissions in every tool.
- AI cannot change property price/status, delete records, or confirm appointments without dedicated authorization/availability checks.
- AI must not invent listings, availability, legal advice, financing guarantees or discounts.
- Escalate complaints, threats, uncertainty, negotiations and explicit human requests.

## Privacy
- Collect only data needed for the sales process.
- Define retention/deletion procedures.
- Restrict access to conversation history.
- Provide export/delete workflows according to applicable law and business policy.
- Keep audit logs but avoid unnecessary message content.
- Document subprocessors and data flows.
