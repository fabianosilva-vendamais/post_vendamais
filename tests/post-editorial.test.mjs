import test from 'node:test';
import assert from 'node:assert/strict';
import {generateEditorialPosts,validatePlan,validateCopy,validateAudit,validateVisualReview,hasEditorialReview,CHECKS,VISUAL_CHECKS} from '../studio/post-editorial.js';
const angles=['consulting','training','business'];
const newsletter={headline:'Como vender mais e com mais margem em 2027?',article:'Revise os clientes conquistados em 2026. Compare margem e frequência de compra. Antes de buscar mais volume, decida se é preciso mudar o preço. Uma prioridade precisa de gente, tempo e orçamento.'};
const anchors=['Revise os clientes conquistados em 2026.','Antes de buscar mais volume, decida se é preciso mudar o preço.','Uma prioridade precisa de gente, tempo e orçamento.'];
const headlines=['Sua empresa está prospectando os clientes certos?','Vender mais sem dar mais descontos','Quais são suas prioridades de vendas para 2027?'];
const plans=angles.map((angle,i)=>({angle,idea:'Tese comercial '+i,source_excerpt:anchors[i],reader_problem:'Problema familiar para a liderança',takeaway:'Uma decisão prática e útil',next_step:'Converse sobre estratégia de vendas'}));
const posts=angles.map((angle,i)=>({angle,headline:headlines[i],subtitle:'',caption:'Sua empresa precisa comparar o resultado das vendas com as condições de atendimento e decidir onde atuar. Converse com a VendaMais sobre os próximos passos: https://vendamais.com.br/contato/'}));
const reviews=angles.map(angle=>({angle,checks:Object.fromEntries(CHECKS.map(k=>[k,true])),issues:''}));
const directions=angles.map((angle,i)=>({angle,scene:'Cena publicitária distinta '+i+' com ação concreta em plano central, espaço livre acima e fundo com contraste.',visual_rationale:'Ilustra de maneira direta a decisão comercial.'}));
const reply=v=>({text:JSON.stringify(v)});
function fixture(override={}){
  let history=[];
  const call=async x=>{const purpose=x.purpose.split('.').at(-1);history.push(purpose);let fn=override[purpose];if(fn)return reply(fn(history.filter(a=>a===purpose).length,x));return reply({strategy:{plans},copy:{posts},critique:{reviews},direction:{directions}}[purpose]);};
  return {history,call,run:()=>generateEditorialPosts({angles,newsletter,call,instruction:'Usar palavras comuns',examples:[{headline:'Exemplo aprovado'}]})};
}
test('sequence strategy -> copy -> independent audit -> art, with audit persisted',async()=>{
  let f=fixture();let r=await f.run();assert.deepEqual(f.history,['strategy','copy','critique','direction']);assert.equal(r.length,3);
  for(let d of r){assert.equal(d.editorial.feedback,'Usar palavras comuns');assert.equal(d.editorial.reference_count,1);assert.ok(hasEditorialReview({radar_editorial:d.editorial}));}
});
test('critical rejection triggers a new copy and independent audit before any art',async()=>{
  const bad=structuredClone(reviews);bad[0].checks.clareza=false;bad[0].issues='Título confuso';
  let f=fixture({critique:n=>({reviews:n===1?bad:reviews})});
  await f.run();assert.deepEqual(f.history,['strategy','copy','critique','copy','critique','direction']);
});
test('three critical rejections block art and leave prior content untouched',async()=>{
  const bad=structuredClone(reviews);bad[0].checks.valor=false;
  const f=fixture({critique:()=>({reviews:bad})});await assert.rejects(f.run(),/reprovou/);assert.ok(!f.history.includes('direction'));
});
test('headline/CTA failures prevent audit until repaired',async()=>{
  let invalid=structuredClone(posts);invalid[1].caption='Sem contato.';let f=fixture({copy:n=>({posts:n===1?invalid:posts})});
  await f.run();assert.deepEqual(f.history,['strategy','copy','copy','critique','direction']);
});
test('source anchors and exact set of angles enforced',()=>{
  assert.equal(validatePlan({plans},angles,JSON.stringify(newsletter)).length,3);
  const bad=structuredClone(plans);bad[0].source_excerpt='Dado inventado sem fonte literal.';
  assert.equal(validatePlan({plans:bad},angles,JSON.stringify(newsletter)),null);
  assert.ok(validateCopy({posts:[posts[0],posts[0],posts[1]]},angles).issues.length);
  assert.equal(validateAudit({reviews:reviews.slice(1)},angles),null);
});
test('visual audit fail-closed: incomplete or negative review cannot save as passed',()=>{
  const v={observed:'Manchete e logo legíveis',issues:'',checks:Object.fromEntries(VISUAL_CHECKS.map(k=>[k,true]))};
  assert.ok(validateVisualReview(v).passed);
  v.checks.conexao=false;assert.equal(validateVisualReview(v).passed,false);
  delete v.checks.marca;assert.equal(validateVisualReview(v),null);
  assert.equal(hasEditorialReview({}),false);
});
