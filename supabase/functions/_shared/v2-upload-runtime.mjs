// Inactive by default. Concrete REST/auth adapter; no Deno.serve registration.
// Config, OAuth token supplier and encryption keys must be server-provisioned.
import {createUploadHandler} from './v2-upload-handler.mjs';
import {createDriveBroker} from './v2-drive-broker.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SAFE_CODES=new Set(['42501','55000','PT409','22023','PT429']);
const HEADERS='authorization, apikey, content-type, x-upload-request, x-upload-ordinal, x-upload-mode, x-upload-offset';
const error=(code)=>Object.assign(new Error(code),{code});
function json(data,status,headers={}){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...headers}});}
export function createUploadRuntime({enabled=false,projectUrl,publicKey,serviceJwt,allowedOrigin,getDriveToken,keyLookup,activeKey,fetcher=fetch}={}){
 if(enabled!==true)return async()=>json({error:'UPLOAD_DISABLED'},503);
 let project,origin;
 try{project=new URL(projectUrl);origin=new URL(allowedOrigin);}catch{throw error('NOT_CONFIGURED');}
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(project.origin)||projectUrl!==project.origin||
 origin.protocol!=='https:'||allowedOrigin!==origin.origin||
 !publicKey||!serviceJwt||publicKey===serviceJwt||
 typeof getDriveToken!=='function'||typeof keyLookup!=='function'||typeof activeKey!=='function')throw error('NOT_CONFIGURED');
 async function call(path,apiKey,bearer,body){
  const response=await fetcher(project.origin+path,{method:body===undefined?'GET':'POST',redirect:'manual',
   signal:AbortSignal.timeout(10000),headers:{apikey:apiKey,Authorization:'Bearer '+bearer,...(body===undefined?{}:{'Content-Type':'application/json'})},
   ...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!response.ok){
   let data;try{data=await response.json();}catch{}
   if(SAFE_CODES.has(data?.code))throw error(data.code);
   if(response.status===401||response.status===403)throw error('42501');
   throw error('UPSTREAM_UNAVAILABLE');
  }
  return response.json();
 }
 const rpc=(name,args)=>{
  if(!['v2_claim_upload_operation','v2_finish_upload_operation'].includes(name))throw error('FORBIDDEN');
  return call('/rest/v1/rpc/'+name,serviceJwt,serviceJwt,args);
 };
 return async request=>{
  const incoming=request.headers.get('origin');
  // This endpoint is intended only for the configured portal browser origin.
  if(incoming!==origin.origin)return json({error:'ORIGIN_DENIED'},403);
  const cors={'Access-Control-Allow-Origin':origin.origin,'Vary':'Origin','Cache-Control':'no-store'};
  if(request.method==='OPTIONS'){
   if(request.headers.get('access-control-request-method')!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405,cors);
   return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':HEADERS,'Access-Control-Max-Age':'300'}});
  }
  const auth=request.headers.get('authorization')||'';
  const match=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(auth);
  if(!match||auth.length>8192)return json({error:'UNAUTHORIZED'},401,cors);
  const bearer=match[1];let admitted=false;
  const authorize=async()=>{
   // Remote Auth validates token; the user-context RPC additionally checks
   // auth.uid, current admin membership and session row. Never decode trust
   // claims from the request or accept caller-supplied actor IDs.
   try{
    const user=await call('/auth/v1/user',publicKey,bearer);
    if(!UUID.test(user?.id||'')||user.is_anonymous===true)return null;
    const id=await call('/rest/v1/rpc/v2_upload_authorize',publicKey,bearer,{p_admit:!admitted});
    if(id!==user.id)return null;
    admitted=true;return id;
   }catch(e){if(e.code==='42501')return null;throw e;}
  };
  const handler=createUploadHandler({authorize,rpc,drive:createDriveBroker({fetcher,getToken:getDriveToken}),keyLookup,activeKey});
  const result=await handler(request);
  const headers=new Headers(result.headers);
  for(const [k,v] of Object.entries(cors))headers.set(k,v);
  return new Response(result.body,{status:result.status,headers});
 };
}
