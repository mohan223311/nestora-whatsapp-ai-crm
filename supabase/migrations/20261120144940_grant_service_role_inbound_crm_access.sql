-- The n8n WhatsApp inbound workflow reads for idempotency and inserts new
-- contacts, conversations, and messages using the Supabase service role.
-- Keep this limited to the three tables and the two operations it uses.
grant select, insert on table public.contacts, public.conversations, public.messages to service_role;
