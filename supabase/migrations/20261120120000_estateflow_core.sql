-- EstateFlow AI core schema. Apply with the Supabase MCP or CLI to a development project.
create extension if not exists pgcrypto;

do $$ begin
  create type public.member_role as enum ('owner','admin','manager','agent');
  create type public.lead_stage as enum ('new','contacted','qualified','property_shared','visit_scheduled','negotiation','won','lost');
  create type public.lead_intent as enum ('buy','rent','sell','invest','other');
  create type public.property_type as enum ('apartment','villa','plot','commercial','office','other');
  create type public.property_status as enum ('available','reserved','sold','rented','inactive');
  create type public.conversation_status as enum ('open','pending','closed');
  create type public.ai_mode as enum ('active','paused','human');
  create type public.message_direction as enum ('inbound','outbound');
  create type public.message_status as enum ('received','queued','sent','delivered','read','failed');
  create type public.followup_status as enum ('pending','processing','completed','cancelled','failed');
  create type public.appointment_status as enum ('requested','confirmed','completed','cancelled','no_show');
exception when duplicate_object then null; end $$;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique,
  timezone text not null default 'Asia/Kolkata', default_currency char(3) not null default 'INR',
  business_description text, business_hours jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, role public.member_role not null default 'agent',
  is_active boolean not null default true, created_at timestamptz not null default now(), unique(organization_id,user_id)
);
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text, phone_e164 text, wa_id text, email text, source text not null default 'whatsapp',
  preferred_language text, intent public.lead_intent, budget_min numeric(14,2), budget_max numeric(14,2),
  currency char(3) not null default 'INR', preferred_city text, preferred_localities text[] not null default '{}',
  preferred_property_type public.property_type, bedrooms integer, purchase_timeline text,
  consent_status text not null default 'unknown' check(consent_status in ('unknown','opted_in','opted_out')),
  consent_recorded_at timestamptz, consent_source text, do_not_contact boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,wa_id)
);
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null, description text, property_type public.property_type not null, status public.property_status not null default 'available',
  price numeric(14,2), currency char(3) not null default 'INR', city text not null, locality text, address text,
  bedrooms integer, bathrooms integer, area_value numeric(12,2), area_unit text, amenities text[] not null default '{}',
  created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade, title text, intent public.lead_intent not null default 'buy',
  stage public.lead_stage not null default 'new', property_type public.property_type, budget_min numeric(14,2), budget_max numeric(14,2),
  currency char(3) not null default 'INR', preferred_city text, preferred_localities text[] not null default '{}', bedrooms integer,
  timeline text, lead_score integer check(lead_score between 0 and 100), source text not null default 'whatsapp',
  assigned_user_id uuid references auth.users(id) on delete set null, lost_reason text, last_contacted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(stage <> 'lost' or lost_reason is not null)
);
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade, channel text not null default 'whatsapp',
  status public.conversation_status not null default 'open', ai_mode public.ai_mode not null default 'active',
  assigned_user_id uuid references auth.users(id) on delete set null, last_message_at timestamptz, unread_count integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade, contact_id uuid references public.contacts(id) on delete set null,
  direction public.message_direction not null, message_type text not null default 'text', body text, media_url text,
  provider_message_id text, status public.message_status not null, error_code text, sent_by_user_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), unique(organization_id,provider_message_id)
);
create table if not exists public.followups (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade, contact_id uuid not null references public.contacts(id) on delete cascade,
  assigned_user_id uuid references auth.users(id) on delete set null, due_at timestamptz not null, channel text not null default 'whatsapp',
  reason text not null, template_name text, status public.followup_status not null default 'pending', attempts integer not null default 0,
  last_error text, completed_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null, contact_id uuid not null references public.contacts(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null, assigned_user_id uuid references auth.users(id) on delete set null,
  starts_at timestamptz not null, ends_at timestamptz not null, status public.appointment_status not null default 'requested',
  location text, notes text, created_at timestamptz not null default now(), check(ends_at > starts_at)
);
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade, lead_id uuid references public.leads(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade, actor_user_id uuid references auth.users(id) on delete set null,
  actor_type text not null default 'system', activity_type text not null, summary text not null,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(), organization_id uuid references public.organizations(id) on delete cascade,
  provider text not null, provider_event_id text not null, event_type text not null, payload jsonb not null,
  status text not null default 'received' check(status in ('received','processing','processed','failed')), attempts integer not null default 0,
  error_summary text, received_at timestamptz not null default now(), processed_at timestamptz, unique(provider,provider_event_id)
);
create table if not exists public.integration_settings (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null, external_account_id text, external_phone_number_id text, display_phone_number text,
  connection_status text not null default 'disconnected', last_webhook_at timestamptz, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique(organization_id,provider)
);

create index if not exists contacts_org_phone_idx on public.contacts(organization_id,phone_e164);
create index if not exists properties_search_idx on public.properties(organization_id,status,city,property_type,price);
create index if not exists leads_org_stage_idx on public.leads(organization_id,stage,updated_at desc);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at);
create index if not exists followups_due_idx on public.followups(status,due_at) where status='pending';
create index if not exists appointments_org_start_idx on public.appointments(organization_id,starts_at);

-- Private helpers avoid recursive RLS evaluation without exposing privileged functions through the Data API.
create schema if not exists private;
create or replace function private.is_org_member(target_org uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.organization_members m where m.organization_id=target_org and m.user_id=(select auth.uid()) and m.is_active);
$$;
create or replace function private.has_org_role(target_org uuid, allowed public.member_role[]) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.organization_members m where m.organization_id=target_org and m.user_id=(select auth.uid()) and m.is_active and m.role=any(allowed));
$$;
revoke all on function private.is_org_member(uuid) from public;
revoke all on function private.has_org_role(uuid,public.member_role[]) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.has_org_role(uuid,public.member_role[]) to authenticated;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.contacts enable row level security;
alter table public.properties enable row level security;
alter table public.leads enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.followups enable row level security;
alter table public.appointments enable row level security;
alter table public.activities enable row level security;
alter table public.webhook_events enable row level security;
alter table public.integration_settings enable row level security;

create policy "members view organizations" on public.organizations for select to authenticated using((select private.is_org_member(id)));
create policy "members view memberships" on public.organization_members for select to authenticated using(user_id=(select auth.uid()) or (select private.is_org_member(organization_id)));
create policy "members manage memberships" on public.organization_members for all to authenticated using((select private.has_org_role(organization_id,array['owner','admin']::public.member_role[]))) with check((select private.has_org_role(organization_id,array['owner','admin']::public.member_role[])));
do $$ declare t text; begin foreach t in array array['contacts','properties','leads','conversations','messages','followups','appointments','activities'] loop
  execute format('create policy "members access %s" on public.%I for all to authenticated using((select private.is_org_member(organization_id))) with check((select private.is_org_member(organization_id)))',t,t);
end loop; end $$;
create policy "admins view webhook events" on public.webhook_events for select to authenticated using(organization_id is not null and (select private.has_org_role(organization_id,array['owner','admin']::public.member_role[])));
create policy "admins manage integration settings" on public.integration_settings for all to authenticated using((select private.has_org_role(organization_id,array['owner','admin']::public.member_role[]))) with check((select private.has_org_role(organization_id,array['owner','admin']::public.member_role[])));

grant usage on schema public to authenticated;
grant select,insert,update,delete on public.organizations,public.organization_members,public.contacts,public.properties,public.leads,public.conversations,public.messages,public.followups,public.appointments,public.activities,public.integration_settings to authenticated;
