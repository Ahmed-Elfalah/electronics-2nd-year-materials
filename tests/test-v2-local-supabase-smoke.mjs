import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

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
  return {id:created.id, token:session.access_token};
}
const a=await identity(), b=await identity();
assert.notEqual(a.id,b.id);
const table='/rest/v1/local_isolation_probe';
let seeded;
for(let i=0;i<15;i++) {
  seeded=await call(table,{key:service,method:'POST',body:[
    {user_id:a.id,marker:'A'},{user_id:b.id,marker:'B'}
  ]});
  if(seeded.status!==404) break;
  await new Promise(r=>setTimeout(r,1000));
}
expectOk(seeded,'seed isolated probe');
assert.deepEqual(expectOk(await call(table),'anon RLS'),[]);
for(const [user,marker] of [[a,'A'],[b,'B']]) {
  assert.deepEqual(expectOk(await call(table,{token:user.token}),'own row RLS'),
    [{user_id:user.id,marker}]);
}
const cross=await call(table+'?user_id=eq.'+b.id,{token:a.token});
assert.deepEqual(expectOk(cross,'cross-user RLS'),[]);
const denied=await call(table,{token:a.token,method:'POST',body:{user_id:a.id,marker:'forbidden'}});
assert([401,403].includes(denied.status),'authenticated insert must be denied');
const parts=a.token.split('.');
assert.equal(parts.length,3);
parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);
const invalid=await call(table,{token:parts.join('.')});
assert.equal(invalid.status,401,'tampered JWT must be denied');
console.log('Local Auth: two distinct users, login and verified JWT passed.');
console.log('Local RLS: anonymous, own rows, cross-user, forbidden write and tampered JWT passed.');
