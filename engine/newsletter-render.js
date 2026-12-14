import { mdToEmail, mdToPlain, mdInlineToEmail, markdownLinks } from './markdown-newsletter.js?vm202611011656';
// Render determinístico da newsletter: JSON -> HTML de e-mail (tabelas, 600px, inline, sem JS) + plain text.
// Baseado no piloto Radar VendaMais v2. Fonte Poppins com fallback Arial (Outlook).
const C = { navy: '#16263A', orange: '#E2742B', white: '#FFFFFF', sand: '#FAF7F2', line: '#E6E2DA', ink: '#1E1E1E', gray: '#5E6770', grayl: '#9FB3C2', bg: '#EEF1F4' };
const F = "Poppins, Arial, Helvetica, sans-serif";
const escRaw = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const esc = (s = '') => escRaw(s).replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>').replace(/\*\*/g, '').replace(/(^|[^*\w])\*([^*\n]+?)\*(?![*\w])/g, '$1<em>$2</em>');
const plainMd = (s = '') => String(s).replace(/\*\*/g, '');
// Remove seções que repetem a abertura (ex.: 'ABERTURA / A abertura' com o mesmo texto do intro)
const normTxt = (s = '') => String(s).toLowerCase().replace(/\*\*/g, '').replace(/[^a-zà-ÿ0-9]+/g, ' ').trim();
function dropIntroDupes(n) { const intro = normTxt(n.intro); if (!intro || !Array.isArray(n.sections)) return n; const secs = n.sections.filter(s => { const b = normTxt(s.body); const isOpen = /abertura|introdu/.test(normTxt((s.label || '') + ' ' + (s.title || ''))); if (!b) return !isOpen; const head = b.slice(0, 120); return !(intro.includes(head) || (isOpen && b.split(' ').filter(w => intro.includes(w)).length / b.split(' ').length > 0.7)); }); return { ...n, sections: secs }; }
const inline = (s = '', color = C.navy) => mdInlineToEmail(s, { esc, color });
const nl = (s = '', pstyle = '') => inline(s).trim().replace(/\n{2,}/g, `</p><p style="${pstyle}">`).replace(/\n/g, '<br>');
const pad = (n) => String(n).padStart(2, '0');

