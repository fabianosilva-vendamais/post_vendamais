import test from 'node:test';
import assert from 'node:assert/strict';
import { bitrixDraft,bitrixCheckpoint } from '../studio/bitrix.js';
const newsletter={id:'nl1',is_approved:true};
const draft={status:'draft',campaign_id:'439',newsletter_version_id:'nl1',html_verified:true,exclusions_confirmed:true,exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041',test_status:'received',test_html_mime_verified:true};
test('confirmed draft and received test do not count as scheduling',()=>{const exports={bitrix24_draft:draft};assert.equal(bitrixDraft(exports,newsletter).prepared,true);assert.equal(bitrixDraft(exports,newsletter).testReceived,true);assert.equal(bitrixCheckpoint(exports).recorded,false);assert.equal(bitrixDraft(exports,newsletter).url,'https://bt.vendamais.com.br/marketing/letter/edit/439/');});
test('stale newsletter, template or missing exclusion cannot be accepted',()=>{assert.equal(bitrixDraft({bitrix24_draft:draft},{...newsletter,id:'nl2'}).prepared,false);assert.equal(bitrixDraft({bitrix24_draft:{...draft,campaign_id:'421'}},newsletter).prepared,false);assert.equal(bitrixDraft({bitrix24_draft:{...draft,exclude_company_owner_id:'other'}},newsletter).prepared,false);assert.equal(bitrixDraft({bitrix24_draft:{...draft,campaign_id:'https://bad.example'}},newsletter).url,'');});

test('native Bitrix UI verification is distinct from API verification',()=>{
  const scheduled={...draft,status:'scheduled',scheduled_at:'2026-12-16T06:00',verified_in_bitrix24_ui:true,confirmation_source:'bitrix24_authenticated_browser'};
  assert.equal(bitrixCheckpoint({bitrix24:scheduled}).browserVerified,true);
  assert.equal(bitrixCheckpoint({bitrix24:scheduled}).externallyVerified,false);
  assert.equal(bitrixCheckpoint({bitrix24:{...scheduled,confirmation_source:'user_reported_bitrix24_ui'}}).browserVerified,false);
});
