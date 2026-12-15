import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
let handler;
const env={SUPABASE_URL:'https://supabase.example',SUPABASE_ANON_KEY:'test-public',OPENAI_API_KEY:'test-key'};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handler=fn};
await import('data:text/javascript;base64,'+Buffer.from(await readFile(new URL('../supabase/functions/radar-visual-review/index.ts',import.meta.url))).toString('base64'));
const body={post_id:'post_1',lang:'pt',headline:'Título comercial',subtitle:'',caption:'Uma legenda de teste sobre vendas.',image:'data:image/jpeg;base64,'+'A'.repeat(110)};
const request=(headers={'Authorization':'Bearer user'},data=body)=>new Request('https://local.test/visual',{method:'POST',headers,body:JSON.stringify(data)});
const result={observed:'Título comercial com logotipo VendaMais',issues:'',checks:{legibilidade:true,conexao:true,reconhecimento:true,composicao:true,marca:true}};
function mock({role='editor',status='draft',auth=true,model=result}={}){
  const called=[];
  globalThis.fetch=async(url,options)=>{called.push({url:String(url),options});
    if(String(url).endsWith('/auth/v1/user'))return Response.json(auth?{id:'user'}:{},{status:auth?200:401});
    if(String(url).endsWith('/rpc/my_role'))return Response.json(role);
    if(String(url).includes('/rest/v1/posts?'))return Response.json([{id:'post_1',status,meta:{},content_json:{headline:body.headline,subtitle:''}}]);
    if(String(url).includes('/chat/completions'))return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(model)}}]});
    throw Error('unexpected outbound request');
  };return called;
}
test('missing auth prevents model calls',async()=>{let calls=mock();assert.equal((await handler(request({}))).status,401);assert.equal(calls.length,0);});
test('non-editor cannot call model',async()=>{let calls=mock({role:'viewer'});assert.equal((await handler(request())).status,403);assert.equal(calls.length,2);});
test('approved or changed post cannot call model',async()=>{let calls=mock({status:'approved'});assert.equal((await handler(request())).status,409);assert.equal(calls.length,3);});
test('actual composed image is sent to vision and valid result returned',async()=>{let calls=mock();let r=await handler(request());assert.equal(r.status,200);assert.deepEqual(await r.json(),result);let sent=JSON.parse(calls[3].options.body);assert.equal(sent.messages[1].content[1].image_url.url,body.image);});
test('malformed model output fails closed',async()=>{mock({model:{checks:{legibilidade:true}}});assert.equal((await handler(request())).status,502);});

test('creative review rejects missing impact verdict and accepts explicit negative',async()=>{mock();assert.equal((await handler(request(undefined,{...body,creative_review:true}))).status,502);mock({model:{...result,checks:{...result.checks,impacto:false},issues:'Foto de banco de imagens sem ideia criativa'}});let r=await handler(request(undefined,{...body,creative_review:true}));assert.equal(r.status,200);assert.equal((await r.json()).checks.impacto,false);});
