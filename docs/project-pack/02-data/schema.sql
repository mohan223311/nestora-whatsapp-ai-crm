-- EstateFlow AI initial schema for Supabase PostgreSQL.
-- Apply through Supabase migrations after reviewing in a development project.
create extension if not exists pgcrypto;

create type public.member_role as enum ('owner','admin','manager','agent');
create type public.conversation_status as enum ('open','pending','closed');
create type public.ai_mode as enum ('active','paused','human');
create type public.message_direction as enum ('inbound','outbound');
create type public.message_status as enum ('received','queued','sent','delivered','read','failed');
create type public.lead_stage as enum ('new','contacted','qualified','property_shared','visit_scheduled','negotiation','won','lost');
create type public.lead_intent as enum ('buy','rent','sell','invest','other');
create type public.property_type as enum ('apartment','villa','plot','commercial','office','other');
create type public.property_status as enum ('available','reserved','sold','rented','inactive');
create type public.followup_status as enum ('pending','processing','completed','cancelled','failed');
create type public.appointment_status as enum ('requested','confirmed','completed','cancelled','no_show');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  timezone text not null default 'Asia/Kolkata',
  default_currency char(3) not null default 'INR',
  business_description text,
  business_hours jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'agent',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text,
  phone_e164 text,
  wa_id text,
  email text,
  source text not null default 'whatsapp',
  preferred_language text,
  intent public.lead_intent,
  budget_min numeric(14,2),
  budget_max numeric(14,2),
  currency char(3) not null default 'INR',
  preferred_city text,
  preferred_localities text[] not null default '{}',
  preferred_property_type public.property_type,
  bedrooms integer,
  purchase_timeline text,
  consent_status text not null default 'unknown' check (consent_status in ('unknown','opted_in','opted_out')),
  consent_recorded_at timestamptz,
  consent_source text,
  do_not_contact boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, wa_id)
);
create index contacts_org_phone_idx on public.contacts(organization_id, phone_e164);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  channel text not null default 'whatsapp',
  provider_conversation_ref text,
  status public.conversation_status not null default 'open',
  ai_mode public.ai_mode not null default 'active',
  assigned_user_id uuid references auth.users(id) on delete set null,
  last_message_at timestamptz,
  unread_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index conversations_org_last_message_idx on public.conversations(organization_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  direction public.message_direction not null,
  message_type text not null default 'text',
  body text,
  media_url text,
  provider_message_id text,
  status public.message_status not null,
  error_code text,
  sent_by_user_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (organization_id, provider_message_id)
);
create index messages_conversation_created_idx on public.messages(conversation_id, created_at);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  description text,
  property_type public.property_type not null,
  status public.property_status not null default 'available',
  price numeric(14,2),
  currency char(3) not null default 'INR',
  city text not null,
  locality text,
  address text,
  bedrooms integer,
  bathrooms integer,
  area_value numeric(12,2),
  area_unit text,
  amenities text[] not null default '{}',
  public_map_url text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index properties_search_idx on public.properties(organization_id, status, city, property_type, price);

create table public.property_images (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  storage_path text not null,
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  title text,
  intent public.lead_intent not null default 'buy',
  stage public.lead_stage not null default 'new',
  property_type public.property_type,
  budget_min numeric(14,2),
  budget_max numeric(14,2),
  currency char(3) not null default 'INR',
  preferred_city text,
  preferred_localities text[] not null default '{}',
  bedrooms integer,
  timeline text,
  lead_score integer check (lead_score between 0 and 100),
  source text not null default 'whatsapp',
  assigned_user_id uuid references auth.users(id) on delete set null,
  lost_reason text,
  last_contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_org_stage_idx on public.leads(organization_id, stage, updated_at desc);

create table public.lead_properties (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  relationship_type text not null default 'recommended',
  shared_at timestamptz,
  primary key (lead_id, property_id)
);

create table public.followups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  assigned_user_id uuid references auth.users(id) on delete set null,
  due_at timestamptz not null,
  channel text not null default 'whatsapp',
  reason text not null,
  template_name text,
  message_text text,
  status public.followup_status not null default 'pending',
  attempts integer not null default 0,
  last_error text,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index followups_due_idx on public.followups(status, due_at) where status = 'pending';

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  assigned_user_id uuid references auth.users(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.appointment_status not null default 'requested',
  location text,
  notes text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index appointments_org_start_idx on public.appointments(organization_id, starts_at);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_type text not null default 'system',
  activity_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activities_lead_created_idx on public.activities(lead_id, created_at desc);

create table public.internal_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null,
  status text not null default 'received' check (status in ('received','processing','processed','failed')),
  attempts integer not null default 0,
  error_summary text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);

create table public.integration_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null,
  external_account_id text,
  external_phone_number_id text,
  display_phone_number text,
  connection_status text not null default 'disconnected',
  last_webhook_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider)
);

