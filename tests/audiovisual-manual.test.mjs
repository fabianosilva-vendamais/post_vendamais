import test from 'node:test';
import assert from 'node:assert/strict';
import {manual09,guide09,apply09,assist09} from '../studio/audiovisual-manual.js';
import {validateBrief} from '../supabase/functions/vm-video-studio/domain.js';
test('09 · original, histórico e orientação local em PT/ES',()=>{
 for(const html of [manual09(),manual09(true),guide09()])assert.ok(html.includes('1NVrpyLA8nXUvuPzPFwipdSdSTBYGQGynQcVVYuzmO9U'));
 for(const lang of ['pt','es'])for(const duration of [10,15]){
  const base='Gerência comercial em uma distribuidora';
  const brief=apply09(base,lang);
  assert.ok(brief.startsWith(base));assert.match(brief,lang==='es'?/decisión/:/decisão/);
  assert.equal(apply09(brief+' ajuste',lang),brief+' ajuste');
  assert.equal(validateBrief({brief,lang,duration,topic:base}).brief,brief);
 }
});
test('09 · preservar o texto sem truncar',()=>{
 const brief={value:'a'.repeat(5999),maxLength:6000},msg={};
 assist09({elements:{brief,lang:{value:'pt'}},querySelector:()=>msg});
 assert.equal(brief.value.length,5999);assert.match(msg.textContent,/preservado/);
});
