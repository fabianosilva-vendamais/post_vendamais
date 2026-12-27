// Resumo versionado da frente 09. O original e o registro de evidências ficam no Drive.
const original='https://docs.google.com/document/d/1NVrpyLA8nXUvuPzPFwipdSdSTBYGQGynQcVVYuzmO9U/edit?usp=drivesdk';
const history=[
 {version:'1.0',date:'26/12/2026',change:'Roteiros de 6 a 180 s, produção com IA, revisão e entrega por canal.',lesson:'Pedido mínimo · a barreira torna a recusa visível. Conferir se o público entende a recorrência e a margem. Resultado comercial ainda sem medição.'}
];
const current=history[0];
const link='<a href="'+original+'" target="_blank" rel="noopener noreferrer">Abrir manual oficial ↗</a>';
const review='<p><strong>Antes de aprovar</strong> · Confira compreensão sem som, evidência, continuidade, locução e mixagem no celular. Valide capa, legenda, marca, direitos e uma única ação. Registre a versão, o motivo da decisão e o resultado quando medido.</p>';
export function manual09(log=false){
 return '<article id="av09"><h2>09 · Vídeos e comerciais publicitários</h2><p>'+link+' · v'+current.version+' · '+current.date+' · Revisão semanal às segundas, 5h30 de Brasília</p>'+
 (log?history.map(r=>'<details open><summary>v'+r.version+' · '+r.date+'</summary><p>'+r.change+'</p><p>'+r.lesson+'</p></details>').join(''):'<p>'+current.change+'</p><p>'+current.lesson+'</p>')+
 '<a href="/studio/video.html">Abrir Estúdio audiovisual →</a></article>';
}
export function guide09(){
 return '<details><summary>09 · Direção e revisão de vídeo · v'+current.version+'</summary><p>'+link+' · '+current.date+'</p><p>Escolha uma decisão do cliente e uma prova autorizada. Compare duas ideias e descarte a que serviria a qualquer concorrente. Aqui, pilotos verticais de 10 ou 15 segundos.</p>'+review+'</details>';
}
export function apply09(value,lang){
 if(value.includes('[VM-AV09 v'))return value;
 const task=lang==='es'?'Muestra una decisión empresarial, una prueba verificable y un solo paso siguiente. Mantén la continuidad del gesto, la luz y el sonido. Haz que se entienda sin audio. No inventes cifras ni testimonios.':'Mostre uma decisão empresarial, uma prova verificável e um único próximo passo. Preserve gesto, luz e som entre planos. Garanta compreensão sem áudio. Não invente números nem depoimentos.';
 return value+'\n[VM-AV09 v'+current.version+'] '+task;
}
export function assist09(form){
 const {brief,lang}=form.elements, message=form.querySelector('[data-av-feedback]');
 const next=apply09(brief.value,lang.value);
 if(next===brief.value){message.textContent='O briefing já inclui uma versão da orientação.';return;}
 if(next.length>brief.maxLength){message.textContent='Sem espaço para a orientação. Encurte o briefing em '+(next.length-brief.maxLength)+' caracteres. O texto foi preservado.';return;}
 brief.value=next;
 message.textContent='Orientação incluída. Edite ou remova a última linha antes de criar o storyboard.';
 brief.focus();brief.setSelectionRange(next.length,next.length);
}
