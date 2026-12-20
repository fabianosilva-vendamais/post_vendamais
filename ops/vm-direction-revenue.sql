-- Only in Gestão de Carteiras. Only aggregate rows for funnel 5. No CRM writes.
do $$ begin
 if not exists(select 1 from vault.secrets where name='vm_direction_outbound_v1') then
 perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'vm_direction_outbound_v1','Somente totais do funil Oportunidade para a direção do Estúdio');
 end if;
end $$;
create function private.vm_studio_metrics() returns bigint language plpgsql security definer set search_path='' as $$
declare payload jsonb; token text; rid bigint;
begin
 select decrypted_secret into strict token from vault.decrypted_secrets where name='vm_direction_outbound_v1';
 with source as (select lote,desde,fim from private.vm_marketing_cargas where estado='ok' and fim is not null order by fim desc limit 1),
 pool as (select n.negocio,n.proposta,n.situacao,n.moeda,n.valor,
 case when lower(trim(n.campanha)) ~ '^vm-[a-f0-9]{32}$' and coalesce(n.sinais->>'conflict','false') not in ('true','1') then lower(trim(n.campanha)) end code
 from private.vm_marketing_negocios n join source s using(lote) where n.funil=5 and n.criado>=s.desde),
 grouped as (select case when grouping(code)=1 then 'total' else coalesce(code,'unlinked') end as name,
 jsonb_build_object('opportunities',count(distinct negocio),'proposals',count(distinct negocio) filter(where proposta is not null),
 'wins',count(distinct negocio) filter(where situacao='ganho'),'brl',coalesce(sum(valor)filter(where moeda='BRL' and situacao='ganho'),0)) metrics
 from pool group by grouping sets ((code),()))
 select jsonb_build_object('asof',s.fim,'since',s.desde,'groups',(select jsonb_object_agg(name,metrics) from grouped)) into payload
 from source s where exists(select 1 from private.vm_marketing_negocios n where n.lote=s.lote);
 if payload is null then return null; end if;
 select net.http_post(url:='https://ysepqedjtsyybfdtsdwr.supabase.co/functions/v1/vm-direction',
 body:=jsonb_build_object('sales',payload),headers:=jsonb_build_object('Authorization','Bearer '||token,'Content-Type','application/json'),timeout_milliseconds:=30000) into rid;
 return rid;
end $$;
revoke all on function private.vm_studio_metrics() from public,anon,authenticated,service_role;
