const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=d=>d?d.slice(0,10).split('-').reverse().join('/'):'—';
const money=n=>Number(n).toLocaleString('pt-BR',{currency:'BRL',style:'currency',maximumFractionDigits:0});
const states={review:'Para sua avaliação',selected:'Selecionada',dismissed:'Descartada',revise:'Precisa de revisão'};
const stages={collect:'Lendo mercado e resultados',strategy:'Definindo prioridades',write:'Criando peças',audit:'Revisão editorial',repair:'Reescrevendo',recheck:'Revisão final',done:'Concluída',failed:'Interrompida'};
const checks={clareza:'Clareza',identificacao:'Identificação',valor:'Valor',estrategia:'Estratégia',coerencia:'Coerência',acao:'Ação'};
const btn=(id,label,style='')=>'<button type="button" class="button '+style+'" data-cmd="'+id+'">'+esc(label)+'</button>';
const box=(name,description)=>'<div class="d-stat"><b>'+esc(name)+'</b><small>'+esc(description)+'</small></div>';
const track=id=>'vm-'+id.replaceAll('-','');
const copy=c=>[c.title,c.hook,c.story,c.lesson,c.bridge,c.cta,...(c.slides?.length?['Carrossel',...c.slides]:[])].join('\n\n');
const body=(title,value)=>'<section><h3>'+esc(title)+'</h3><p>'+esc(value)+'</p></section>';
const list=(rows,render)=>rows?.length?rows.map(render).join(''):'<p class="muted">Sem registros nesta rodada.</p>';
function sources(x){
 return '<div class="d-sub"><h2>Mercado e memória</h2><p>Manchetes dos últimos sete dias servem para descobrir assuntos. Confira a fonte antes de citar qualquer fato.</p><div class="d-pair"><div><h3>Sinais de mercado</h3>'+
 list(x.news,t=>'<p class="d-item">'+(/^https:\/\/news\.google\.com\//.test(t.link)?'<a rel="noreferrer" target="_blank" href="'+esc(t.link)+'">'+esc(t.title)+'</a>':esc(t.title))+'<small>'+esc(t.source)+'</small></p>')+
 '</div><div><h3>Decisões anteriores</h3>'+list(x.history,h=>'<p class="d-item">'+esc(h.title)+'<small>'+esc(states[h.decision])+' · '+esc(h.note)+'</small></p>')+
 '<h3>Referências aprovadas no Radar</h3>'+list(x.memory,m=>'<p class="d-item">'+esc(m.title)+'</p>')+'</div></div></div>';
}
function results(x){
 const s=x.commercial;
 return '<div class="d-sub"><h2>Resultados comerciais</h2>'+
 (s?'<p>Bitrix24 via Gestão de Carteiras · Funil Oportunidade · Criadas desde '+date(s.since)+' · Leitura de '+date(s.asof)+(s.stale?' · Base desatualizada':'')+'</p><div class="d-stats">'+box(s.opportunities,'Oportunidades')+box(s.proposals,'Com data de proposta')+box(s.wins,'Ganhas')+box(money(s.brl),'Ganhos em reais')+'</div><p><b>'+s.linked+' de '+s.opportunities+' oportunidades</b> com código de campanha de uma peça do Estúdio. O restante não foi atribuído a conteúdo.</p>'+s.items.map(t=>'<p class="d-item">'+esc(t.title)+' · '+t.opportunities+' oportunidades · '+t.proposals+' propostas · '+t.wins+' vendas · '+money(t.brl)+'</p>').join('')+body('Prioridade sugerida',s.priority):'<p>Sem leitura comercial nesta rodada.</p>')+
 '<h2>Desempenho por canal</h2><p>Metricool · 30 dias anteriores à rodada. O índice soma comentários, compartilhamentos, salvamentos e cliques disponíveis a cada cem contas alcançadas no Instagram ou cem impressões no LinkedIn. Compare peças dentro do mesmo canal e mercado. Destaques exigem ao menos três registros e usam a metade de maior exposição, sem sinal de mídia paga.</p><div class="d-pair">'+
 list(x.social,m=>'<section><h3>'+esc(m.network==='instagram'?'Instagram':'LinkedIn')+' · '+esc(m.market)+'</h3><small>'+esc(m.error||m.measured+' de '+m.read+' registros mensuráveis')+'</small>'+list(m.measured>=3?m.leaders:[],l=>'<p class="d-item"><strong>'+String(l.score).replace('.',',')+'</strong> · '+esc(l.headline)+'<small>'+l.reach+' '+(m.network==='instagram'?'de alcance':'impressões')+' · '+l.actions+' ações</small></p>')+'</section>')+'</div></div>';
}
function viewCard(c,run){
 const t=c.content,a=c.audit;
 return '<article class="d-article"><div class="d-eyebrow">'+esc(t.line+' / '+t.format)+'</div><h2>'+esc(t.title)+'</h2><p class="d-lead">'+esc(t.hook)+'</p>'+
 '<div class="d-copy">'+[t.story,t.lesson,t.bridge,t.cta].map(s=>'<p>'+esc(s)+'</p>').join('')+'</div>'+
 (t.slides?.length?'<h3>Sequência do carrossel</h3><ol>'+t.slides.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>':'')+
 body('Direção de arte',t.scene)+
 '<details><summary>Por que esta pauta?</summary>'+body('Decisor',t.reader)+body('Prioridade',t.why)+body('Sinal editorial',t.source)+(t.anchor?.url?.startsWith('https://vendamais.com.br/')?'<a href="'+esc(t.anchor.url)+'" target="_blank" rel="noreferrer">Consultar case no site</a>':'')+body('Serviço relacionado',t.service)+'</details>'+
 '<section><h3>Revisão pelos seis princípios</h3><div class="d-tags">'+Object.entries(checks).map(([k,label])=>'<span class="badge '+(a[k]?'good':'error')+'">'+(a[k]?'✓ ':'Rever · ')+label+'</span>').join('')+'</div><p>'+esc(a.comment)+'</p></section>'+
 (c.note?body('Última orientação',c.note):'')+
 '<div class="d-actions">'+(c.state==='selected'?btn('radar','Levar ao Radar','primary')+btn('back','Desfazer seleção'):c.state==='dismissed'?(a.pass?btn('back','Recuperar'):btn('edit','Pedir nova versão')):(a.pass?btn('choose','Selecionar pauta','primary'):'')+btn('edit','Pedir nova versão')+btn('drop','Descartar'))+
 btn('copy','Copiar texto')+'</div><form id="d-edit" hidden><label>O que deve mudar?<textarea maxlength="800" required rows="3" placeholder="Ex. Comece pela dúvida que o cliente traz à reunião."></textarea></label><div class="d-actions"><button class="button primary">Enviar para revisão</button>'+btn('cancel','Cancelar')+'</div></form>'+
 '<p class="muted">A seleção é interna. Levar ao Radar abre um novo briefing e preserva as edições existentes.</p>'+
 '<details><summary>Vínculo comercial</summary><p>Para acompanhar esta peça, use o código no campo de campanha da origem que alimenta o Bitrix. O vínculo só aparece após a entrada desse código na base comercial.</p><code>'+track(c.id)+'</code>'+btn('code','Copiar código')+'</details></article>';
}
function agents(r,cards,x){
 const s=x.commercial;
 const rows=[
 ['Inteligência de mercado',(x.news?.length||0)+' manchetes e '+(x.memory?.length||0)+' referências aprovadas'],
 ['Estratégia editorial',(r.cycle>0?1:r.report.plans?.length||0)+' pautas priorizadas para o público e os serviços da VendaMais'],
 ['Redação e revisão',cards.length+' peças avaliadas · '+cards.filter(c=>c.audit.pass).length+' passaram nos seis princípios'],
 ['Criação visual',cards.filter(c=>c.content.scene).length+' direções de arte · a geração de imagens continua no fluxo de produção'],
 ['Desempenho',(x.social||[]).reduce((a,m)=>a+(m.measured||0),0)+' registros mensuráveis das contas Brasil e LATAM'],
 ['Inteligência comercial',s?s.priority:'Sem sinal comercial disponível']];
 return '<div class="d-sub"><h2>Direção e equipe</h2><p>A direção reúne as fontes, ordena as pautas, distribui os formatos e devolve somente as peças reprovadas para uma rodada de correção. A decisão final é sua.</p><div class="d-pair">'+rows.map(([n,v])=>body(n,v)).join('')+'</div><h3>Histórico de decisões</h3><div id="d-log"></div></div>';
}
export async function mount(root,api,openRadar){
 let runs=[],cards=[],events=[],selected='',active='',tab='work',timer,busy=false;
 root._dispose?.();
 let disposed=false;
 root._dispose=()=>{disposed=true;clearTimeout(timer);};
 const query=(table,q)=>api.call('/rest/v1/vm_board_'+table+'?'+new URLSearchParams(q));
 root.innerHTML='<p class="muted" role="status">Carregando a reunião editorial…</p>';
 const note=t=>{const p=root.querySelector('#d-status');if(p){p.hidden=false;p.textContent=t;}};
 async function load(choose){
   clearTimeout(timer);
   const [rr,cc,ev,picks]=await Promise.all([query('runs',{select:'id,day,cycle,stage,report,parent_id,created_at',order:'created_at.desc',limit:25}),query('cards',{select:'*',order:'updated_at.desc',limit:140}),query('feedback',{select:'card_id,decision,note,created_at',order:'created_at.desc',limit:30}),query('cards',{select:'*',state:'eq.selected',order:'updated_at.desc',limit:500})]);
   if(disposed||root.hidden)return;
   runs=rr;cards=[...cc,...picks.filter(p=>p.state==='selected'&&!cc.some(c=>c.id===p.id))];events=ev;
   active=rr.find(r=>r.id===(choose||active))?.id||rr[0]?.id;
   render();
   const r=rr.find(x=>x.id===active);
   if(r&&!['done','failed'].includes(r.stage)){
     function poll(){
       if(disposed||root.hidden)return;
       if(busy||root.querySelector('#d-edit:not([hidden])')){timer=setTimeout(poll,18000);return;}
       load().catch(()=>note('Não foi possível atualizar. Confira novamente.'));
     }
     timer=setTimeout(poll,18000);
   }
 }
 function render(){
   const r=runs.find(t=>t.id===active);
   if(!r){root.innerHTML='<h1>Direção editorial</h1><p>Nenhuma rodada disponível para sua conta.</p><a href="#radar">Voltar ao Radar</a>';return;}
   const x=r.report.memory?r.report:runs.find(t=>t.day===(r.report.source_day||r.day)&&!t.cycle)?.report||r.report;
   const group=cards.filter(c=>c.run_id===active).sort((a,b)=>a.content.rank-b.content.rank);
   const choices=tab==='chosen'?cards.filter(c=>c.state==='selected'):group;
   const current=choices.find(t=>t.id===selected)||choices[0];selected=current?.id;
   root.innerHTML='<div class="d-top"><div><div class="d-eyebrow">VM Estúdio / Marketing</div><h1>Direção editorial</h1><p>Da pauta à conversa comercial</p></div><div><label>Rodada editorial<select id="d-run">'+runs.map(row=>'<option value="'+esc(row.id)+'" '+(row.id===active?'selected':'')+'>'+date(row.day)+(row.report.assisted?' · Edição assistida':row.cycle<0?' · Calibração '+Math.abs(row.cycle):row.cycle?' · Revisão '+row.cycle:' · Pautas do dia')+' · '+esc(stages[row.stage])+'</option>').join('')+'</select></label>'+btn('refresh','Atualizar')+'</div></div>'+
   '<div class="d-banner"><b>'+esc(stages[r.stage])+'</b> · '+group.length+' peças · '+group.filter(c=>c.state==='review').length+' para avaliar · '+group.filter(c=>c.state==='selected').length+' selecionadas<span>Geração diária de pautas e artes pausada</span></div>'+
   (r.report.failure?'<p role="alert">'+esc(r.report.failure)+'</p>':'')+(x.warnings||[]).map(w=>'<p class="muted">'+esc(w)+'</p>').join('')+
   '<div class="d-tabs">'+Object.entries({work:'Pautas',chosen:'Selecionadas',results:'Resultados',sources:'Mercado e memória',team:'Equipe'}).map(([key,l])=>'<button data-tab="'+key+'" aria-pressed="'+(tab===key)+'">'+l+'</button>').join('')+'</div><p id="d-status" hidden role="status"></p>'+
   (tab==='sources'?sources(x):tab==='team'?agents(r,group,x):tab==='results'?results(x):
   !current?'<p class="d-sub">'+(tab==='chosen'?'Selecione uma pauta para guardá-la aqui.':r.stage==='failed'?'Rodada interrompida. As edições anteriores estão disponíveis na lista.':'A direção está preparando os rascunhos. A tela será atualizada automaticamente.')+'</p>':
   '<div class="d-grid"><aside>'+choices.map(c=>'<button data-id="'+esc(c.id)+'" aria-pressed="'+(current.id===c.id)+'"><small>'+esc(c.content.format+' · '+c.content.line)+'</small><strong>'+esc(c.content.title)+'</strong><span class="badge '+(c.state==='selected'?'good':c.state==='revise'?'wait':'')+'">'+esc(states[c.state])+'</span></button>').join('')+'</aside>'+viewCard(current,r)+'</div>');
   if(tab==='team')root.querySelector('#d-log').innerHTML=list(events,e=>'<p class="d-item">'+date(e.created_at)+' · '+esc(states[e.decision])+' · '+esc(cards.find(c=>c.id===e.card_id)?.content.title||'Pauta anterior')+'<small>'+esc(e.note)+'</small></p>');
 }
 async function act(cmd,noteText=''){
   if(busy)return;
   const c=cards.find(v=>v.id===selected);
   if(cmd==='refresh')return load();
   if(!c)return;
   if(cmd==='edit'||cmd==='cancel'){root.querySelector('#d-edit').hidden=cmd==='cancel';if(cmd==='edit')root.querySelector('textarea').focus();return;}
   if(cmd==='copy'||cmd==='code'){await navigator.clipboard.writeText(cmd==='copy'?copy(c.content):track(c.id));note('Copiado.');return;}
   if(cmd==='radar'&&c.state==='selected'){openRadar(copy(c.content)+'\n\nDecisor: '+c.content.reader+'\nServiço: '+c.content.service);return;}
   const choice={choose:'selected',back:c.audit.pass?'review':'revise',drop:'dismissed'}[cmd];
   if(!choice&&cmd!=='rewrite')return;
   busy=true;root.setAttribute('aria-busy','true');
   try{
    const rewrite=cmd==='rewrite';
    const result=await api.call('/rest/v1/rpc/vm_board_'+(rewrite?'rewrite':'decide'),{method:'POST',data:{card:c.id,version:c.revision,feedback:noteText,...(rewrite?{}:{choice})}});
    if(rewrite)tab='work';
    await load(rewrite?result:undefined);
    note(rewrite?'Nova versão solicitada. A anterior foi preservada.':'Decisão registrada. Nenhum conteúdo foi publicado.');
   }catch{note('Decisão não confirmada. Atualize a tela. Há um limite de três pedidos de revisão por dia.');}finally{busy=false;root.removeAttribute('aria-busy');}
 }
 root.onchange=e=>{if(e.target.id==='d-run'){active=e.target.value;selected='';tab='work';load().catch(()=>note('Falha ao atualizar.'));}};
 root.onclick=e=>{const b=e.target.closest('button');if(!b||busy)return;
   if(b.dataset.tab){tab=b.dataset.tab;render();}
   else if(b.dataset.id){selected=b.dataset.id;render();}
   else if(b.dataset.cmd)act(b.dataset.cmd).catch(()=>note('Não foi possível concluir a ação.'));
 };
 root.onsubmit=e=>{e.preventDefault();const s=root.querySelector('textarea').value.trim();if(s.length<3)return note('Descreva o ajuste desejado.');act('rewrite',s);};
 await load();
}
