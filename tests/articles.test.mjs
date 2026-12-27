import test from 'node:test';
import assert from 'node:assert/strict';
import {readGuide,articleRequest,articleResult,editorialName} from '../studio/articles.js';
const list=[editorialName,'LinkedIn','SEO','GEO'].map(name=>({name,guide:'Regra '+name,url:'https://docs.google.com/',version:'1.0'}));
test('10 · criação LinkedIn, autoria, mercado, capa e retorno',()=>{
 for(const lang of ['pt','es'])for(const author of ['VendaMais','Fabiano Silva','Marcelo Caetano','Raul Candeloro']){
 const f={lang,author,source:'simulação',format:'Artigo'};
 const r=articleRequest(list,f);
 const {task,...material}=JSON.parse(r.prompt);assert.ok(task);assert.deepEqual(material,f);
 assert.match(r.system,/Artigos e Newsletters v1.0/);
 assert.match(r.system,/LinkedIn v1.0/);
 assert.match(r.system,/capa 16:9/);
 assert.doesNotMatch(r.system,/Regra SEO/);
 }
 const ok={draft:'Pedido',reply:'Notas'};
 assert.deepEqual(articleResult(JSON.stringify(ok)),ok);
 assert.throws(()=>articleResult('{"draft":"incompleto"}'));
});
test('10 · Radar recebe SEO e GEO e recusa catálogo incompleto',()=>{
 const guide=readGuide(list,'Radar');
 assert.match(guide,/Regra SEO/);assert.match(guide,/Regra GEO/);
 assert.doesNotMatch(guide,/Regra LinkedIn/);
 assert.throws(()=>readGuide(list.slice(1),'Radar'));
 assert.throws(()=>articleRequest([],{}));
});
test('10 · conteúdo agrupado e notas separadas',()=>{
 const r=articleResult(JSON.stringify({draft:{titulo:'Frete',corpo:'Carga retornando de outra praça. '.repeat(5)},reply:{capa:'Caminhão',limite:'Rota'}}));
 assert.match(r.draft,/^# Frete/);assert.match(r.reply,/Caminhão/);assert.doesNotMatch(r.draft,/Caminhão/);
 assert.throws(()=>articleResult('{"draft":{"title":"Só título"},"reply":"Notas"}'));
});
