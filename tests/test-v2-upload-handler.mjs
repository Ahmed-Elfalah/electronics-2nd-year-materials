import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
import {createUploadHandler} from '../supabase/functions/_shared/v2-upload-handler.mjs';
const actor='00000000-0000-4000-8000-000000000001',req='00000000-0000-4000-8000-000000000103',token='00000000-0000-4000-8000-000000000104',node='00000000-0000-4000-8000-000000000105';
const uri='https://www.googleapis.com/upload/drive/v3/files?upload_id=synthetic';
const key=crypto.getRandomValues(new Uint8Array(32));
let state='reserved',envelope=null,offset=0,claimed=false,calls=[],allowed=true,failFinish=false,failChunk=false;
const d={node_id:node,provider_id:'syntheticFile123',expected_parent:'syntheticRoot123',kind:'file',title:'test.pdf',expected_bytes:3,expected_sha256:'a'.repeat(64)};
const rpc=async(name,args)=>{
 assert.equal(args.p_actor,actor);assert.equal(args.p_request,req);calls.push(name);
 if(name==='v2_claim_upload_operation'){
  if(claimed)throw Object.assign(Error(),{code:'55000'});
  claimed=true;const operation=state==='reserved'?'allocate':state==='allocated'?'start':state==='session'?(args.p_mode==='chunk'?'chunk':'probe'):state==='reconcile'?'probe':'verify';
  return {token,operation,descriptor:{...d,session_envelope:envelope,acknowledged_bytes:offset}};
 }
 if(failFinish)throw Error('lost commit response');
 assert.equal(args.p_token,token);
 const r=args.p_result;
 if(r.event==='allocated')state='allocated';
 if(r.event==='session'){envelope=r.envelope;state='session';assert(!JSON.stringify(envelope).includes('upload_id'));}
 if(r.event==='uncertain')state='reconcile';
 if(r.event==='progress'){offset=r.offset;state='session';}
 if(r.event==='needs_verification'){offset=r.offset;state='needs_verification';}
 if(r.event==='verified')state='verified';
 claimed=false;
 return {node_id:node,state,acknowledged_bytes:offset,expected_bytes:3,session_envelope:envelope,provider_id:d.provider_id};
};
const drive={generateId:async()=>d.provider_id,start:async()=>({state:'session',uri}),query:async(_,u)=>{assert.equal(u,uri);return {state:'incomplete',offset:0};},chunk:async(_,u,o,b)=>{assert.equal(u,uri);assert.equal(o,0);assert.equal(b.length,3);if(failChunk)throw Error('network');return {state:'needs-verification',offset:3};},reconcile:async()=>({state:'verified-readback',metadata:{fixture:true}})};
const handler=createUploadHandler({authorize:async()=>allowed?actor:null,rpc,drive,keyLookup:async()=>key,activeKey:async()=>({kid:'fixture',raw:key})});
const run=async(mode='advance',body)=>handler(new Request('https://fixture.invalid/upload',{method:'POST',headers:{'x-upload-request':req,'x-upload-ordinal':'0','x-upload-mode':mode,...(mode==='chunk'?{'x-upload-offset':'0','content-type':'application/octet-stream'}:{})},body}));
allowed=false;assert.equal((await run()).status,401);assert.equal(calls.length,0);allowed=true;
assert.equal((await run('advance',new Uint8Array(1))).status,413);assert.equal(calls.length,0);
assert.equal((await (await run()).json()).state,'allocated');
let result=await (await run()).json();assert.equal(result.state,'session');assert(!('session_envelope' in result));assert(!('provider_id' in result));
failChunk=true;assert.equal((await (await run('chunk',new Uint8Array(3))).json()).state,'reconcile');failChunk=false;
assert.equal((await (await run()).json()).state,'session');
assert.equal((await (await run('chunk',new Uint8Array(3))).json()).state,'needs_verification');
assert.equal((await (await run()).json()).state,'verified');
state='allocated';failFinish=true;assert.equal((await run()).status,503);assert.equal((await run()).status,409);
console.log('Upload handler fixture: authorization, bounds, encrypted sessions, interruption, recovery and retained claim passed');
