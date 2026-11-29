-- Needed by the n8n "EstateFlow — AI WhatsApp Agent" workflow (service role via Supabase credential).
-- Apply in the EstateFlow Supabase project (wukxbcqphpoopvqdmvxq).
grant select, insert, update on table public.contacts, public.conversations, public.messages, public.leads, public.followups, public.appointments to service_role;
grant select on table public.properties, public.organizations to service_role;
grant select, insert on table public.activities to service_role;
