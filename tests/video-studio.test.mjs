import test from 'node:test';import assert from 'node:assert/strict';
import {MODEL,CHECKS, validateBrief,validatePlan,renderPayload,videoOutput,videoFileId,validateReview,canApprove,validRemoteId} from '../supabase/functions/vm-video-studio/domain.js';
const sample={concept:'Uma corrida de pistas diferentes para explicar margem.',hook:'Vender mais não basta.',narration:'Vender mais e ganhar mais não são a mesma coisa.',caption:'Crescer com margem é escolher onde concentrar o esforço comercial.',cta:'Conheça a VendaMais',sound:'Som original de passos e trilha discreta',shots:[{start:0,end:3,visual:'Um corredor dispara em uma pista vazia.',camera:'Travelling lateral',transition:'Corte em movimento'},{start:3,end:9,visual:'Duas pistas se separam e uma exige mais esforço.',camera:'Plano amplo em movimento',transition:'Match cut'},{start:9,end:15,visual:'O corredor cruza a linha de chegada com energia.',camera:'Close cinematográfico',transition:'Final estável'}]};
test('validate exact 3-shot timeline and allowed duration',()=>{assert.equal(validatePlan(sample,15).shots[2].end,15);assert.throws(()=>validatePlan(sample,10));assert.throws(()=>validatePlan({...sample,shots:[{...sample.shots[0],start:1},...sample.shots.slice(1)]},15));assert.throws(()=>validateBrief({topic:'aa',brief:'1234567890',lang:'pt',duration:15}));});
test('requests explicit vertical pilot, single generation and URI delivery',()=>{const p=renderPayload(sample,15,'pt');assert.equal(p.model,MODEL);assert.equal(p.background,true);assert.deepEqual(p.response_format,{type:'video',duration:'15s',resolution:'720p',aspect_ratio:'9:16',delivery:'uri'});assert.match(p.input,/Brazilian Portuguese/);assert.match(p.input,/\[0-3s\]/);assert.match(p.input,/fictional adult voice/);});
test('only extracts actual provider video; validates file origin',()=>{assert.equal(videoOutput({steps:[{type:'user_input',content:[{type:'video',data:'bad'}]},{type:'model_output',content:[{type:'video',data:'good'}]}]}).data,'good');assert.equal(videoFileId('https://generativelanguage.googleapis.com/v1beta/files/abc-123:download?alt=media'),'abc-123');assert.equal(videoFileId('https://evil.test/v1beta/files/abc'),null);assert.equal(videoFileId('https://generativelanguage.googleapis.com.evil.test/v1beta/files/abc'),null);assert.equal(validRemoteId('../secret'),false);});
test('approval requires actual media plus passed independent review',()=>{const r=validateReview({observed:'Observação concreta.',issues:'',checks:Object.fromEntries(CHECKS.map(k=>[k,true]))});assert.equal(canApprove({state:'ready',storage_path:'x',review:r}),true);assert.equal(canApprove({state:'ready',storage_path:'x',review:{checks:{...r.checks,audio:false}}}),false);assert.equal(canApprove({state:'ready',review:r}),false);assert.throws(()=>validateReview({observed:'ok',checks:{}}));});

test('mocked Edge flow: auth, plan, single render request, resumable MP4, review and approval',async()=>{
 const owner='f1c65de2-2012-4e14-8e3e-7f197f2b97ee',id='df7325e7-14a9-47bb-86af-9f7c120e5861',base='https://db.test';let handle,row,renderRequests=0,captured=[];
 const bytes=new Uint8Array(2048);bytes.set([102,116,121,112],4);const b64=Buffer.from(bytes).toString('base64');const oldFetch=globalThis.fetch, oldDeno=globalThis.Deno;
 globalThis.Deno={env:{get:k=>({SUPABASE_URL:base,SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',OPENAI_API_KEY:'text',GEMINI_API_KEY:'video'}[k]||'')},serve:h=>{handle=h;}};
 const response=(d,status=200)=>Response.json(d,{status});
 globalThis.fetch=async(url,options={})=>{const u=new URL(url),path=u.pathname,m=options.method||'GET';let b;try{b=JSON.parse(options.body);}catch{}captured.push([u.host,path,m]);
 if(path==='/auth/v1/user')return response({id:owner});if(path==='/rest/v1/rpc/my_role')return response('editor');
 if(path==='/functions/v1/text-generate')return response({text:JSON.stringify(sample)});
 if(path==='/rest/v1/vm_video_projects'&&m==='POST'){row={id,...b,state:'planned',created_at:new Date().toISOString()};return response([row]);}
 if(path==='/rest/v1/vm_video_projects'&&m==='GET')return response(row?[row]:[]);
 if(path==='/rest/v1/vm_video_projects'&&m==='PATCH'){row={...row,...b};return response([row]);}
 if(path==='/rest/v1/rpc/vm_video_claim'){if(row.state!=='planned')return response([],400);row={...row,state:'starting',started_at:new Date().toISOString()};return response([row]);}
 if(path==='/v1beta/interactions'&&m==='POST'){renderRequests++;return response({id:'v1_abc',status:'in_progress'});}
 if(path==='/v1beta/interactions/v1_abc')return response({status:'completed',steps:[{type:'model_output',content:[{type:'video',data:b64}]}]});
 if(path.startsWith('/storage/v1/object/vm-audiovisual/')){assert.equal(options.body.length,2048);return response({});}
 if(path.startsWith('/storage/v1/object/sign/vm-audiovisual/')&&m==='POST')return response({signedURL:'/object/sign/vm-audiovisual/'+owner+'/'+id+'.mp4?token=mock'});
 if(path.startsWith('/storage/v1/object/sign/vm-audiovisual/')&&m==='GET')return new Response(bytes);
 if(path.includes(':generateContent'))return response({candidates:[{content:{parts:[{text:JSON.stringify({observed:'Vídeo teste observado.',issues:'',checks:Object.fromEntries(CHECKS.map(k=>[k,true]))})}]}}]});throw Error('unhandled '+path+' '+m);};
 try{await import('../supabase/functions/vm-video-studio/index.js');const call=async(action,fields={},token='user')=>{const res=await handle(new Request('https://db.test/functions/v1/vm-video-studio',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,...fields})}));return {status:res.status,data:await res.json()}};
 assert.equal((await call('list',{},'')).status,401);assert.equal((await call('health')).data.model,MODEL);
 const p=await call('prepare',{topic:'Crescimento com margem',brief:'Contexto aprovado: vender com margem.',lang:'pt',duration:15});assert.equal(p.data.project.state,'planned');assert.equal(renderRequests,0);assert.equal((await call('render',{id})).status,400);
 assert.equal((await call('render',{id,confirm_render:true})).data.project.state,'running');assert.equal(renderRequests,1);
 assert.equal((await call('render',{id,confirm_render:true})).data.project.state,'running');assert.equal(renderRequests,1);
 const end=await call('refresh',{id});assert.equal(end.data.project.state,'ready');assert.match(end.data.project.video_url,/vm-audiovisual/);assert.equal((await call('approve',{id,checked:true})).status,400);
 assert.equal((await call('review',{id})).data.project.review.checks.audio,true);assert.equal((await call('approve',{id,checked:true})).data.project.state,'approved');assert.equal(renderRequests,1);
 }finally{globalThis.fetch=oldFetch;globalThis.Deno=oldDeno;}
});
