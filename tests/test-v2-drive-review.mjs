import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import registry from '../data/resourceRegistry.js';
import {snapshotProposals} from '../supabase/functions/_shared/v2-drive-proposals.mjs';

const folder = registry.getResourceById('SUB_03_OOP_JAVA_MAT_SHEETS');
const root = registry.getResourceById('ROOT_DRIVE_TERM1').driveId;
const nested = 'unregistered123', a = 'syntheticFile001', b = 'syntheticFile002';
const file = {kind:'file',size:27,md5:'d'.repeat(32),sha256:'a'.repeat(64)};
const scan = {complete:true,rootId:root,entries:[
  {id:root,kind:'folder',parentId:null,name:'Root'},
  {id:folder.driveId,kind:'folder',parentId:root,name:'Provider'},
  {id:nested,kind:'folder',parentId:folder.driveId,name:'Nested'},
  {id:a,name:'New.pdf',parentId:nested,...file},
  {id:b,name:'Copy.pdf',parentId:root,...file}
]};
const previous = [{id:folder.driveId,resourceKeys:[folder.id],name:null},
  {id:a,resourceKeys:['key','alias'],name:'Old.pdf',parentId:root},
  {id:'missingFile0123',resourceKeys:['stable'],name:'Missing.pdf',parentId:root}];
const proposals = snapshotProposals(scan,previous);
assert.deepEqual(proposals,snapshotProposals(scan,previous));
assert.equal(new Set(proposals.map(x=>x.type+x.driveId)).size,proposals.length);
const move = proposals.find(x=>x.type==='move_candidate');
assert.equal(move.folderId,folder.driveId);
assert.equal(move.parentId,nested);
assert.equal(move.from,root);
assert.equal(move.priorName,'Old.pdf');
assert.deepEqual(move.resourceKeys,['key','alias']);
const dup = proposals.filter(x=>x.type==='duplicate_review');
assert.equal(dup.length,2);
assert.deepEqual(dup[0].peers.map(p=>[p.id,p.algorithm,p.count]),[[b,'sha256',2],[b,'md5',2]]);
assert.equal(dup[1].peers[0].folderId,folder.driveId);
assert.equal(proposals.find(x=>x.type==='not_observed_review').priorParentId,root);
assert(!snapshotProposals({...scan,complete:false},previous).some(x=>x.type==='not_observed_review'));
const broken = structuredClone(scan);
broken.entries[2].parentId=nested;
assert.throws(()=>snapshotProposals(broken,previous),/INVALID_PARENT_CHAIN/);

const calls=[];
const window = {location:{search:''},SupabaseBridge:{getClient:()=>({rpc(name,args){
  calls.push([name,JSON.parse(JSON.stringify(args))]);
  return name==='v2_review_drive_proposal' ? {error:{code:'40001'}} : {data:[]};
}})}};
const ctx = vm.createContext({window,document:{dispatchEvent(){}},CustomEvent:class {}});
for (const module of ['contract','supabase-adapter','drive-review']) {
  vm.runInContext(readFileSync('js/admin/'+module+'.js','utf8'),ctx);
}
const {catalogPaths,validatePage}=window.AdminDriveReview;
const paths=catalogPaths(registry,folder.driveId);
assert.equal(paths.length,1);
assert.match(paths[0].join('/'),/الفرقة الثانية.*الترم الأول.*OOP_JAVA.*Sheets/);
assert.equal(catalogPaths(registry,nested).length,0);
const scope={snapshot_id:'00000000-0000-4000-8000-000000000401',generation:2,complete:true};
const items = proposals.map((details,i)=>({details,id:String(9007199254740993n+BigInt(i)),
  kind:details.type,drive_id:details.driveId,decision:'pending',revision:1}));
const page={...scope,items,current:true};
validatePage(page,scope,'0');
assert.throws(()=>validatePage(page,scope,items[0].id));
assert.throws(()=>validatePage({...page,items:[...items].reverse()},scope,'0'));
assert.throws(()=>validatePage({...page,complete:false},{...scope,complete:false},'0'));
for (const patch of [{current:null},{generation:3},{snapshot_id:'other'},{items:[{...items[0],drive_id:b}]}]) {
  assert.throws(()=>validatePage({...page,...patch},scope,'0'));
}
const D=window.AdminData, sid=scope.snapshot_id, id=items[0].id;
await D.call('listDriveReviewScopes');
await D.call('listDriveReview',sid,id,21);
await assert.rejects(D.call('reviewDriveProposal',sid,id,1,'reviewed'),e=>e.code==='40001');
assert.deepEqual(calls,[
  ['v2_list_drive_review_scopes',{}],
  ['v2_list_drive_review',{p_snapshot:sid,p_after:id,p_limit:21}],
  ['v2_review_drive_proposal',{p_snapshot:sid,p_proposal:id,p_revision:1,p_decision:'reviewed'}]
]);
console.log('Review evidence, exact academic paths, duplicate groups, boundaries, bigint pages and AdminData RPCs passed');
