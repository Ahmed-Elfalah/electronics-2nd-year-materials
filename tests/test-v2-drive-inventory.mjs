import assert from 'node:assert/strict';
import {createDriveInventoryReader,scanDriveTree,reviewInventory} from '../supabase/functions/_shared/v2-drive-inventory.mjs';
const root='syntheticRoot123',folder='syntheticFolder123',a='syntheticFile001',b='syntheticFile002',shortcut='syntheticShortcut1',missing='syntheticMissing1';
const entry=(id,name,parent,mimeType='application/pdf',extras={})=>({id,name,parents:parent?[parent]:[],mimeType,trashed:false,...extras});
const md5='a'.repeat(32),sha256='b'.repeat(64),hashes={size:'12',md5Checksum:md5,sha256Checksum:sha256};
const folderEntry=entry(folder,'محاضرات',root,'application/vnd.google-apps.folder');
const rootEntry=entry(root,'Root',null,'application/vnd.google-apps.folder');
const fileA=entry(a,'renamed.pdf',folder,'application/pdf',hashes);
const fileB=entry(b,'copy.pdf',root,'application/pdf',hashes);
let fault=null,calls=[];
const reader=createDriveInventoryReader({approvedRoot:root,getToken:async()=> 'fixture-only',fetcher:async(url,opt)=>{
 const u=new URL(url);calls.push([u,opt]);assert.equal(u.origin,'https://www.googleapis.com');assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status});
 if(u.pathname.endsWith('/'+root))return json(rootEntry);
 const parent=u.searchParams.get('q'),token=u.searchParams.get('pageToken');
 if(parent.includes("'"+root+"'")){
  if(!token)return json({files:[folderEntry],nextPageToken:'page2',incompleteSearch:false});
  if(fault==='repeat')return json({files:[],nextPageToken:'page2'});
  return json({files:[fileB,entry(shortcut,'Shortcut',root,'application/vnd.google-apps.shortcut')]});
 }
 assert(parent.includes("'"+folder+"'"));
 if(fault==='403')return json({},403);
 if(fault==='429')return json({},429);
 if(fault==='partial')return json({files:[fileA],incompleteSearch:true});
 if(fault==='cycle')return json({files:[entry(root,'Root',folder,'application/vnd.google-apps.folder')]});
 if(fault==='move')return json({files:[{...fileA,parents:[root]}]});
 return json({files:[fileA]});
}});
const baseline=[{id:root,name:'Root',resourceKeys:[]},{id:a,name:'old.pdf',parentId:root,size:12,sha256,resourceKeys:['stable-a','alias-a']},{id:missing,name:'missing.pdf',resourceKeys:['stable-missing']}];
let scan=await scanDriveTree(reader,root);assert.equal(scan.complete,true);assert.equal(scan.entries.length,5);assert.equal(scan.pages,3);assert.equal(scan.folders,2);
assert.equal(calls.filter(([u])=>u.searchParams.get('q')?.includes(shortcut)).length,0);
const review=reviewInventory(scan,baseline);
assert.equal(review.reviewOnly,true);assert(review.rows.some(x=>x.type==='move_candidate'&&x.resourceKeys[0]==='stable-a'));
assert(review.rows.some(x=>x.type==='rename_candidate'&&x.driveId===a));assert(review.rows.some(x=>x.type==='shared_identity_review'));
assert(review.rows.some(x=>x.type==='new_folder'));assert(review.rows.some(x=>x.type==='new_file'));assert(review.rows.some(x=>x.type==='unsupported_review'));
assert(review.rows.some(x=>x.type==='not_observed_review'&&x.driveId===missing));assert.equal(review.duplicateGroups.length,2);
for(const f of ['403','429','partial','repeat','cycle','move']){
 fault=f;scan=await scanDriveTree(reader,root);assert.equal(scan.complete,false,f);
 const result=reviewInventory(scan,baseline);assert.equal(result.absenceSuppressed,true);assert(!result.rows.some(x=>x.type==='not_observed_review'));
}
fault=null;assert.equal((await scanDriveTree(reader,root,{maxPages:1})).complete,false);
assert.equal((await scanDriveTree(reader,root,{maxEntries:2})).complete,false);
await assert.rejects(()=>scanDriveTree(reader,'unapprovedRoot123'),e=>e.code==='ROOT_DENIED');
assert.throws(()=>reviewInventory(scan,[...baseline,baseline[0]]),e=>e.code==='INVALID_BASELINE');
console.log('V2-04 read-only Drive inventory: pagination, recursive folders, IDs, duplicate candidates, move/rename, incomplete scans and limits passed');
