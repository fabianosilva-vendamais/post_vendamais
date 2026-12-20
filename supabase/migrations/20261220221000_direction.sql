-- Isolated from production newsletter, publication, training and video records.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create schema vm_direction;
revoke all on schema vm_direction from public,anon,authenticated;
create table vm_direction.config(workspace text primary key, crm_digest text, enabled boolean not null default false);
insert into vm_direction.config(workspace) select id from public.workspaces where (select count(*) from public.workspaces)=1;
create table public.vm_board_runs(
 id uuid primary key default gen_random_uuid(), workspace_id text not null, day date not null,
 stage text not null default 'collect' check(stage in ('collect','strategy','write','audit','repair','recheck','done','failed')),
 report jsonb not null default '{}', created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(workspace_id,day));
create table public.vm_board_cards(
 id uuid primary key default gen_random_uuid(),workspace_id text not null,run_id uuid not null references public.vm_board_runs,
 slot int not null, content jsonb not null, audit jsonb not null,
 state text not null check(state in ('review','revise','selected','dismissed')),
 note text not null default '',revision int not null default 1,updated_at timestamptz default now(),unique(run_id,slot));
create table public.vm_board_feedback(
 id bigint generated always as identity primary key, workspace_id text not null, card_id uuid not null references public.vm_board_cards,
 decision text not null, note text not null, actor uuid not null, created_at timestamptz not null default now());
create table public.vm_board_sales(workspace_id text primary key, snapshot jsonb not null, updated_at timestamptz not null default now());
create table vm_direction.dispatch(id uuid primary key default gen_random_uuid(),run_id uuid references public.vm_board_runs,
 phase text not null, digest text, sent_at timestamptz not null default now(),claimed_at timestamptz,request_id bigint, unique(run_id,phase));
do $$ declare t text; begin
 foreach t in array array['vm_board_runs','vm_board_cards','vm_board_feedback','vm_board_sales'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select on public.%I to authenticated,service_role',t);
 execute format('create policy editor_read on public.%I for select to authenticated using (workspace_id=(select public.my_workspace()) and (select public.my_role()) in (''admin'',''editor''))',t);
 end loop;
end $$;
create function public.vm_board_decide(card uuid,version integer,choice text,feedback text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.vm_board_cards; w text:=public.my_workspace();
begin
 if auth.uid() is null or coalesce(public.my_role(),'') not in ('admin','editor') or choice not in ('selected','dismissed','revise','review') or length(feedback)>800 then raise exception 'Operação inválida'; end if;
 if choice='revise' and length(trim(coalesce(feedback,'')))<3 then raise exception 'Informe um ajuste';end if;
 update public.vm_board_cards set state=choice, note=trim(coalesce(feedback,'')),revision=revision+1,updated_at=now()
 where id=card and workspace_id=w and revision=version
 and (choice not in ('selected','review') or audit->>'pass'='true') returning * into c;
 if c.id is null then raise exception 'Revisão necessária ou versão desatualizada';end if;
 insert into public.vm_board_feedback(workspace_id,card_id,decision,note,actor) values(w,card,choice,c.note,auth.uid());
 return to_jsonb(c);
end $$;
revoke all on function public.vm_board_decide from public,anon;
grant execute on function public.vm_board_decide to authenticated;
create function public.vm_board_sales_receive(digest_value text, data jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare w text;
begin
 select workspace into w from vm_direction.config where crm_digest=digest_value;
 if w is null or (data->>'asof')::timestamptz>now()+interval '5 minutes' then return false;end if;
 insert into public.vm_board_sales(workspace_id,snapshot) values(w,data)
 on conflict(workspace_id) do update set snapshot=excluded.snapshot,updated_at=now()
 where (public.vm_board_sales.snapshot->>'asof')::timestamptz < (excluded.snapshot->>'asof')::timestamptz;
 return true;
end $$;
create function vm_direction.tick() returns void language plpgsql security definer set search_path='' as $$
declare tok text; d uuid; r public.vm_board_runs; rid bigint; localtime_br timestamp:=now() at time zone 'America/Sao_Paulo';
begin
 if not pg_try_advisory_xact_lock(92742501) then return;end if;
 update public.vm_board_runs set stage='failed',report=report||jsonb_build_object('failure',stage||' • tempo excedido'),updated_at=now()
 where stage not in ('done','failed') and updated_at < now()-interval '12 minutes';
 if localtime_br::time >= time '07:45' then
 insert into public.vm_board_runs(workspace_id,day) select workspace,localtime_br::date from vm_direction.config where enabled on conflict do nothing;
 end if;
 select * into r from public.vm_board_runs where day=localtime_br::date and stage not in ('done','failed') and not exists(select 1 from vm_direction.dispatch j where j.run_id=vm_board_runs.id and phase=vm_board_runs.stage) limit 1;
 if r.id is null then return;end if;
 tok:=encode(extensions.gen_random_bytes(32),'hex');
 insert into vm_direction.dispatch(run_id,phase,digest) values(r.id,r.stage,encode(extensions.digest(tok,'sha256'),'hex')) returning id into d;
 select net.http_post(url:='https://ysepqedjtsyybfdtsdwr.supabase.co/functions/v1/vm-direction',body:=jsonb_build_object('job',d),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||tok),timeout_milliseconds:=135000) into rid;
 update vm_direction.dispatch set request_id=rid where id=d;
end $$;
create function public.vm_board_claim(job uuid,digest_value text) returns jsonb language plpgsql security definer set search_path='' as $$
declare j vm_direction.dispatch; r public.vm_board_runs;
begin
 update vm_direction.dispatch set digest=null,claimed_at=now() where id=job and digest=digest_value and claimed_at is null and sent_at>now()-interval '3 minutes' returning * into j;
 select * into r from public.vm_board_runs where id=j.run_id and stage=j.phase;
 if r.id is null then return null;end if;
 return to_jsonb(r);
end $$;
create function public.vm_board_advance(run uuid,previous text,next_phase text,patch jsonb,cards jsonb default '[]') returns boolean language plpgsql security definer set search_path='' as $$
declare r public.vm_board_runs; c jsonb;
begin
 update public.vm_board_runs set stage=next_phase, report=report||patch,updated_at=now() where id=run and stage=previous and stage not in ('done','failed') returning * into r;
 if r.id is null then return false;end if;
 if next_phase='done' then
 if jsonb_array_length(cards)=0 then raise exception 'Sem peças';end if;
 for c in select value from jsonb_array_elements(cards) loop
 insert into public.vm_board_cards(workspace_id,run_id,slot,content,audit,state)
 values(r.workspace_id,r.id,(c->>'slot')::integer,c->'content',c->'audit',case when c->'audit'->>'pass'='true' then 'review' else 'revise' end);
 end loop;
 end if;
 return true;
end $$;
revoke all on function vm_direction.tick() from public,anon,authenticated;
revoke all on function public.vm_board_sales_receive,public.vm_board_claim,public.vm_board_advance from public,anon,authenticated;
grant execute on function public.vm_board_sales_receive,public.vm_board_claim,public.vm_board_advance to service_role;
