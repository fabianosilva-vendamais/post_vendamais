alter table public.vm_board_runs drop constraint vm_board_runs_workspace_id_day_key,
 add column cycle int not null default 0,
 add column parent_id uuid references public.vm_board_runs,
 add unique(workspace_id,day,cycle);
create or replace function vm_direction.tick() returns void language plpgsql security definer set search_path='' as $$
declare tok text; d uuid; r public.vm_board_runs; rid bigint; localtime_br timestamp:=now() at time zone 'America/Sao_Paulo';
begin
 if not pg_try_advisory_xact_lock(92742501) then return;end if;
 update public.vm_board_runs set stage='failed',report=report||jsonb_build_object('failure',stage||' • tempo excedido'),updated_at=now()
 where stage not in ('done','failed') and updated_at < now()-interval '12 minutes';
 if localtime_br::time >= time '07:45' then
 insert into public.vm_board_runs(workspace_id,day) select workspace,localtime_br::date from vm_direction.config where enabled on conflict do nothing;
 end if;
 select * into r from public.vm_board_runs where day>=localtime_br::date-1 and stage not in ('done','failed') and not exists(select 1 from vm_direction.dispatch j where j.run_id=vm_board_runs.id and phase=vm_board_runs.stage) limit 1;
 if r.id is null then return;end if;
 tok:=encode(extensions.gen_random_bytes(32),'hex');
 insert into vm_direction.dispatch(run_id,phase,digest) values(r.id,r.stage,encode(extensions.digest(tok,'sha256'),'hex')) returning id into d;
 select net.http_post(url:='https://ysepqedjtsyybfdtsdwr.supabase.co/functions/v1/vm-direction',body:=jsonb_build_object('job',d),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||tok),timeout_milliseconds:=135000) into rid;
 update vm_direction.dispatch set request_id=rid where id=d;
end $$;

-- Revisions create a new version. Previous material remains accessible.
create function public.vm_board_rewrite(card uuid,version int,feedback text) returns uuid language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'America/Sao_Paulo')::date; w text:=public.my_workspace(); c public.vm_board_cards;
 orig public.vm_board_runs; decision jsonb; seq int; out_id uuid;
begin
 if auth.uid() is null or coalesce(public.my_role(),'') not in ('admin','editor') or length(trim(coalesce(feedback,'')))<3 then raise exception 'Informe a orientação'; end if;
 perform pg_advisory_xact_lock(92742501);
 select * into strict c from public.vm_board_cards where id=card and revision=version and workspace_id=w for update;
 if c.state='selected' then raise exception 'Preserve a seleção'; end if;
 select * into strict orig from public.vm_board_runs where id=c.run_id and workspace_id=w;
 select coalesce(max(cycle),0)+1 into seq from public.vm_board_runs where workspace_id=w and day=d and cycle>0;
 if seq>3 then raise exception 'Limite diário de revisões'; end if;
 decision:=public.vm_board_decide(card,version,'revise',feedback);
 insert into public.vm_board_runs(workspace_id,day,stage,cycle,parent_id,report) values(w,d,'repair',seq,orig.id,
 jsonb_build_object('plans',orig.report->'plans','source_day',orig.day,'first',jsonb_build_array(jsonb_build_object(
 'slot',c.slot,'content',c.content,'audit',c.audit||jsonb_build_object('pass',false,'comment',trim(feedback)))))) returning id into out_id;
 return out_id;
end $$;
revoke all on function public.vm_board_rewrite from public,anon;
grant execute on function public.vm_board_rewrite to authenticated;
