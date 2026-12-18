// Cross-layer integration: actual disposable PostgreSQL, production-candidate JS,
// synthetic Auth and Google REST responses. No hosted network or credentials.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
import {createUploadRuntime} from '../supabase/functions/_shared/v2-upload-runtime.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const container=process.env.V2_FIXTURE_CONTAINER;
assert.match(container||'',/^v2-03-e2e-pg-[0-9]+$/);
const actor='00000000-0000-4000-8000-000000000001',student='00000000-0000-4000-8000-000000000002',
 sid='00000000-0000-4000-8000-000000000111',studentSid='00000000-0000-4000-8000-000000000112',
 req='00000000-0000-4000-8000-000000000301',project='https://fixture.supabase.co',origin='https://portal.example',
 jwt='fixture.admin.signature',studentJwt='fixture.student.signature',rootId='syntheticRoot123',service='fixture-service';
const quote=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";
function sql(statement,role='postgres',user=actor,session=sid){
 const input="\\set VERBOSITY verbose\nbegin;\nset local role "+role+";\nselect set_config('request.jwt.claim.sub',"+quote(user)+",true);\nselect set_config('request.jwt.claims',"+quote(JSON.stringify({session_id:session}))+",true);\n"+statement+";\ncommit;\n";
 try{
  const out=execFileSync('docker',['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim().split('\n');
  return out.at(-1);
 }catch(e){const code=/ERROR:\s+([0-9A-Z]{5}):/.exec(String(e.stderr))?.[1];if(!code)throw e;throw Object.assign(new Error('Fixture SQL rejected'),{code});}
}
function callSql(name,args,role='authenticated',user=actor,session=sid){
 // Names are hardcoded below; all values are quoted and cast to exact types.
 const result=sql('select public.'+name+'('+args.join(',')+')::text',role,user,session);
 return JSON.parse(result);
}
const cast=(x,type)=>quote(x)+'::'+type;
const j=x=>cast(JSON.stringify(x),'jsonb');
sql("insert into auth.sessions values ("+quote(sid)+","+quote(actor)+",now()+interval '1 hour'),("+quote(studentSid)+","+quote(student)+",null)");
sql("select public.v2_create_academic_node('source','e2e','E2E','oop-java')",'authenticated');
const source=sql("select id from public.v2_academic_sources where source_key='e2e'");
sql("insert into v2_upload_private.roots values ("+quote(source)+","+quote(rootId)+")");
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
let seq=0,sessionSeq=0,interrupted=false,failOnce=true,generated=0,writeCount=0,probeCount=0;
const objects=new Map(),sessions=new Map(),writes=new Map();
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const empty=(status,headers={})=>new Response(null,{status,headers});
function asUser(headers){
 if(headers.Authorization==='Bearer '+jwt)return [actor,sid];
 if(headers.Authorization==='Bearer '+studentJwt)return [student,studentSid];
 throw Object.assign(Error(),{code:'42501'});
}
async function fetcher(url,opt){
 const u=new URL(url),h=opt.headers;
 if(u.origin===project){
  try{
   if(u.pathname==='/auth/v1/user'){const [user]=asUser(h);return reply({id:user});}
   const name=u.pathname.split('/').at(-1),a=JSON.parse(opt.body);
   if(name==='v2_upload_authorize'){
    const [user,session]=asUser(h);
    const raw=sql('select coalesce(public.v2_upload_authorize('+String(a.p_admit)+')::text,\'null\')','authenticated',user,session);
    return reply(raw==='null'?null:raw);
   }
   assert.equal(h.Authorization,'Bearer '+service);
   const prefix=[cast(a.p_actor,'uuid'),cast(a.p_request,'uuid'),cast(a.p_ordinal,'integer')];
   if(name==='v2_claim_upload_operation')return reply(callSql(name,[...prefix,cast(a.p_mode,'text'),cast(a.p_offset,'bigint'),cast(a.p_length,'integer')],'service_role'));
   if(name==='v2_finish_upload_operation')return reply(callSql(name,[...prefix,cast(a.p_token,'uuid'),j(a.p_result)],'service_role'));
   throw Error('Unexpected Supabase route');
  }catch(e){if(!e.code)throw e;return reply({code:e.code},e.code==='42501'?403:400);}
 }
 assert.equal(u.origin,'https://www.googleapis.com');assert.equal(h.Authorization,'Bearer fixture-drive-token');
 if(u.pathname==='/drive/v3/files/generateIds'){generated++;return reply({ids:['syntheticObject'+String(++seq).padStart(5,'0')]});}
 if(u.pathname==='/drive/v3/files'&&opt.method==='POST'){
  const meta=JSON.parse(opt.body);assert(!objects.has(meta.id));assert(meta.parents[0]===rootId||objects.has(meta.parents[0]));
  objects.set(meta.id,{...meta,trashed:false});return reply({});
 }
 if(u.pathname==='/upload/drive/v3/files'&&opt.method==='POST'){
  const meta=JSON.parse(opt.body);assert(!objects.has(meta.id));assert(objects.has(meta.parents[0]));assert(![...sessions.values()].some(s=>s.meta.id===meta.id));
  const id='session'+(++sessionSeq);sessions.set(id,{meta,total:Number(h['X-Upload-Content-Length']),bytes:Buffer.alloc(0)});
  return empty(200,{location:'https://www.googleapis.com/upload/drive/v3/files?upload_id='+id});
 }
 if(u.pathname==='/upload/drive/v3/files'&&opt.method==='PUT'){
  const s=sessions.get(u.searchParams.get('upload_id'));assert(s);
  const range=h['Content-Range'];
  if(range.startsWith('bytes */')){
   probeCount++;if(s.bytes.length===s.total)return empty(200);
   return empty(308,s.bytes.length?{range:'bytes=0-'+(s.bytes.length-1)}:{});
  }
  const match=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);assert(match);
  assert.equal(Number(match[1]),s.bytes.length);assert.equal(Number(match[3]),s.total);
  const payload=Buffer.from(opt.body);assert.equal(payload.length,Number(match[2])-Number(match[1])+1);
  const key=s.meta.id+':'+match[1];writes.set(key,(writes.get(key)||0)+1);writeCount++;
  s.bytes=Buffer.concat([s.bytes,payload]);
  if(s.bytes.length===s.total)objects.set(s.meta.id,{...s.meta,trashed:false,size:String(s.total),sha256Checksum:digest(s.bytes)});
  // Acknowledgement lost after the provider actually accepted the first chunk.
  if(failOnce){failOnce=false;interrupted=true;throw Error('simulated response loss');}
  return s.bytes.length===s.total?empty(200):empty(308,{range:'bytes=0-'+(s.bytes.length-1)});
 }
 if(u.pathname.startsWith('/drive/v3/files/')){const m=objects.get(u.pathname.split('/').at(-1));return m?reply(m):empty(404);}
 throw Error('Unexpected provider route');
}
const key=crypto.getRandomValues(new Uint8Array(32));
const runtime=createUploadRuntime({enabled:true,projectUrl:project,allowedOrigin:origin,publicKey:'fixture-public',serviceJwt:service,getDriveToken:async()=> 'fixture-drive-token',keyLookup:async()=>key,activeKey:async()=>({kid:'fixture',raw:key}),fetcher});
const w={crypto:webcrypto};const context=vm.createContext({window:w});
for(const path of ['js/admin/upload-batch.js','js/admin/upload-client.js'])vm.runInContext(readFileSync(path,'utf8'),context);
const a=new File([Buffer.alloc(1048576+7,42)],'a.pdf'),b=new File(['fixture content'],'b.txt');
Object.defineProperty(a,'webkitRelativePath',{value:'Course/Week/a.pdf'});
Object.defineProperty(b,'webkitRelativePath',{value:'Course/Week/b.txt'});
const prepared=await w.AdminUploadClient.prepare(w.AdminUploadBatch.plan([b,a],{mode:'folder'}));
const status=()=>callSql('v2_get_upload_reservation',[cast(req,'uuid')]);
async function advance(arg,token=jwt){
 const h={origin,authorization:'Bearer '+token,'x-upload-request':arg.requestId,'x-upload-ordinal':String(arg.ordinal),'x-upload-mode':arg.mode};
 if(arg.mode==='chunk'){h['x-upload-offset']=String(arg.offset);h['content-type']='application/octet-stream';}
 return runtime(new Request(project+'/functions/v1/v2-material-upload',{method:'POST',headers:h,body:arg.body}));
}
const call=async(method,arg)=>{
 if(method==='reserveUpload')return callSql('v2_reserve_upload',[cast(arg.requestId,'uuid'),cast(arg.source,'uuid'),cast(arg.parent,'uuid'),j(arg.manifest)]);
 if(method==='getUploadReservation')return status();
 if(method==='advanceUpload'){
  const res=await advance(arg),data=await res.json();if(!res.ok)throw Object.assign(Error(data.error),{code:data.error});
  assert(!('session_envelope' in data));assert(!('provider_id' in data));return data;
 }
 throw Error(method);
};
const blocked=await advance({requestId:req,ordinal:0,mode:'advance',body:null},studentJwt);assert.equal(blocked.status,401);assert.equal(generated,0);
await assert.rejects(w.AdminUploadClient.transfer({call,requestId:req,source,prepared}),e=>e.code==='RECONCILE_REQUIRED');
assert(interrupted);assert.equal(status().items.filter(n=>n.state==='verified').length,2);
assert.equal(status().items[2].state,'reconcile');assert.equal(writeCount,1);
const pause=callSql('v2_control_upload',[cast(req,'uuid'),cast(1,'integer'),cast('pause','text')]);assert.equal(pause.state,'paused');
const paused=await advance({requestId:req,ordinal:2,mode:'advance',body:null});assert.equal(paused.status,409);
callSql('v2_control_upload',[cast(req,'uuid'),cast(2,'integer'),cast('resume','text')]);
const result=await w.AdminUploadClient.transfer({call,requestId:req,source,prepared});
assert.equal(result.state,'verified');assert.equal(result.items.length,4);assert.equal(generated,4);
assert.equal(objects.size,4);assert.equal(sessions.size,2);assert.equal(probeCount,1);assert.equal(writeCount,3);
assert([...writes.values()].every(n=>n===1),'chunk duplicated');
assert.equal(sql("select count(*) from v2_upload_private.items where verified_at is not null and session_envelope is null"),'4');
assert.equal(sql("select count(*) from v2_upload_private.operations"),'0');
assert.equal(sql("select count(*) from v2_material_private.nodes"),'4');
assert.equal(sql("select count(*) from public.courses where slug='oop-java' and is_active"),'1');
assert.equal(sql("select count(*) from v2_upload_private.batches"),'1');
console.log('Cross-layer E2E passed: real PG17 + candidate client/runtime/broker; two folders, two files, lost acknowledgement, pause/resume, verified hashes, no duplicate chunks; synthetic Auth/Drive only.');
