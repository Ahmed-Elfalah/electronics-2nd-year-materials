// Server-only request handler factory. No deployment or default authorization.
// Dependencies must be provided by a reviewed runtime adapter.
import {CHUNK} from './v2-drive-broker.mjs';
import {sealSession,openSession} from './v2-upload-session-crypto.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const err=(code,status)=>Object.assign(new Error(code),{code,status});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function readBounded(request,max){
 const reader=request.body?.getReader();if(!reader)return new Uint8Array(0);
 const chunks=[];let count=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>max){await reader.cancel();throw err('BODY_LIMIT',413);}chunks.push(value);}}
 finally{reader.releaseLock();}
 const data=new Uint8Array(count);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}return data;
}
function integer(value,max){if(typeof value!=='string'||!/^(0|[1-9][0-9]*)$/.test(value)||Number(value)>max)throw err('INVALID_REQUEST',400);return Number(value);}
export function createUploadHandler({authorize,rpc,drive,keyLookup,activeKey}){
 if([authorize,rpc,keyLookup,activeKey].some(x=>typeof x!=='function')||!drive)throw err('NOT_CONFIGURED',503);
 return async request=>{
  try{
   if(request.method!=='POST')return response({error:'METHOD_NOT_ALLOWED'},405);
   // Identity must be derived from a verified current JWT/session by authorize.
   const actor=await authorize(request);
   if(!actor||!UUID.test(actor))return response({error:'UNAUTHORIZED'},401);
   const requestId=request.headers.get('x-upload-request'),ordinal=integer(request.headers.get('x-upload-ordinal'),499);
   const mode=request.headers.get('x-upload-mode');
   if(!UUID.test(requestId||'')||!['advance','chunk'].includes(mode))throw err('INVALID_REQUEST',400);
   const offset=mode==='chunk'?integer(request.headers.get('x-upload-offset'),52428800):null;
   if(mode==='chunk'&&request.headers.get('content-type')!=='application/octet-stream')throw err('INVALID_REQUEST',400);
   const bytes=await readBounded(request,mode==='chunk'?CHUNK:0);
   if(mode==='chunk'&&!bytes.length)throw err('INVALID_REQUEST',400);
   const args={p_actor:actor,p_request:requestId,p_ordinal:ordinal};
   const claim=await rpc('v2_claim_upload_operation',{...args,p_mode:mode,p_offset:offset,p_length:mode==='chunk'?bytes.length:null});
   if(!claim||!UUID.test(claim.token||'')||!claim.descriptor)throw err('RECONCILE_REQUIRED',409);
   const d=claim.descriptor,context={requestId,ordinal,providerId:d.provider_id};
   let outcome;
   try{
    // Recheck authorization immediately before the provider operation. A failed
    // check retains the claim; no network traffic is initiated.
    if(await authorize(request)!==actor)throw err('RECONCILE_REQUIRED',409);
    if(claim.operation==='allocate')outcome={event:'allocated',provider_id:await drive.generateId()};
    else if(claim.operation==='folder'){await drive.createFolder(d);outcome={event:'readback'};}
    else if(claim.operation==='start'){
     const result=await drive.start(d);
     if(result.state==='session'){
      const k=await activeKey();outcome={event:'session',envelope:await sealSession(result.uri,context,k.kid,k.raw)};
     }else outcome={event:'uncertain'};
    }else if(['probe','chunk'].includes(claim.operation)){
     const uri=await openSession(d.session_envelope,context,keyLookup);
     const result=claim.operation==='probe'?await drive.query(d,uri):await drive.chunk(d,uri,d.acknowledged_bytes,bytes);
     outcome=result.state==='incomplete'?{event:'progress',offset:result.offset}:result.state==='needs-verification'?{event:'needs_verification',offset:result.offset}:{event:'expired'};
    }else if(claim.operation==='verify'){
     const result=await drive.reconcile(d);
     outcome=result.state==='verified-readback'?{event:'verified',metadata:result.metadata}:{event:'missing'};
    }else throw err('RECONCILE_REQUIRED',409);
   }catch(e){
    if(e?.code==='RECONCILE_REQUIRED')throw e;
    outcome={event:'uncertain'};
   }
   // No automatic retry on ambiguous DB commit. Never return claim, provider
   // IDs, metadata, envelope, URI, upstream error body or credentials.
   const result=await rpc('v2_finish_upload_operation',{...args,p_token:claim.token,p_result:outcome});
   const states=['reserved','allocated','session','reconcile','needs_verification','verified'];
   if(!result||!UUID.test(result.node_id||'')||!states.includes(result.state)||
    !Number.isSafeInteger(result.acknowledged_bytes)||!Number.isSafeInteger(result.expected_bytes)||
    result.acknowledged_bytes<0||result.acknowledged_bytes>result.expected_bytes)throw err('RECONCILE_REQUIRED',409);
   return response({node_id:result.node_id,state:result.state,acknowledged_bytes:result.acknowledged_bytes,expected_bytes:result.expected_bytes});
  }catch(e){
   if(e?.code==='PT429')return response({error:'RATE_LIMIT'},429);
   if(e?.code==='42501')return response({error:'FORBIDDEN'},403);
   if(e?.code==='55000'||e?.code==='40001'||e?.code==='RECONCILE_REQUIRED')return response({error:'RECONCILE_REQUIRED'},409);
   if(e?.code==='22023'||e?.code==='INVALID_REQUEST')return response({error:'INVALID_REQUEST'},400);
   if(e?.code==='BODY_LIMIT')return response({error:'BODY_LIMIT'},413);
   return response({error:'OPERATION_UNCERTAIN'},503);
  }
 };
}
