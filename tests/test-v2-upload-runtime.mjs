import assert from 'node:assert/strict';
import {createUploadRuntime} from '../supabase/functions/_shared/v2-upload-runtime.mjs';
const actor='00000000-0000-4000-8000-000000000001',req='00000000-0000-4000-8000-000000000103',node='00000000-0000-4000-8000-000000000104';
const origin='https://portal.example',project='https://fixture.supabase.co',jwt='fake.payload.signature';
let calls=[],mode='ok',authCount=0;
const reply=(x,status=200)=>new Response(JSON.stringify(x),{status});
const fetcher=async(url,options)=>{
 calls.push([url,options.headers,options.body]);assert.equal(options.redirect,'manual');
 if(url===project+'/auth/v1/user'){
  assert.equal(options.headers.Authorization,'Bearer '+jwt);
  return mode==='bad-token'?reply({},401):reply({id:actor});
 }
 if(url.endsWith('/v2_upload_authorize')){
  assert.equal(options.headers.apikey,'public-fixture');assert.equal(options.headers.Authorization,'Bearer '+jwt);
  const arg=JSON.parse(options.body);authCount++;
  if(mode==='revoked'||(mode==='revoke-second'&&authCount===2))return reply(null);
  if(mode==='rate')return reply({code:'PT429'},429);
  return reply(actor);
 }
 if(url.endsWith('/v2_claim_upload_operation')){
  assert.equal(options.headers.Authorization,'Bearer service-fixture');
  assert.equal(JSON.parse(options.body).p_actor,actor);
  if(mode==='conflict')return reply({code:'PT409',message:'Stale revision'},409);
  return reply({token:req,operation:'allocate',descriptor:{node_id:node}});
 }
 if(url.startsWith('https://www.googleapis.com/')){
  assert.equal(options.headers.Authorization,'Bearer drive-fixture');return reply({ids:['syntheticFile123']});
 }
 if(url.endsWith('/v2_finish_upload_operation'))return reply({node_id:node,state:'allocated',acknowledged_bytes:0,expected_bytes:123,internal:'secret'});
 throw Error('Unexpected URL');
};
const config={enabled:true,projectUrl:project,publicKey:'public-fixture',serviceJwt:'service-fixture',allowedOrigin:origin,getDriveToken:async()=> 'drive-fixture',keyLookup:async()=>{},activeKey:async()=>{},fetcher};
const runtime=createUploadRuntime(config);
function request(o=origin,token=jwt,method='POST'){return new Request(project+'/functions/v1/upload',{method,headers:{origin:o,authorization:'Bearer '+token,'x-upload-request':req,'x-upload-ordinal':'0','x-upload-mode':'advance',...(method==='OPTIONS'?{'access-control-request-method':'POST'}:{})}});}
assert.equal((await createUploadRuntime()(request())).status,503);
assert.equal((await runtime(request('https://wrong.example'))).status,403);assert.equal(calls.length,0);
assert.equal((await runtime(request(origin,jwt,'OPTIONS'))).status,204);assert.equal(calls.length,0);
assert.equal((await runtime(request(origin,'notjwt'))).status,401);assert.equal(calls.length,0);
mode='bad-token';assert.equal((await runtime(request())).status,401);
mode='revoked';assert.equal((await runtime(request())).status,401);
mode='rate';assert.equal((await runtime(request())).status,429);
assert(!calls.some(x=>x[0].includes('v2_claim_upload_operation')));
mode='revoke-second';authCount=0;calls=[];assert.equal((await runtime(request())).status,409);
assert(!calls.some(x=>x[0].startsWith('https://www.googleapis.com/')));
mode='conflict';authCount=0;calls=[];
const conflict=await runtime(request());
assert.equal(conflict.status,409);
assert.deepEqual(await conflict.json(),{error:'RECONCILE_REQUIRED'});
assert(!calls.some(x=>x[0].startsWith('https://www.googleapis.com/')));
mode='ok';authCount=0;calls=[];const res=await runtime(request());assert.equal(res.status,200);
assert.equal(res.headers.get('access-control-allow-origin'),origin);
assert.deepEqual(await res.json(),{node_id:node,state:'allocated',acknowledged_bytes:0,expected_bytes:123});
assert.deepEqual(calls.filter(x=>x[0].endsWith('/v2_upload_authorize')).map(x=>JSON.parse(x[2]).p_admit),[true,false]);
assert.throws(()=>createUploadRuntime({...config,projectUrl:'https://evil.example'}));
console.log('Runtime fixture: disabled mode, CORS, Auth, current-session recheck, rate limit, credential separation and safe response passed');
