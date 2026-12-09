# VM Studio 2027 — especificação e checkpoint 09/12/2026

## Objetivo
Evoluir o sistema existente sem redesenhar a navegação ou trocar a infraestrutura. O Radar semanal é o piloto. A versão de produção não é alterada nesta etapa. A estratégia usa o documento "VendaMais - Planejamento Estratégico de Marketing 2027 a 2029.docx" (Drive, consultado em 09/12/2026).

## Lógica funcional e critérios de aceite
1. Inteligência crítica: apontar hipótese, objetivo do plano, público, evidência e indicador; recomendar ajuste ou descarte quando não fizer sentido. Consultar histórico e declarar lacunas.
2. Conversa contextual: continuar no editor, manter versão atual e histórico; alterações e diretrizes permanentes exigem escolha explícita; validar respostas antes de persistir.
3. Execução: aprovar > preparar > validar > enviar > reler no destino > confirmar; distinguir preparado/agendado/publicado/verificado. Erros não geram confirmação de sucesso. Não publicar ou gastar sem autorização.
4. Simplicidade: preservar o editor e usar um painel recolhível. Não introduzir menu novo para o piloto.
5. Estratégia: objetivos oficiais: conquistar novos clientes com rentabilidade; gerar mais negócios na base; validar e lançar ofertas que encontrem compradores; ser lembrada e considerada pelos decisores certos; abrir mercado na América Latina. Alcance e engajamento são indicadores, não prova de receita.
6. Dados: conectar edição, versão, post, idioma, canal, conta, identificador de campanha e identificadores externos; valor ausente != zero. Separar orgânico/pago e manter janela, fonte e data de coleta.

## Inventário verificado
- GitHub: fabianosilva-vendamais/post_vendamais; Vercel: post-vendamais; Supabase editorial: post-vendamais. Central de acessos e histórico consultados no projeto de carteiras, schema vm_access_registry.
- Interface Content Engine.dc.html, engine/providers.js, newsletter-flow.js, posts-flow.js, publisher.js, newsletter-render.js, store.js e supabase.js.
- Rotas Vercel e Edge Functions usam text-generate e image-generate; a geração OpenAI existente usa Chat Completions. Persistência tem editions, newsletter_versions, posts, publications. Leitura real: 12 edições, 20 versões, 37 posts, 18 publicações no momento da consulta.
- Publicações: Metricool planner ID e redes são armazenados, porém o ID de agendamento não comprova ID nativo da publicação nem postagem concluída.
- Metricool: Brasil/LATAM possuem IG/LI. A leitura de campos e de registros reais do Instagram Brasil foi bem-sucedida. Não usar campos deprecated ou equiparar diferentes denominadores de engajamento. Impulsionamento nativo documentado para formatos compatíveis IG/FB via Meta Ads, não confirmado pela API integrada.
- Busca no repositório não encontrou adaptadores Bitrix, Locaweb ou WordPress de publicação. HTML original do Radar é tabular, e os três últimos aprovados (09/12, 02/12, 18/11) passaram na pré-validação estrutural. Isso não comprova renderização no Bitrix. Causa exata da exibição como código segue não comprovada.
- Documentação OpenAI: https://developers.openai.com/api/docs/models ; https://developers.openai.com/api/docs/deprecations ; https://developers.openai.com/api/docs/guides/image-generation . GPT-6.2 Astra para análise estratégica; Sol já utilizado no fluxo editorial estável. GPT-5/o3 antigos têm desligamento em 11/12/2026. GPT-Image-2.6 Sunburst é candidato para geração/edição premium, não migrado ainda. A disponibilidade na conta e a qualidade visual exigem teste autorizado.

## Implementação desta fase
- engine/strategy-2027.mjs: política oficial, contexto (até 12 edições; 10 interações de contexto), validação da resposta, validação estrutural HTML, primitivas de campanha e métrica.
- Content Engine.dc.html: painel de conversa na edição da newsletter, registro em meta.strategy_dialogue; não publica ou edita automaticamente. Sugestão pode alimentar instrução existente de reescrita. Exportação HTML bloqueia conteúdo escapado, ativo, imagem sem HTTPS, ausência de marcador Bitrix; falha de hospedagem interrompe exportação.
- engine/providers.js: finalidade strategy.advisory utiliza Astra quando o provedor é OpenAI.
- engine/json-completion.js e Edge equivalente: aliases obsoletos e esforço alto para Astra.
- Prévia Git/Vercel somente; sem merge para main e sem escrita em banco de produção.

## Sequência restante
Fase 1: homologar preview autenticado com cópia de edição real, sem modificar a edição aprovada; confirmar resposta Astra, segunda interação, persistência após recarregar, recuperação de falha, isolamento de versões e ausência de alteração indevida no conteúdo. Não promover sem testes. Verificar o modelo efetivamente usado no provedor.
Fase 2: conversa também no Post Studio e Image Lab, edição de imagens por referência, regras persistentes com aprovação explícita, histórico integral, fontes verificadas e pauta crítica antes da geração. Atualizar adaptadores para Responses API quando necessário, mantendo compatibilidade. Homologar Sunburst 2.6 em imagens de referência, sem trocar identidade.
Fase 3: adaptadores WordPress (rascunho e releitura), Locaweb/Bitrix (tipo HTML correto, template/descadastro específico, rascunho privado, visualização desktop/celular e envio de teste autorizado), Metricool (reler agendamento e publicação por rede; idempotência e estado). Não confundir HTTP 200 com renderização confirmada.
Fase 4: persistir registros por campanha e por canal, idioma e conta; reconciliar planner ID a ID nativo sem associação presumida; instrumentar UTM; obter indicadores de e-mail, Analytics, Search Console, SEO/GEO, CRM e mídia; painel simples com fonte, janela 7/30/90 dias, ausência marcada. Não gravar números simulados como reais. Não somar alcance único entre redes. Monitorar coortes e retorno comercial somente com atribuição confiável.
Fase 5: comparar resultados, hipóteses e recomendações de ajustes; controle de orçamento exclusivamente com autorização.

## Testes desta execução
Testes funcionais em código relido da branch: HTML válido/escapado/imagem local/script/descadastro; zero vs null; chave de campanha; contexto JSON limitado; resposta de IA válida/inválida; Astra high; alias legado; paridade Node/Edge; sintaxe do script HTML; proteção das duas exportações; roteamento Astra. 16 verificações aprovadas. Pré-validação adicional de 3 HTMLs reais aprovada; releitura dos 5 objetivos oficiais confirmada. Preview build READY no commit c284416c35bf8a10697fd194181ccb486aad3e4e (não é homologação funcional).

## Limitações
Não houve chamada real de inferência Astra, teste visual no navegador autenticado, verificação do carregamento remoto de cada imagem ou campanha de teste no Bitrix/Locaweb. Painel de métricas não implementado nesta fase. Não alteramos produção, orçamento ou publicação. O projeto completo permanece parcialmente implementado; retomar pelo teste autenticado da fase 1. Nenhuma execução posterior é presumida.
