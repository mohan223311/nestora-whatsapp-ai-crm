# Codex instructions — EstateFlow AI

You are implementing EstateFlow AI, a multi-tenant real estate WhatsApp CRM. Follow `/docs` specifications (or the project-pack paths if copied elsewhere) as the source of truth.

## Working method
1. Inspect the existing repository before changing anything.
2. Identify the current framework, package manager, conventions and tests. Preserve working patterns unless there is a strong reason to change.
3. Read the PRD, architecture, data model, security rules and the current milestone before coding.
4. Implement only the requested milestone. Do not silently skip requirements or invent provider credentials.
5. Prefer small, reviewable changes. Do not create a giant monolithic file.
6. Add/update tests, run lint, typecheck and tests, and report exact results.
7. If a requirement is ambiguous or conflicts with existing code, explain the issue and ask before making a risky assumption.
8. Never claim an integration works without credentials and a real or mocked integration test.

## Architecture constraints
- Next.js App Router + TypeScript for web UI and server endpoints.
- Supabase PostgreSQL is canonical persistent storage.
- Supabase Auth authenticates dashboard users.
- Enforce tenant isolation with RLS and server-side authorization.
- n8n handles asynchronous orchestration and scheduled automations.
- Meta WhatsApp Cloud API is accessed server-side or through n8n; secrets never reach the browser.
- AI tool calls are schema-validated and permission-checked.
- Keep provider adapters isolated so API versions can be changed without rewriting business logic.

## Security constraints
- Never use a service-role key in client-side code.
- Never trust `organization_id`, role, lead stage, property availability, or user identity supplied by the browser without verifying it.
- Verify Meta webhook signatures on raw request bytes.
- Deduplicate incoming WhatsApp messages by provider message ID.
- Rate-limit public endpoints and validate payloads.
- Redact secrets and sensitive message contents from logs.
- Respect WhatsApp opt-in, opt-out, template and customer-service-window rules.
- Do not store payment-card data or unnecessary sensitive personal data.

## Definition of done
- Requirements in the milestone are implemented.
- TypeScript typecheck and lint pass.
- Relevant unit/integration tests pass.
- Database migrations are included.
- RLS policies are tested for cross-tenant access.
- Loading, empty, error and permission-denied UI states exist.
- README/env example is updated.
- Final response lists changed files, commands run, results, limitations and next milestone.
