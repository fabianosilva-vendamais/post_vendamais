-- Additive, isolated audiovisual module. Existing Radar records are untouched.
create table if not exists public.vm_video_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  topic text not null check (char_length(topic) between 3 and 160),
  brief text not null check (char_length(brief) between 10 and 6000),
  lang text not null check (lang in ('pt','es')),
  duration_seconds integer not null check (duration_seconds in (10,15)),
  state text not null default 'planned' check (state in ('planned','starting','running','uncertain','ready','approved','rejected','failed')),
  plan jsonb not null,
  model text, remote_id text, storage_path text,
  estimated_usd numeric(8,2), started_at timestamptz,
  error text, review jsonb, review_started_at timestamptz, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.vm_video_projects enable row level security;
revoke all on public.vm_video_projects from anon, authenticated;
grant select, insert, update on public.vm_video_projects to service_role;
create index if not exists vm_video_projects_owner_created on public.vm_video_projects(owner_id, created_at desc);
create unique index if not exists vm_video_one_active_per_owner on public.vm_video_projects(owner_id) where state in ('starting','running','uncertain');
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('vm-audiovisual','vm-audiovisual',false,52428800,array['video/mp4']) on conflict (id) do nothing;
-- All claims are serialized; at most 3 render attempts per UTC day across the workspace.
-- A lost provider response stays uncertain and cannot be submitted again accidentally.
create or replace function public.vm_video_claim(p_id uuid,p_owner uuid)
returns setof public.vm_video_projects language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(784526301);
  if (select count(*) from public.vm_video_projects where started_at >= pg_catalog.date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') >= 3 then
    raise exception 'Limite diário de três renderizações atingido.';
  end if;
  if exists (select 1 from public.vm_video_projects where owner_id=p_owner and state in ('starting','running','uncertain')) then
    raise exception 'Já existe uma renderização ativa ou não confirmada.';
  end if;
  return query update public.vm_video_projects set state='starting',model='gemini-omni-1.2-flash',
    estimated_usd=duration_seconds*0.07,started_at=now(),updated_at=now()
    where id=p_id and owner_id=p_owner and state='planned' returning *;
end; $$;
revoke all on function public.vm_video_claim(uuid,uuid) from public, anon, authenticated;
grant execute on function public.vm_video_claim(uuid,uuid) to service_role;
