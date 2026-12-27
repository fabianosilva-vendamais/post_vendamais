import * as api from './backend.js?vm-manual-1';
import { approvedHtmlForBitrix, bitrixCheckpoint, bitrixDraft, BITRIX_SEGMENTS } from './bitrix.js?radar-bitrix-draft-20261214';
import { renderEmail, renderPlainText } from '../engine/newsletter-render.js';
import { ANGLES, LANGS, approvedPost, captionFor, dateLabel, dayInBrazil, isManaged, nextWednesday,
  parseNewsletter, plainCaption, publicationId, scheduleRows, selectedNewsletter } from './domain.js?radar-calendar-20261214-1';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const live = document.querySelector('#live');
const signOut = document.querySelector('#sign-out');
const state = { editions: [], id: '', detail: null, step: 'newsletter', angle: 'consulting',
  lang: 'pt', device: 'desktop', pending: '', jobs: '', jobError:'', plan: {}, remote: null, role: '' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const badge = (text, style = '') => `<span class="badge ${style}">${esc(text)}</span>`;
const button = (name, label, style = '', disabled = false) =>
  `<button type="button" class="button ${style}" data-action="${name}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const message = (text, error = false) => `<p class="message${error ? ' error' : ''}">${esc(text)}</p>`;
const field = (name, label, value = '', type = 'text', extra = '') =>
  `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" required ${extra}></label>`;

function announce(text, error = false) {
  clearTimeout(announce.timer);
  live.textContent = text;
  live.hidden = !text;
  live.classList.toggle('error', error);
  if (text) announce.timer = setTimeout(() => { live.hidden = true; }, error ? 9000 : 5500);
}
function login(email = '', access = false) {
  const picker = access ? field('proof', 'Código ou link do e-mail', '', 'text', 'autocomplete="one-time-code"') :
    field('password', 'Senha', '', 'password', 'autocomplete="current-password"');
  app.innerHTML = `<section class="auth panel"><form id="login"><h1>Entre no Estúdio</h1>
    ${field('email', 'E-mail', email, 'email', 'autocomplete="username"')}${picker}
    ${access ? '<p class="muted">Use o código ou copie o link original enviado pelo Estúdio.</p>' : ''}
    <p class="error-line" role="alert" hidden></p><div class="actions"><button class="button primary">Entrar</button>
    <button type="button" class="button" data-action="${access ? 'login-password' : 'login-email'}">${access ? 'Usar senha' : 'Receber acesso por e-mail'}</button></div></form></section>`;
  signOut.hidden = true;
  document.getElementById('manual-link').hidden=true;
}
async function loadList(preferred) {
  // Refresh the authoritative workspace role; a cached login profile may have no role.
  state.role = '';
  try {
    const role = await api.call('/rest/v1/rpc/my_role', { method: 'POST', data: {} });
    if (['admin', 'editor', 'viewer'].includes(role)) state.role = role;
  } catch { /* fail closed; server still enforces administrator authorization */ }
  state.editions = await api.listEditions();
  const known = new Set(state.editions.map(e => e.id));
  const id = [preferred, new URLSearchParams(location.search).get('edicao'), localStorage.getItem('vm_radar_edition'), state.editions[0]?.id]
    .find(value => known.has(value));
  if (id) await openEdition(id);
  else render();
  document.getElementById('manual-link').hidden=!['admin','editor'].includes(state.role);
  if (['#direcao','#manuais'].includes(location.hash)) await directionRoute();
}
async function openEdition(id, preserveStep = false) {
  const moved = state.id !== id;
  const detail = await api.editionDetails(id);
  state.id = id;
  state.detail = detail;
  if (moved) {
    state.angle = 'consulting';
    state.lang = 'pt';
    state.plan = {};
    state.remote = null;
    state.jobError = '';
  }
  if (!preserveStep) {
    const approvedCount = detail.posts.filter(post => post.angle !== 'meme' && approvedPost(post)).length;
    state.step = approvedCount === 3 ? 'publication' :
      selectedNewsletter(detail.newsletters)?.is_approved && detail.posts.length ? 'posts' : 'newsletter';
  }
  localStorage.setItem('vm_radar_edition', id);
  render();
}
function render() {
  signOut.hidden = false;
  if (!state.detail) {
    app.innerHTML = `<div class="heading"><h1>Radar VendaMais</h1>${button('new', 'Nova newsletter', 'primary')}</div>
      <div class="panel panel-body"><h2>Crie a primeira newsletter</h2><p class="muted">Cole o texto final para conferir a prévia e aprovar.</p></div>`;
    return;
  }
  const { edition, newsletters, posts, publications } = state.detail;
  const newsletter = selectedNewsletter(newsletters);
  const approved = posts.filter(p => p.angle !== 'meme' && approvedPost(p)).length;
  const known = publications.filter(p => !p.draft && ['scheduled','published'].includes(p.status) && publicationId(p)).length;
  const options = state.editions.map(e => `<option value="${esc(e.id)}" ${e.id === edition.id ? 'selected' : ''}>${esc(e.number ? 'News ' + e.number + ' · ' : '')}${esc(e.title.replace(/^Newsletter \d+ · /i, ''))}</option>`).join('');
  const step = (id, title, sub) => `<button type="button" class="step" data-step="${id}" ${state.step === id ? 'aria-current="step"' : ''}><strong>${title}</strong><span>${sub}</span></button>`;
  const nlStatus = newsletter?.is_approved ? 'Aprovada' : newsletter?.meta?.radar_note ? 'Ajustes solicitados' : newsletter ? 'Aguardando aprovação' : 'Rascunho';
  app.innerHTML = `<div class="heading"><h1>Radar VendaMais</h1><div class="actions">${button('new', 'Nova newsletter')}</div></div>
    <div class="edition"><p>News ${esc(edition.brief?.number || '')} ${edition.edition_date ? '· ' + dateLabel(edition.edition_date) : ''}</p><h2>${esc(newsletter?.content_json?.headline || edition.title)}</h2></div>
    <div class="actions"><label class="field">Trocar edição<select id="edition-selector" ${state.pending ? 'disabled' : ''}>${options}</select></label></div>
    <nav class="steps" aria-label="Etapas da edição">
      ${step('newsletter', 'Newsletter', nlStatus)}
      ${step('posts', 'Posts', approved + ' de 3 aprovados')}
      ${step('publication', 'Publicação', known ? known + ' posts registrados' + (!bitrixCheckpoint(edition.exports).recorded ? ' · Bitrix pendente' : '') : approved === 3 && newsletter?.is_approved ? 'Aguardando aprovação' : 'Aguardando conteúdo')}
    </nav>${state.jobs ? message(state.jobs) : ''}${state.pending ? message(state.pending) : ''}${state.jobError && !state.jobs ? message(state.jobError,true) : ''}
    ${state.step === 'newsletter' ? newsletterPanel(newsletter) : state.step === 'posts' ? postsPanel(newsletter) : publicationPanel(newsletter, approved)}`;
  if (state.step === 'newsletter' && newsletter) {
    const frame = app.querySelector('iframe');
    if (frame) frame.srcdoc = previewHtml(newsletter);
  }
  if (state.step === 'posts') {
    const post = currentPost();
    if (post) loadArt(post, state.lang);
  }
}

function newsletterOutput(newsletter) {
  const { edition, logos } = state.detail;
  const logoBy = (type, fallback) => {
    const value = logos.find(logo => logo.type === type)?.file_url;
    if (typeof value === 'string' && /^https:\/\//i.test(value)) return value;
    return new URL(fallback, location.origin).href;
  };
  const opts = { editionNumber: edition.brief.number, editionDate: dateLabel(edition.edition_date),
    logoUrl: logoBy('logo_primary', '/assets/brand/logo-principal.png'),
    logoNegUrl: logoBy('logo_negative', '/assets/brand/logo-negativo.png') };
  const content = newsletter.content_json;
  return { html: renderEmail(content, opts), plain: renderPlainText(content, opts) };
}
function previewHtml(newsletter) {
  const html = newsletter.is_approved && newsletter.html ? newsletter.html : newsletterOutput(newsletter).html;
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: http: data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'none'"><style>body{margin:0} img{max-width:100%;height:auto} table{max-width:100%} *{overflow-wrap:anywhere}</style>${html}`;
}
function newsletterPanel(newsletter) {
  if (!newsletter) return `<section class="panel panel-body">${message('Esta edição ainda não tem uma newsletter.')}</section>`;
  const editable = isManaged(state.detail.edition) && !newsletter.is_approved;
  const editing = newsletter.meta?.radar_state === 'changes';
  const subject = newsletter.content_json.subject || newsletter.content_json.headline;
  const toggles = [['desktop','Computador'],['mobile','Celular']].map(([id,label]) =>
    `<button type="button" data-device="${id}" aria-pressed="${state.device === id}">${label}</button>`).join('');
  return `<section class="panel" aria-label="Revisão da newsletter">
    <header class="panel-head"><h2>Prévia da newsletter</h2>${badge(newsletter.is_approved ? 'Aprovada' : editing ? 'Ajustes solicitados' : 'Aguardando aprovação', newsletter.is_approved ? 'good' : 'wait')}</header>
    ${editing ? '<div class="panel-body">' + message(newsletter.meta.radar_note) + '</div>' : ''}
    <p class="muted"><a href="https://docs.google.com/document/d/1jP2-x1A0eH27ekQFnYGc2ZnXo0jyhyPSZL1g_5Ny5VU/edit" target="_blank" rel="noopener noreferrer">10 · Artigos e newsletters</a> · Confira tese, prova, contraponto, autoria, título, capa e decisão de reunião. A IA consulta a síntese vigente na criação e na revisão.</p>
    <div class="preview-controls"><p><strong>Assunto</strong> ${esc(subject)}</p><div class="switch" aria-label="Tamanho da prévia">${toggles}</div></div>
    <div class="preview ${state.device}"><iframe title="Prévia da newsletter" sandbox referrerpolicy="no-referrer"></iframe></div>
    <footer class="foot"><div class="actions">${editable ?
      button(editing ? 'edit-newsletter' : 'approve-newsletter', editing ? 'Gerar revisão com a IA' : 'Aprovar newsletter', 'primary', !!state.pending) +
      (!editing ? button('request-newsletter', 'Solicitar ajustes', '', !!state.pending) + button('newsletter-complements', 'Complementos da newsletter', '', !!state.pending) : '') :
      newsletter.is_approved ? button('view-posts', 'Ver posts') + button('open-bitrix-source', 'Abrir código HTML para copiar', 'primary') + button('copy-bitrix', 'Copiar código') + button('download-bitrix', 'Baixar arquivo HTML') : ''}</div>
    <p>${newsletter.is_approved ? 'Para o Bitrix24, use Abrir código HTML para copiar. A nova aba mostra o código em texto puro: Ctrl+A, Ctrl+C. Cole no código-fonte do MODELO HTML PERSONALIZADO, nunca em um bloco de texto. Envie um teste e só programe após receber a newsletter diagramada.' : editable ? 'A publicação será aprovada na última etapa.' : 'Edição do histórico.'}</p></footer></section>`;
}
function currentPost() { return state.detail.posts.find(p => p.angle === state.angle); }
function postStatus(post) {
  if (approvedPost(post)) return 'Aprovado';
  if (post?.meta?.radar_note) return 'Ajustes solicitados';
  if (post?.meta?.radar_pt_approved) return 'Revisar espanhol';
  if (post?.meta?.final_artworks?.pt) return 'Revisar português';
  return state.jobs ? 'Em preparação' : post ? 'Arte pendente' : 'Aguardando preparação';
}
function postsPanel(newsletter) {
  if (!newsletter?.is_approved) return `<section class="panel panel-body"><h2>Posts da edição</h2><p class="muted">Aprove a newsletter para preparar os três posts.</p></section>`;
  const post = currentPost();
  const choices = ANGLES.map(angle => {
    const item = state.detail.posts.find(p => p.angle === angle.id);
    return `<button class="post-choice" type="button" data-angle="${angle.id}" aria-pressed="${state.angle === angle.id}">
      <strong>${angle.label}</strong><span>${postStatus(item)}</span></button>`;
  }).join('');
  let review = `<div class="post-review"><h3>Aguardando a preparação</h3><p class="muted">As peças partem da newsletter aprovada.</p>
    <div class="actions">${isManaged(state.detail.edition) ? button('prepare-posts', 'Preparar posts', 'primary', !!(state.pending || state.jobs)) : ''}</div></div>`;
  if (post) {
    const { lang } = state;
    const locked = approvedPost(post) || !isManaged(state.detail.edition);
    const canSpanish = !!post.meta?.radar_pt_approved || locked;
    const canReview = api.artworkReady(post, lang) && !!captionFor(post, lang) && !post.meta?.radar_changes;
    const disabled = !!(state.pending || state.jobs);
    const copy = captionFor(post, lang);
    const switcher = Object.entries(LANGS).map(([id, label]) => `<button type="button" data-lang="${id}" aria-pressed="${lang === id}" ${id === 'es' && !canSpanish ? 'disabled' : ''}>${label}</button>`).join('');
    const approval = lang === 'pt' && post.meta?.radar_pt_approved ?
      badge('Português aprovado', 'good') :
      button(lang === 'pt' ? 'approve-pt' : 'approve-post', lang === 'pt' ? 'Aprovar português' : 'Aprovar post', 'primary', disabled || !canReview);
    review = `<div class="post-review">${post.content_json?.manuals?.Instagram && post.content_json?.manuals?.LinkedIn ? `<small>Orientações na criação · Instagram ${esc(post.content_json.manuals.Instagram.version)} · LinkedIn ${esc(post.content_json.manuals.LinkedIn.version)} · legenda compartilhada</small>` : '<small>Versão dos manuais sem registro nesta peça.</small>'}<div class="switch" aria-label="Idioma">${switcher}</div>
      ${post.meta?.radar_note ? message(post.meta.radar_note) : ''}
      <div class="post-content"><div class="art" id="art"><span>${post.meta?.final_artworks?.[lang] ? 'Carregando a arte…' : state.jobs || state.pending ? 'Arte em preparação…' : 'Arte não gerada. Clique em Preparar imagem para tentar novamente.'}</span></div>
      <div class="caption"><h3>Legenda ${lang === 'pt' ? 'em português' : 'em espanhol'}</h3><p>${esc(copy || 'A legenda ainda está em preparação.')}</p>
      <div class="actions">${locked ? '' : button('edit-caption', 'Editar legenda', '', disabled) + button('replace-art', post.meta?.final_artworks?.[lang] ? 'Substituir imagem' : 'Enviar imagem', '', disabled)}</div></div></div>
      <div class="actions">${locked ? badge(postStatus(post), approvedPost(post) ? 'good' : '') : approval +
        button('request-post', 'Solicitar ajustes', '', disabled) + (!post.meta?.radar_pt_approved && lang==='pt' ? button('regenerate-one','Recriar com IA','',disabled) + button('regenerate-all','Recriar os 3 posts','',disabled) + button('retry-artworks','Preparar imagens pendentes','',disabled) : '') +
        (!canReview && !state.jobs && (lang === 'es' || post.content_json?.radar_scene) ?
          button('complete-art', lang === 'es' ? 'Preparar espanhol' : 'Preparar imagem', '', disabled) : '')}</div></div>`;
  }
  return `<section class="panel"><header class="panel-head"><h2>Posts da edição</h2>${badge(state.detail.posts.filter(p => p.angle !== 'meme' && approvedPost(p)).length + ' de 3 aprovados')}</header>
    <div class="posts-layout"><div class="post-list" aria-label="Escolher post">${choices}</div>${review}</div></section>`;
}
async function loadArt(post, lang) {
  const target = app.querySelector('#art');
  if (!target || !post.meta?.final_artworks?.[lang]?.image_id) return;
  try {
    const url = await api.imageUrl(post, lang);
    if (!url) throw new Error('Arte indisponível');
    if (!target.isConnected) return;
    const image = new Image();
    image.alt = 'Arte de ' + ANGLES.find(a => a.id === post.angle).label + ' em ' + LANGS[lang];
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { target.textContent = 'Não foi possível carregar a arte.'; });
    image.src = url;
    target.replaceChildren(image);
  } catch { if (target.isConnected) target.textContent = 'Não foi possível carregar a arte.'; }
}

function publicationPanel(newsletter, approved) {
  const { edition, posts, publications } = state.detail;
  const editable = isManaged(edition) && newsletter?.is_approved && approved === 3 && state.role === 'admin';
  const wpRecord = state.remote?.wordpress;
  const wpDate = wpRecord?.date || edition.exports?.wordpress_scheduled_at;
  const wpId = wpRecord?.id || edition.exports?.wordpress_post_id;
  const newsletterTime = state.plan.newsletter || state.remote?.plan?.newsletter || nextWednesday(edition.edition_date || dayInBrazil()) + 'T06:00';
  const rows = scheduleRows(edition, posts, publications);
  const brand = lang => lang === 'pt' ? 'VendaMais Brasil' : 'VendaMais LATAM';
  const slot = (key, time, fixed) => fixed || !editable || state.remote?.plan ? dateLabel(state.remote?.plan?.[key] || time) :
    `<input aria-label="Horário de ${esc(key)}" type="datetime-local" data-date="${esc(key)}" value="${esc((state.plan[key] || time).slice(0, 16))}">`;
  const remoteStatus = (record, remote) => {
    if (remote === 'published') return badge('Publicado', 'good');
    if (remote === 'scheduled') return badge('Agendado', 'good');
    if (remote === 'error') return badge('Erro que exige atenção', 'error');
    if (remote === 'pending') return badge('Confirmação pendente', 'wait');
    if (record?.status === 'published' && publicationId(record)) return badge('Publicado', 'good');
    if (record?.status === 'scheduled' && !record.draft && publicationId(record)) return badge('Agendado', 'good');
    return record ? badge('Confirmação pendente', 'wait') : badge(editable ? 'Aguardando aprovação' : 'Pendente');
  };
  const email = state.remote?.locaweb;
  const wpConfirmation = edition.exports?.wordpress_confirmation;
  const channelLinked = email === 'linked' || (wpConfirmation?.source === 'wpvibe_authenticated_rest' &&
    wpConfirmation?.newsletter_channel === 'vendamais' && wpConfirmation?.newsletter_channel_source === 'wordpress_authenticated_editor' &&
    wpConfirmation?.newsletter_channel_persisted === true && wpConfirmation?.newsletter_version_id === newsletter?.id &&
    wpConfirmation?.id === Number(wpId) && wpRecord?.status !== 'publish' &&
    new Date(String(wpConfirmation.date).slice(0,16)+':00-03:00').getTime() > Date.now());
  const independentEmail = wpConfirmation?.source === 'wpvibe_authenticated_rest' && !channelLinked;
  const mailState = email === 'sent' ? badge('Enviado', 'good') : email === 'created' ? badge('Mensagem criada', 'good') :
    email === 'error' ? badge('Erro no envio', 'error') : channelLinked ? badge('Canal de envio confirmado', 'good') :
    wpId ? badge(independentEmail ? 'Envio não confirmado' : 'Aguardando confirmação', 'wait') : badge('Vinculado à publicação');
  const issue = state.remote?.issue;
  const bitrix = bitrixCheckpoint(edition.exports);
  const draft = bitrixDraft(edition.exports, newsletter);
  const bitrixScheduledAt = bitrix.recorded ? bitrix.entry.scheduled_at :
    edition.edition_date ? edition.edition_date + 'T06:00' : '';
  const bitrixBadge = (bitrix.externallyVerified || bitrix.browserVerified) ? badge('Confirmado no Bitrix24', 'good') :
    bitrix.recorded ? badge('Registrado pelo responsável', 'wait') : draft.testReceived ? badge('Rascunho · teste recebido', 'wait') : draft.prepared ? badge('Rascunho preparado', 'wait') : badge('Pendente no Bitrix24', 'error');
  return `<section class="panel"><header class="panel-head"><h2>Programação</h2><span class="muted">Horário de Brasília</span></header>
    ${issue ? '<div class="panel-body">' + message(issue, true) + '</div>' : ''}
    <div class="schedule-wrap"><table class="schedule">
    <thead><tr><th scope="col">Conteúdo</th><th scope="col">Canal</th><th scope="col">Data e horário</th><th scope="col">Situação</th></tr></thead>
    <tbody><tr><td><strong>Newsletter</strong></td><td>Site VendaMais · WordPress</td><td>${slot('newsletter', wpDate || newsletterTime, wpId)}</td>
      <td>${wpRecord?.status === 'publish' ? badge('Publicado', 'good') : wpRecord?.status === 'future' ? badge('Agendado', 'good') : wpId ? badge('Agendamento registrado', 'good') : badge(editable ? 'Aguardando aprovação' : 'Pendente')}</td></tr>
    <tr><td><strong>Envio por e-mail</strong></td><td>Assinantes · Locaweb</td><td>${independentEmail ? 'Agendamento de e-mail separado' : 'Na publicação no site'}</td><td>${mailState}</td></tr>
    <tr><td><strong>Envio por e-mail</strong></td><td>Base comercial · Bitrix24<small>Excluir contatos e empresas da carteira Marcelo Caetano</small>${!bitrix.recorded && draft.prepared ? '<small>Campanha '+esc(draft.entry.campaign_id)+' · ainda não agendada</small>' : ''}</td>
      <td>${bitrixScheduledAt ? dateLabel(bitrixScheduledAt) : 'A definir'}</td><td>${bitrixBadge}</td></tr>
    ${rows.map(row => `<tr><td><strong>${row.angle}</strong><small>${LANGS[row.lang]}</small></td>
      <td>${brand(row.lang)}<small>Instagram e LinkedIn</small></td><td>${slot(row.key, row.time, row.record)}</td>
      <td>${remoteStatus(row.record, state.remote?.posts?.[row.key])}</td></tr>`).join('')}</tbody></table></div>
    <footer class="foot"><div class="actions">
      ${newsletter?.is_approved ? button('open-bitrix-source', 'Abrir código HTML para copiar', 'primary', !!state.pending) +
      button('copy-bitrix', 'Copiar código', '', !!state.pending) +
      button('download-bitrix', 'Baixar arquivo HTML', '', !!state.pending) : ''}
      ${editable && draft.prepared && !bitrix.recorded ? '<a class="button" target="_blank" rel="noopener noreferrer" href="'+esc(draft.url)+'">Abrir campanha '+esc(draft.entry.campaign_id)+'</a>' : ''}
      ${editable ? button('register-bitrix',draft.prepared ? 'Registrar agendamento do Bitrix24' : 'Registrar campanha real no Bitrix24','',!!state.pending) : ''}
      ${editable && (!wpId || rows.some(row => !row.record)) && bitrix.recorded ? button('approve-schedule',state.remote?.plan ? 'Retomar programação' : 'Aprovar programação','accent',!!state.pending) : ''}
      ${editable && (!wpId || rows.some(row => !row.record)) && !bitrix.recorded ? button('approve-independent',state.remote?.plan ? 'Retomar site e redes' : 'Programar site e redes','accent',!!state.pending) : ''}
      ${(wpId || publications.length || editable) ? button('check-schedule','Conferir situação','',!!state.pending) : ''}
    </div><p>${!bitrix.recorded && draft.prepared ? (draft.testReceived ? 'Campanha preparada, duas exclusões conferidas, teste recebido e HTML validado. Falta autorizar e confirmar o agendamento no Bitrix24; não houve envio comercial.' : 'Campanha preparada e exclusões conferidas. Falta testar e agendar no Bitrix24.') : !bitrix.recorded ? 'O Bitrix24 não possui uma API de campanhas de Marketing disponível neste acesso. Você pode programar site e redes separadamente; o e-mail comercial permanecerá pendente até a campanha real e as duas exclusões Caetano serem conferidas.' :
      editable ? (bitrix.browserVerified ? 'Campanha '+esc(bitrix.entry.campaign_id)+' confirmada no painel Bitrix24; o Estúdio ainda não consulta seu status via API.' : 'A campanha do Bitrix24 foi informada manualmente; o Estúdio ainda não consulta seu status via API.') :
      approved < 3 ? 'A programação abre após aprovar a newsletter e os três posts.' : ''}</p></footer></section>`;
}

function modal(title, fields, submit, accept) {
  dialog.innerHTML = `<form id="form-dialog"><h2>${title}</h2>${fields}<p class="error-line" role="alert" hidden></p>
    <div class="actions"><button class="button" type="button" data-close>Cancelar</button><button class="button primary" type="submit">${submit}</button></div></form>`;
  const form = dialog.querySelector('form');
  form.querySelector('[data-close]').onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    const submitter = form.querySelector('[type=submit]');
    if (submitter.disabled) return;
    submitter.disabled = true;
    try {
      await accept(new FormData(form));
      if (dialog.open) dialog.close();
    } catch (error) {
      const line = form.querySelector('[role=alert]');
      line.textContent = error.message;
      line.hidden = false;
    } finally { submitter.disabled = false; }
  };
  dialog.showModal();
}
function editorialDialog() {
  const nextNumber = Math.max(0, ...state.editions.map(e => Number(e.number) || 0)) + 1;
  const history = [];
  let draft = '';
  modal('Nova newsletter',
    '<p class="muted"><a href="https://docs.google.com/document/d/1jP2-x1A0eH27ekQFnYGc2ZnXo0jyhyPSZL1g_5Ny5VU/edit" target="_blank" rel="noopener noreferrer">10 · Artigos e newsletters</a> · Confira tese, prova, contraponto, autoria, título, capa e decisão de reunião. A IA consulta a síntese vigente na criação e na revisão.</p>'+
    field('number','Número da edição',nextNumber,'number','min="1"') +
    field('date','Data da edição',nextWednesday(),'date') +
    '<label class="field">Como começar<select name="mode"><option value="ai">Criar com a IA</option><option value="import">Importar texto pronto</option></select></label>' +
    '<label class="field" id="editorial-label">Tema ou briefing<textarea name="brief" rows="6" required placeholder="Tema, título provisório e orientações"></textarea></label>' +
    '<div id="editorial-chat"><div id="editorial-history" aria-live="polite"></div><label class="field">Sua orientação<textarea name="instruction" rows="3" placeholder="O que devemos discutir ou ajustar?"></textarea></label><div class="actions"><button type="button" class="button" id="editorial-discuss">Conversar com a IA</button><button type="button" class="button" id="editorial-generate">Gerar ou revisar texto</button></div><label class="field" id="editorial-draft" hidden>Texto gerado<textarea name="draft" rows="12"></textarea></label></div>',
    'Salvar e conferir prévia', async form => {
      const source=String(form.get(form.get('mode')==='import'?'brief':'draft')||'').trim();
      if(!source) throw new Error('Gere ou importe o texto antes de salvar.');
      const id=await api.change('import',null,{number:String(form.get('number')),date:String(form.get('date')),source,content:parseNewsletter(source)});
      await loadList(id); announce('Newsletter salva e pronta para revisão.');
    });
  const form=dialog.querySelector('form'), mode=form.elements.mode, chat=form.querySelector('#editorial-chat');
  const submit=form.querySelector('[type=submit]'), line=form.querySelector('[role=alert]');
  const buttons=[form.querySelector('#editorial-discuss'),form.querySelector('#editorial-generate')];
  let busy=false;
  function sync(){
    const ai=mode.value==='ai';
    chat.hidden=!ai;
    form.querySelector('#editorial-label').firstChild.textContent=ai?'Tema ou briefing':'Texto completo';
    submit.disabled=busy||(ai&&!form.elements.draft.value.trim());
    buttons.forEach(b=>b.disabled=busy);
  }
  mode.onchange=sync;
  form.elements.draft.oninput=sync;
  async function ask(generate){
    if(busy)return;
    const brief=form.elements.brief.value.trim(), instruction=form.elements.instruction.value.trim();
    if(!brief){line.textContent='Informe o tema ou briefing.';line.hidden=false;return;}
    busy=true;line.hidden=true;sync();mode.disabled=true;
    try{
      const result=await api.editorialConversation({brief,history,draft:form.elements.draft.value,instruction,generate});
      history.push({user:instruction||(generate?'Gerar texto':'Discutir pauta'),assistant:result.reply});
      const p=document.createElement('p');p.style.whiteSpace='pre-wrap';p.textContent=result.reply;
      form.querySelector('#editorial-history').append(p);
      if(generate){draft=result.draft;form.elements.draft.value=draft;form.querySelector('#editorial-draft').hidden=false;}
      form.elements.instruction.value='';
    }catch(error){line.textContent=error.message;line.hidden=false;}
    finally{busy=false;mode.disabled=false;sync();}
  }
  buttons[0].onclick=()=>ask(false);buttons[1].onclick=()=>ask(true);sync();
}
function complementsDialog(current) {
  const edition=state.detail.edition;
  const source=String(current.meta?.radar_source||'');
  if(!source.trim()) throw new Error('Texto original indisponível. Nenhuma alteração realizada.');
  modal('Complementos da newsletter',
    '<p class="muted">O artigo será preservado integralmente. Preencha somente os complementos desta edição.</p>'+
    '<div class="actions"><button type="button" class="button" id="suggest-complements">Sugerir complementos com a IA</button></div><p class="muted" id="complement-status" aria-live="polite">A IA sugere o CTA. Podcast e eventos exigem fontes confirmadas.</p>'+
    field('cta','Texto do botão','Converse com um especialista VendaMais')+
    '<label class="field">Podcast — título (opcional)<input name="podtitle"></label>'+
    '<label class="field">Descrição do episódio<textarea name="poddesc" rows="3"></textarea></label>'+
    '<label class="field">Link YouTube<input name="youtube" type="url"></label>'+
    '<label class="field">Link Spotify<input name="spotify" type="url"></label>'+
    '<label class="field">Eventos e novidades (opcional, com links em Markdown)<textarea name="events" rows="4"></textarea></label>',
    'Salvar complementos',async form=>{
      const val=k=>String(form.get(k)||'').trim();
      const label=val('cta').replace(/[\\[\\]\\r\\n]/g,'');
      let extra='\n\n## Converse com a VendaMais\n\n['+label+'](https://vendamais.com.br/contato/)';
      const title=val('podtitle'),yt=val('youtube'),sp=val('spotify');
      if(title||yt||sp||val('poddesc')){
        if(!title||(!yt&&!sp))throw new Error('Informe o título e pelo menos um link do episódio.');
        for(const [url,hosts] of [[yt,['youtube.com','www.youtube.com','youtu.be']],[sp,['open.spotify.com']]])if(url){const u=new URL(url);if(u.protocol!=='https:'||!hosts.includes(u.hostname))throw new Error('Confira os links oficiais do podcast.');}
        extra+='\n\n## Podcast VendaMais\n\n**'+title+'**\n\n'+val('poddesc')+'\n\n'+(yt?'[Assistir no YouTube]('+yt+')\n\n':'')+(sp?'[Ouvir no Spotify]('+sp+')':'');
      }
      if(val('events'))extra+='\n\n## Eventos e novidades\n\n'+val('events');
      const revised=source+extra,content=parseNewsletter(revised);
      const id=await api.change('import',null,{number:String(edition.brief.number),date:edition.edition_date,source:revised,content,expected_version:current.id});
      await loadList(id);announce('Complementos salvos. Artigo original preservado.');
    });
  const form=dialog.querySelector('form'), suggest=form.querySelector('#suggest-complements'), status=form.querySelector('#complement-status');
  suggest.onclick=async()=>{suggest.disabled=true;const save=form.querySelector('[type=submit]');save.disabled=true;status.textContent='Consultando fontes oficiais e analisando o artigo…';try{const result=await api.completeEditorialExtras(source,edition.edition_date);form.elements.cta.value=result.cta;if(result.podcast){form.elements.podtitle.value=result.podcast.title;form.elements.poddesc.value=result.podcast.description;form.elements.youtube.value=result.podcast.youtube;form.elements.spotify.value=result.podcast.spotify;}if(result.events)form.elements.events.value=result.events;status.textContent=(result.fallback?'CTA padrão. ':'CTA sugerido. ')+(result.podcast?'Podcast localizado no site oficial. ':result.warning+' ')+(result.eventsVerified?'Comunicado de recesso incluído.':'Eventos não verificados; nenhum evento inventado.');}catch(error){status.textContent=error.message;}finally{suggest.disabled=false;save.disabled=false;}};
  suggest.click();
}
function reviseNewsletterDialog(current) {
  const edition=state.detail.edition;
  modal('Revisar newsletter com a IA',
    '<p class="muted"><a href="https://docs.google.com/document/d/1jP2-x1A0eH27ekQFnYGc2ZnXo0jyhyPSZL1g_5Ny5VU/edit" target="_blank" rel="noopener noreferrer">10 · Artigos e newsletters</a> · Confira tese, prova, contraponto, autoria, título, capa e decisão de reunião. A IA consulta a síntese vigente na criação e na revisão.</p>'+
    '<label class="field">Orientações<textarea name="note" rows="7" required>'+esc(current.meta.radar_note)+'</textarea></label>'+
    '<p class="muted">A versão atual será preservada até a geração e validação do novo texto.</p>',
    'Gerar nova versão',async form=>{
      const result=await api.editorialConversation({brief:'Revisão editorial da newsletter existente. Preserve os fatos, a estrutura e o CTA, salvo instrução expressa.',history:[],draft:current.meta.radar_source,instruction:String(form.get('note')),generate:true});
      const source=result.draft.trim(),content=parseNewsletter(source);
      const id=await api.change('import',null,{number:String(edition.brief.number),date:edition.edition_date,source,content,expected_version:current.id});
      await loadList(id);announce('Nova versão gerada. Confira a prévia antes de aprovar.');
    });
}
function newsletterDialog(existing) {
  if (!existing) return editorialDialog();
  const selected = selectedNewsletter(state.detail.newsletters);
  if (selected?.meta?.radar_note) return reviseNewsletterDialog(selected);

  const current = existing ? selectedNewsletter(state.detail.newsletters) : null;
  const nextNumber = Math.max(0, ...state.editions.map(e => Number(e.number) || 0)) + 1;
  modal(existing ? 'Versão revisada' : 'Nova newsletter',
    field('number', 'Número da edição', existing ? state.detail.edition.brief.number : nextNumber, 'number', existing ? 'readonly min="1"' : 'min="1"') +
    field('date', 'Data da edição', existing ? state.detail.edition.edition_date : nextWednesday(), 'date') +
    `<label class="field">Texto completo<textarea name="source" rows="12" placeholder="Título e texto da newsletter" required>${esc(current?.meta?.radar_source)}</textarea></label>`,
    'Salvar e conferir prévia', async form => {
      const source = String(form.get('source')).trim();
      const payload = { number: String(form.get('number')), date: String(form.get('date')), source, content: parseNewsletter(source),
        ...(current ? { expected_version: current.id } : {}) };
      const id = await api.change('import', null, payload);
      await loadList(id);
      announce('Newsletter salva e pronta para revisão.');
    });
}
function postInput(post, extra = {}) { return { post_id: post.id, expected_at: post.updated_at, ...extra }; }
async function run(label, handler) {
  if (state.pending) return;
  const active = state.id;
  state.pending = label;
  render();
  try { await handler(); } catch (error) { announce(error.message, true); }
  finally {
    state.pending = '';
    if (state.id === active) {
      try { await openEdition(active, true); }
      catch (error) { announce(error.message, true); render(); }
    } else render();
  }
}
async function backgroundPosts(regenerate=false,instruction='',only='') {
  if (state.jobs) return;
  const { edition, newsletters, posts } = state.detail;
  const newsletter = selectedNewsletter(newsletters);
  const progress = label => { state.jobs = label; if(state.id===edition.id)render(); };
  progress('Preparando o conteúdo editorial em português…');
  const failures=[];
  state.jobError='';
  const recordFailures=rows=>{for(const row of rows||[])failures.push((ANGLES.find(a=>a.id===row.angle)?.label||row.angle)+': '+row.reason);};
  try {
    recordFailures(await api.preparePosts(edition, newsletter, posts, regenerate, instruction, progress, only));
    let refreshed = await api.editionDetails(edition.id);
    // A resumed job must also upgrade pending drafts from the old workflow.
    if(!regenerate){
      const legacy=refreshed.posts.filter(p=>!approvedPost(p)&&!p.meta?.radar_pt_approved&&!p.meta?.final_artworks?.pt&&!api.hasEditorialReview(p.content_json)&&(!only||p.angle===only));
      for(const post of legacy) {
        recordFailures(await api.preparePosts(edition,newsletter,refreshed.posts,true,post.meta?.radar_note||'',progress,post.angle));
        refreshed=await api.editionDetails(edition.id);
      }
    }
    if (state.id === edition.id) { state.detail = refreshed; render(); }
    const incomplete = refreshed.posts.filter(post => !approvedPost(post) && !post.meta?.radar_pt_approved && (!only||post.angle===only) && api.hasEditorialReview(post.content_json) && !post.meta?.final_artworks?.pt);
    for (const post of incomplete) {
      const name=ANGLES.find(a=>a.id===post.angle)?.label||post.angle;
      try {
        await api.completeArtwork(edition,post,'pt',announce,label=>progress(name+': '+label));
      } catch(error) { failures.push(name+': '+error.message); }
      if (state.id === edition.id) await openEdition(edition.id, true);
    }
    if(failures.length){state.jobError='Algumas peças não foram liberadas. Os rascunhos anteriores foram preservados onde a revisão falhou. '+failures.join(' | ');announce(state.jobError,true);}
    else announce('Peças em português prontas para sua revisão.');
  } catch (error) { state.jobError=error.message;announce(error.message, true); }
  finally { state.jobs = ''; render(); }
}

