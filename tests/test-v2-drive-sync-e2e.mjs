// Only the local Docker container created by supabase/tests/v2-04-sync/run.sh.
// Actual service/admin RPCs and PG17, synthetic Drive REST and session claims.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {tickDriveSchedule} from '../supabase/functions/_shared/v2-drive-scheduler.mjs';
import {processManualScan} from '../supabase/functions/_shared/v2-manual-drive-sync.mjs';
import browserRegistry from '../data/resourceRegistry.js';
import {readCatalog,seedRows} from '../scripts/catalog.js';
import {createDriveInventoryReader} from '../supabase/functions/_shared/v2-drive-inventory.mjs';
import {runDriveSync,prepareDriveScan,saveDriveScan} from '../supabase/functions/_shared/v2-drive-sync.mjs';

const container=process.env.V2_FIXTURE_CONTAINER;
assert.match(container || '',/^v2-04-snapshot-pg-[0-9]+$/);
const quote=x=>x==null?'NULL':"'"+String(x).replaceAll("'","''")+"'";
const json=x=>quote(JSON.stringify(x))+'::jsonb';
function sql(statement,role='postgres',user=1) {
  const uuid='00000000-0000-4000-8000-00000000000'+user;
  const session='00000000-0000-4000-8000-00000000011'+user;
  const input="\\set VERBOSITY verbose\nbegin;\nset local role "+role+";\n"+
    "select set_config('request.jwt.claim.sub',"+quote(uuid)+",true);\n"+
    "select set_config('request.jwt.claims',"+quote(JSON.stringify({session_id:session}))+",true);\n"+
    statement+";\ncommit;\n";
  try {
    return execFileSync('docker',['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1',
      '-U','postgres','-d','postgres'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim().split('\n').at(-1);
  } catch(e) {
    const code=/ERROR:\s+([0-9A-Z]{5}):/.exec(String(e.stderr))?.[1];
    if (!code) throw e;
    throw Object.assign(Error(String(e.stderr).split('\n')[0]),{code});
  }
}
const codes=code=>e=>e.code===code;
const registry=JSON.parse(readFileSync('data/resource-registry.json','utf8'));
const root=registry.rootDrive.driveId, scope='fixture', term='year-2-t1';
const catalog=seedRows(readCatalog()), rows=catalog.tiers.flat();
const beforeSQL='select md5(jsonb_agg(to_jsonb(r) order by r.id)::text) from public.resources r';
const folder='SUB_03_OOP_JAVA_MAT_SHEETS', lectures='SUB_03_OOP_JAVA_MAT_LECTURE';
const folderId=registry.flatIndex[folder].driveId, lectureId=registry.flatIndex[lectures].driveId;
const a='fixtureFileA001',b='fixtureFileB002',missing='fixtureMissing03';
const nested='fixtureFolder01',fresh='fixtureNewFile01';
const statements=[
  'insert into v2_sync_private.scopes(scope_key,root_id) values (\'fixture\','+quote(root)+')',
  "insert into v2_sync_private.scope_terms values ('fixture','year-2-t1')",
  "insert into public.portal_terms values ('year-2-t2','year-2',2,'Other','planned')",
  "insert into public.courses(slug,title,term_key) values ('other-term','Other','year-2-t2')"
];
for (const c of catalog.courses) {
  statements.push('insert into public.courses(slug,title,term_key) values ('+
    [c.slug,c.title,term].map(quote).join(',')+') on conflict(slug) do nothing');
}
function resource(key,course,parent,url,type='drive',published=false,active=true) {
  statements.push('insert into public.resources(resource_key,course_id,parent_resource_id,title,url,resource_type,published_at,is_active) values ('+
    [quote(key),'(select id from public.courses where slug='+quote(course)+')',
      '(select id from public.resources where resource_key='+quote(parent)+')',
      "'Display title only'",quote(url),quote(type),published?'now()':'null',String(active)].join(',')+')');
}
for (const r of rows) resource(r.resource_key,r.courseSlug,r.parentKey,r.url,r.resource_type);
const url=id=>'https://drive.google.com/file/d/'+id+'/view';
resource('never_published','oop-java',folder,url(a));
resource('published','oop-java',folder,url(b),'drive',true);
resource('duplicate_key','oop-java',lectures,'https://drive.google.com/open?id='+b);
resource('hidden_file','oop-java',folder,url(missing),'drive',false,false);
resource('out_of_scope','other-term',null,url(fresh));
sql(statements.join(';\n'));
const before=sql(beforeSQL);
assert.equal(sql('select count(*) from public.resources'),'88');

function rpcFor(role,user=1) {
  return async (name,p={})=>{
    let args;
    switch(name) {
      case 'v2_tick_drive_schedule': args=[quote(p.p_scope)]; break;
      case 'v2_apply_drive_batch': args=[quote(p.p_snapshot),json(p.p_items)]; break;
      case 'v2_restore_drive_operation': args=[p.p_scope,p.p_operation].map(quote); break;
      case 'v2_drive_history': args=[p.p_scope,p.p_before].map(quote); break;
      case 'v2_apply_drive_change': args=[p.p_snapshot,p.p_proposal,p.p_revision,p.p_restore].map(quote); break;
      case 'v2_request_drive_scan': args=[p.p_scope,p.p_generation].map(quote); break;
      case 'v2_claim_drive_scan': args=[quote(p.p_scope)]; break;
      case 'v2_finish_drive_scan': args=[quote(p.p_scope),quote(p.p_id),quote(p.p_token),
        p.p_payload===null?'NULL':json(p.p_payload)]; break;
      case 'v2_approve_drive_proposal': args=[p.p_snapshot,p.p_proposal,p.p_revision].map(quote); break;
      case 'v2_drive_sync_context': args=[quote(p.p_scope)]; break;
      case 'v2_commit_drive_scan': args=[quote(p.p_id),quote(p.p_scope),quote(p.p_captured_at),quote(p.p_baseline_ref),
        json(p.p_inventory),json(p.p_baseline),json(p.p_proposals),quote(p.p_fingerprint)]; break;
      case 'v2_list_drive_review_scopes': args=[]; break;
      case 'v2_list_drive_review': args=[p.p_snapshot,p.p_after,p.p_limit].map(quote); break;
      case 'v2_review_drive_proposal': args=[p.p_snapshot,p.p_proposal,p.p_revision,p.p_decision].map(quote); break;
      default: throw Error('Unexpected RPC');
    }
    const data=JSON.parse(sql("select coalesce(public."+name+"("+args.join(',')+")::text,'null')",role,user));
    return {data};
  };
}
const rpc=rpcFor('service_role'), admin=rpcFor('authenticated'), student=rpcFor('authenticated',2);
const window={location:{search:''},SupabaseBridge:{getClient:()=>({rpc:admin})}};
const context=vm.createContext({window,document:{dispatchEvent(){}},CustomEvent:class {}});
for (const name of ['contract','supabase-adapter','drive-review']) {
  vm.runInContext(readFileSync('js/admin/'+name+'.js','utf8'),context);
}
const D=window.AdminData;
await assert.rejects(admin('v2_drive_sync_context',{p_scope:scope}),codes('42501'));
await assert.rejects(rpcFor('anon')('v2_drive_sync_context',{p_scope:scope}),codes('42501'));
await assert.rejects(rpc('v2_drive_sync_context',{p_scope:'unknown'}),codes('55000'));
await assert.rejects(student('v2_list_drive_review_scopes'),codes('42501'));
assert.throws(()=>sql('select * from v2_sync_private.scope_terms','service_role'),codes('42501'));
assert.equal(sql("select has_function_privilege('service_role','public.v2_record_drive_snapshot(uuid,text,timestamptz,text,jsonb,jsonb,jsonb)','EXECUTE')"),'f');

const folderMime='application/vnd.google-apps.folder';
function item(id,parent,name,mimeType=folderMime,extra={}) {
  return {id,name,mimeType,parents:parent?[parent]:[],trashed:false,...extra};
}
const folders=Object.values(registry.flatIndex).filter(r=>r.driveId).map(r=>
  item(r.driveId,registry.flatIndex[r.parentKey]?.driveId,'Observed '+r.id));
assert.equal(folders.length,51);
let mode='first', calls=0;
const reader=createDriveInventoryReader({approvedRoot:root,getToken:async()=>'fixture-only',
  fetcher:async (target,opt)=>{
    const u=new URL(target);
    assert.equal(u.origin,'https://www.googleapis.com');
    assert.equal(opt.method,'GET');
    calls++;
    if (u.pathname.endsWith('/'+root)) return Response.json(folders.find(x=>x.id===root));
    const parent=u.searchParams.get('q').split("'")[1];
    if (mode==='throttle' && parent===folderId) return Response.json({}, {status:429});
    if (mode==='partial' && parent===folderId) return Response.json({}, {status:403});
    const changed=mode==='changed', digest={size:'20',sha256Checksum:'a'.repeat(64)};
    const entries=[...folders,item(nested,folderId,'New folder'),
      item(a,changed?lectureId:folderId,changed?'Renamed.pdf':'First.pdf','application/pdf',
        changed?{size:'25',sha256Checksum:'c'.repeat(64)}:digest),
      item(b,folderId,'Duplicate.pdf','application/pdf',digest),
      item(fresh,nested,'First.pdf','application/pdf',{size:'30'})];
    if(mode==='batch') entries.push(item('batchFolder01',folderId,'Batch folder'),
      item('batchChild001','batchFolder01','Child.pdf','application/pdf'),
      item('batchFolder02',folderId,'Second batch'),item('batchChild002','batchFolder02','Other.pdf','application/pdf'),
      item('batchConflict1','batchFolder01','Child.pdf','application/pdf'));
    if(mode==='structure') Object.assign(entries.find(x=>x.id===a),{name:'Final.pdf',size:'25',sha256Checksum:'c'.repeat(64)});
    if(mode==='partial') entries.push(item('partialVisible01',root,'Visible.pdf','application/pdf'));
    const files=entries.filter(x=>x.parents[0]===parent);
    if (parent!==root) return Response.json({files});
    return Response.json(u.searchParams.has('pageToken')?{files:files.slice(2)}:
      {files:files.slice(0,2),nextPageToken:'second'});
  }});
const base={registry,scope,rpc,reader,baselineRef:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()};
const options=i=>({...base,id:'00000000-0000-4000-8000-00000000050'+i,
  capturedAt:new Date(Date.UTC(2026,0,1,0,i)).toISOString()});
const snapshotCount=()=>Number(sql('select count(*) from v2_sync_private.snapshots'));
let first;
await assert.rejects(runDriveSync({...options(1),retain:async p=>{first=p;},rpc:async(name,p)=>{
  const result=await rpc(name,p);
  if(name==='v2_commit_drive_scan') throw Error('LOST_ACK');
  return result;
}}),/LOST_ACK/);
assert.equal(snapshotCount(),1);
assert.equal(first.p_inventory.complete,true);
assert.equal(first.p_inventory.pages,53);
assert.equal(first.p_baseline.length,54);
assert.equal(first.p_baseline.find(x=>x.id===b).bindings.length,2);
assert.equal(first.p_proposals.filter(p=>p.type==='duplicate_review').length,2);
assert.deepEqual(first.p_proposals.filter(p=>p.type==='new_file').map(p=>p.driveId),[fresh]);
assert(first.p_proposals.some(p=>p.type==='new_folder' && p.driveId===nested));
assert(first.p_proposals.some(p=>p.type==='shared_identity_review' && p.driveId===b));
assert(first.p_proposals.some(p=>p.type==='not_observed_review' && p.driveId===missing));
assert(!first.p_proposals.some(p=>['rename_candidate','move_candidate'].includes(p.type)));
const reads=calls;
assert.equal((await saveDriveScan(rpc,first)).generation,1);
assert.equal(calls,reads);
await assert.rejects(saveDriveScan(admin,first),codes('42501'));
await assert.rejects(saveDriveScan(rpc,{...first,p_proposals:[]}),codes('22023'));
assert.equal(snapshotCount(),1);

async function readLatest() {
  const [head]=await D.call('listDriveReviewScopes');
  const page=await D.call('listDriveReview',head.snapshot_id,'0',21);
  window.AdminDriveReview.validatePage(page,head,'0');
  assert.equal(page.current,true);
  return page;
}
const queue=await readLatest();
assert.deepEqual(queue.items.map(r=>r.details),first.p_proposals);
const row=queue.items.find(r=>r.drive_id===fresh);
assert.equal(row.details.folderId,folderId);
assert.equal(browserRegistry.getResourceById(folder).driveId,folderId);
assert.match(window.AdminDriveReview.catalogPaths(browserRegistry,row.details.folderId)[0].join('/'),/OOP_JAVA.*Sheets/);
const decide=(revision,decision)=>D.call('reviewDriveProposal',queue.snapshot_id,row.id,revision,decision);
assert.equal((await decide(1,'reviewed')).revision,2);
assert.equal((await decide(2,'reviewed')).revision,2);
assert.equal((await readLatest()).items.find(r=>r.id===row.id).decision,'reviewed');
await assert.rejects(decide(1,'deferred'),codes('40001'));
await assert.rejects(student('v2_review_drive_proposal',{p_snapshot:queue.snapshot_id,p_proposal:row.id,
  p_revision:2,p_decision:'deferred'}),codes('42501'));
assert.equal(sql('select count(*) from v2_sync_private.audit'),'1');
assert.equal((await saveDriveScan(rpc,first)).generation,1);
assert.equal((await readLatest()).items.find(r=>r.id===row.id).decision,'reviewed');

// New scan with unchanged inputs creates history, without duplicate proposals within a generation.
const repeated=await runDriveSync(options(2));
assert.equal(repeated.generation,2);
const again=await readLatest();
assert.deepEqual(again.items.map(x=>[x.kind,x.drive_id]),queue.items.map(x=>[x.kind,x.drive_id]));
await assert.rejects(decide(2,'deferred'),codes('40001'));
assert.equal((await D.call('listDriveReview',queue.snapshot_id,'0',21)).current,false);

mode='partial';
const partial=await runDriveSync(options(3));
assert.equal(partial.complete,false);
const incomplete=await readLatest();
assert.equal(incomplete.complete,false);
assert(!incomplete.items.some(r=>r.kind==='not_observed_review'));
assert.equal(sql("select inventory->'errors'->>0 from v2_sync_private.snapshots where generation=3"),'HTTP_403');
mode='changed';
const changed=await runDriveSync(options(4));
assert.equal(changed.generation,4);
const current=await readLatest();
for (const kind of ['move_candidate','rename_candidate','content_change_candidate']) {
  const details=current.items.find(r=>r.kind===kind && r.drive_id===a).details;
  assert.equal(details.priorName,'First.pdf');
  assert.equal(details.name,'Renamed.pdf');
  assert.equal(details.priorParentId,folderId);
  assert.equal(details.parentId,lectureId);
  assert.deepEqual(details.resourceKeys,['never_published']);
}
assert(!current.items.some(x=>x.kind==='duplicate_review'));
assert.equal(sql(beforeSQL),before);
assert.equal(sql('select count(*) from v2_material_private.nodes'),'0');

// Emulate another process changing the mapping after preparation, then restore the fixture.
const pending=await prepareDriveScan(options(5));
sql("update public.resources set resource_key='altered' where resource_key='never_published'");
await assert.rejects(saveDriveScan(rpc,pending),codes('40001'));
sql("update public.resources set resource_key='never_published' where resource_key='altered'");
assert.equal(snapshotCount(),4);
const competing=await prepareDriveScan(options(6));
assert.equal((await saveDriveScan(rpc,pending)).generation,5);
await assert.rejects(saveDriveScan(rpc,competing),codes('40001'));
assert.equal((await saveDriveScan(rpc,first)).generation,1);
assert.equal((await readLatest()).generation,5);
assert.equal(snapshotCount(),5);
assert.equal(sql('select count(*) from v2_sync_private.audit'),'1');
assert.equal(sql(beforeSQL),before);
console.log('PG17 sync passed: 51 registry IDs + 3 file IDs, five generations, partial rejection of absence, '+
  'lost-ack replay, admin readback, move/rename/content, duplicates, scope isolation, drift and competing scans. Resources unchanged.');

// Continue in the same disposable database. The browser adapter can request
// and approve but never claim or supply inventory.
const request=gen=>D.call('requestDriveScan',scope,gen);
const status=async()=> (await D.call('listDriveReviewScopes'))[0].manual;
const worker=i=>processManualScan(options(i));
const approve=(r,revision=r.revision)=>D.call('approveDriveProposal',r.snapshot,r.id,revision);
const pick=async()=>{
  const p=await readLatest();
  return {...p.items[0],snapshot:p.snapshot_id};
};
await assert.rejects(student('v2_request_drive_scan',{p_scope:scope,p_generation:5}),codes('42501'));
await assert.rejects(admin('v2_claim_drive_scan',{p_scope:scope}),codes('42501'));
await assert.rejects(request(4),codes('40001'));
const ticket=await request(5);
assert.equal((await request(5)).id,ticket.id);
assert.equal(await status(),'queued');
const oldClaim=(await rpc('v2_claim_drive_scan',{p_scope:scope})).data;
assert.equal(await status(),'running');
assert.equal((await worker(7)).state,'idle');
await assert.rejects(processManualScan({...options(7),rpc:async()=>({data:{session_id:'invalid'}})}),/INVALID_CLAIM/);
sql("update v2_sync_private.requests set deadline=now()-interval '1 minute' where state='running'");
assert.equal(await status(),'expired');
assert.notEqual((await request(5)).id,ticket.id);
await assert.rejects(rpc('v2_finish_drive_scan',{p_scope:scope,p_id:oldClaim.id,p_token:oldClaim.token,p_payload:null}),codes('40001'));
assert.equal((await processManualScan({...options(7),baselineRef:'bad'})).state,'failed');
assert.equal(await status(),'failed');
assert.equal(snapshotCount(),5);
await request(5);
mode='partial';
assert.equal((await worker(8)).state,'partial');
assert.equal(await status(),'partial');
const visible=await pick();
assert(visible.id);
await D.call('reviewDriveProposal',visible.snapshot,visible.id,1,'reviewed');
await assert.rejects(approve(visible,2),codes('40001'));
await request(6);
mode='changed';
const interrupted=async(name,args)=>{
  const result=await rpc(name,args);
  if(name==='v2_finish_drive_scan') throw Error('UNCERTAIN');
  return result;
};
await assert.rejects(processManualScan({...options(9),rpc:interrupted}),/UNCERTAIN/);
assert.equal(await status(),'complete');
assert.equal(snapshotCount(),7);
const proposal=await pick();
await assert.rejects(approve(proposal),codes('40001'));
await D.call('reviewDriveProposal',proposal.snapshot,proposal.id,1,'reviewed');
await assert.rejects(approve(proposal,1),codes('40001'));
await assert.rejects(student('v2_approve_drive_proposal',{p_snapshot:proposal.snapshot,p_proposal:proposal.id,p_revision:2}),codes('42501'));
sql("update public.resources set resource_key='altered' where resource_key='never_published'");
await assert.rejects(approve(proposal,2),codes('40001'));
sql("update public.resources set resource_key='never_published' where resource_key='altered'");
assert.equal((await approve(proposal,2)).decision,'approved');
assert.equal((await pick()).decision,'approved');
await assert.rejects(approve(proposal,2),codes('40001'));
assert.equal(sql("select count(*) from v2_sync_private.audit where prior_decision='reviewed' and next_decision='approved'"),'1');
await D.call('reviewDriveProposal',proposal.snapshot,proposal.id,3,'pending');
assert.equal((await pick()).decision,'pending');
await request(7);
assert.equal((await worker(10)).state,'complete');
await assert.rejects(approve(proposal,4),codes('40001'));
assert.equal(snapshotCount(),8);
assert.equal(sql(beforeSQL),before);
assert.equal(sql('select count(*) from v2_material_private.nodes'),'0');
console.log('Manual requests, claim fencing, failed/partial retries, lost ACK, review-only approval and reopening passed. Eight generations. Resources unchanged.');
sql("select public.v2_create_academic_node('source','e2e','E2E','oop-java')",'authenticated');
const source=sql("select id from public.v2_academic_sources where source_key='e2e'");
const bind=(drive,node=null)=>sql("insert into v2_sync_private.bindings values ('fixture',"+quote(drive)+","+quote(source)+","+quote(node)+","+(node?1:'null')+")");
const create=(kind,title)=>sql("select public.v2_create_material_node("+quote(source)+",null,"+quote(kind)+","+quote(title)+",0)->>'id'",'authenticated');
const change=(r,rev,restore=false)=>D.call('applyDriveChange',r.snapshot,r.id,rev,restore);
async function authorize(id,kind){
 const page=await readLatest();
 const r={...page.items.find(x=>x.drive_id===id && x.kind===kind),snapshot:page.snapshot_id};
 assert(r.id);
 await assert.rejects(change(r,1),codes('40001'));
 await D.call('reviewDriveProposal',r.snapshot,r.id,1,'reviewed');
 await approve(r,2);
 return r;
}
const child=await authorize(fresh,'new_file'), parentRow=await authorize(nested,'new_folder');
await assert.rejects(change(child,3),codes('55000'));
bind(folderId);
await assert.rejects(student('v2_apply_drive_change',{p_snapshot:child.snapshot,p_proposal:parentRow.id,p_revision:3,p_restore:false}),codes('42501'));
assert.equal((await change(parentRow,3)).decision,'applied');
await assert.rejects(change(parentRow,3),codes('40001'));
await change(child,3);
assert.equal(sql("select count(*) from v2_material_private.nodes c join v2_material_private.nodes p on p.id=c.parent_id where p.title='New folder' and c.title='First.pdf'"),'1');
await assert.rejects(change(parentRow,4,true),codes('55000'));
await assert.rejects(D.call('reviewDriveProposal',child.snapshot,child.id,4,'pending'),codes('55000'));
await change(child,4,true);
await change(parentRow,4,true);
assert.equal(sql('select count(*) from v2_material_private.nodes where not archived'),'0');
assert.equal(sql('select count(*) from v2_sync_private.effects where restored is not null'),'2');
const lectureNode=create('folder','Lectures');
bind(lectureId,lectureNode);
const file=sql("select public.v2_create_material_node("+quote(source)+","+quote(lectureNode)+",'file','Renamed.pdf',0)->>'id'",'authenticated');
bind(a,file);
mode='structure';
await request(8);
await worker(11);
const rename=await authorize(a,'rename_candidate'),move=await authorize(a,'move_candidate');
await change(rename,3);
await change(rename,4,true);
const state=()=>JSON.parse(sql('select to_jsonb(m)::text from v2_material_private.nodes m where id='+quote(file)));
assert.equal(state().title,'Renamed.pdf');
await change(move,3);
assert.equal(state().parent_id,null);
await change(move,4,true);
assert.equal(state().parent_id,lectureNode);
assert.equal(state().id,file);
const repeat=await authorize(nested,'new_folder');
await change(repeat,3);
const active=JSON.parse(sql("select to_jsonb(m)::text from v2_material_private.nodes m where title='New folder'"));
sql("select public.v2_change_material_node("+quote(active.id)+","+active.revision+",'edit','Local edit',0)",'authenticated');
await assert.rejects(change(repeat,4,true),codes('40001'));
assert.equal(sql(beforeSQL),before);
console.log('Draft apply/restore passed: nested creation, guarded undo, move and rename round trips, stable UUIDs, stale-edit refusal and legacy preservation.');
mode='batch';
await request(9);
await worker(12);
const history=before=>D.call('driveHistory',scope,before);
const restore=id=>D.call('restoreDriveOperation',scope,id);
const apply=rows=>D.call('applyDriveBatch',rows[0].snapshot,rows.map(r=>({id:r.id,revision:3})));
const snapshotState=()=>sql("select jsonb_build_array((select jsonb_agg(to_jsonb(m) order by id) from v2_material_private.nodes m),(select count(*) from v2_sync_private.effects),(select count(*) from v2_sync_private.audit),(select count(*) from v2_material_private.audit))::text");
const dir=await authorize('batchFolder01','new_folder'), leaf=await authorize('batchChild001','new_file');
const conflict=await authorize('batchConflict1','new_file');
const originalState=snapshotState();
await assert.rejects(apply([dir,dir]),codes('40001'));
await assert.rejects(apply([leaf,dir,conflict]),codes('23505'));
assert.equal(snapshotState(),originalState);
const firstBatch=await apply([leaf,dir]);
assert.equal(firstBatch.count,2);
const list=await history(null);
assert.equal(list[0].operation,firstBatch.operation);
assert.deepEqual(list[0].items.map(i=>i.driveId),['batchFolder01','batchChild001']);
assert.equal((await history(firstBatch.operation))[0].operation,list[1].operation);
await assert.rejects(student('v2_drive_history',{p_scope:scope,p_before:null}),codes('42501'));
await assert.rejects(student('v2_restore_drive_operation',{p_scope:scope,p_operation:firstBatch.operation}),codes('42501'));
await assert.rejects(change(leaf,4,true),codes('55000'));
await assert.rejects(apply([leaf,dir]),codes('40001'));
const second=await apply([await authorize('batchChild002','new_file'),await authorize('batchFolder02','new_folder')]);
await request(10);
await worker(13);
assert.equal((await restore(firstBatch.operation)).count,2);
assert((await history(null)).find(x=>x.operation===firstBatch.operation).restored_at);
await assert.rejects(restore(firstBatch.operation),codes('40001'));
const modified=sql("select id from v2_material_private.nodes where title='Second batch'");
sql("select public.v2_change_material_node("+quote(modified)+",1,'edit','Human edit',0)",'authenticated');
const protectedState=snapshotState();
await assert.rejects(restore(second.operation),codes('40001'));
assert.equal(snapshotState(),protectedState);
assert.equal(sql(beforeSQL),before);
console.log('Atomic batches passed: sibling collision rollback, dependency order, scoped history, cross-generation restore, no partial undo after stale parent.');
const tick=i=>tickDriveSchedule(options(i));
const monitor=async()=> (await D.call('listDriveReviewScopes'))[0].schedule;
const due=()=>sql("update v2_sync_private.schedules set due=now()-interval '1 second'");
await assert.rejects(admin('v2_tick_drive_schedule',{p_scope:scope}),codes('42501'));
assert.throws(()=>sql('select * from v2_sync_private.schedules','authenticated'),codes('42501'));
sql("insert into v2_sync_private.schedules(scope_key) values('fixture')");
assert.equal((await tick(14)).state,'idle');
sql('update v2_sync_private.schedules set enabled=true');
mode='throttle';
for (const [i,delay,retries] of [[14,1,1],[15,5,2],[16,15,0]]) {
  due();
  assert.equal((await tick(i)).state,'partial');
  const s=await monitor();
  assert.equal(s.reason,'HTTP_429');
  assert.equal(s.retries,retries);
  assert.equal(Date.parse(s.due)-Date.parse(s.lastEnd),delay*60000);
  assert.equal((await tick(i)).state,'idle');
}
mode='partial';
due();
await tick(17);
assert.equal((await monitor()).blocked,true);
assert.equal((await monitor()).due,null);
due();
assert.equal((await tick(18)).state,'idle');
mode='batch';
await request(snapshotCount());
assert.equal((await tick(18)).state,'complete');
assert.equal((await monitor()).blocked,false);
assert((await monitor()).lastSuccess);
due();
const dispatch=()=>rpc('v2_tick_drive_schedule',{p_scope:scope});
await dispatch(); await dispatch();
assert.equal((await monitor()).active,'scheduled');
assert.equal(sql("select count(*) from v2_sync_private.requests where state='queued'"),'1');
assert.equal((await tick(19)).state,'complete');
assert.equal((await tick(20)).state,'idle');
sql("update v2_sync_private.schedules set heartbeat=now()-interval '4 minutes'");
assert.equal((await monitor()).late,true);
assert.equal(sql(beforeSQL),before);
console.log('Schedule passed: disabled default, service only, 429 backoff 1/5/15, 403 hold, manual recovery, coalescing, heartbeat and legacy preservation.');
