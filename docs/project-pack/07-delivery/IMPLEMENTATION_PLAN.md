# Implementation Plan and Milestones

Implement sequentially. Do not start a later milestone until its exit criteria pass.

## M0 — Repository foundation
- Inspect repo and document existing conventions.
- Set up Next.js App Router + TypeScript if not already present.
- Configure Tailwind, shadcn/ui, ESLint, Prettier and test runner.
- Add `.env.example`, README and typed environment validation.
**Exit:** app boots, lint/typecheck pass, no secrets committed.

## M1 — Supabase foundation
- Create migrations for schema.
- Configure SSR/browser Supabase clients.
- Implement auth, organization creation/onboarding and membership.
- Add RLS tests for cross-tenant isolation.
- Add seed data for demo organization, contacts, leads and properties.
**Exit:** signed-in user can access only own tenant; seeded data renders.

## M2 — CRM core
- Build app shell, overview, contacts, lead table and lead detail.
- Implement CRUD with server-side validation and authorization.
- Add activity timeline.
**Exit:** staff can create/update contacts and leads; changes audited.

## M3 — Property inventory
- Property CRUD, search/filter, image upload and status management.
- Implement organization-scoped storage policies.
- Build secure property search service for AI.
**Exit:** AI search returns only active properties in current tenant.

## M4 — WhatsApp integration
- Meta webhook verification/signature validation.
- Inbound event normalization and deduplication.
- Contact/conversation/message persistence.
- Outbound text/template sender and status callbacks.
- Inbox basic UI.
**Exit:** test number can receive and send messages; duplicate webhook creates no duplicate message/reply.

## M5 — AI agent
- Implement prompt/config, context retrieval and tool schemas.
- Add property search, lead upsert, follow-up, visit availability, appointment request and handoff tools.
- Persist summaries and tool outcomes.
- Add safety and conversation tests.
**Exit:** scripted enquiry can qualify a lead, recommend real inventory and hand off.

## M6 — Kanban and team workflow
- Drag-and-drop pipeline, stage audit, assignment, internal notes.
- Realtime updates.
**Exit:** stage and assignment changes persist and are visible to authorized team.

## M7 — Follow-up automation
- Follow-up CRUD and durable scheduler.
- Atomic task claiming, retries and policy checks.
- Admin settings for schedules/templates.
**Exit:** due task sends once when eligible; ineligible tasks are skipped with reason.

## M8 — Site visits
- Availability configuration and conflict-safe booking.
- Calendar/list UI and WhatsApp confirmations/reminders.
**Exit:** concurrent requests cannot double-book the same agent/slot.

## M9 — Analytics and operations
- KPI definitions and queries.
- Error dashboard, integration health and audit views.
**Exit:** metrics match seeded test dataset and failures are observable.

## M10 — Production hardening
- Rate limits, monitoring, backups, retention, deployment, staging test.
- Security review and policy verification.
**Exit:** release checklist signed off; no known critical security issue.

## Demo seed scenario
Create a demo organization "ABC Realty", a sample agent, 10 realistic properties, 3 contacts and leads across multiple stages. Use clearly fictional data. Do not use real customer details in the tutorial.
