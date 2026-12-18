import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const config = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const root = new URL(config.API_URL);
assert.equal(root.protocol, 'http:');
assert(['127.0.0.1', 'localhost'].includes(root.hostname), 'Refusing non-loopback API');
assert.equal(root.port, '54321');
assert.equal(root.pathname, '/');
assert(!root.username && !root.password && !root.search && !root.hash);
const anon = config.ANON_KEY;
const service = config.SERVICE_ROLE_KEY;
assert(typeof anon === 'string' && anon.split('.').length === 3, 'Missing local anon JWT');
assert(typeof service === 'string' && service.split('.').length === 3, 'Missing local service JWT');
assert.notEqual(anon, service);

async function call(path, {key=anon, token=key, method='GET', body}={}) {
  assert(path.startsWith('/auth/v1/') || path.startsWith('/rest/v1/'));
  const res = await fetch(new URL(path, root), {
    method, redirect:'error', signal:AbortSignal.timeout(10000),
    headers:{apikey:key, Authorization:'Bearer '+token, 'Content-Type':'application/json'},
    ...(body === undefined ? {} : {body:JSON.stringify(body)})
  });
  const raw=await res.text();
  let data=null;
  try { data=JSON.parse(raw); } catch {}
  return {status:res.status,data};
}
function expectOk(r,label) {
  assert(r.status >= 200 && r.status < 300, label+' HTTP '+r.status);
  return r.data;
}
async function identity() {
  const email=randomUUID()+'@fixture.invalid', password=randomUUID()+'aA1!';
  const created=expectOk(await call('/auth/v1/admin/users',{
    key:service,method:'POST',body:{email,password,email_confirm:true}
  }),'create fixture user');
  const session=expectOk(await call('/auth/v1/token?grant_type=password',{
    method:'POST',body:{email,password}
  }),'local password login');
  assert.equal(session.user.id,created.id);
  assert(typeof session.access_token==='string');
  const who=expectOk(await call('/auth/v1/user',{token:session.access_token}),'validate JWT');
  assert.equal(who.id,created.id);
  return {id:created.id, token:session.access_token,email,password};
}
const admin=await identity(), student=await identity();
assert.notEqual(admin.id,student.id);
const container=process.argv[3];
assert(/^supabase_db_electronics-v2-smoke-[0-9]+$/.test(container));
assert(/^[0-9a-f-]{36}$/.test(admin.id));
execFileSync('docker',['exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{
 input:"insert into public.admin_users(user_id) values ('"+admin.id+"');\n",stdio:['pipe','pipe','pipe']
});
async function rpc(name,body,user) {
  return call('/rest/v1/rpc/'+name,{method:'POST',body,...(user?{token:user.token}:{})});
}
function denied(r,label) { assert([401,403,404].includes(r.status),label+' unexpected HTTP '+r.status); }
const sourceArgs={p_kind:'source',p_key:'local-fixture',p_title:'Fixture source',p_parent_key:'oop-java'};
const source=expectOk(await rpc('v2_create_academic_node',sourceArgs,admin),'admin create source');
assert.equal(source.key,'oop-java:local-fixture');
assert(typeof source.id==='string');
const academicEdit={p_kind:'source',p_key:source.key,p_revision:1,p_action:'edit',p_title:'Renamed fixture source',p_sort_order:1};
const academicChanged=expectOk(await rpc('v2_change_academic_node',academicEdit,admin),'admin academic edit');
assert.equal(academicChanged.revision,2);
const academicStale=await rpc('v2_change_academic_node',{...academicEdit,p_title:'Rejected title'},admin);
assert.equal(academicStale.status,409,'academic stale revision HTTP conflict');
assert.equal(academicStale.data?.code,'PT409');
const academics=expectOk(await rpc('v2_list_academic_nodes',{p_kind:'source'},admin),'academic read after conflict');
assert(academics.some(n=>n.key===source.key&&n.revision===2&&n.title==='Renamed fixture source'),'academic conflict must not mutate state');
console.log('Real local academic RPC: HTTP 409 stale conflict and unchanged state passed.');
const listArgs={p_source:source.id};
const args={p_source:source.id,p_parent:null,p_kind:'folder',p_title:'Fixture folder'};
denied(await rpc('v2_create_material_node',args,student),'student create');
denied(await rpc('v2_create_material_node',args),'anon create');
denied(await rpc('v2_list_material_nodes',listArgs,student),'student list');
denied(await rpc('v2_list_material_nodes',listArgs),'anon list');
assert.deepEqual(expectOk(await rpc('v2_list_material_nodes',listArgs,admin),'initial empty list'),[]);
const folder=expectOk(await rpc('v2_create_material_node',args,admin),'admin create folder');
assert.equal(folder.source_id,source.id);
const file=expectOk(await rpc('v2_create_material_node',{...args,p_parent:folder.id,p_kind:'file',p_title:'Fixture.pdf'},admin),'admin create file metadata');
assert.equal(file.parent_id,folder.id);
assert.equal(file.revision,1);
assert.equal(file.archived,false);
const edit={p_id:file.id,p_revision:1,p_action:'edit',p_title:'Edited.pdf',p_sort_order:1};
denied(await rpc('v2_change_material_node',edit,student),'student edit');
const changed=expectOk(await rpc('v2_change_material_node',edit,admin),'admin edit');
assert.equal(changed.revision,2);
assert.equal(changed.title,'Edited.pdf');
const stale=await rpc('v2_change_material_node',edit,admin);
assert.equal(stale.status,409,'stale revision must return HTTP conflict');
assert.equal(stale.data?.code,'PT409','stale revision must be refused');
const unchanged=expectOk(await rpc('v2_list_material_nodes',listArgs,admin),'read after conflict');
assert(unchanged.some(n=>n.id===file.id&&n.revision===2&&n.title==='Edited.pdf'),'rejected edit must not mutate state');
const archived=expectOk(await rpc('v2_change_material_node',{p_id:file.id,p_revision:2,p_action:'archive'},admin),'admin archive');
assert.equal(archived.archived,true);
const restored=expectOk(await rpc('v2_change_material_node',{p_id:file.id,p_revision:3,p_action:'restore'},admin),'admin restore');
assert.equal(restored.archived,false);
const visible=expectOk(await rpc('v2_list_material_nodes',listArgs,admin),'admin list');
assert.equal(visible.length,2);
assert(visible.some(n=>n.id===file.id&&n.revision===4&&n.title==='Edited.pdf'));
denied(await call('/rest/v1/v2_academic_sources',{token:student.token}),'student direct draft access');
denied(await call('/rest/v1/admin_users',{token:student.token}),'student direct admin table access');
const forged=await call('/auth/v1/user',{token:student.token,method:'PUT',body:{data:{role:'admin',is_admin:true}}});
expectOk(forged,'student changes own user metadata');
const renewed=expectOk(await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email:student.email,password:student.password}}),'renew student JWT');
assert.equal(renewed.user.user_metadata.is_admin,true);
denied(await rpc('v2_list_material_nodes',listArgs,{token:renewed.access_token}),'student metadata cannot confer admin');
console.log('Real local application RPCs: admin create/list/edit/archive/restore, stale revision, student/anon denial passed.');
