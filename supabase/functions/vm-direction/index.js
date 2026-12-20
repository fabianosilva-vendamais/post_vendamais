import {sales,analytics,commercial,makeBrief,plans,drafts,audit,policy,prompts} from './domain.js';
const env=k=>Deno.env.get(k)||'';
const base=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');
const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
const send=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
async function read(url,init={},ms=15000){
 const res=await fetch(url,{...init,signal:AbortSignal.timeout(ms),redirect:'error'});
 if(!res.ok)throw Error('HTTP '+res.status);
 return res.json();
}
const rpc=(name,body)=>read(base+'/rest/v1/rpc/vm_board_'+name,{method:'POST',headers,body:JSON.stringify(body)});
const list=(table,params)=>read(base+'/rest/v1/'+table+'?'+new URLSearchParams(params),{headers});
async function media(network,market,day,approved){
 const userId=env('METRICOOL_USER_ID'),token=env('METRICOOL_USER_TOKEN');
 const from=new Date(Date.parse(day)-30*86400000).toISOString().slice(0,10)+'T00:00:00';
 const params=new URLSearchParams({userId,blogId:market==='BR'?'6944421':'7718406',from,to:day+'T00:00:00',timezone:'America/Sao_Paulo'});
 try{
 if(!userId||!token)throw Error('offline');
 const res=await read('https://app.metricool.com/api/v2/analytics/posts/'+network+'?'+params,{headers:{'X-Mc-Auth':token}},26000);
 return analytics(res.data,network,market,approved);
 }catch(e){return {market,network,error:/^HTTP \d+$/.test(e.message)?e.message:'Indisponível'};}
}
async function news(q){
 const url='https://news.google.com/rss/search?'+new URLSearchParams({q:q+' when:7d',hl:'pt-BR',gl:'BR',ceid:'BR:pt-419'});
 const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('rss');
 const items=[];
 for(let [,body] of (await r.text()).matchAll(/<item>([\s\S]*?)<\/item>/g)){
 const get=k=>(body.match(new RegExp('<'+k+'(?: [^>]*)?>([\\s\\S]*?)</'+k+'>'))?.[1]||'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').slice(0,1200);
 const title=get('title').slice(0,180),link=get('link'),published=get('pubDate');
 if(title&&/^https:\/\/news\.google\.com\//.test(link)&&Date.parse(published)>Date.now()-8*86400000)items.push({title,link,published,source:get('source').slice(0,80)});
 if(items.length===3)break;
 }
 return items;
}
async function collect(r){
 const w='eq.'+r.workspace_id;
 const [eds,history,crm,results]=await Promise.all([
 list('editions',{workspace_id:w,select:'id',order:'edition_date.desc',limit:'50'}),
 list('vm_board_cards',{workspace_id:w,select:'id,state,note,content,audit',order:'updated_at.desc',limit:150}),
 list('vm_board_sales',{workspace_id:w,select:'snapshot'}),
 Promise.allSettled(['vendas B2B','gestão comercial vendas','treinamento de vendas líderes','expansão comercial América Latina'].map(news))]);
 const ids=eds.map(x=>x.id).filter(id=>/^[\w-]+$/.test(id));
 const posts=ids.length?await list('posts',{edition_id:'in.('+ids.join(',')+')',status:'in.(approved,exported)',select:'id,angle,content_json',order:'updated_at.desc',limit:45}):[];
 const memory=posts.filter(p=>p.content_json?.headline).map(p=>({id:p.id,title:p.content_json.headline.slice(0,130),angle:p.angle,caption:String(p.content_json.caption?.body||'').slice(0,400)}));
 const social=await Promise.all(['BR','LATAM'].flatMap(m=>['instagram','linkedin'].map(n=>media(n,m,r.day,memory))));
 const signals=[...new Set(results.flatMap(x=>x.value?.map(y=>y.source)||[]))];
 const headlines=[...new Map(results.flatMap(x=>x.value||[]).map(t=>[t.title,t])).values()];
 const insight=commercial(crm[0]?.snapshot,history,r.day);
 const notes=history.slice(0,15).map(c=>({title:c.content.title,decision:c.state,note:c.note||c.audit.comment}));
 const warnings=[];
 if(social.some(m=>m.measured>0&&m.measured<3))warnings.push('Amostras com menos de três peças não geram ranking.');
 if(!headlines.length)warnings.push('Sem manchetes atuais. Usamos o acervo.');
 if(!insight||insight.stale)warnings.push('Base comercial ausente ou desatualizada.');
 for(const m of social)if(m.error||!m.measured)warnings.push(m.network+' '+m.market+' • '+(m.error||'sem amostra mensurável'));
 return {news:headlines,signals,memory,history:notes,social,commercial:insight,warnings};
}
function shape(props){return {type:'object',properties:props,additionalProperties:false,required:Object.keys(props)};}
async function ai(task,input){
 const targets=task==='strategy'?[1,2,3]:(input.selected||input.pieces).map(t=>t.slot);
 const strings=task==='strategy'?['idea','reader','why','question','service','source']:task==='write'?['title','hook','story','lesson','bridge','cta','scene']:['comment'];
 const fields=Object.fromEntries(strings.map(k=>[k,{type:'string'}]));
 if(task==='write')fields.slides={type:'array',items:{type:'string'}};
 if(task==='audit')for(const k of ['clareza','identificacao','valor','estrategia','coerencia','acao'])fields[k]={type:'boolean'};
 if(task==='strategy')fields.priority={type:'integer',enum:[1,2,3]};
 const schema=shape(Object.fromEntries(targets.map(i=>['slot'+i,shape(fields)])));
 const prompt=JSON.stringify(input);
 if(prompt.length>26000)throw Error('context');
 const system=policy.replace('{"items":[...]}','no esquema obrigatório')+' '+prompts[task]+' Use as chaves slot1, slot2 e slot3 apenas para os slots pedidos, na posição original. Na estratégia, priority 1 é a maior prioridade e cada número aparece uma vez. Em slides devolva uma lista vazia para post e newsletter. Não use os nomes das redes como prova.';
 const result=await read('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+env('OPENAI_API_KEY'),'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-5.4-mini',store:false,reasoning_effort:'low',max_completion_tokens:4200,messages:[{role:'system',content:system},{role:'user',content:prompt}],response_format:{type:'json_schema',json_schema:{name:'vm_'+task,strict:true,schema}}})},105000);
 const out=JSON.parse(result.choices[0].message.content);
 const items=targets.map(slot=>({...out['slot'+slot],slot}));
 if(task==='strategy')items.sort((a,b)=>a.priority-b.priority);
 return {items};
}
async function processRun(r){
 const x=r.report;
 switch(r.stage){
 case 'collect':return ['strategy',await collect(r)];
 case 'strategy':{const b=makeBrief(r);return ['write',{plans:plans(await ai('strategy',b),b)}];}
 case 'write':return ['audit',{drafts:drafts(await ai('write',{selected:x.plans,history:x.history.slice(0,5)}),x.plans)}];
 case 'audit':case 'recheck':{
 const candidates=r.stage==='audit'?x.drafts:x.revised;
 const evaluated=audit(await ai('audit',{pieces:candidates}),candidates,x.first||[]);
 if(r.stage==='audit'&&evaluated.some(v=>!v.audit.pass))return ['repair',{first:evaluated}];
 return ['done',{ready:evaluated.filter(x=>x.audit.pass).length},evaluated];}
 case 'repair':{
 const rejected=x.first.filter(v=>!v.audit.pass);
 const selected=x.plans.filter(p=>rejected.some(v=>v.slot===p.slot));
 return ['recheck',{revised:drafts(await ai('write',{selected,fix:rejected.map(v=>({slot:v.slot,feedback:v.audit.comment})),instruction:'Nova redação do zero. Não use clichês, abstrações, ou convites genéricos. Concretize a cena citando o que alguém faria ou diria. Título como pergunta direta e natural. Varie o início e o fim de cada CTA. Use um problema de uma filial, um representante ou um comprador.',avoid:x.first.filter(v=>v.audit.pass).map(v=>v.content.cta)}),selected)}];}
 default:throw Error('phase');
 }
}
Deno.serve(async req=>{
 const auth=req.headers.get('authorization')||'';
 if(req.method!=='POST'||!/^Bearer [a-f0-9]{64}$/.test(auth))return send({},403);
 let r;
 try{
 const token=await digest(auth.slice(7));const raw=await req.text();if(raw.length>240000)return send({},413);
 const b=JSON.parse(raw);
 if(b.sales){const ok=await rpc('sales_receive',{digest_value:token,data:sales(b.sales)});return send({ok},ok?200:403);}
 if(!/^[0-9a-f-]{36}$/.test(b.job))return send({},403);
 r=await rpc('claim',{job:b.job,digest_value:token});if(!r)return send({},403);
 const [next,patch,cards=[]]=await processRun(r);
 const ok=await rpc('advance',{run:r.id,previous:r.stage,next_phase:next,patch,cards});
 return send({ok,next},ok?200:409);
 }catch(e){
 const message=/^(HTTP \d+|plan\.\w+|draft\.\w+|audit|context|slot[s]?|sales|balance)$/.test(e.message)?e.message:'resposta não confirmada';
 if(r?.id){
 const fallback=!r.cycle&&r.report?.first&&['repair','recheck'].includes(r.stage);
 await rpc('advance',{run:r.id,previous:r.stage,next_phase:fallback?'done':'failed',patch:{failure:r.stage+' • '+message},cards:fallback?r.report.first:[]}).catch(()=>{});
 }
 return send({ok:false,stage:r?.stage||'entrada',message},500);
 }
});
