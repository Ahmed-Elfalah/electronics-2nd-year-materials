'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {webcrypto}=require('node:crypto');const w={crypto:webcrypto};
const ctx=vm.createContext({window:w});
for(const p of ['js/admin/upload-batch.js','js/admin/upload-client.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),ctx);
const B=w.AdminUploadBatch,C=w.AdminUploadClient;
const requestId='00000000-0000-4000-8000-000000000103',source='00000000-0000-4000-8000-000000000104',id='00000000-0000-4000-8000-000000000105';
const file=(name,content,relative)=>({name,size:content.length,webkitRelativePath:relative,arrayBuffer:async()=>Uint8Array.from(Buffer.from(content)).buffer,slice:(start,end)=>Buffer.from(content).subarray(start,end)});
(async()=>{
 const a=file('a.pdf','abc','Root/a.pdf'),b=file('b.pdf','def','Root/b.pdf');
 const p=await C.prepare(B.plan([b,a],{mode:'folder'})),q=await C.prepare(B.plan([a,b],{mode:'folder'}));
 assert.equal(JSON.stringify(p.manifest),JSON.stringify(q.manifest));
 assert.equal(p.manifest[1].sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 assert.equal(p.manifest[1].parent_index,0);
 const prepared=await C.prepare(B.plan([a]));let state='reserved',offset=0,mode='ok',calls=[];
 const status=()=>({request_id:requestId,source_id:source,parent_id:null,state:state==='verified'?'verified':'active',control_revision:1,items:[{ordinal:0,node_id:id,state,expected_bytes:3,acknowledged_bytes:offset}]});
 const call=async(method,arg)=>{
  calls.push([method,arg]);
  if(method==='reserveUpload'){assert.equal(arg.requestId,requestId);assert.equal(JSON.stringify(arg.manifest),JSON.stringify(prepared.manifest));return status();}
  if(method==='getUploadReservation')return status();
  if(state==='reserved')state='allocated';
  else if(state==='allocated')state='session';
  else if(state==='reconcile'){assert.equal(arg.mode,'advance');state='session';}
  else if(state==='session'&&arg.mode==='chunk'){
   assert.equal(arg.offset,0);assert.equal(arg.body.length,3);
   if(mode==='interrupt'){state='reconcile';throw Error('network');}
   state='needs_verification';offset=3;
  }else if(state==='needs_verification')state='verified';
  return {node_id:id,state,acknowledged_bytes:offset,expected_bytes:3};
 };
 mode='interrupt';await assert.rejects(C.transfer({call,requestId,source,prepared}),/network/);
 assert.equal(calls.filter(x=>x[0]==='advanceUpload'&&x[1].mode==='chunk').length,1);
 mode='ok';calls=[];assert.equal((await C.transfer({call,requestId,source,prepared})).state,'verified');
 assert.equal(calls[1][1].mode,'advance');assert.equal(calls[2][1].mode,'chunk');
 await assert.rejects(C.transfer({call:async()=>({...status(),source_id:requestId}),requestId,source,prepared}),e=>e.code==='STATUS_MISMATCH');
 state='session';offset=0;calls=[];await C.transfer({call,requestId,source,prepared,shouldStop:()=>true});assert.equal(calls.length,1);
 console.log('Upload client: deterministic SHA-256 manifest, reselect, no blind retry, probe, verified status and stop passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
