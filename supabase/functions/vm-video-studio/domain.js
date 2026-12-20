export const MODEL = 'gemini-omni-1.2-flash';
export const VERSION = 'vm-video-20261220-1';
export const CHECKS = ['impacto','clareza','fotografia','continuidade','audio','fidelidade'];
const within=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max;
export function validateBrief(b){
  if(!within(b.topic,3,160)||!within(b.brief,10,6000)||!['pt','es'].includes(b.lang)||![10,15].includes(b.duration)) throw Error('Informe tema, contexto, idioma e duração válidos.');
  return {topic:b.topic.trim(),brief:b.brief.trim(),lang:b.lang,duration_seconds:b.duration};
}
export function validatePlan(p,seconds){
  if(!p||!within(p.concept,8,600)||!within(p.hook,3,140)||!within(p.narration,3,220)||!within(p.caption,8,1000)||!within(p.cta,3,120)||!within(p.sound,3,250)||!Array.isArray(p.shots)||p.shots.length!==3)throw Error('O roteiro retornou incompleto. Solicite uma nova direção criativa.');
  let pos=0;
  const shots=p.shots.map(s=>{if(!Number.isInteger(s.end)||s.start!==pos||s.end<=pos||s.end>seconds||!within(s.visual,10,550)||!within(s.camera,3,240)||!within(s.transition,3,160))throw Error('O storyboard retornou cenas ou tempos inválidos.');pos=s.end;return {start:s.start,end:s.end,visual:s.visual,camera:s.camera,transition:s.transition};});
  if(pos!==seconds)throw Error('O storyboard não cobre a duração do vídeo.');
  const {concept,hook,narration,caption,cta,sound}=p;return {concept,hook,narration,caption,cta,sound,shots};
}
export function renderPayload(p,seconds,lang){
  const timing=p.shots.map(s=>`[${s.start}-${s.end}s] ${s.visual}. Camera: ${s.camera}. Cut: ${s.transition}.`).join('\n');
  return {model:MODEL,background:true,store:true,input:`Create an ORIGINAL premium cinematic vertical commercial for a B2B sales consultancy. It must be a coherent visual story, not a slideshow or talking head. Natural motion, realistic anatomy, considered lens and lighting, sharp subject focus, restrained film grade, purposeful sound design. Concept: ${p.concept}.\n${timing}\nNative audio: ${p.sound}. Narrator is a fictional adult voice, speak only this exact approved narration in ${lang==='es'?'Latin American Spanish':'Brazilian Portuguese'}: ${p.narration}. Do not impersonate real people, invent company data, render brand logos, captions, numbers, or any text. No stock office b-roll; no stock watermark. Leave safe space for later editorial branding. No abrupt cut to black before the last frame.`,response_format:{type:'video',duration:`${seconds}s`,resolution:'720p',aspect_ratio:'9:16',delivery:'uri'}};
}
export function videoOutput(d){const items=(d?.steps||[]).filter(s=>s.type==='model_output').flatMap(s=>s.content||[]);return items.findLast(x=>x.type==='video'&&(x.data||x.uri))||null;}
export function validRemoteId(id){return typeof id==='string'&&/^[A-Za-z0-9_-]{3,256}$/.test(id);}
export function videoFileId(uri){try {const u=new URL(uri);if(u.protocol!=='https:'||u.hostname!=='generativelanguage.googleapis.com'||u.username||u.password)return null;return /^\/v1(?:beta)?\/files\/([A-Za-z0-9_-]+)(?::download)?$/.exec(u.pathname)?.[1]||null;}catch{return null;}}
export function validateReview(r){if(!r||!within(r.observed,4,1200)||!within(r.issues,0,1600)||!CHECKS.every(k=>typeof r.checks?.[k]==='boolean'))throw Error('A análise do vídeo retornou dados incompletos.');return {observed:r.observed,issues:r.issues,checks:Object.fromEntries(CHECKS.map(k=>[k,r.checks[k]]))};}
export function canApprove(row){return row?.state==='ready'&&!!row.storage_path&&CHECKS.every(k=>row.review?.checks?.[k]===true);}
