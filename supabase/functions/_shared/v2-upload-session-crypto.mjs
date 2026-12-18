// Server-only WebCrypto envelope. Key material is supplied by a future secret store.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const fail=()=>Object.assign(new Error('Invalid upload session envelope'),{code:'INVALID_SESSION_ENVELOPE'});
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
function unhex(s){if(typeof s!=='string'||!s.length||s.length%2||!/^[0-9a-f]+$/.test(s))throw fail();return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));}
function aad(c,kid){
 if(!c||!(/^[0-9a-f-]{36}$/).test(c.requestId||'')||!Number.isInteger(c.ordinal)||c.ordinal<0||c.ordinal>499||
 !(/^[A-Za-z0-9_-]{10,150}$/).test(c.providerId||'')||!(/^[A-Za-z0-9_-]{1,40}$/).test(kid||''))throw fail();
 return enc.encode(JSON.stringify(['portal-upload-v1',c.requestId,c.ordinal,c.providerId,kid]));
}
function checkUri(uri){
 if(typeof uri!=='string'||uri.length>8000)throw fail();
 let u;try{u=new URL(uri);}catch{throw fail();}
 if(u.origin!=='https://www.googleapis.com'||u.pathname!=='/upload/drive/v3/files'||u.username||u.password||u.hash||
 !u.searchParams.get('upload_id')||u.searchParams.getAll('upload_id').length!==1)throw fail();
 return u.href;
}
async function importKey(raw){
 if(!(raw instanceof Uint8Array)||raw.length!==32)throw fail();
 return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
}
export async function sealSession(uri,context,kid,rawKey){
 const plain=enc.encode(checkUri(uri)),additionalData=aad(context,kid),iv=crypto.getRandomValues(new Uint8Array(12));
 const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData,tagLength:128},await importKey(rawKey),plain);
 return {v:1,kid,iv:hex(iv),ct:hex(new Uint8Array(ct))};
}
export async function openSession(envelope,context,keyLookup){
 try{
  if(!envelope||envelope.v!==1||Object.keys(envelope).sort().join(',')!=='ct,iv,kid,v'||!(/^[0-9a-f]{24}$/).test(envelope.iv||'')||
  typeof envelope.ct!=='string'||envelope.ct.length<32||envelope.ct.length>16384)throw fail();
  const additionalData=aad(context,envelope.kid),raw=await keyLookup(envelope.kid);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(envelope.iv),additionalData,tagLength:128},await importKey(raw),unhex(envelope.ct));
  return checkUri(dec.decode(plain));
 }catch{throw fail();}
}
