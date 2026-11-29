# EstateFlow AI — Project Development Pack

A build-ready product specification for a real-estate-focused WhatsApp AI CRM.

## Product goal
Build a multi-tenant CRM where real-estate businesses receive WhatsApp enquiries, qualify leads with an AI agent, search verified property inventory, manage leads in a Kanban pipeline, schedule site visits, and automate compliant follow-ups. Staff manage everything from a web dashboard.

## Stack
- Web: Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui
- Auth/data: Supabase Auth + PostgreSQL + Storage + Realtime
- Automation: n8n
- Messaging: Meta WhatsApp Cloud API
- AI: OpenAI API via n8n (model configurable)
- Deployment: Vercel (web), hosted n8n, Supabase

## Read in this order
1. `00-product/PRD.md`
2. `00-product/USER_FLOWS.md`
3. `01-architecture/SYSTEM_ARCHITECTURE.md`
4. `01-architecture/SECURITY_AND_COMPLIANCE.md`
5. `02-data/DATA_MODEL.md`
6. `02-data/schema.sql`
7. `03-integrations/INTEGRATION_CONTRACTS.md`
8. `04-ai/AGENT_SPEC.md`
9. `04-ai/AGENT_PROMPT.md`
10. `05-automation/N8N_WORKFLOWS.md`
11. `06-frontend/FRONTEND_SPEC.md`
12. `07-delivery/IMPLEMENTATION_PLAN.md`
13. `07-delivery/ACCEPTANCE_TESTS.md`
14. `CODEX.md`

## How to use with Codex
Open your application repository and copy this pack into it (or keep it in a `/docs` folder). Start Codex with the prompt in `07-delivery/CODEX_START_PROMPT.md`. Ask it to implement one milestone at a time. Require tests and a summary of changed files after each milestone.

## Important implementation rules
- Supabase is the source of truth. n8n execution history is not the CRM database.
- Every tenant-owned record must be scoped by `organization_id` and protected by RLS.
- Never expose Supabase service-role keys, Meta access tokens, or OpenAI API keys to the browser.
- WhatsApp webhooks must be verified and idempotent.
- Do not send free-form WhatsApp messages outside the customer-service window. Use approved templates where required.
- Store timestamps in UTC; render in the organization's configured timezone.
- Treat AI output as untrusted. Validate tool arguments and enforce permissions server-side.
- AI must only quote property facts returned by the database.
- Human handoff must reliably pause automated replies for that conversation.
- This pack is a specification, not a substitute for current provider documentation. Verify API versions, pricing, policies and n8n node behavior before deployment.
