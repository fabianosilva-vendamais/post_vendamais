# Direção editorial do VM Estúdio

Acesso em /studio/#direcao, com sessão de administrador ou editor. Selecionar é uma decisão interna. Levar ao Radar abre um novo briefing, sem salvar ou publicar. As peças são rascunhos em português. A direção de arte é textual. O fluxo de tradução e produção do Radar continua separado.

## Estado em 20 de dezembro de 2026

A geração diária de pautas e imagens está pausada por decisão editorial. Preservar essa pausa em restaurações. O Radar semanal mantém o fluxo existente. A fila de revisões solicitadas pelo editor continua disponível. O conector de leitura de métricas permanece independente da geração.

## Operação e restauração

1. No Estúdio, aplicar as migrações direction e direction_revisions em ordem. Conferir o workspace autorizado em vm_direction.config. O cadastro automático exige exatamente um workspace. Usar o projeto de destino correto nas duas chamadas pg_net.
2. Publicar a função vm-direction com a configuração do repositório. Ela aceita apenas POST com token próprio. A fila usa uma credencial aleatória de uso único, válida por três minutos. O canal comercial usa uma credencial separada, gerada no Vault de Gestão de Carteiras. A função usa os segredos existentes OPENAI_API_KEY, METRICOOL_USER_ID e METRICOOL_USER_TOKEN e as variáveis internas do Supabase.
3. Somente em Gestão de Carteiras, instalar ops/vm-direction-revenue.sql uma vez. Por canal administrativo protegido, registrar em vm_direction.config.crm_digest do workspace autorizado apenas o SHA-256 hexadecimal do valor de vm_direction_outbound_v1. Preservar o segredo no Vault de origem. Verificar o retorno de private.vm_studio_metrics() em net._http_response e a data de vm_board_sales no Estúdio.
4. Na restauração, preservar a configuração abaixo. O processamento de revisões é independente da criação diária de pautas.

Gestão de Carteiras, com cron em UTC

```sql
select cron.schedule('vm-studio-crm','35 10 * * *','select private.vm_studio_metrics()');
```

Estúdio

```sql
update vm_direction.config set enabled=false;
select cron.alter_job(jobid,active:=false) from cron.job where jobname='vm-direction-art';
do $ begin
  if exists (select from pg_trigger where tgrelid='public.vm_board_cards'::regclass and tgname='enqueue_vm_art') then
    alter table public.vm_board_cards disable trigger enqueue_vm_art;
  end if;
end $;
select cron.schedule('vm-direction-worker','* * * * *','select vm_direction.tick()');
```

## Monitoramento

- Às 7h35 de Brasília, o conector envia agregados da última carga comercial válida do funil Oportunidade. A receita em reais soma os negócios ganhos em BRL. Só há associação individual quando a campanha é o código vm- seguido pelo UUID da peça sem hifens, sem conflito de origem. Preservar esse código em utm_campaign nos canais instrumentados e no campo de campanha do CRM. Os resultados são associações, sem inferência de causalidade.
- A fila verifica pendências a cada minuto. A abertura de uma rodada às 7h45 exige enabled ativo e está pausada. Cada etapa consome um despacho. São até cinco chamadas ao modelo na rodada ordinária, até duas por revisão solicitada e até três revisões manuais por dia. Não há compra de créditos, geração audiovisual nem envio desta função.
- Verificar cron.job_run_details e public.vm_board_runs (day, cycle, stage e report.failure). O cron executado com sucesso apenas confirma a verificação da fila. Conferir a transição para done e os cartões em vm_board_cards. O ciclo zero é a rodada diária, os positivos são versões solicitadas e os negativos identificam calibração interna.
- Um estágio sem resposta expira após doze minutos. Investigar a etapa e a disponibilidade da fonte antes de repetir. A fila evita despachar a mesma fase duas vezes. Revisões preservam os rascunhos anteriores. Manter evidências de cases em domain.js alinhadas às fontes e rever os textos antes de uso público.
- Para interromper imediatamente, desativar o cron vm-direction-worker no Estúdio e vm-studio-crm em Gestão de Carteiras por cron.alter_job com active igual a false. Isso preserva os dados e não cancela chamadas já despachadas. Para suspender só novas rodadas diárias, desligar enabled no workspace correspondente.