async function onAction(action) {
  if (action === 'new' || action === 'edit-newsletter') return newsletterDialog(action === 'edit-newsletter');
  const { edition, newsletters, posts, publications } = state.detail;
  const newsletter = selectedNewsletter(newsletters);
  const post = currentPost();
  if (action === 'copy-bitrix' || action === 'download-bitrix' || action === 'open-bitrix-source') {
    const html = approvedHtmlForBitrix(newsletter, edition.edition_date);
    if (action === 'open-bitrix-source') {
      // Successful Radar 31 workflow: show UTF-8 HTML as plain text, not as a rendered page.
      const url = URL.createObjectURL(new Blob([html], { type: 'text/plain;charset=utf-8' }));
      const tab = window.open(url, '_blank');
      if (!tab) {
        URL.revokeObjectURL(url);
        modal('Código HTML aprovado para o Bitrix24',
          '<p class="muted">Nova aba bloqueada. Selecione o código abaixo e copie para o editor de código-fonte do MODELO HTML PERSONALIZADO.</p>' +
          '<label class="field">Código-fonte<textarea rows="12" readonly>' + esc(html) + '</textarea></label>',
          'Fechar', async () => {});
        dialog.querySelector('textarea')?.select();
      } else {
        setTimeout(() => URL.revokeObjectURL(url), 120000);
        announce('Código aberto como texto puro. Ctrl+A, Ctrl+C; cole no código-fonte do Bitrix24 e confira o teste.');
      }
    } else if (action === 'download-bitrix') {
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'VendaMais_Radar_ed_' + edition.brief.number + '_' + edition.edition_date + '_Bitrix24.html';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      announce('Modelo HTML exportado. Cole como código-fonte de modelo HTML personalizado no Bitrix24 e confira o envio de teste.');
    } else if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(html);
        announce('HTML copiado. Use modelo HTML personalizado/código-fonte no Bitrix24, não o campo de texto. Valide por envio de teste.');
      } catch {
        modal('Copie o HTML da newsletter',
          '<p class="muted">Use o modelo HTML personalizado no Marketing Bitrix24. NÃO cole em bloco de texto comum. Confira a prévia e envie teste antes de programar.</p>' +
          '<label class="field">HTML aprovado<textarea rows="12" readonly>' + esc(html) + '</textarea></label>',
          'Fechar', async () => {});
        dialog.querySelector('textarea')?.select();
      }
    } else {
      modal('Copie o HTML da newsletter',
        '<p class="muted">Use o modelo HTML personalizado no Marketing Bitrix24. NÃO cole em bloco de texto comum. Confira a prévia e envie teste antes de programar.</p>' +
        '<label class="field">HTML aprovado<textarea rows="12" readonly>' + esc(html) + '</textarea></label>',
        'Fechar', async () => {});
      dialog.querySelector('textarea')?.select();
    }
    return;
  }
  if (action === 'register-bitrix') {
    if (!newsletter?.is_approved) throw new Error('Aprove a newsletter antes de registrar o Bitrix24.');
    const old = bitrixCheckpoint(edition.exports).entry;
    const draft = bitrixDraft(edition.exports, newsletter);
    modal('Conferir campanha real no Bitrix24',
      '<p class="muted">Registre somente depois de criar e programar a campanha no Marketing do Bitrix24. Não use o ID do modelo 421.</p>' +
      field('campaign_id', 'ID da campanha REAL (não do modelo)', old.campaign_id || (draft.prepared ? draft.entry.campaign_id : ''), 'text', 'pattern="[0-9]{1,15}"') +
      field('scheduled_at', 'Data e horário confirmados no Bitrix24', old.scheduled_at || edition.edition_date + 'T06:00', 'datetime-local') +
      '<label class="field">Quantidade de destinatários após exclusões (opcional)<input name="recipients" type="number" min="0" max="10000000" value="'+esc(old.recipients ?? '')+'"></label>' +
      '<label class="field"><input type="checkbox" name="exclusions_confirmed" required> Conferi as exclusões: ' +
      esc(BITRIX_SEGMENTS.excludedContacts) + ' e ' + esc(BITRIX_SEGMENTS.excludedCompanies) + '.</label>' +
      '<label class="field"><input type="checkbox" name="html_test_rendered" required> Fiz um envio de teste e recebi o e-mail diagramado (sem tags HTML visíveis), com imagens, links e cancelamento de inscrição corretos.</label>',
      'Registrar conferência', async form => {
        if (!form.has('html_test_rendered')) throw new Error('O disparo só pode ser confirmado após teste visual da mensagem HTML.');
        await api.recordBitrix(edition.id, {
          campaignId: String(form.get('campaign_id')).trim(),
          scheduledAt: String(form.get('scheduled_at')),
          recipients: String(form.get('recipients')).trim() === '' ? null : Number(form.get('recipients')),
          exclusionsConfirmed: form.has('exclusions_confirmed')
        });
        await openEdition(edition.id, true);
        announce('Registro manual salvo. O Estúdio não confirma o status da campanha na API do Bitrix24.');
      });
    return;
  }
  if (action === 'view-posts') { state.step = 'posts'; render(); return; }
  if (action === 'newsletter-complements') return complementsDialog(newsletter);
  if (action === 'approve-newsletter') {
    await run('Salvando a aprovação da newsletter…', async () => {
      await api.change('approve_newsletter', edition.id, { version_id: newsletter.id, ...newsletterOutput(newsletter) });
      state.step = 'posts';
      await openEdition(edition.id, true);
      announce('Newsletter aprovada.');
      void backgroundPosts();
    });
  }
  if (action === 'prepare-posts' || action === 'retry-artworks') await backgroundPosts();
  if (action === 'regenerate-one' || action === 'regenerate-all') {
    modal('Recriar com IA','<p class="muted">A newsletter e os posts aprovados não serão alterados. A versão anterior do rascunho ficará registrada.</p><label class="field">Orientações para a IA<textarea name="note" rows="5">'+esc(post?.meta?.radar_note||'')+'</textarea></label>','Gerar novas peças',async form=>{dialog.close();await backgroundPosts(true,String(form.get('note')||''),action==='regenerate-one'?post.angle:'');});
  }
  if (action === 'request-newsletter' || action === 'request-post') {
    modal('Solicitar ajustes', '<label class="field">O que precisa mudar?<textarea name="note" maxlength="2000" required></textarea></label>',
      (action==='request-post' && state.lang==='pt' && !post?.meta?.radar_pt_approved ? 'Recriar peça com IA' : 'Registrar pedido'), async form => {
        const subject = action === 'request-newsletter' ? { version_id: newsletter.id } : postInput(post);
        await api.change(action.replace('-', '_'), edition.id, { ...subject, note: form.get('note') });
        await openEdition(edition.id, true);
        if(action==='request-post' && state.lang==='pt' && !post?.meta?.radar_pt_approved){
          dialog.close();
          await backgroundPosts(true,String(form.get('note')||''),post.angle);
        } else announce('Pedido de ajuste registrado.');
      });
  }
  if (action === 'edit-caption') {
    const lang = state.lang;
    modal(`Legenda em ${lang === 'pt' ? 'português' : 'espanhol'}`,
      `<label class="field">Legenda para Instagram e LinkedIn<textarea name="caption" rows="10" maxlength="2500" required>${esc(captionFor(post, lang))}</textarea></label>`,
      'Salvar legenda', async form => {
        await api.change('edit_caption', edition.id, postInput(post, { lang, text: plainCaption(form.get('caption')) }));
        await openEdition(edition.id, true); announce('Legenda salva.');
      });
  }
  if (action === 'replace-art') {
    const lang = state.lang;
    modal('Arte em ' + (lang === 'pt' ? 'português' : 'espanhol'),
      '<label class="field">Arquivo PNG ou JPG<input name="file" type="file" accept="image/png,image/jpeg" required></label><p class="muted">1080 × 1350 pixels, até 8 MB. Use a arte final com o logo oficial da VendaMais.</p>',
      'Salvar imagem', async form => {
        await api.saveArt(edition, post, lang, form.get('file'));
        await openEdition(edition.id, true); announce('Imagem salva.');
      });
  }
  if (action === 'approve-pt') {
    await run('Salvando a aprovação em português…', async () => {
      await api.change('approve_pt', edition.id, postInput(post));
      state.lang = 'es';
      await openEdition(edition.id, true);
      const updated = state.detail.posts.find(item => item.id === post.id);
      if (updated?.id === post.id && !updated.content_es?.caption) {
        state.pending = 'Preparando a versão em espanhol…';
        render();
        await api.completeArtwork(edition, updated, 'es', announce,label=>{state.pending=label;render();});
      }
    });
  }
  if (action === 'approve-post') {
    await run('Salvando a aprovação do post…', async () => {
      await api.change('approve_post', edition.id, postInput(post));
      const remaining = ANGLES.find(a => a.id !== post.angle && !approvedPost(posts.find(item => item.angle === a.id)));
      if (remaining) { state.angle = remaining.id; state.lang = 'pt'; }
      else state.step = 'publication';
      announce('Post aprovado.');
    });
  }
  if (action === 'complete-art') {
    const lang = state.lang;
    if(lang==='pt' && !api.hasEditorialReview(post.content_json))return backgroundPosts(true,post.meta?.radar_note||'',post.angle);
    await run(lang === 'pt' ? 'Preparando a imagem…' : 'Preparando a versão em espanhol…',
      () => api.completeArtwork(edition, post, lang, announce,label=>{state.pending=label;render();}));
  }
  if (action === 'check-schedule') {
    await run('Conferindo WordPress, Locaweb e Metricool…', async () => {
      state.remote = await api.publication('check', edition.id);
      announce(state.remote?.issue || 'Consulta concluída.', !!state.remote?.issue);
    });
  }
  if (action === 'approve-schedule' || action === 'approve-independent') {
    const independent = action === 'approve-independent';
    if (!independent && !bitrixCheckpoint(edition.exports).recorded) {
      announce('Antes de concluir, crie e programe a campanha no Bitrix24 e registre o ID real e as duas exclusões.', true);
      return;
    }
    const plan = state.remote?.plan || { newsletter: state.plan.newsletter || nextWednesday(edition.edition_date || dayInBrazil()) + 'T06:00' };
    if (!state.remote?.plan) for (const row of scheduleRows(edition, posts, publications)) plan[row.key] = state.plan[row.key] || row.time.slice(0, 16);
    const execute = () => run('Executando a programação aprovada…', async () => {
      state.remote = await api.publication(independent ? 'approve-independent' : 'approve', edition.id, plan);
      const confirmed = state.remote.site_and_social_recorded;
      announce(confirmed && independent ? 'Site e redes confirmados. Bitrix24 e entrega por e-mail serão acompanhados separadamente.' :
        state.remote.issue || 'Programação conferida.', !confirmed && !!state.remote.issue);
    });
    if (independent) {
      modal('Programar site e redes sem o Bitrix24?',
        '<p>Esta aprovação autoriza a newsletter no WordPress, o fluxo vinculado da Locaweb e os seis posts em português e espanhol no Instagram e LinkedIn, nos horários exibidos.</p>' +
        '<p><strong>O e-mail da base comercial no Bitrix24 não será enviado nem marcado como agendado.</strong></p>' +
        '<label class="field"><input name="confirm" type="checkbox" required> Confirmo a programação destes canais mesmo com o Bitrix24 pendente.</label>',
        'Confirmar site e redes', async form => {
          if (!form.has('confirm')) throw new Error('Confirme a programação parcial.');
          dialog.close();
          await execute();
        });
      return;
    }
    await execute();
  }
}

