// Regression tests for the Bitrix24 HTML export workflow that succeeded for Radar 31.
// A .html download rendered by the browser is not a substitute for copying literal source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../studio/studio.js', import.meta.url), 'utf8');
const exporter = readFileSync(new URL('../studio/bitrix.js', import.meta.url), 'utf8');

test('a prominent approved-newsletter action opens the actual HTML as text/plain', () => {
  assert.match(source, /button\('open-bitrix-source', 'Abrir código HTML para copiar', 'primary'/);
  assert.match(source, /new Blob\(\[html\], \{ type: 'text\/plain;charset=utf-8' \}\)/);
  assert.match(source, /window\.open\(url, '_blank'\)/);
  assert.match(source, /approvedHtmlForBitrix\(newsletter, edition\.edition_date\)/);
});

test('the editor gives clear instructions and still requires a rendered email test', () => {
  assert.match(source, /MODELO HTML PERSONALIZADO/);
  assert.match(source, /Ctrl\+A, Ctrl\+C/);
  assert.match(source, /html_test_rendered/);
  assert.match(exporter, /UNSUBSCRIBE_LINK/);
});

test('the text source route cannot silently export unapproved newsletters', () => {
  assert.match(source, /const html = approvedHtmlForBitrix\(newsletter, edition\.edition_date\)/);
  assert.match(exporter, /if \(!newsletter\?\.is_approved/);
});
