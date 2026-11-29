# Product Requirements Document (PRD)
## EstateFlow AI — WhatsApp-first Real Estate CRM

**Status:** Draft v1.0  
**Product type:** Multi-tenant web application + WhatsApp automation  
**Primary users:** Real-estate agencies, brokers, sales managers and sales agents

## 1. Problem
Real-estate businesses receive enquiries across WhatsApp and other channels but often track them in spreadsheets or personal phones. Leads are missed, customer requirements are repeated, property availability becomes inconsistent, follow-ups are forgotten, and managers cannot see pipeline performance.

## 2. Product vision
A single workspace that captures WhatsApp enquiries, uses an AI sales assistant to qualify prospects and find matching inventory, and gives the human sales team a reliable CRM for follow-up through deal closure.

## 3. Goals
- Capture and persist every supported WhatsApp interaction.
- Identify returning customers by normalized WhatsApp number / wa_id.
- Qualify a lead through a natural conversation.
- Search only verified property inventory.
- Give staff a shared inbox and customer timeline.
- Manage leads through configurable pipeline stages and Kanban.
- Schedule site visits and follow-ups.
- Provide useful operational analytics.
- Support multiple organizations with strict tenant isolation.

## 4. Non-goals for v1
- Full accounting, invoicing, commission payout or ERP.
- Property marketplace for public anonymous browsing.
- Automated legal/financial advice.
- Autonomous price negotiation or changing property prices.
- Voice calling or bulk cold messaging.
- Native mobile apps.
- Complex AI model training/fine-tuning.

## 5. Personas
### Owner/Admin
Connects WhatsApp, configures business details, invites staff, manages properties, templates and automation settings, and views analytics.

### Sales Manager
Views team pipeline, assigns leads, monitors follow-ups and site visits, and reviews performance.

### Sales Agent
Works assigned leads, replies to customers, records notes, books visits and updates deal stages.

### Prospect/Customer
Chats with the business over WhatsApp, shares requirements, receives relevant listings and requests a site visit.

## 6. Core product modules
1. Authentication and organization onboarding.
2. WhatsApp connection and webhook processing.
3. Shared inbox with AI/human mode and assignment.
4. Contacts and customer timeline.
5. Leads and configurable pipeline/Kanban.
6. Property inventory and media.
7. AI agent and validated tools.
8. Follow-up task scheduler.
9. Site visit/appointment calendar.
10. Analytics and audit history.
11. Organization/team settings and integrations.

## 7. Functional requirements

### FR-01 Authentication and tenancy
- Users sign in through Supabase Auth.
- A user belongs to one or more organizations through membership records.
- Each request resolves the active organization from trusted membership data.
- Roles: `owner`, `admin`, `manager`, `agent`.
- Users can only access organizations where they have active membership.

### FR-02 WhatsApp connection
- Admin can configure the WhatsApp Business Account ID, phone number ID and access token through secure server-side secrets/configuration.
- App shows connection state and last webhook event.
- Webhook GET verification and POST signature validation are implemented.
- Inbound message IDs are unique and idempotent.
- Delivery/read/failure statuses update the related outbound message.

### FR-03 Contacts
- Create or find a contact by organization + normalized WhatsApp identity.
- Store name, phone, email (optional), source, consent state and customer preferences.
- Contact detail shows leads, conversations, messages, activities, notes, follow-ups and visits.
- Merge duplicate contacts is admin-only (later milestone if not in MVP).

### FR-04 Conversations and inbox
- List conversations with latest message, unread count, assigned agent and AI mode.
- Show chronological messages and delivery status.
- Staff can send a message where WhatsApp policy permits.
- Staff can assign conversation, add internal note, pause AI or resume AI.
- Human handoff pauses AI replies until explicitly resumed or a configured safe rule applies.
- Conversation state: `open`, `pending`, `closed`.
- AI mode: `active`, `paused`, `human`.

### FR-05 Lead management
- A contact can have multiple leads over time.
- Lead includes intent, property type, budget range, preferred locations, BHK, timeline, source, score, owner and stage.
- Default stages: `new`, `contacted`, `qualified`, `property_shared`, `visit_scheduled`, `negotiation`, `won`, `lost`.
- Stage changes are audited.
- Kanban supports drag-and-drop with optimistic UI and rollback on failure.
- Lost leads require a reason.

### FR-06 Property inventory
- Staff can create, edit, archive and search properties.
- Fields include title, description, type, status, price, currency, city, locality, address visibility, bedrooms, bathrooms, area and amenities.
- Multiple images can be uploaded to Supabase Storage.
- Property availability/status is controlled by staff, never inferred by AI.
- Search filters include location, price, type, bedrooms and availability.
- AI search returns only active properties belonging to the same organization.

### FR-07 AI agent
- Agent identifies customer intent and asks only for missing qualification details.
- Agent can search inventory and share grounded results.
- Agent can create/update lead, create follow-up, request visit booking and hand off to a human.
- Agent does not invent property details, prices, availability, legal claims or appointment slots.
- Agent can answer general business questions only from configured business knowledge.
- Agent must escalate uncertainty, complaints, negotiation, sensitive matters or explicit human requests.
- Tool calls are validated and logged.

### FR-08 Follow-ups
- Staff and AI can create follow-up tasks.
- Task has due time, channel, reason, status, optional template and assigned user.
- Scheduler fetches due tasks in batches using row locking/claiming to avoid double send.
- Before sending, check consent, opt-out, WhatsApp messaging window and approved template availability.
- Failed tasks retry with bounded exponential backoff; final failure is visible.
- Staff can snooze, cancel or complete tasks.

### FR-09 Site visits
- Staff or AI can request a site visit.
- Appointment stores property, lead/contact, start/end, timezone, status, assigned agent and notes.
- Booking must check conflicts and configured availability.
- Status: `requested`, `confirmed`, `completed`, `cancelled`, `no_show`.
- Confirmation and reminders follow messaging policy.

### FR-10 Analytics
- Overview includes leads by stage, new leads, visits, wins/losses, response metrics and follow-up completion.
- Date range and salesperson filters.
- Metrics must be computed from persisted data and clearly define their denominator/time period.

### FR-11 Audit and operations
- Record important changes: lead stage, assignment, AI handoff, property status, appointment status and message send outcomes.
- Admin can inspect integration health and recent automation errors without exposing secrets.

## 8. UX requirements
- Responsive desktop-first CRM, usable on tablet/mobile.
- Consistent sidebar navigation.
- Every data page has loading, empty, error and permission states.
- Use accessible labels, keyboard navigation and clear focus indicators.
- Destructive actions require confirmation.
- Use optimistic UI only where rollback is implemented.

## 9. MVP acceptance summary
A test organization can connect a test WhatsApp number, receive an inbound message, create/find a contact, store the message, qualify a lead with AI, search seeded properties, reply to the customer, display the conversation and lead on the dashboard, move the lead on Kanban, schedule a follow-up and book a site visit. A second organization cannot access any of the first organization's records.

## 10. Success metrics
- Inbound message persistence rate.
- Duplicate message prevention rate.
- Lead qualification completion rate.
- Median first response time.
- Follow-up completion rate.
- Site visit booking rate.
- Lead-to-visit and lead-to-won conversion rates.
- Human handoff rate and unresolved automation error count.

## 11. Assumptions / decisions
- Initial deployment targets one country/market but stores ISO currency and timezone.
- WhatsApp Cloud API is the supported messaging channel for v1.
- AI provider/model is configurable.
- All customer messaging must be compliant with current Meta policies and applicable local law.