app.addEventListener('change', event => {
  const target = event.target;
  if (target.id === 'edition-selector') {
    const previous = state.id;
    target.disabled = true;
    openEdition(target.value).catch(error => { announce(error.message, true); target.value = previous; })
      .finally(() => { target.disabled = false; });
  }
  if (target.dataset.date) state.plan[target.dataset.date] = target.value;
});
app.addEventListener('click', async event => {
  const target = event.target.closest('button');
  if (!target) return;
  const { step, angle, lang, device, action } = target.dataset;
  if (step) { state.step = step; render(); app.querySelector(`[data-step="${step}"]`)?.focus(); }
  if (angle) { state.angle = angle; state.lang = 'pt'; render(); app.querySelector(`[data-angle="${angle}"]`)?.focus(); }
  if (lang) { state.lang = lang; render(); app.querySelector(`[data-lang="${lang}"]`)?.focus(); }
  if (device) { state.device = device; render(); app.querySelector(`[data-device="${device}"]`)?.focus(); }
  if (!action) return;
  if (action.startsWith('login-')) {
    const email = app.querySelector('[name=email]').value.trim();
    if (action === 'login-password') { login(email); return; }
    target.disabled = true;
    try { await api.auth.sendEmailAccess(email); login(email, true); announce('Confira seu e-mail para entrar.'); }
    catch (error) { announce(error.message, true); }
    finally { target.disabled = false; }
    return;
  }
  try { await onAction(action); } catch (error) { announce(error.message, true); }
});
app.addEventListener('submit', async event => {
  if (event.target.id !== 'login') return;
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  const submit = form.querySelector('button[type=submit],button:not([type])');
  submit.disabled = true;
  try {
    if (data.has('proof')) await api.auth.signInWithEmailAccess(data.get('email'), data.get('proof'));
    else await api.auth.signIn(data.get('email'), data.get('password'));
    await loadList();
  } catch (error) {
    const line = form.querySelector('[role=alert]');
    line.hidden = false;
    line.textContent = error.message;
  } finally { submit.disabled = false; }
});
let directionModule, routeSequence=0;
async function directionRoute(){
  const root=document.getElementById('direction');
  if(!root)return;
  const seq=++routeSequence,manual=location.hash==='#manuais';
  const show=(manual||location.hash==='#direcao')&&['admin','editor'].includes(state.role);
  root._dispose?.();root._dispose=null;root.onclick=null;root.innerHTML='';
  root.hidden=!show;app.hidden=show;
  const link=document.getElementById('direction-link');
  if(link){link.textContent=show?'Voltar ao Radar':'Direção editorial';link.href=show?'#radar':'#direcao';}
  if(!show){root._dispose?.();return;}
  try{
    if(manual){
      root.innerHTML='<p role="status">Carregando manuais…</p>';
      const mod=await import('./manuals.js?v=1');
      if(seq!==routeSequence)return;
      await mod.mount(root,api,()=>seq===routeSequence);return;
    }
    directionModule ||= await import('./direction.js?v=pausa-1');
    if(seq!==routeSequence)return;
    await directionModule.mount(root,api,brief=>{
      location.hash='radar';
      editorialDialog();
      dialog.querySelector('[name=brief]').value=brief;
    });
  }catch{if(seq!==routeSequence)return;if(manual){root.innerHTML='<p role="alert">Não foi possível consultar os manuais. <a href="#radar">Voltar ao Radar</a></p>';return;}root.innerHTML='<p role="alert">Não foi possível carregar a direção editorial. <a href="#radar">Voltar ao Radar</a></p>';}
}
if(typeof window.addEventListener==='function')window.addEventListener('hashchange',directionRoute);
signOut.onclick = () => { ++routeSequence; const board=document.getElementById('direction');if(board){board._dispose?.();board.hidden=true;board.innerHTML='';app.hidden=false;} location.hash='radar'; api.auth.signOut(); state.detail = null; state.id = ''; state.role = ''; login(); };

try {
  if (api.auth.configured() && await api.auth.refreshIfNeeded()) await loadList();
  else login();
} catch (error) {
  app.innerHTML = '<div class="panel panel-body">' + message(error.message, true) + '<a class="button" href="">Tentar novamente</a></div>';
} finally { app.setAttribute('aria-busy', 'false'); }
