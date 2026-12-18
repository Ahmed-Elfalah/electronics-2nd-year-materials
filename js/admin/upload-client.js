/* V2-03 closure candidate. Injected AdminData transport only; no endpoint enabled. */
(function(root){
 'use strict';
 const CHUNK=1048576, UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const fail=code=>Object.assign(new Error(code),{code});
 const states=new Set(['reserved','allocated','session','reconcile','needs_verification','verified']);
 function hex(buffer){return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');}
 async function prepare(batch,{cryptoImpl=root.crypto,onProgress=()=>{}}={}){
  if(!batch||!Array.isArray(batch.nodes)||!batch.nodes.length||batch.nodes.length>500||!cryptoImpl?.subtle)throw fail('INVALID_MANIFEST');
  // Stable ordering makes reselecting the same directory independent of FileList order.
  const nodes=batch.nodes.slice().sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const indices=new Map(),manifest=[],contents=new Map();let count=0,bytes=0;
  for(const n of nodes){
   if(typeof n.path!=='string'||!n.path||indices.has(n.path)||!['folder','file'].includes(n.kind)||
    typeof n.title!=='string'||n.path.split('/').at(-1)!==n.title||
    (n.parent!==null&&(!indices.has(n.parent)||manifest[indices.get(n.parent)].kind!=='folder')))throw fail('INVALID_MANIFEST');
   let sha=null,size=0;
   if(n.kind==='file'){
    if(!n.file||!Number.isSafeInteger(n.file.size)||n.file.size<=0||n.file.size>52428800||n.file.size!==n.bytes)throw fail('INVALID_MANIFEST');
    size=n.file.size;bytes+=size;count++;
    if(count>100||bytes>262144000)throw fail('INVALID_MANIFEST');
    const buffer=await n.file.arrayBuffer();
    if(buffer.byteLength!==size)throw fail('FILE_CHANGED');
    sha=hex(await cryptoImpl.subtle.digest('SHA-256',buffer));contents.set(manifest.length,n.file);
   }
   const item={kind:n.kind,title:n.title,parent_index:n.parent===null?null:indices.get(n.parent),bytes:size,sha256:sha};
   indices.set(n.path,manifest.length);manifest.push(item);onProgress(count,batch.fileCount);
  }
  if(!count||count!==batch.fileCount||bytes!==batch.bytes)throw fail('INVALID_MANIFEST');
  return {manifest,contents};
 }
 function validateStatus(status,requestId,source,manifest){
  if(!status||status.request_id!==requestId||status.source_id!==source||status.parent_id!==null||
   !['active','paused','cancel_requested','verified'].includes(status.state)||!Number.isInteger(status.control_revision)||
   status.control_revision<1||!Array.isArray(status.items)||status.items.length!==manifest.length)throw fail('STATUS_MISMATCH');
  const ids=new Set();
  for(let i=0;i<manifest.length;i++){
   const n=status.items[i];
   if(!n||n.ordinal!==i||!UUID.test(n.node_id||'')||ids.has(n.node_id)||!states.has(n.state)||
    n.expected_bytes!==manifest[i].bytes||!Number.isSafeInteger(n.acknowledged_bytes)||
    n.acknowledged_bytes<0||n.acknowledged_bytes>n.expected_bytes||
    (n.state==='verified'&&n.acknowledged_bytes!==n.expected_bytes))throw fail('STATUS_MISMATCH');
   ids.add(n.node_id);
  }
  if((status.state==='verified')!==status.items.every(n=>n.state==='verified'))throw fail('STATUS_MISMATCH');
  return status;
 }
 // Every invocation is an explicit user-authorized run. Same UUID+exact manifest
 // reservation is replayed on reselect; server must refuse changes. No retry on
 // unknown outcome, no auto-resume after a stopped run.
 async function transfer({call,requestId,source,prepared,onProgress=()=>{},shouldStop=()=>false}){
  if(typeof call!=='function'||!UUID.test(requestId||'')||!UUID.test(source||'')||!prepared?.manifest||!prepared?.contents)throw fail('INVALID_REQUEST');
  const manifest=prepared.manifest;
  let status=validateStatus(await call('reserveUpload',{requestId,source,parent:null,manifest}),requestId,source,manifest);
  const update=()=>onProgress({state:status.state,verified:status.items.filter(n=>n.state==='verified').length,total:manifest.length,
   acknowledged:status.items.reduce((s,n)=>s+n.acknowledged_bytes,0),bytes:manifest.reduce((s,n)=>s+n.bytes,0)});
  update();
  if(status.state!=='active'||shouldStop())return status;
  for(let i=0;i<manifest.length;i++){
   let n=status.items[i], probeRequired=n.state==='session'||n.state==='reconcile';
   if(manifest[i].parent_index!==null&&status.items[manifest[i].parent_index].state!=='verified')throw fail('PARENT_NOT_VERIFIED');
   // Bounded progression. Reconciliation or no progress stops rather than loops.
   for(let step=0;n.state!=='verified';step++){
    if(shouldStop()||status.state!=='active')return status;
    if(step>Math.ceil(manifest[i].bytes/CHUNK)+8)throw fail('NO_PROGRESS');
    const previous=n;
    let mode='advance',offset=null,body=null;
    if(n.state==='session'&&!probeRequired){
     const f=prepared.contents.get(i);
     if(!f||f.size!==n.expected_bytes||n.acknowledged_bytes>=n.expected_bytes)throw fail('FILE_CHANGED');
     mode='chunk';offset=n.acknowledged_bytes;body=f.slice(offset,Math.min(offset+CHUNK,f.size));
    }
    const next=await call('advanceUpload',{requestId,ordinal:i,mode,offset,body});
    if(!next||next.node_id!==n.node_id||!states.has(next.state)||next.expected_bytes!==n.expected_bytes||
     !Number.isSafeInteger(next.acknowledged_bytes)||next.acknowledged_bytes<n.acknowledged_bytes||next.acknowledged_bytes>n.expected_bytes||
     (next.state==='verified'&&next.acknowledged_bytes!==n.expected_bytes))throw fail('STATUS_MISMATCH');
    n={...n,state:next.state,acknowledged_bytes:next.acknowledged_bytes};status.items[i]=n;
    if(status.items.every(x=>x.state==='verified'))status.state='verified';
    update();
    // An interrupted call never triggers an automatic resend. Reopening the
    // batch explicitly probes the provider before any resumed chunk.
    if(n.state==='reconcile')throw fail('RECONCILE_REQUIRED');
    const wasProbe=probeRequired&&mode==='advance';
    probeRequired=false;
    if(!wasProbe&&n.state===previous.state&&n.acknowledged_bytes===previous.acknowledged_bytes)throw fail('NO_PROGRESS');
   }
  }
  return validateStatus(await call('getUploadReservation',requestId),requestId,source,manifest);
 }
 root.AdminUploadClient={prepare,transfer,validateStatus};
})(window);
