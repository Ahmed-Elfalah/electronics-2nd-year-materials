/* Candidate browser transport. Public key + current user session only. */
(function(root){
 'use strict';
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const fail=code=>Object.assign(new Error(code),{code});
 const known=new Set(['RATE_LIMIT','RECONCILE_REQUIRED','UNAUTHORIZED','FORBIDDEN','INVALID_REQUEST','BODY_LIMIT','UPLOAD_DISABLED']);
 function create({config,getClient,fetcher}){
  function enabled(){return config?.v2Upload?.enabled===true&&/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config?.supabase?.url||'')&&typeof config.supabase.anonKey==='string'&&!!config.supabase.anonKey;}
  function client(){if(!enabled())throw fail('UPLOAD_DISABLED');const c=getClient();if(!c)throw fail('UNAVAILABLE');return c;}
  async function rpc(name,args){
   const c=client();
   const auth=await c.rpc('v2_upload_authorize',{p_admit:false});
   if(auth.error)throw auth.error;if(!UUID.test(auth.data||''))throw fail('UNAUTHORIZED');
   const result=await c.rpc(name,args);if(result.error)throw result.error;return result.data;
  }
  async function advance(r){
   const c=client();
   if(!UUID.test(r.requestId||'')||!Number.isInteger(r.ordinal)||r.ordinal<0||r.ordinal>499||!['advance','chunk'].includes(r.mode))throw fail('INVALID_REQUEST');
   if(r.mode==='chunk'&&(!Number.isInteger(r.offset)||r.offset<0||r.offset>=52428800||!r.body||!Number.isInteger(r.body.size)||r.body.size<1||r.body.size>1048576))throw fail('INVALID_REQUEST');
   if(r.mode==='advance'&&(r.offset!==null||r.body!==null))throw fail('INVALID_REQUEST');
   const session=await c.auth.getSession();
   const token=session.data?.session?.access_token;
   if(session.error||typeof token!=='string'||!token)throw fail('UNAUTHORIZED');
   const headers={Authorization:'Bearer '+token,apikey:config.supabase.anonKey,'x-upload-request':r.requestId,'x-upload-ordinal':String(r.ordinal),'x-upload-mode':r.mode};
   if(r.mode==='chunk'){headers['x-upload-offset']=String(r.offset);headers['Content-Type']='application/octet-stream';}
   let response;
   try{response=await fetcher(config.supabase.url+'/functions/v1/v2-material-upload',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(45000),headers,body:r.body});}
   catch{throw fail('OPERATION_UNCERTAIN');}
   let data;try{data=await response.json();}catch{throw fail('OPERATION_UNCERTAIN');}
   if(!response.ok)throw fail(known.has(data?.error)?data.error:'OPERATION_UNCERTAIN');
   return data;
  }
  return {
   uploadAvailable:enabled,
   reserveUpload:r=>rpc('v2_reserve_upload',{p_request:r.requestId,p_source:r.source,p_parent:r.parent,p_manifest:r.manifest}),
   getUploadReservation:id=>rpc('v2_get_upload_reservation',{p_request:id}),
   finalizeUnusedUpload:r=>rpc('v2_finalize_unused_upload',{p_request:r.requestId,p_revision:r.revision}),
   controlUpload:r=>rpc('v2_control_upload',{p_request:r.requestId,p_revision:r.revision,p_action:r.action}),
   listUploadBlockers:id=>rpc('v2_list_upload_blockers',{p_request:id}),
   listUploadReservations:source=>rpc('v2_list_upload_reservations',{p_source:source}),
   advanceUpload:advance
  };
 }
 root.AdminUploadTransport={create};
})(window);
