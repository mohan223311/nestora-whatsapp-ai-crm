# n8n Workflow Specifications

Use separate workflows. Store workflow JSON exports in `n8n/workflows/` after building and testing them. Credentials are configured in n8n, never embedded in exported workflow JSON.

## WF-01 WhatsApp Inbound Router
**Trigger:** Webhook from verified app receiver (preferred), or WhatsApp Trigger if it fits the deployment design.  
**Steps:** Receive normalized event → validate shared-secret/signature trust boundary → idempotency check → resolve organization by phone number ID → find/create contact → find/create conversation → insert message → check AI mode/opt-out → call WF-02 → persist reply → send via WF-03 → update conversation/activity.  
**Failure:** Mark event failed, retry transient errors, alert admin after threshold.

## WF-02 AI Conversation Orchestrator
**Trigger:** Execute Workflow from WF-01.  
**Steps:** Load agent settings + contact/lead context + recent history → call model with tools → validate tool calls → execute tool sub-workflows → continue model turn if needed → return concise reply and escalation state.  
**Guardrails:** bounded turns, timeout, token limit, tool allowlist, organization derived server-side.

## WF-03 WhatsApp Outbound Sender
**Trigger:** Execute Workflow or internal webhook.  
**Steps:** Validate destination/content → check do-not-contact/opt-out → evaluate service-window/template policy → create queued message → call Meta send endpoint → save provider message ID/status → return result.  
**Failure:** classify transient/permanent; retry safely with idempotency/correlation key.

## WF-04 WhatsApp Status Webhook
**Trigger:** normalized delivery status event.  
**Steps:** find outbound message by provider ID → update status (sent/delivered/read/failed) → record error code → update activity if needed.

## WF-05 Follow-up Scheduler
**Trigger:** Schedule every 1–5 minutes (configurable).  
**Steps:** claim due pending tasks atomically → re-check consent and suppression → check WhatsApp service window → choose permitted template or skip → call WF-03 → mark completed/failed → increment attempts.  
**Do not** rely on one Wait node per follow-up for long-lived scheduling. The database is the durable scheduler.

## WF-06 Property Search Tool
**Trigger:** Execute Workflow.  
**Steps:** validate structured filters → call internal API/RPC → enforce organization scope and active status → limit results to 10 → return facts and image links.

## WF-07 Lead Upsert Tool
**Trigger:** Execute Workflow.  
**Steps:** validate extracted fields → resolve contact/lead from trusted conversation context → upsert lead → update contact preferences only when appropriate → add activity → return lead summary.

## WF-08 Appointment Tool
**Trigger:** Execute Workflow.  
**Steps:** request availability → return slots → after customer confirmation call booking endpoint → transactionally check conflict and create appointment → update lead stage → add activity → send confirmation if permitted.

## WF-09 Human Handoff
**Trigger:** AI tool or dashboard action.  
**Steps:** set conversation mode to human/paused → assign queue/user → create activity → notify assigned team → ensure inbound router skips AI until resumed.

## WF-10 Daily Digest
**Trigger:** Daily schedule in organization timezone.  
**Steps:** aggregate leads/visits/follow-ups → format summary → notify owner through configured channel. Do not expose customer-sensitive data in broad notifications.

## Operational requirements
- Use explicit workflow names and version control exports.
- Add error workflow and alerting.
- Include correlation IDs in logs.
- Set execution data retention appropriately; avoid storing unnecessary PII.
- Add concurrency limits and rate limits.
- Test retries and duplicate event handling.
