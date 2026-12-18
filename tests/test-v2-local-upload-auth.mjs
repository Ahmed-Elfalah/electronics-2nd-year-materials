import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const config=JSON.parse(readFileSync(process.argv[2],'utf8'));
const root=new URL(config.API_URL);
assert.equal(root.protocol,'http:');
assert(['127.0.0.1','localhost'].includes(root.hostname));
assert.equal(root.port,'54321');
const anon=config.ANON_KEY, service=config.SERVICE_ROLE_KEY;
assert(typeof anon==='string' && anon.split('.').length===3);
assert(typeof service==='string' && service.split('.').length===3 && service!==anon);
const container=process.argv[3];
assert(/^supabase_db_electronics-v2-smoke-[0-9]+$/.test(container));

async function call(path,{key=anon,token=key,method='GET',body}={}) {
  assert(path.startsWith('/auth/v1/')||path.startsWith('/rest/v1/'));
  const res=await fetch(new URL(path,root),{
    method,redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    ...(body===undefined?{}:{body:JSON.stringify(body)})
  });
  const raw=await res.text();let data=null;
  try{data=JSON.parse(raw);}catch{}
  return {status:res.status,data};
}
function ok(r,label){assert(r.status>=200&&r.status<300,label+' HTTP '+r.status+' '+JSON.stringify(r.data));return r.data;}
function denied(r,label){
  assert([400,401,403,404,500].includes(r.status),label+' unexpectedly returned HTTP '+r.status);
  if([400,500].includes(r.status)) assert(['42501','55000'].includes(r.data?.code),label+' unexpected database error '+JSON.stringify(r.data));
}
async function identity(){
  const email=randomUUID()+'@fixture.invalid',password=randomUUID()+'aA1!';
  const created=ok(await call('/auth/v1/admin/users',{key:service,method:'POST',body:{email,password,email_confirm:true}}),'create upload fixture user');
  const session=ok(await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'login upload fixture user');
  assert.equal(session.user.id,created.id);
  assert(typeof session.access_token==='string');
  const claims=JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url').toString('utf8'));
  assert.equal(claims.sub,created.id);
  assert.match(claims.session_id,/^[0-9a-f-]{36}$/i,'real Auth JWT must carry session_id');
  ok(await call('/auth/v1/user',{token:session.access_token}),'validate local Auth session');
  return {id:created.id,token:session.access_token,email,password,sessionId:claims.session_id};
}
const admin=await identity(),student=await identity();
execFileSync('docker',['exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{
  input:"insert into public.admin_users(user_id) values ('"+admin.id+"');\n",
  stdio:['pipe','pipe','pipe']
});
async function rpc(name,body,user,{key=anon,token}={}){
  return call('/rest/v1/rpc/'+name,{key,token:token??user?.token??key,method:'POST',body});
}
const source=ok(await rpc('v2_create_academic_node',{
  p_kind:'source',p_key:'local-upload-auth',p_title:'Local upload auth fixture',p_parent_key:'oop-java'
},admin),'create upload source');
assert.equal(source.key,'oop-java:local-upload-auth');
execFileSync('docker',['exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{
  input:"insert into v2_upload_private.roots(source_id,drive_root) values ('"+source.id+"','syntheticLocalRoot123');\n",
  stdio:['pipe','pipe','pipe']
});

const authorized=ok(await rpc('v2_upload_authorize',{p_admit:true},admin),'real JWT upload authorization');
assert.equal(authorized,admin.id,'current local Auth session should authorize the current admin');
assert.equal(ok(await rpc('v2_upload_authorize',{p_admit:false},admin),'session recheck'),admin.id);
assert.equal(ok(await rpc('v2_upload_authorize',{p_admit:true},student),'student authorization'),null);
assert.equal(ok(await call('/rest/v1/rpc/v2_upload_authorize',{method:'POST',body:{p_admit:true}}),'anonymous authorization'),null);

