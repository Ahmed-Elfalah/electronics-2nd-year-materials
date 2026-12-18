'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const w={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/admin/upload-transport.js'),'utf8'),{window:w,AbortSignal});
const id='00000000-0000-4000-8000-000000000001',calls=[];
const config={supabase:{url:'https://fixture.supabase.co',anonKey:'public-fixture'},v2Upload:{enabled:false}};
const c={rpc:async(name,args)=>{calls.push([name,args]);return{data:name==='v2_upload_authorize'?id:[]};},auth:{getSession:async()=>({data:{session:{access_token:'fixture-user-token'}}})}};
const transport=w.AdminUploadTransport.create({config,getClient:()=>c,fetcher:async(url,options)=>{calls.push([url,options]);return{ok:true,json:async()=>({state:'allocated'})};}});
(async()=>{
 assert.equal(transport.uploadAvailable(),false);await assert.rejects(transport.getUploadReservation(id),e=>e.code==='UPLOAD_DISABLED');assert.equal(calls.length,0);
 config.v2Upload.enabled=true;
 await transport.listUploadReservations(id);assert.equal(calls[0][0],'v2_upload_authorize');assert.equal(calls[1][0],'v2_list_upload_reservations');
 await transport.advanceUpload({requestId:id,ordinal:0,mode:'advance',offset:null,body:null});
 assert.equal(calls[2][0],'https://fixture.supabase.co/functions/v1/v2-material-upload');assert.equal(calls[2][1].headers.Authorization,'Bearer fixture-user-token');assert.equal(calls[2][1].headers.apikey,'public-fixture');
 await assert.rejects(transport.advanceUpload({requestId:id,ordinal:0,mode:'chunk',offset:0,body:{size:1048577}}),e=>e.code==='INVALID_REQUEST');
 config.supabase.url='https://evil.example';assert.equal(transport.uploadAvailable(),false);
 console.log('Upload transport gate, user bearer, fixed endpoint, authorization and body limit passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
