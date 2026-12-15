// Adaptador editorial do Radar para o Marketing do Bitrix24.
// Não cria campanhas nem declara um envio confirmado sem recibo do próprio Bitrix.
export const BITRIX_SEGMENTS = Object.freeze({
  included: 'Radar VM - Base completa dinâmica - USAR com exclusões Caetano',
  excludedContacts: 'EXCLUIR Radar VM - Contatos do gestor Marcelo Caetano',
  excludedCompanies: 'EXCLUIR Radar VM - Empresas do gestor Marcelo Caetano',
  caetanoId: '2041'
});

export function activeNewsletter(versions = []) {
  return [...versions].filter(row => row?.is_approved)
    .sort((a, b) => Number(b.n || 0) - Number(a.n || 0))[0] ||
    [...versions].sort((a, b) => Number(b.n || 0) - Number(a.n || 0))[0];
}

export function approvedHtmlForBitrix(newsletter, editionDate = '') {
  if (!newsletter?.is_approved || typeof newsletter.html !== 'string' || newsletter.html.length < 100) {
    throw new Error('Aprove a versão final da newsletter antes de copiar o HTML para o Bitrix24.');
  }
  const wantedDate = /^\d{4}-\d{2}-\d{2}$/.test(editionDate)
    ? editionDate.slice(8, 10) + '/' + editionDate.slice(5, 7) + '/' + editionDate.slice(0, 4) : '';
  if (wantedDate && !newsletter.html.includes(wantedDate)) {
    throw new Error('A data da newsletter não confere com a versão aprovada. Atualize a edição antes de copiar.');
  }
  const content = newsletter.html
    .replace(/^\s*<\?xml[^>]*\?>/i, '')
    .replace(/^\s*<!doctype[^>]*>\s*/i, '')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, '')
    .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '')
    .replace(/<body\b[^>]*>/i, '').replace(/<\/body\s*>/i, '')
    .replace(/<\/?html\b[^>]*>/gi, '')
    .trim();
  const opens = (content.match(/<table\b/gi) || []).length;
  const closes = (content.match(/<\/table\s*>/gi) || []).length;
  const unsubscribe = /<a\b[^>]*href\s*=\s*["']#UNSUBSCRIBE_LINK#["'][^>]*>\s*[^<]+<\/a>/i;
  if (!content.includes('https://vendamais.com.br/contato/') ||
      !content.includes('VendaMais') || opens < 1 || opens !== closes || !unsubscribe.test(content)) {
    throw new Error('O HTML do Bitrix24 precisa incluir link de cancelamento de inscrição, além dos links e tabelas válidos.');
  }
  return content;
}

export function bitrixCheckpoint(exports = {}) {
  const entry = exports?.bitrix24 || {};
  const valid = /^\d{1,15}$/.test(String(entry.campaign_id || '')) && String(entry.campaign_id) !== '421' &&
    ['scheduled', 'sent'].includes(entry.status) && entry.exclusions_confirmed === true &&
    entry.exclude_contact_owner_id === BITRIX_SEGMENTS.caetanoId &&
    entry.exclude_company_owner_id === BITRIX_SEGMENTS.caetanoId &&
    /^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(entry.scheduled_at || ''));
  return { recorded: valid, entry, externallyVerified: valid && entry.verified_in_bitrix24_api === true,
    browserVerified: valid && entry.verified_in_bitrix24_ui === true && entry.confirmation_source === 'bitrix24_authenticated_browser' };
}

// Rascunho confirmado por operador, não substitui o comprovante de agendamento.
export function bitrixDraft(exports = {}, newsletter = null) {
  const entry = exports?.bitrix24_draft || {};
  const campaignId = String(entry.campaign_id || '');
  const valid = newsletter?.is_approved === true && entry.newsletter_version_id === newsletter.id &&
    /^\d{1,15}$/.test(campaignId) && campaignId !== '421' && entry.status === 'draft' &&
    entry.html_verified === true && entry.exclusions_confirmed === true &&
    entry.exclude_contact_owner_id === BITRIX_SEGMENTS.caetanoId &&
    entry.exclude_company_owner_id === BITRIX_SEGMENTS.caetanoId;
  return { prepared: !!valid, entry, testReceived: !!valid && entry.test_status === 'received' && entry.test_html_mime_verified === true,
    url: valid ? 'https://bt.vendamais.com.br/marketing/letter/edit/' + campaignId + '/' : '' };
}

