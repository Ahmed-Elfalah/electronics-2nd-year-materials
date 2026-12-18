import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readCatalog,seedRows} from '../scripts/catalog.js';
import {syncBaseline,prepareDriveScan,saveDriveScan} from '../supabase/functions/_shared/v2-drive-sync.mjs';

const registry=JSON.parse(readFileSync('data/resource-registry.json','utf8'));
const rootId=registry.rootDrive.driveId, term='year-2-t1', scope='fixture';
const rows=seedRows(readCatalog()).tiers.flat().filter(x=>x.resource_type!=='youtube');
const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const resources=rows.map((r,i)=>({uuid:uuid(i),key:r.resource_key,url:r.url,kind:r.resource_type,
  parent:r.parentKey,course:r.courseSlug}));
const ctx={scope,term,rootId,resources,previous:[],fingerprint:'d'.repeat(64)};
assert.equal(rows.length,81);
assert.equal(syncBaseline(registry,ctx).length,51);
const f='syntheticFile123', parent='SUB_03_OOP_JAVA_MAT_SHEETS';
const file={uuid:uuid(501),key:'old_key',course:'oop-java',kind:'drive',parent,
  url:'https://drive.google.com/file/u/0/d/'+f+'/view?resourcekey=not-saved'};
const alias={...file,key:'second_key',uuid:uuid(502),url:'https://drive.google.com/open?id='+f};
const full={...ctx,resources:[...resources,file,alias]};
const baseline=syncBaseline(registry,full);
assert.deepEqual(syncBaseline(registry,{...full,resources:full.resources.slice().reverse()}),baseline);
assert.equal(baseline.length,52);
const matched=baseline.find(x=>x.id===f);
assert.deepEqual(matched.resourceKeys,['old_key','second_key']);
assert.deepEqual(matched.bindings.map(x=>x.uuid),[file.uuid,alias.uuid]);
assert.equal(matched.parentId,null);
assert(!JSON.stringify(baseline).includes('not-saved'));
assert.throws(()=>syncBaseline(registry,{...ctx,resources:resources.filter(x=>x.key!==parent)}),/REGISTRY_MISMATCH/);
assert.throws(()=>syncBaseline(registry,{...ctx,term:'other'}),/TERM_MISMATCH/);
for(const patch of [{course:'other'}, {key:parent}, {uuid:resources[0].uuid}, {parent:'not_in_scope'},
  {url:alias.url+'&id=otherFile123'}, {url:file.url.replace('drive.google.com','example.org')},
  {url:file.url.replace('/view','/other')}, {url:'https://drive.google.com/open?id=1'}]) {
  assert.throws(()=>syncBaseline(registry,{...ctx,resources:[...resources,{...file,...patch}]}));
}
let reads=0;
const reader={approvedRoot:rootId,getRoot:async()=>{reads++;throw Object.assign(Error(),{code:'HTTP_403'});}};
const opts={scope,registry,reader,baselineRef:'a'.repeat(40),id:uuid(900),rpc:async()=>({data:full})};
await assert.rejects(prepareDriveScan({...opts,scope:'unknown'}),/SCOPE_MISMATCH/);
await assert.rejects(prepareDriveScan({...opts,baselineRef:'main'}),/INVALID_SCAN_REQUEST/);
assert.equal(reads,0);
const prepared=await prepareDriveScan(opts);
assert.equal(prepared.p_inventory.complete,false);
assert.deepEqual(prepared.p_inventory.errors,['HTTP_403']);
assert.deepEqual(prepared.p_proposals,[]);
await assert.rejects(saveDriveScan(async()=>({data:{id:uuid(901),complete:false,generation:1}}),prepared),/UNCONFIRMED_SCAN/);
const refused={code:'40001'};
await assert.rejects(saveDriveScan(async()=>({error:refused}),prepared),e=>e===refused);
console.log('Scoped baseline, 51 exact mappings, 30 inherited links, aliases, URL rejection, partial and receipt checks passed');
