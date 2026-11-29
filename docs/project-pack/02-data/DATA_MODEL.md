# Data Model

## Core entities and relationships
- organizations 1—N organization_members
- auth.users 1—N organization_members
- organizations 1—N contacts, properties, leads, conversations, followups, appointments
- contacts 1—N conversations and leads
- conversations 1—N messages
- leads N—N properties through lead_properties
- leads 1—N followups, appointments, activities
- users 1—N assigned leads/conversations/tasks

## Important modeling notes
- A contact is a person/business identity. A lead is a specific buying/renting/selling opportunity. One contact may create multiple leads over time.
- WhatsApp identity is not assumed to be the same as a formatted phone number; store `wa_id` and normalized E.164 phone separately.
- Message provider IDs must be unique within a provider/organization.
- Property prices use `numeric(14,2)` and ISO currency code.
- Store `area_value` and `area_unit` separately.
- Appointment times are UTC; display in organization timezone.
- Follow-up records are durable tasks, not n8n-only scheduled executions.
- `webhook_events` supports idempotency and recovery.
- `activities` is an append-only timeline for important CRM events.

## Initial pipeline stages
`new`, `contacted`, `qualified`, `property_shared`, `visit_scheduled`, `negotiation`, `won`, `lost`.

Stages can become configurable in a later iteration. Keep stable internal keys even if display labels change.
