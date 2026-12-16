import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.Deno={env:{get:n=>({SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'fixture',SUPABASE_ANON_KEY:'fixture',METRICOOL_USER_ID:'1',METRICOOL_USER_TOKEN:'fixture'})[n]},serve(){}};
const {handle}=await import('../supabase/functions/radar-publication/index.js');
const id='ed_test', angles=['consulting','training','business'], keys=angles.flatMap(a=>['pt','es'].map(l=>a+'_'+l));
const plan={newsletter:'2099-12-16T06:00',...Object.fromEntries(keys.map((k,i)=>[k,'2099-12-'+(16+Math.floor(i/2))+'T'+(i%2?'10':'09')+':00']))};
let db,remote,wordpress,counters,role,wrongWpDate,healthReady,wpUnavailable,previewReenabled;
const json=x=>Response.json(x);
const start=()=>{db={edition:{id,brief:{radar_workflow:true},exports:{}},posts:angles.map(a=>({id:a,angle:a,status:'approved',content_json:{caption:{hook:a+' pt'}},content_es:{caption:{hook:a+' es'}},meta:{final_artworks:{pt:{image_id:a+'pt'},es:{image_id:a+'es'}}}})),records:[],intent:null};remote=[];wordpress=null;counters={wp:0,social:0,health:0};role='admin';wrongWpDate=false;healthReady=true;wpUnavailable=false;previewReenabled=false;};
globalThis.fetch=async (url,opts={})=>{const u=new URL(url),p=u.pathname,b=opts.body?JSON.parse(opts.body):null,m=opts.method||'GET';
 if(p==='/auth/v1/user')return json({id:'user'});
 if(u.hostname==='db.example'){
  const tab=p.split('/').pop();
  if(tab==='users')return json([{workspace_id:'ws_vendamais',role}]);
  if(tab==='editions'){if(m==='PATCH'){db.edition.exports=b.exports;return json([db.edition]);}return json([db.edition]);}
  if(tab==='posts')return json(db.posts);
  if(tab==='publications'){if(m==='POST'){db.records.push(b);return json([b]);}return json(db.records);}
  if(tab==='newsletter_versions')return json([{id:'nl',html:'<html>approved</html>'}]);
  if(tab==='settings')return json([{settings_json:{metricool_blog_id:'1',metricool_blog_id_es:'2'}}]);
  if(tab==='radar_publication_intents'){if(m==='POST'){db.intent={...b,checkpoints:b.checkpoints||{}};return json([db.intent]);}if(m==='PATCH'){const previous=u.searchParams.get('checkpoints');if(previous!=='eq.'+JSON.stringify(db.intent.checkpoints))return json([]);db.intent={...db.intent,...b};return json([db.intent]);}return json(db.intent?[db.intent]:[]);}
  if(tab==='generated_images')return json([{file_url:'https://vendamais.com.br/wp-content/uploads/test.png'}]);
 }
 if(u.hostname==='vendamais.com.br'){
  if(b.action==='health'){counters.health++;return json({ready:healthReady});}
  if(wpUnavailable)return Response.json({error:'unavailable'},{status:503});
  if(b.action==='schedule'){counters.wp++;wordpress={id:5,status:'future',date:wrongWpDate?'2099-12-16T07:00:00':plan.newsletter+':00'};}
  return json({wordpress,locaweb:'created'});
 }
 if(u.hostname==='app.metricool.com'){
  const blog=u.searchParams.get('blogId');
  if(p.includes('normalize/image'))return new Response('https://metricool.example/fixture.png',{headers:{'Content-Type':'text/plain'}});
  if(m==='POST'){counters.social++;const item={...b,id:'social-'+counters.social,blog};if(previewReenabled)item.linkedinData.previewIncluded=true;remote.push(item);return json(item);}
  return json(remote.filter(x=>x.blog===blog&&x.publicationDate.dateTime.slice(0,10)===u.searchParams.get('start').slice(0,10)));
 }
 throw new Error('Unmocked '+u.origin+p);
};
async function call(action,requestedPlan=plan){const result=await handle(new Request('https://fixture.example',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:JSON.stringify({action,id,plan:requestedPlan})}));return {status:result.status,body:await result.json()};}
test('full approval remains blocked in absence of actual Bitrix checkpoint',async()=>{start();const x=await call('approve');assert.equal(x.status,400);assert.equal(db.intent,null);assert.equal(counters.wp,0);assert.equal(counters.social,0);});
test('independent approval requires admin, approved content and all seven slots',async()=>{start();role='editor';assert.equal((await call('approve-independent')).status,403);role='admin';db.posts[0].status='draft';assert.equal((await call('approve-independent')).status,400);db.posts[0].status='approved';assert.equal((await call('approve-independent',{newsletter:plan.newsletter})).status,400);assert.equal(counters.wp,0);assert.equal(counters.social,0);});
test('approved independent workflow confirms WP and six social records only; retry does not duplicate',async()=>{start();const x=await call('approve-independent');assert.equal(x.status,200,JSON.stringify(x.body));assert.equal(x.body.bitrix24.recorded,false);assert.equal(x.body.site_and_social_recorded,true,JSON.stringify(x.body));assert.equal(x.body.all_channels_recorded,false);assert.equal(x.body.independent_delivery_verified,false);assert.equal(db.intent.checkpoints.approval_scope.state,'site_and_social_only');assert.equal(counters.wp,1);assert.equal(counters.social,6);assert.equal(db.records.length,6);const y=await call('approve-independent');assert.equal(y.status,200);assert.equal(counters.wp,1);assert.equal(counters.social,6);const z=await call('check');assert.equal(z.body.site_and_social_recorded,true);assert.equal(counters.social,6);assert.equal((await call('approve')).status,400);});
test('full workflow resumes after a genuine manual checkpoint without duplicate sends',async()=>{start();await call('approve-independent');db.edition.exports.bitrix24={campaign_id:'499',scheduled_at:plan.newsletter,status:'scheduled',exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041',exclusions_confirmed:true};const x=await call('approve');assert.equal(x.body.all_channels_recorded,true);assert.equal(x.body.independent_delivery_verified,false);assert.equal(counters.wp,1);assert.equal(counters.social,6);});

test('template ID and missing exclusion are rejected by full approval',async()=>{start();const checkpoint={campaign_id:421,scheduled_at:plan.newsletter,status:'scheduled',exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041',exclusions_confirmed:true};db.edition.exports.bitrix24=checkpoint;assert.equal((await call('approve')).status,400);checkpoint.campaign_id='500';checkpoint.exclude_company_owner_id='other';assert.equal((await call('approve')).status,400);assert.equal(counters.wp,0);});
test('unexpected WordPress time halts social publication',async()=>{start();wrongWpDate=true;const x=await call('approve-independent');assert.equal(x.status,200);assert.equal(x.body.site_and_social_recorded,false);assert.match(x.body.issue,/horário confirmado no WordPress diverge/);assert.equal(counters.social,0);});


test('verified independent WordPress schedule allows approved social posts but never implies Locaweb confirmation',async()=>{
 start();healthReady=false;wpUnavailable=true;
 db.edition.exports={wordpress_post_id:5,wordpress_scheduled_at:plan.newsletter,
 wordpress_confirmation:{id:5,source:'wpvibe_authenticated_rest',status:'future',date:plan.newsletter,newsletter_version_id:'nl',jetpack_disabled:true,content_verified:true},
 bitrix24:{campaign_id:'499',scheduled_at:plan.newsletter,status:'scheduled',exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041',exclusions_confirmed:true}};
 const result=await call('approve');
 assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(counters.wp,0);assert.equal(counters.social,6);
 assert.equal(result.body.site_and_social_recorded,true);assert.equal(result.body.locaweb,'pending');assert.equal(result.body.all_channels_recorded,false);
 assert.match(result.body.issue,/Locaweb ainda exige confirmação/);await call('approve');assert.equal(counters.social,6);
});
test('a mismatched or unverified WordPress schedule cannot bypass failed health',async()=>{
 start();healthReady=false;wpUnavailable=true;
 db.edition.exports={wordpress_post_id:5,wordpress_scheduled_at:plan.newsletter,wordpress_confirmation:{id:5,source:'wpvibe_authenticated_rest',status:'future',date:plan.newsletter,newsletter_version_id:'different',jetpack_disabled:true,content_verified:true}};
 const result=await call('approve-independent');assert.equal(result.status,503);assert.equal(counters.social,0);assert.equal(db.intent,null);
});

test('persisted VendaMais channel shows linked trigger, not sent or created Locaweb campaign',async()=>{
 start();healthReady=false;wpUnavailable=true;
 db.edition.exports={wordpress_post_id:5,wordpress_scheduled_at:plan.newsletter,
 wordpress_confirmation:{id:5,source:'wpvibe_authenticated_rest',status:'future',date:plan.newsletter,newsletter_version_id:'nl',jetpack_disabled:true,content_verified:true,newsletter_channel:'vendamais',newsletter_channel_source:'wordpress_authenticated_editor',newsletter_channel_persisted:true},
 bitrix24:{campaign_id:'499',scheduled_at:plan.newsletter,status:'scheduled',exclude_contact_owner_id:'2041',exclude_company_owner_id:'2041',exclusions_confirmed:true}};
 const result=await call('approve');assert.equal(result.status,200);assert.equal(result.body.locaweb,'linked');
 assert.equal(result.body.all_channels_recorded,false);assert.equal(result.body.independent_delivery_verified,false);assert.equal(counters.social,6);
 assert.doesNotMatch(result.body.issue,/confirmação independente/);
});

test('photo posts preserve artwork and disable link previews in all six PT/ES payloads',async()=>{
 start();const result=await call('approve-independent');assert.equal(result.body.site_and_social_recorded,true);
 assert.equal(remote.length,6);for(const post of remote){assert.equal(post.linkedinData.previewIncluded,false);assert.equal(post.saveExternalMediaFiles,true);assert.equal(post.media.length,1);assert.equal(post.media[0],'https://metricool.example/fixture.png');}
});
test('provider re-enabling link previews cannot be confirmed as a successful photo publication',async()=>{
 start();previewReenabled=true;const result=await call('approve-independent');assert.equal(result.body.site_and_social_recorded,false);assert.equal(db.records.length,0);assert.ok(Object.values(result.body.posts).every(status=>status==='pending'));
});

test('LinkedIn replacements retain Instagram evidence without counting the deleted LinkedIn share',async()=>{
 start();await call('approve-independent');
 for(const original of [...remote]){
  const record=db.records.find(record=>record.remote.id===original.id);
  record.networks=['instagram'];original.providers.forEach(provider=>provider.status='PUBLISHED');original.linkedinData.previewIncluded=true;
  const replacement={...original,id:original.id+'-replacement',providers:[{network:'linkedin',status:'PUBLISHED'}],linkedinData:{previewIncluded:false}};
  remote.push(replacement);db.records.push({...record,id:record.id+'-replacement',networks:['linkedin'],remote:{id:replacement.id}});
 }
 const result=await call('check');assert.ok(Object.values(result.body.posts).every(status=>status==='published'));
});
test('a deleted LinkedIn share cannot cover a missing replacement',async()=>{
 start();await call('approve-independent');
 db.records.forEach(record=>record.networks=['instagram']);
 const result=await call('check');assert.ok(Object.values(result.body.posts).every(status=>status==='pending'));
});
