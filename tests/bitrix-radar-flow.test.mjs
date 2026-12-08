import test from 'node:test';
import assert from 'node:assert/strict';
import { activeNewsletter, approvedHtmlForBitrix, bitrixCheckpoint, BITRIX_SEGMENTS } from '../studio/bitrix.js';

const original = '<!DOCTYPE html><html><head><style>body{color:red}</style></head><body><table><tr><td>VendaMais Radar • 09/12/2026 <a href="https://vendamais.com.br/contato/">Contato</a> <a href="#UNSUBSCRIBE_LINK#">Cancelar inscrição</a></td></tr></table></body></html>';

test('exporta o HTML aprovado para Bitrix sem reescrever o conteúdo editorial', () => {
  const html = approvedHtmlForBitrix({ is_approved: true, html: original }, '2026-12-09');
  assert.match(html, /VendaMais Radar • 09\/12\/2026/);
  assert.match(html, /https:\/\/vendamais.com.br\/contato\//);
  assert.doesNotMatch(html, /<!doctype|<head|<body/gi);
  assert.match(html, /href="#UNSUBSCRIBE_LINK#"/, 'Modelo HTML personalizado exige link de descadastro');
  assert.match(html, /<table[ >]/i, 'O email deve conter estrutura HTML real');
  assert.doesNotMatch(html, /&lt;table|&lt;div/i, 'Não exportar HTML escapado como texto');
});
test('bloqueia envio com HTML sem descadastro obrigatório', () => {
  const noUnsubscribe = original.replace(/<a href="#UNSUBSCRIBE_LINK#">Cancelar inscrição<\\/a>/, '');
  assert.throws(() => approvedHtmlForBitrix({ is_approved: true, html: noUnsubscribe }, '2026-12-09'), /cancelamento/);
});

test('bloqueia versão não aprovada ou data desatualizada', () => {
  assert.throws(() => approvedHtmlForBitrix({ is_approved: false, html: original }, '2026-12-09'), /Aprove/);
  assert.throws(() => approvedHtmlForBitrix({ is_approved: true, html: original }, '2026-12-02'), /data/);
});
test('seleciona a aprovação mais recente quando há duplicidade legada', () => {
  assert.equal(activeNewsletter([{ id:'v1', n:1, is_approved:true }, {id:'v3',n:3,is_approved:true}]).id,'v3');
});
test('só reconhece confirmação manual Bitrix com exclusões Caetano e identificação da campanha', () => {
  assert.equal(bitrixCheckpoint({}).recorded, false);
  assert.equal(bitrixCheckpoint({ bitrix24: { campaign_id:'421',status:'scheduled',scheduled_at:'2026-12-09T06:00',
    exclusions_confirmed:true,exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041' }}).recorded, false, 'Modelo 421 não é campanha real');
  assert.equal(bitrixCheckpoint({ bitrix24: { campaign_id:'421',status:'scheduled',scheduled_at:'2026-12-09T06:00',
    exclusions_confirmed:false,exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041' }}).recorded, false);
  const state=bitrixCheckpoint({ bitrix24: { campaign_id:'456',status:'scheduled',scheduled_at:'2026-12-09T06:00',
    exclusions_confirmed:true,exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041' }});
  assert.equal(state.recorded,true);
  assert.equal(state.externallyVerified,false);
  assert.equal(BITRIX_SEGMENTS.caetanoId,'2041');
});
