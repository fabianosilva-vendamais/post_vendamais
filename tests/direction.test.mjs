import test from 'node:test';
import assert from 'node:assert/strict';
import {sales,commercial,analytics,makeBrief,plans,drafts,audit,evidence,checks} from '../supabase/functions/vm-direction/domain.js';
const totals={opportunities:12,proposals:3,wins:1,brl:1000};
const source={asof:'2026-12-20T12:00:00Z',since:'2026-11-01',groups:{total:totals,unlinked:totals}};
test('Only validated aggregates pass, no personal details',()=>{
 assert.deepEqual(sales({...source,email:'sensitive'}),{...source,asof:'2026-12-20T12:00:00.000Z'});
 assert.throws(()=>sales({...source,groups:{total:totals,bad:totals}}));
 assert.throws(()=>sales({...source,groups:{total:totals}}));
});
test('Do not assign general revenue to editorial',()=>{
 const r=commercial(source,[],'2026-12-24');assert.equal(r.linked,0);assert.equal(r.unlinked,12);assert.ok(r.stale);
 const id='ad231fd2-0114-4210-84fe-651dec2b86bc';
 const g=sales({...source,groups:{total:totals,['vm-'+id.replaceAll('-','')]:totals}});
 assert.equal(commercial(g,[{id,content:{title:'Recorrência'}}],'2026-12-20').linked,12);
 assert.equal(commercial(g,[],'2026-12-20').linked,0);
});
test('Do not rank small or paid samples or mistake missing measurements for zeros',()=>{
 const p={reach:200,shares:2,content:'Original'};
 assert.deepEqual(analytics([p],'instagram','BR',[]).leaders,[]);
 const r=analytics([p,{...p,shares:90,spend:400},{...p,reach:5},{...p,shares:null}],'instagram','BR',[]);
 assert.equal(r.measured,3);assert.equal(r.leaders.length,1);assert.equal(r.leaders[0].score,1);
});
test('Rotates six editorial lines and restricts cases to checked evidence',()=>{
 const inputs=Array.from({length:6},(_,i)=>makeBrief({day:'2026-12-'+(20+i),report:{}}));
 assert.equal(new Set(inputs.flatMap(b=>b.agenda)).size,6);
 assert.equal(new Set(inputs.map(b=>b.caseSource?.name).filter(Boolean)).size,3);
});
const ok=slot=>({slot,...Object.fromEntries(checks.map(k=>[k,true])),comment:'Coerente'});
const post={slot:1,rank:1,line:'Negócio',format:'Post',question:'Quanto sobra?',title:'A visita vale a viagem?',hook:'Quem absorve o frete?',story:'Uma visita exigiu nova viagem.',lesson:'Calcule antes de combinar o preço.',bridge:'A consultoria da VendaMais ajuda sua equipe.',cta:'Vamos rever a política de descontos?',scene:'Um painel de entregas.',slides:[]};
test('Six checks and a specific commercial bridge are mandatory',()=>{
 assert.ok(audit({items:[ok(1)]},[post])[0].audit.pass);
 for(let k of checks)assert.equal(audit({items:[{...ok(1),[k]:false}]},[post])[0].audit.pass,false);
 for(let condition of [{bridge:'Ajudamos.'},{cta:'Saiba mais'},{title:'Rotina de avanço'},{story:'Garantimos 30% de aumento.'},{story:'Veja o Mercado Livre.'},{format:'Carrossel'}])assert.equal(audit({items:[ok(1)]},[{...post,...condition}])[0].audit.pass,false);
});
test('Factual anchor must be preserved, without invented result',()=>{
 let c={...post,line:'Case',anchor:evidence[0]};
 assert.ok(!audit({items:[ok(1)]},[c])[0].audit.pass);
 c.story=c.anchor.fact;assert.ok(audit({items:[ok(1)]},[c])[0].audit.pass);
 c.story+=' O faturamento dobrou.';assert.ok(!audit({items:[ok(1)]},[c])[0].audit.pass);
});
test('No reassignment or duplicate slots, preserve accepted work on repair',()=>{
 assert.throws(()=>plans({items:[post,post,post]},{}));assert.throws(()=>drafts({items:[post]},[{slot:2}]));
 const prior=audit({items:[ok(1)]},[post]);
 let fixed={...post,slot:2,rank:2,title:'Onde vender?',cta:'Como montar um plano para negociar com margem?'};
 const out=audit({items:[ok(2)]},[fixed],prior);
 assert.deepEqual(out[0],prior[0]);assert.ok(out[1].audit.pass);
 fixed.cta=post.cta;assert.ok(!audit({items:[ok(2)]},[fixed],prior)[1].audit.pass);
});