const legacyPod = (pd) => { if (!pd) return pd; if (pd.url && !pd.spotify_url && !pd.youtube_url) return { ...pd, [/youtu/.test(pd.url) ? 'youtube_url' : 'spotify_url']: pd.url }; return pd; };
export function ctaHref(n, opts = {}) {
  const u = String(n.cta?.url || '').trim(); if (!u) return '#';
  const mail = u.replace(/^mailto:/i, '').split('?')[0];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return u;
  if (/\?subject=/i.test(u)) return u; // já veio com assunto
  const name = opts.name || 'Radar VendaMais'; const num = opts.editionNumber ? ` · Edição ${String(opts.editionNumber).padStart(2, '0')}` : '';
  const subject = `${name}${num} · ${n.cta?.label || 'Contato'}`;
  const body = `Olá,\n\nLi a edição "${n.headline || ''}" do ${name} e gostaria de: ${n.cta?.label || ''}.\n\nEmpresa: \nCargo: \nMelhor horário para contato: \n`;
  return `mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
// Recover the episode links from the authored Markdown for existing editions too.
// Explicit podcast fields remain authoritative. Never mutate the approved source.
function withMarkdownPodcast(n) {
  const pod = { ...(n.podcast || {}) };
  for (const block of n.free_blocks || []) {
    if (!/podcast/i.test((block.label || '') + ' ' + (block.title || ''))) continue;
    for (const link of markdownLinks(block.md)) {
      if (!link.safe || !/^https?:\/\//i.test(link.url)) continue;
      const host = new URL(link.url).hostname.toLowerCase();
      if (!pod.youtube_url && /^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)$/.test(host)) pod.youtube_url = link.url;
      if (!pod.spotify_url && /^(?:open\.|www\.)?spotify\.com$/.test(host)) pod.spotify_url = link.url;
    }
  }
  return { ...n, podcast: pod };
}
export function renderEmail(n, opts = {}) {
  n = withMarkdownPodcast(dropIntroDupes({ ...n, podcast: legacyPod(n.podcast) }));
  const { logoUrl = '', logoNegUrl = '', editionNumber = 1, editionDate = '', tagline = 'Vendas para quem influencia vendas', name = 'Radar VendaMais', previewOnly = false } = opts;
  const label = (t, color = C.gray) => `<p style="margin:0 0 8px 0;font-family:${F};font-size:11px;line-height:16px;letter-spacing:1px;font-weight:700;color:${color};text-transform:uppercase;">${esc(t)}</p>`;
  const h2 = (t, color = C.navy) => `<h2 style="margin:0 0 14px 0;font-family:${F};font-size:26px;line-height:32px;font-weight:600;color:${color};">${esc(t)}</h2>`;
  const p = (t, color = C.ink, size = 15) => { const st = `margin:0 0 14px 0;font-family:${F};font-size:${size}px;line-height:${Math.round(size * 1.65)}px;color:${color};`; return `<p style="${st}">${nl(t, st)}</p>`; };
  const small = (t, color = C.gray) => inline(t, color).trim().replace(/\n{2,}/g, '\n').split('\n').map(l => l.trim()).filter(Boolean).map(l => `<span style="display:block;margin:0 0 8px 0;">${l}</span>`).join('');
  const stripNum = (s = '') => String(s).replace(/^\s*\d+\s*[.)-]\s*/, '');
  const section = (inner, extra = '') => `<tr><td style="padding:32px 36px 0 36px;${extra}">${inner}</td></tr>`;
  const card = (inner, bg = C.sand, border = C.line) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${bg};border:1px solid ${border};border-radius:10px;"><tr><td style="padding:24px;">${inner}</td></tr></table>`;
  const logoImg = (url, alt) => url ? `<img src="${esc(url)}" alt="${esc(alt)}" width="160" style="display:block;width:160px;max-width:160px;height:auto;border:0;">` : `<span style="font-family:${F};font-size:12px;color:${C.grayl};">[logo oficial não configurado]</span>`;
  const bar = `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="width:56px;height:5px;background:${C.orange};font-size:0;line-height:0;">&nbsp;</td></tr></table>`;

  const sections = (n.sections || []).map(s => section(label(s.label) + h2(s.title) + p(s.body))).join('');
  const steps = (n.practical_block?.steps || []).map((s, i, a) => `<tr><td style="padding:12px 0;border-bottom:${i < a.length - 1 ? `1px solid ${C.line}` : '0'};"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="top" style="width:40px;font-family:${F};font-size:18px;font-weight:600;color:${C.orange};">${pad(i + 1)}</td><td style="font-family:${F};font-size:15px;line-height:22px;color:${C.ink};"><strong>${esc(stripNum(s.title))}</strong><br><span style="font-size:13px;line-height:20px;color:${C.gray};display:block;margin-top:4px;">${small(s.text)}</span></td></tr></table></td></tr>`).join('');
  const practical = n.practical_block ? section(label(n.practical_block.label) + h2(n.practical_block.title) + (n.practical_block.intro ? p(n.practical_block.intro) : '') + card(label('Os passos') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${steps}</table>`)) : '';
  const interp = n.interpretation?.items?.length ? section(label(n.interpretation.label) + h2(n.interpretation.title) + n.interpretation.items.map(it => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:12px 0;border-bottom:1px solid ${C.line};font-family:${F};"><strong style="font-size:15px;color:${C.navy};">${esc(stripNum(it.title))}</strong><br><span style="font-size:13px;line-height:20px;color:${C.gray};display:block;margin-top:4px;">${small(it.text)}</span></td></tr></table>`).join('')) : '';
  const action = n.action?.steps?.length ? section(label(n.action.label) + h2(n.action.title) + n.action.steps.map((s, i) => `<p style="margin:0 0 12px 0;font-family:${F};font-size:15px;line-height:22px;color:${C.ink};"><strong>${i + 1}. ${esc(stripNum(s.title))}</strong><br><span style="font-size:13px;line-height:20px;color:${C.gray};display:block;margin-top:4px;">${small(s.text)}</span></p>`).join('')) : '';
  const err = n.common_error ? section(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.navy};border-radius:10px;"><tr><td style="padding:26px;">${bar}<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>${label(n.common_error.label, C.grayl)}${h2(n.common_error.title, C.white)}${p(n.common_error.body, C.grayl, 14)}</td></tr></table>`) : '';
  const mq = n.meeting_questions?.questions?.length ? section(label(n.meeting_questions.label) + h2(n.meeting_questions.title) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${n.meeting_questions.questions.map((q, i) => `<tr><td valign="top" style="width:36px;padding:5px 0;font-family:${F};font-size:15px;font-weight:600;color:${C.orange};">${pad(i + 1)}</td><td style="padding:5px 0;font-family:${F};font-size:14px;line-height:21px;color:${C.ink};">${esc(q)}</td></tr>`).join('')}</table>`) : '';
  const qow = n.question_of_week?.text ? section(card(label(n.question_of_week.label) + `<p style="margin:0;font-family:${F};font-size:19px;line-height:27px;font-weight:600;color:${C.navy};">${esc(n.question_of_week.text)}</p>`)) : '';
  const vmNote = n.vendamais_note ? section(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:18px 0 0 0;border-top:1px solid ${C.line};font-family:${F};font-size:14px;line-height:22px;color:${C.gray};">${nl(n.vendamais_note)}</td></tr></table>`) : '';
  const closing = n.closing ? section(`<p style="margin:0;font-family:${F};font-size:19px;line-height:28px;font-weight:600;color:${C.navy};">${esc(n.closing)}</p>`) : '';
  const ctaUrl = ctaHref(n, opts); const isMail = ctaUrl.startsWith('mailto:');
  const cta = n.cta?.label ? section(`${n.cta.helper ? `<p style="margin:0 0 12px 0;font-family:${F};font-size:14px;line-height:22px;color:${C.gray};">${esc(n.cta.helper)}</p>` : ''}<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.orange};border-radius:10px;"><a class="vm-action" href="${esc(ctaUrl)}" style="display:inline-block;padding:16px 26px;font-family:${F};font-size:15px;font-weight:700;color:${C.white};text-decoration:none;border-radius:10px;border:1px solid #B85A20;background-color:${C.orange};background-image:linear-gradient(180deg,#F49148 0%,#E2742B 48%,#CB601D 100%);box-shadow:inset 0 1px 1px rgba(255,255,255,.45),0 4px 9px rgba(0,0,0,.23);">${esc(n.cta.label)}</a></td></tr></table>${isMail ? `<p style="margin:12px 0 0 0;font-family:${F};font-size:13px;line-height:20px;color:${C.gray};">Ou simplesmente responda este e-mail.</p>` : ''}`) : '';
  const yt = (u = '') => (String(u).match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/|live\/)([\w-]{11})/) || [])[1] || '';
  const ytCover = (id) => id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
  const isImg = (u = '') => /^https?:\/\/\S+\.(png|jpe?g|gif|webp)(\?\S*)?$/i.test(u) || /supabase\.co\/storage|img\.youtube\.com|i\.ytimg\.com|i\.scdn\.co/i.test(u);
  const cu = n.podcast?.cover_url || '';
  const podcastCover = yt(cu) ? ytCover(yt(cu)) : isImg(cu) ? cu : ytCover(yt(n.podcast?.youtube_url));
  const linkBtn = (href, text, filled) => `<td style="padding:0 10px 10px 0;"><a href="${esc(href)}" style="display:inline-block;padding:11px 18px;border-radius:4px;font-family:${F};font-size:14px;font-weight:600;text-decoration:none;${filled ? `background:${C.orange};color:${C.white};` : `border:1px solid ${C.grayl};color:${C.white};`}">${esc(text)}</a></td>`;
  const podcast = n.podcast?.enabled && n.podcast.title ? section(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.navy};border-radius:10px;"><tr><td style="padding:26px;">${label('Podcast VendaMais', C.grayl)}${podcastCover ? `<a href="${esc(n.podcast.youtube_url || n.podcast.spotify_url || '#')}"><img src="${esc(podcastCover)}" alt="${esc(n.podcast.title)}" width="528" style="display:block;width:100%;max-width:528px;height:auto;border:0;border-radius:6px;margin:0 0 18px 0;"></a>` : ''}${h2(n.podcast.title, C.white)}${n.podcast.description ? p(n.podcast.description, C.grayl, 14) : ''}<table role="presentation" cellpadding="0" cellspacing="0"><tr>${n.podcast.spotify_url ? linkBtn(n.podcast.spotify_url, 'Ouvir no Spotify', true) : ''}${n.podcast.youtube_url ? linkBtn(n.podcast.youtube_url, 'Ver no YouTube', !n.podcast.spotify_url) : ''}</tr></table></td></tr></table>`) : '';
  const ev = n.events || {}; const hasEvent = ev.enabled && (ev.title || ev.text);
  const evHref = (u) => { const s = String(u || '').trim(); if (!s) return '#'; if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s; if (/^[\w.+-]+@[\w.-]+\.\w+/.test(s)) { const [addr, q] = s.split('?'); return `mailto:${addr}?${q || 'subject=' + encodeURIComponent(ev.title || 'Quero participar')}`; } return 'https://' + s; };
  const agenda = hasEvent ? section(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${C.sand};border:1px solid ${C.line};border-radius:10px;"><tr><td style="padding:24px;">${label(ev.label || 'Convite VendaMais')}${ev.image_url ? `<a href="${esc(ev.url || '#')}"><img src="${esc(ev.image_url)}" alt="${esc(ev.title || '')}" width="528" style="display:block;width:100%;max-width:528px;height:auto;border:0;border-radius:6px;margin:0 0 16px 0;"></a>` : ''}${ev.title ? h2(ev.title) : ''}${ev.text ? p(ev.text) : ''}${ev.url ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.navy};border-radius:4px;"><a href="${escRaw(evHref(ev.url))}" style="display:inline-block;padding:12px 22px;font-family:${F};font-size:14px;font-weight:600;color:${C.white};text-decoration:none;">${esc(ev.cta || 'Quero participar')}</a></td></tr></table>` : ''}</td></tr></table>`) : '';

  // Modo livre (Markdown do autor): blocos na ordem escrita, com o visual do Radar.
  const freeHtml = (n) => { const ctaUrl = ctaHref(n, opts); const pod = n.podcast || {};
    const button = (lbl, destination = ctaUrl) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 14px 0;"><tr><td style="background:${C.orange};border-radius:10px;"><a class="vm-action" href="${escRaw(destination)}" style="display:inline-block;padding:16px 26px;font-family:${F};font-size:15px;font-weight:700;color:${C.white};text-decoration:none;border-radius:10px;border:1px solid #B85A20;background-color:${C.orange};background-image:linear-gradient(180deg,#F49148 0%,#E2742B 48%,#CB601D 100%);box-shadow:inset 0 1px 1px rgba(255,255,255,.45),0 4px 9px rgba(0,0,0,.23);">${esc(lbl)} &nbsp; &#8250;</a></td></tr></table>`;
    const podcastButtons = () => { const bs = [pod.spotify_url && ['Ouvir no Spotify', pod.spotify_url, '#1DB954'], pod.youtube_url && ['Assistir no YouTube', pod.youtube_url, '#FF0000']].filter(Boolean); if (!bs.length) return ''; return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 14px 0;"><tr>${bs.map(([l, u, bg]) => `<td style="padding-right:10px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${bg};border-radius:10px;"><a class="vm-action" href="${escRaw(u)}" style="display:inline-block;padding:14px 22px;font-family:${F};font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;border:1px solid rgba(0,0,0,.18);background-color:${bg};background-image:linear-gradient(180deg,rgba(255,255,255,.24),rgba(0,0,0,.14));box-shadow:inset 0 1px 1px rgba(255,255,255,.4),0 4px 9px rgba(0,0,0,.22);">&#9654; &nbsp; ${l}</a></td></tr></table></td>`).join('')}</tr></table>`; };
    return (n.free_blocks || []).map(b => { const isPodcast = /podcast/i.test(b.label + ' ' + b.title); const caps = b.label && b.label === b.label.toUpperCase();
      const isNotice = /^(eventos e novidades)$/i.test(b.title || b.label || '') && /recesso de fim de ano/i.test(b.md || '');
      const head = isNotice ? '' : (caps ? label(b.label) : (b.label ? h2(b.label) : '')) + (b.title ? h2(b.title) : '');
      const coverUrl = isPodcast ? podcastCover : '';
      const cover = coverUrl ? `<a href="${escRaw(pod.youtube_url || pod.spotify_url || '#')}" style="text-decoration:none;"><img src="${escRaw(coverUrl)}" alt="${escRaw(pod.title || 'Podcast VendaMais')}" width="528" style="display:block;width:100%;max-width:528px;height:auto;border:0;border-radius:8px;margin:4px 0 14px 0;"></a>` : '';
      const episode = isPodcast && pod.title ? `<p style="margin:0 0 4px 0;font-family:${F};font-size:11px;line-height:16px;letter-spacing:1px;font-weight:700;text-transform:uppercase;color:${C.gray};">Episódio da semana</p><p style="margin:0 0 ${pod.description ? 6 : 14}px 0;font-family:${F};font-size:17px;line-height:25px;font-weight:600;color:${C.navy};">${esc(pod.title)}</p>${pod.description ? `<p style="margin:0 0 14px 0;font-family:${F};font-size:14px;line-height:22px;color:${C.gray};">${esc(pod.description)}</p>` : ''}` : '';
      const mdHtml = mdToEmail(b.md, { esc, F, C, button, podcastButtons, isPodcast });
      const body = isPodcast ? mdHtml.replace(/(<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 14px 0;"><tr><td style="padding-right:10px;">)/, cover + episode + '$1') + (mdHtml.includes('padding-right:10px') ? '' : cover + episode + podcastButtons()) : mdHtml;
      const inner = /pergunta da semana/i.test(b.label) ? card(head + body) : head + body;
      return b.is_intro || (!b.label && !b.title && (n.free_blocks || []).indexOf(b) === 0) ? `<tr><td style="padding:36px 36px 0 36px;">${body}</td></tr>` : section(inner); }).join(''); };
  const html = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR"><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>${escRaw(plainMd(n.subject || name))}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style type="text/css">@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap'); body{margin:0;padding:0;} .vm-action{transition:filter .18s ease,transform .18s ease,box-shadow .18s ease;} .vm-action:hover{filter:brightness(1.12);transform:translateY(-2px);box-shadow:0 6px 12px rgba(0,0,0,.28)!important;} .vm-action:active{transform:translateY(1px);filter:brightness(.96);} .vm-action:focus-visible{outline:2px solid #172638;outline-offset:3px;} table{border-collapse:collapse;} img{border:0;line-height:100%;outline:none;text-decoration:none;} @media only screen and (max-width:620px){ .vm-w{width:100% !important;max-width:100% !important;} .vm-p{padding-left:20px !important;padding-right:20px !important;} .vm-h1{font-size:30px !important;line-height:36px !important;} }</style></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;font-size:1px;color:${C.bg};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${esc(n.preheader || '')}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};"><tr><td align="center" style="padding:${previewOnly ? 0 : 24}px 0;">
<table role="presentation" class="vm-w" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:${C.white};">
<tr><td class="vm-p" style="background:${C.navy};padding:36px 36px 40px 36px;">
${logoImg(logoNegUrl, 'VendaMais')}
<div style="height:28px;line-height:28px;font-size:0;">&nbsp;</div>${bar}<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>
${label(`${name} • Newsletter ${editionNumber}${editionDate ? ' • ' + editionDate : ''}`, C.white)}
<p style="margin:-2px 0 0 0;font-family:${F};font-size:13px;line-height:20px;font-weight:500;color:${C.grayl};">${esc(tagline)}</p>
<div style="height:28px;line-height:28px;font-size:0;">&nbsp;</div>
<h1 class="vm-h1" style="margin:0;font-family:${F};font-size:38px;line-height:46px;font-weight:700;color:${C.white};">${esc(n.headline || '')}</h1>
${n.support_line ? `<div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div><p style="margin:0;font-family:${F};font-size:17px;line-height:26px;font-weight:400;color:${C.grayl};">${esc(n.support_line)}</p>` : ''}
${(n.intro || '').trim() ? `<div style="height:28px;line-height:28px;font-size:0;">&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid ${C.line_dark || '#324052'};font-size:0;line-height:0;">&nbsp;</td></tr></table>
<div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
${p(n.intro, '#D5DEE7', 15)}` : '<div style="height:8px;line-height:8px;font-size:0;">&nbsp;</div>'}
</td></tr>
${n.free_blocks ? freeHtml(n) : `${sections}${practical}${interp}${action}${err}${mq}${qow}${closing}${cta}${vmNote}${podcast}`}${agenda}
<tr><td class="vm-p" style="padding:32px 36px 40px 36px;border-top:1px solid ${C.line};">
${logoImg(logoUrl, 'VendaMais')}
<p style="margin:16px 0 0 0;font-family:${F};font-size:12px;line-height:18px;color:${C.gray};">${esc(name)} • Newsletter semanal<br>${esc(tagline)}<br><a href="#UNSUBSCRIBE_LINK#" style="color:${C.gray};">Cancelar inscrição</a></p>
</td></tr></table></td></tr></table></body></html>`;
  return html;
}

export function renderPlainText(n, opts = {}) {
  n = dropIntroDupes({ ...n, podcast: legacyPod(n.podcast) });
  if (n.free_blocks) { const { editionNumber = 1, name = 'VendaMais Radar', tagline = 'Vendas para quem influencia vendas' } = opts; const L = [`${name.toUpperCase()} • NEWSLETTER ${editionNumber}`, tagline, '', (n.headline || '').toUpperCase(), plainMd(n.support_line || ''), '']; for (const b of n.free_blocks) { if (b.label) L.push(b.label); if (b.title) L.push(b.title); L.push('', mdToPlain(b.md), ''); } if (n.cta?.url) { const u = ctaHref(n, opts); L.push(`Vamos conversar: ${u.startsWith('mailto:') ? u.slice(7).split('?')[0] + ' (ou responda este e-mail)' : u}`, ''); } L.push(`${name} • Newsletter semanal`, tagline); return L.join('\n').replace(/\n{3,}/g, '\n\n'); }
  const { editionNumber = 1, name = 'Radar VendaMais', tagline = 'Vendas para quem influencia vendas' } = opts;
  const L = [];
  L.push(`${name.toUpperCase()} • NEWSLETTER ${editionNumber}`, tagline, '', (n.headline || '').toUpperCase(), n.support_line || '', '', n.intro || '', '');
  for (const s of n.sections || []) L.push(s.label, s.title, '', s.body, '');
  if (n.practical_block) { L.push(n.practical_block.label, n.practical_block.title, ''); if (n.practical_block.intro) L.push(n.practical_block.intro, ''); (n.practical_block.steps || []).forEach((s, i) => L.push(`${pad(i + 1)}. ${s.title}`, `    ${s.text}`)); L.push(''); }
  if (n.interpretation?.items?.length) { L.push(n.interpretation.label, n.interpretation.title, ''); n.interpretation.items.forEach(it => L.push(`- ${it.title}: ${it.text}`)); L.push(''); }
  if (n.action?.steps?.length) { L.push(n.action.label, n.action.title, ''); n.action.steps.forEach((s, i) => L.push(`${i + 1}. ${s.title}`, `   ${s.text}`)); L.push(''); }
  if (n.common_error) L.push(n.common_error.label, n.common_error.title, n.common_error.body, '');
  if (n.meeting_questions?.questions?.length) { L.push(n.meeting_questions.label, n.meeting_questions.title, ''); n.meeting_questions.questions.forEach((q, i) => L.push(`${pad(i + 1)}. ${q}`)); L.push(''); }
  if (n.question_of_week?.text) L.push(n.question_of_week.label, n.question_of_week.text, '');
  if (n.closing) L.push(n.closing, '');
  if (n.cta?.label) { const u = ctaHref(n, opts); L.push(`${n.cta.label}: ${u.startsWith('mailto:') ? u.slice(7).split('?')[0] + ' (ou responda este e-mail)' : u}`, ''); }
  if (n.podcast?.enabled && n.podcast.title) L.push('PODCAST VENDAMAIS', n.podcast.title, n.podcast.description || '', n.podcast.spotify_url ? `Ouvir no Spotify: ${n.podcast.spotify_url}` : '', n.podcast.youtube_url ? `Ver no YouTube: ${n.podcast.youtube_url}` : '', '');
  if (n.events?.enabled && (n.events.title || n.events.text)) L.push((n.events.label || 'CONVITE VENDAMAIS').toUpperCase(), n.events.title || '', n.events.text || '', n.events.url ? `${n.events.cta || 'Quero participar'}: ${n.events.url}` : '', '');
  L.push(`${name} • Newsletter semanal`, tagline);
  return plainMd(L.join('\n')).replace(/\n{3,}/g, '\n\n');
}
