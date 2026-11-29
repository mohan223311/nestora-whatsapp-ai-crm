-- Apply in the EstateFlow Supabase project (SQL editor). Safe to re-run.
-- 1) team members + lead assignment, 2) follow-up sequences, 3) delete permissions for the dashboard.

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  email text,
  role text not null default 'agent',
  created_at timestamptz not null default now()
);
alter table public.leads add column if not exists assigned_to uuid references public.team_members(id) on delete set null;
create index if not exists leads_assigned_idx on public.leads(organization_id, assigned_to);

create table if not exists public.followup_sequences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  -- [{ "delay_hours": 24, "message": "Hi {{name}}, ..." }, ...]  (delay counted from enrolment)
  steps jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  auto_enroll boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.followups
  add column if not exists sequence_id uuid references public.followup_sequences(id) on delete set null,
  add column if not exists step_index integer,
  add column if not exists message text;
create index if not exists followups_sequence_idx on public.followups(sequence_id, contact_id);
-- A lead can be enrolled in a sequence only once (prevents duplicate steps).
create unique index if not exists followups_sequence_step_uniq on public.followups(sequence_id, lead_id, step_index)
  where sequence_id is not null and status in ('pending','processing','completed');

alter table public.team_members enable row level security;
alter table public.followup_sequences enable row level security;
do $$ begin
  create policy "members access team_members" on public.team_members for all to authenticated
    using ((select private.is_org_member(organization_id))) with check ((select private.is_org_member(organization_id)));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "members access followup_sequences" on public.followup_sequences for all to authenticated
    using ((select private.is_org_member(organization_id))) with check ((select private.is_org_member(organization_id)));
exception when duplicate_object then null; end $$;
grant select, insert, update, delete on public.team_members, public.followup_sequences to authenticated;

-- Dashboard / n8n access (service role).
grant select, insert, update, delete on public.team_members, public.followup_sequences to service_role;
grant select, insert, update, delete on public.leads, public.followups, public.appointments, public.activities, public.properties, public.contacts, public.conversations, public.messages to service_role;