const request=randomUUID();
const manifest=[{kind:'file',title:'local-session.pdf',parent_index:null,bytes:123,sha256:'a'.repeat(64)}];
const reservation=ok(await rpc('v2_reserve_upload',{
  p_request:request,p_source:source.id,p_parent:null,p_manifest:manifest
},admin),'native local upload reservation');
assert.equal(reservation.request_id,request);
assert.equal(reservation.state,'active');
assert.equal(reservation.items.length,1);
assert.equal(reservation.items[0].state,'reserved');
assert.deepEqual(ok(await rpc('v2_reserve_upload',{
  p_request:request,p_source:source.id,p_parent:null,p_manifest:manifest
},admin),'idempotent reservation replay'),reservation);

denied(await rpc('v2_get_upload_reservation',{p_request:request},student),'cross-user reservation read');
denied(await rpc('v2_control_upload',{p_request:request,p_revision:1,p_action:'pause'},student),'student control');
const paused=ok(await rpc('v2_control_upload',{p_request:request,p_revision:1,p_action:'pause'},admin),'owner pause');
assert.equal(paused.state,'paused');assert.equal(paused.control_revision,2);
const stale=await rpc('v2_control_upload',{p_request:request,p_revision:1,p_action:'resume'},admin);
assert.equal(stale.status,409);assert.equal(stale.data?.code,'PT409');
const serviceCall=(name,body)=>rpc(name,body,null,{key:service,token:service});
denied(await serviceCall('v2_claim_upload_operation',{
  p_actor:admin.id,p_request:request,p_ordinal:0,p_mode:'advance'
}),'paused batch claim');
const resumed=ok(await rpc('v2_control_upload',{p_request:request,p_revision:2,p_action:'resume'},admin),'owner resume');
assert.equal(resumed.state,'active');assert.equal(resumed.control_revision,3);

const claim=ok(await serviceCall('v2_claim_upload_operation',{
  p_actor:admin.id,p_request:request,p_ordinal:0,p_mode:'advance'
}),'service-only operation claim');
assert.equal(claim.operation,'allocate');
assert(typeof claim.token==='string');
const allocated=ok(await serviceCall('v2_finish_upload_operation',{
  p_actor:admin.id,p_request:request,p_ordinal:0,p_token:claim.token,
  p_result:{event:'allocated',provider_id:'syntheticLocalFile123'}
}),'service-only allocation receipt');
assert.equal(allocated.state,'allocated');
const start=ok(await serviceCall('v2_claim_upload_operation',{
  p_actor:admin.id,p_request:request,p_ordinal:0,p_mode:'advance'
}),'session start claim');
assert.equal(start.operation,'start');
const envelope={v:1,kid:'local-fixture',iv:'a'.repeat(24),ct:'b'.repeat(64)};
const started=ok(await serviceCall('v2_finish_upload_operation',{
  p_actor:admin.id,p_request:request,p_ordinal:0,p_token:start.token,
  p_result:{event:'session',envelope}
}),'durable session checkpoint');
assert.equal(started.state,'session');assert.equal(started.acknowledged_bytes,0);
const status=ok(await rpc('v2_get_upload_reservation',{p_request:request},admin),'owner reservation status');
assert.equal(status.items[0].state,'session');
assert(!JSON.stringify(status).includes('session_envelope'),'owner status must not expose encrypted session envelope');
denied(await serviceCall('v2_allocate_upload_provider_id',{
  p_request:request,p_ordinal:0,p_provider_id:'bypassProviderId'
}),'direct lower-level service RPC after broker fencing');

const logout=await call('/auth/v1/logout',{token:admin.token,method:'POST'});
assert([200,204].includes(logout.status),'logout should revoke the real local session');
assert.equal(ok(await rpc('v2_upload_authorize',{p_admit:false},admin),'revoked session recheck'),null);
console.log('Native local Supabase upload/session RPCs passed: real Auth JWT/session binding, admin/student/anon isolation, reservation replay, owner controls, stale revision, service claim fencing, encrypted checkpoint and revoked-session denial. No Drive/provider request was made.');
