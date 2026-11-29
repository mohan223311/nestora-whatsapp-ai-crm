# User Flows

## A. New WhatsApp enquiry
1. Prospect messages the connected business number.
2. Meta sends webhook event to the app/n8n.
3. Webhook is verified; provider message ID is deduplicated.
4. Contact is found or created.
5. Conversation is found or created.
6. Inbound message is stored.
7. If AI mode is active and no opt-out/handoff restriction exists, load relevant context.
8. Agent responds or invokes a permitted tool.
9. Outbound message is stored with provider ID and status.
10. Dashboard inbox updates.

## B. Qualification
1. Agent determines buy/rent/invest/sell intent.
2. Agent asks for missing fields only: location, budget, property type, bedrooms, timeline.
3. Agent validates and updates lead.
4. Lead stage becomes `qualified` only when required fields are sufficiently complete.
5. Activity timeline records qualification.

## C. Property recommendation
1. Agent calls `search_properties` with structured filters.
2. Server scopes query to organization and active inventory.
3. Return a small list of matching properties with verified facts and image URLs.
4. Agent presents facts and asks whether customer wants details or a visit.
5. Record properties shared with the lead.

## D. Human handoff
1. Customer asks for a human, or agent detects escalation.
2. Conversation mode becomes `human` / `paused`.
3. Assign to team member or queue.
4. Notify assigned team member.
5. AI does not send further automatic replies while paused.
6. Staff can resume AI explicitly.

## E. Follow-up
1. Follow-up is created with due time and policy context.
2. Scheduler claims due task atomically.
3. Re-check contact opt-in, opt-out, message window and approved template.
4. Send only if permitted.
5. Persist message and task outcome.
6. Retry transient errors with limits; surface permanent failures.

## F. Site visit
1. Customer asks for a visit.
2. Agent asks for property and preferred date/time.
3. Availability service checks configured business hours and conflicts.
4. Customer confirms a specific offered slot.
5. Appointment is created transactionally.
6. Lead stage changes to `visit_scheduled`.
7. Confirmation is sent if messaging rules permit.

## G. Sales team manual work
1. Agent opens inbox or Kanban.
2. Assigns conversation/lead or changes stage.
3. Adds internal note.
4. Sends WhatsApp reply.
5. All actions appear in activity/audit timeline.
