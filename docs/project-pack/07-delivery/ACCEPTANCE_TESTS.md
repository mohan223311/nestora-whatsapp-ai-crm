# Acceptance Tests

## Authentication / tenancy
- [ ] Unauthenticated user cannot access dashboard routes.
- [ ] User from organization A cannot read organization B contacts, messages, leads or properties.
- [ ] Agent cannot edit integration settings.
- [ ] Removing membership immediately blocks subsequent access.

## WhatsApp
- [ ] Valid webhook verification challenge succeeds.
- [ ] Invalid verify token fails.
- [ ] Invalid webhook signature is rejected.
- [ ] Replayed provider message ID is processed once.
- [ ] Inbound text creates/updates contact, conversation and message.
- [ ] Image/audio/document events are represented safely even if unsupported.
- [ ] Outbound message persists queued/sent state and provider ID.
- [ ] Status callback updates sent → delivered → read or failed.
- [ ] Failed send is visible and does not silently disappear.

## AI
- [ ] Agent asks only for missing qualification details.
- [ ] Agent does not invent properties or prices.
- [ ] Property results are tenant-scoped and active only.
- [ ] AI tool cannot set organization ID or assign privileged role.
- [ ] Appointment tool cannot book a slot not returned by availability service.
- [ ] Customer request for human pauses AI.
- [ ] Opt-out suppresses follow-up and marketing messages.
- [ ] AI cannot access internal notes unless explicitly authorized for the intended workflow.

## CRM
- [ ] Contact profile shows correct lead and conversation history.
- [ ] Lead stage update creates activity.
- [ ] Lost lead requires a reason.
- [ ] Kanban drag persists; failed update rolls back.
- [ ] Assignment is visible in list and detail.
- [ ] Property images are tenant-private or deliberately public via controlled signed URLs.

## Follow-ups
- [ ] Due task is claimed by only one worker.
- [ ] Eligible task sends once.
- [ ] Opted-out contact is skipped.
- [ ] Outside service window without approved template is skipped.
- [ ] Retry limit prevents infinite retries.
- [ ] Staff can snooze/cancel/complete tasks.

## Site visits
- [ ] Past appointment cannot be booked.
- [ ] Conflicting appointment is rejected.
- [ ] Customer confirmation is required before final booking.
- [ ] Cancelled appointment frees the slot.
- [ ] Timezone display is correct.

## Analytics / operations
- [ ] KPI totals match seeded fixture dataset.
- [ ] Date filters use organization timezone boundaries.
- [ ] Error log contains correlation ID but no secrets.
- [ ] Dashboard handles empty/error/loading states.
