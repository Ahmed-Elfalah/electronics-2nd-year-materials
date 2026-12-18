// Candidate server-side transport. No Deno.serve, secrets or deployed route.
// The caller must authenticate/authorize each operation, persist allocations and
// session URIs securely, and reconcile unknown results before attempting writes.
const BASE='https://www.googleapis.com';
const FOLDER='application/vnd.google-apps.folder';
const FIELDS='id,name,parents,mimeType,trashed,size,sha256Checksum,appProperties';
const CHUNK=1024*1024;
const ID=/^[A-Za-z0-9_-]{10,150}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA=/^[0-9a-f]{64}$/;
function fail(code,status){return Object.assign(new Error(code),{code,status});}
function validId(id){if(typeof id!=='string'||!ID.test(id))throw fail('INVALID_ID');return id;}
function validate(d){
 if(!d||!ID.test(d.provider_id||'')||!ID.test(d.expected_parent||'')||d.provider_id===d.expected_parent||
 !UUID.test(d.node_id||'')||!['file','folder'].includes(d.kind)||typeof d.title!=='string'||!d.title.trim()||
 !Number.isSafeInteger(d.expected_bytes)||d.expected_bytes<0||d.expected_bytes>52428800||
 (d.kind==='file'?d.expected_bytes===0||!SHA.test(d.expected_sha256||''):d.expected_bytes!==0||d.expected_sha256!==null))throw fail('INVALID_DESCRIPTOR');
 return d;
}
function sessionUrl(value){
 let u;try{u=new URL(value);}catch{throw fail('INVALID_SESSION');}
 if(u.origin!==BASE||u.username||u.password||u.hash||u.pathname!=='/upload/drive/v3/files'||
 !u.searchParams.get('upload_id')||u.searchParams.getAll('upload_id').length!==1)throw fail('INVALID_SESSION');
 return u.href;
}
export function verifyMetadata(d,m){
 validate(d);
 if(!m||m.id!==d.provider_id||m.name!==d.title||m.trashed!==false||
 !Array.isArray(m.parents)||m.parents.length!==1||m.parents[0]!==d.expected_parent||
 m.appProperties?.portalNode!==d.node_id)throw fail('PROVIDER_MISMATCH');
 if(d.kind==='folder'){
  if(m.mimeType!==FOLDER)throw fail('PROVIDER_MISMATCH');
 }else if(typeof m.mimeType!=='string'||!m.mimeType||m.mimeType.startsWith('application/vnd.google-apps.')||
 typeof m.size!=='string'||!/^[0-9]+$/.test(m.size)||Number(m.size)!==d.expected_bytes||
 m.sha256Checksum!==d.expected_sha256)throw fail('PROVIDER_MISMATCH');
 return {id:m.id,name:m.name,parents:m.parents,mimeType:m.mimeType,trashed:false,
  appProperties:{portalNode:d.node_id},...(d.kind==='file'?{size:m.size,sha256Checksum:m.sha256Checksum}:{})};
}
function offsetFrom(response,total){
 if(response.status===200||response.status===201)return {state:'needs-verification',offset:total};
 if(response.status===404||response.status===410)return {state:'reconcile',offset:null};
 if(response.status!==308)throw fail('PROVIDER_UNCERTAIN',response.status);
 const range=response.headers.get('range');
 if(!range)return {state:'incomplete',offset:0};
 const match=/^bytes=0-([0-9]+)$/.exec(range);
 if(!match)throw fail('INVALID_OFFSET');
 const offset=Number(match[1])+1;
 if(!Number.isSafeInteger(offset)||offset<1||offset>=total)throw fail('INVALID_OFFSET');
 return {state:'incomplete',offset};
}
export function createDriveBroker({fetcher=fetch,getToken}){
 if(typeof getToken!=='function')throw fail('BROKER_NOT_CONFIGURED');
 async function request(url,options={}){
  const token=await getToken();
  if(typeof token!=='string'||!token||/[\r\n]/.test(token))throw fail('BROKER_NOT_CONFIGURED');
  try{return await fetcher(url,{...options,redirect:'manual',signal:AbortSignal.timeout(20000),
    headers:{...options.headers,Authorization:'Bearer '+token}});}
  catch{throw fail('PROVIDER_UNCERTAIN');}
 }
 async function json(response){
  if(!response.ok)throw fail('PROVIDER_UNCERTAIN',response.status);
  try{return await response.json();}catch{throw fail('PROVIDER_UNCERTAIN');}
 }
 function metadata(d){
  validate(d);
  return {id:d.provider_id,name:d.title,parents:[d.expected_parent],appProperties:{portalNode:d.node_id},
   mimeType:d.kind==='folder'?FOLDER:'application/octet-stream'};
 }
 return {
  async generateId(){
   const result=await json(await request(BASE+'/drive/v3/files/generateIds?count=1&space=drive&type=files'));
   if(!Array.isArray(result.ids)||result.ids.length!==1)throw fail('PROVIDER_UNCERTAIN');
   return validId(result.ids[0]);
  },
  async reconcile(d){
   validate(d);
   const response=await request(BASE+'/drive/v3/files/'+validId(d.provider_id)+'?supportsAllDrives=true&fields='+encodeURIComponent(FIELDS));
   if(response.status===404)return {state:'missing-or-inaccessible'};
   return {state:'verified-readback',metadata:verifyMetadata(d,await json(response))};
  },
  async createFolder(d){
   validate(d);if(d.kind!=='folder')throw fail('INVALID_DESCRIPTOR');
   const response=await request(BASE+'/drive/v3/files?supportsAllDrives=true&fields='+encodeURIComponent(FIELDS),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(metadata(d))});
   if(response.status===409)return {state:'reconcile'};
   if(!response.ok)throw fail('PROVIDER_UNCERTAIN',response.status);
   // Success requires independent readback, never trust a create response alone.
   return {state:'needs-verification'};
  },
  async start(d){
   validate(d);if(d.kind!=='file')throw fail('INVALID_DESCRIPTOR');
   const response=await request(BASE+'/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields='+encodeURIComponent(FIELDS),{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':'application/octet-stream','X-Upload-Content-Length':String(d.expected_bytes)},body:JSON.stringify(metadata(d))});
   if(response.status===409)return {state:'reconcile'};
   if(!response.ok)throw fail('PROVIDER_UNCERTAIN',response.status);
   return {state:'session',uri:sessionUrl(response.headers.get('location'))};
  },
  async query(d,uri){
   validate(d);if(d.kind!=='file')throw fail('INVALID_DESCRIPTOR');
   const response=await request(sessionUrl(uri),{method:'PUT',headers:{'Content-Length':'0','Content-Range':'bytes */'+d.expected_bytes},body:new Uint8Array(0)});
   return offsetFrom(response,d.expected_bytes);
  },
  async chunk(d,uri,offset,bytes){
   validate(d);if(d.kind!=='file'||!Number.isSafeInteger(offset)||offset<0||offset>=d.expected_bytes||
    !(bytes instanceof Uint8Array)||bytes.length!==Math.min(CHUNK,d.expected_bytes-offset))throw fail('INVALID_CHUNK');
   const end=offset+bytes.length-1;
   const response=await request(sessionUrl(uri),{method:'PUT',headers:{'Content-Length':String(bytes.length),'Content-Type':'application/octet-stream','Content-Range':'bytes '+offset+'-'+end+'/'+d.expected_bytes},body:bytes});
   const state=offsetFrom(response,d.expected_bytes);
   if(state.state==='incomplete'&&(state.offset<offset||state.offset>end+1))throw fail('INVALID_OFFSET');
   if(state.state==='needs-verification'&&end+1!==d.expected_bytes)throw fail('INVALID_OFFSET');
   return state;
  }
 };
}
export {CHUNK};