create table public.ai_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  enabled boolean not null default true,
  agent_name text not null default 'Aarohi',
  system_instructions text,
  greeting text,
  escalation_rules jsonb not null default '{}'::jsonb,
  qualification_fields text[] not null default array['intent','city','budget','property_type','timeline'],
  updated_at timestamptz not null default now()
);

-- Membership helper. Security definer avoids recursive RLS evaluation.
create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org
      and m.user_id = auth.uid()
      and m.is_active = true
  );
$$;

create or replace function public.has_org_role(target_org uuid, allowed public.member_role[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org
      and m.user_id = auth.uid()
      and m.is_active = true
      and m.role = any(allowed)
  );
$$;

-- Enable RLS on every organization-owned table.
do $$
declare t text;
begin
  foreach t in array array[
    'organization_members','contacts','conversations','messages','properties',
    'property_images','leads','lead_properties','followups','appointments',
    'activities','internal_notes','webhook_events','integration_settings','ai_settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Organization visibility: membership required.
create policy "members can view own memberships" on public.organization_members
for select using (user_id = auth.uid() or public.is_org_member(organization_id));

create policy "members can view contacts" on public.contacts
for select using (public.is_org_member(organization_id));
create policy "members can manage contacts" on public.contacts
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access conversations" on public.conversations
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access messages" on public.messages
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access properties" on public.properties
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access property images" on public.property_images
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access leads" on public.leads
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access lead properties" on public.lead_properties
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access followups" on public.followups
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access appointments" on public.appointments
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access activities" on public.activities
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "members can access internal notes" on public.internal_notes
for all using (public.is_org_member(organization_id))
with check (public.is_org_member(organization_id));

create policy "admins manage integration settings" on public.integration_settings
for all using (public.has_org_role(organization_id, array['owner','admin']::public.member_role[]))
with check (public.has_org_role(organization_id, array['owner','admin']::public.member_role[]));

create policy "members view ai settings" on public.ai_settings
for select using (public.is_org_member(organization_id));
create policy "admins manage ai settings" on public.ai_settings
for all using (public.has_org_role(organization_id, array['owner','admin']::public.member_role[]))
with check (public.has_org_role(organization_id, array['owner','admin']::public.member_role[]));

create policy "members view webhook events" on public.webhook_events
for select using (organization_id is not null and public.has_org_role(organization_id, array['owner','admin']::public.member_role[]));

-- Organizations are visible to their members.
alter table public.organizations enable row level security;
create policy "members can view organizations" on public.organizations
for select using (public.is_org_member(id));
create policy "owners admins update organizations" on public.organizations
for update using (public.has_org_role(id, array['owner','admin']::public.member_role[]))
with check (public.has_org_role(id, array['owner','admin']::public.member_role[]));

-- Production hardening TODOs:
-- 1. Add role-aware write policies (agents should not edit integrations/settings).
-- 2. Add storage.objects policies for organization-scoped property media paths.
-- 3. Add updated_at triggers.
-- 4. Add RPCs for atomic appointment booking and follow-up task claiming.
-- 5. Restrict webhook_events writes to trusted server role only.
-- 6. Review every policy with tests before production.
