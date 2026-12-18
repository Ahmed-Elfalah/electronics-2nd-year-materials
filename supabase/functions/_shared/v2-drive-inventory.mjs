// V2-04 read-only candidate. No scheduled job, persistence or provider writes.
// Exhausting pagination is NOT a point-in-time consistency guarantee.
const ID=/^[A-Za-z0-9_-]{10,150}$/;
const FOLDER='application/vnd.google-apps.folder';
const BASE='https://www.googleapis.com/drive/v3/files';
const FIELDS='id,name,mimeType,parents,trashed,size,md5Checksum,sha256Checksum,modifiedTime,version';
const fail=code=>Object.assign(new Error(code),{code});
const compare=(a,b)=>a<b?-1:a>b?1:0;
function validId(s){return typeof s==='string'&&ID.test(s);}
function normalize(raw,parent=null){
 if(!raw||!validId(raw.id)||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>4096||
 typeof raw.mimeType!=='string'||!raw.mimeType||raw.trashed!==false)throw fail('INVALID_ENTRY');
 if(parent!==null&&(!Array.isArray(raw.parents)||raw.parents.length!==1||raw.parents[0]!==parent))throw fail('PARENT_CHANGED');
 const kind=raw.mimeType===FOLDER?'folder':raw.mimeType==='application/vnd.google-apps.shortcut'?'shortcut':raw.mimeType.startsWith('application/vnd.google-apps.')?'native':'file';
 let size=null;
 if(raw.size!==undefined&&raw.size!==null){
  if(typeof raw.size!=='string'||!/^[0-9]+$/.test(raw.size)||!Number.isSafeInteger(Number(raw.size)))throw fail('INVALID_SIZE');
  size=Number(raw.size);
 }
 for(const [field,re] of [['md5Checksum',/^[a-f0-9]{32}$/],['sha256Checksum',/^[a-f0-9]{64}$/]])
  if(raw[field]!=null&&(typeof raw[field]!=='string'||!re.test(raw[field])))throw fail('INVALID_HASH');
 return {id:raw.id,parentId:parent,name:raw.name,kind,mimeType:raw.mimeType,size,md5:raw.md5Checksum??null,sha256:raw.sha256Checksum??null,version:typeof raw.version==='string'?raw.version:null,modifiedTime:typeof raw.modifiedTime==='string'?raw.modifiedTime:null};
}
export function createDriveInventoryReader({getToken,approvedRoot,fetcher=fetch}){
 if(!validId(approvedRoot)||typeof getToken!=='function')throw fail('NOT_CONFIGURED');
 async function request(path,params,signal){
  const token=await getToken();
  if(typeof token!=='string'||!token||/[\r\n]/.test(token))throw fail('NOT_CONFIGURED');
  const url=new URL(BASE+path);url.search=new URLSearchParams(params);
  let res;
  try{res=await fetcher(url.href,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+token},signal});}
  catch{throw fail('NETWORK');}
  if(!res.ok)throw fail('HTTP_'+res.status);
  return res.json();
 }
 return {
  approvedRoot,
  getRoot:(id,signal)=>{if(id!==approvedRoot)throw fail('ROOT_DENIED');return request('/'+id,{fields:FIELDS,supportsAllDrives:'true'},signal);},
  listPage:(parent,pageToken,signal)=>{
   if(!validId(parent))throw fail('INVALID_ID');
   return request('',{q:"'"+parent+"' in parents and trashed = false",fields:'nextPageToken,incompleteSearch,files('+FIELDS+')',pageSize:'1000',supportsAllDrives:'true',includeItemsFromAllDrives:'true',...(pageToken?{pageToken}:{})},signal);
  }
 };
}
export async function scanDriveTree(reader,rootId,{signal=AbortSignal.timeout(45000),maxDepth=20,maxEntries=10000,maxPages=500}={}){
 if(rootId!==reader.approvedRoot||!validId(rootId))throw fail('ROOT_DENIED');
 if(!Number.isInteger(maxDepth)||maxDepth<1||maxDepth>50||!Number.isInteger(maxEntries)||maxEntries<1||maxEntries>50000||!Number.isInteger(maxPages)||maxPages<1||maxPages>2000)throw fail('INVALID_LIMIT');
 const entries=new Map(),errors=[];let pages=0,folders=0;
 try{
  const root=normalize(await reader.getRoot(rootId,signal));
  if(root.id!==rootId||root.kind!=='folder')throw fail('ROOT_INVALID');
  entries.set(root.id,root);
  const queue=[{id:root.id,depth:0}];
  for(let i=0;i<queue.length;i++){
   const current=queue[i];let token=null;const seenTokens=new Set();
   do{
    if(signal.aborted)throw fail('DEADLINE');
    if(++pages>maxPages)throw fail('PAGE_LIMIT');
    const page=await reader.listPage(current.id,token,signal);
    if(!page||page.incompleteSearch!==false&&page.incompleteSearch!==undefined||!Array.isArray(page.files))throw fail('INCOMPLETE_PAGE');
    for(const raw of page.files){
     const entry=normalize(raw,current.id);
     // Repetition during pagination can indicate concurrent moves or a cycle.
     if(entries.has(entry.id))throw fail('DUPLICATE_OR_CYCLE');
     if(entries.size>=maxEntries)throw fail('ENTRY_LIMIT');
     entries.set(entry.id,entry);
     if(entry.kind==='folder'){
      if(current.depth+1>maxDepth)throw fail('DEPTH_LIMIT');
      queue.push({id:entry.id,depth:current.depth+1});
     }
    }
    if(page.nextPageToken!=null&&(typeof page.nextPageToken!=='string'||page.nextPageToken.length>8192))throw fail('INVALID_PAGE_TOKEN');
    token=page.nextPageToken||null;
    if(token&&seenTokens.has(token))throw fail('REPEATED_PAGE_TOKEN');
    if(token)seenTokens.add(token);
   }while(token);
   folders++;
  }
 }catch(e){errors.push(typeof e?.code==='string'&&/^[A-Z0-9_]{1,60}$/.test(e.code)?e.code:'SCAN_FAILED');}
 return {rootId,complete:errors.length===0,consistency:'observational',pages:Math.min(pages,maxPages),folders,errors,entries:[...entries.values()].sort((a,b)=>compare(a.id,b.id))};
}
// Compare only scoped, normalized snapshots supplied by trusted caller. Never
// infer deletion; exact IDs preserve associations, and hashes suggest review.
export function reviewInventory(snapshot,baseline){
 if(!snapshot||!validId(snapshot.rootId)||!Array.isArray(snapshot.entries)||!Array.isArray(baseline)||baseline.length>50000)throw fail('INVALID_SNAPSHOT');
 const old=new Map(),seen=new Map(),rows=[],fingerprints=new Map();
 const push=(type,id,details={})=>rows.push({type,driveId:id,...details});
 for(const b of baseline){
  if(!b||!validId(b.id)||old.has(b.id)||(b.name!==null&&typeof b.name!=='string')||!Array.isArray(b.resourceKeys)||b.resourceKeys.some(x=>typeof x!=='string'||!x))throw fail('INVALID_BASELINE');
  old.set(b.id,b);
 }
 for(const n of snapshot.entries){
  if(!n||!validId(n.id)||seen.has(n.id))throw fail('INVALID_SNAPSHOT');
  seen.set(n.id,n);
  if(n.id===snapshot.rootId)continue;
  const b=old.get(n.id),keys=b?.resourceKeys??[];
  if(!b)push(n.kind==='folder'?'new_folder':n.kind==='file'?'new_file':'unsupported_review',n.id,{kind:n.kind,parentId:n.parentId});
  else{
   if(b.parentId!=null&&b.parentId!==n.parentId)push('move_candidate',n.id,{from:b.parentId,to:n.parentId,resourceKeys:keys.slice()});
   if(b.name!==null&&b.name!==n.name)push('rename_candidate',n.id,{resourceKeys:keys.slice()});
   if(b.kind&&b.kind!==n.kind||b.size!=null&&n.size!=null&&b.size!==n.size||
    b.sha256&&n.sha256&&b.sha256!==n.sha256||b.md5&&n.md5&&b.md5!==n.md5)push('content_change_candidate',n.id,{resourceKeys:keys.slice()});
   if(keys.length>1)push('shared_identity_review',n.id,{resourceKeys:keys.slice()});
  }
  if(n.kind==='file'&&n.size!==null&&n.size>0){
   for(const [algorithm,hash] of [['sha256',n.sha256],['md5',n.md5]]){
    if(!hash)continue;
    const k=algorithm+':'+n.size+':'+hash;
    if(!fingerprints.has(k))fingerprints.set(k,{algorithm,ids:[]});
    fingerprints.get(k).ids.push(n.id);
   }
  }
 }
 if(snapshot.complete===true&&seen.has(snapshot.rootId)){
  for(const [id,b] of old)if(id!==snapshot.rootId&&!seen.has(id))push('not_observed_review',id,{resourceKeys:b.resourceKeys.slice()});
 }
 const duplicateGroups=[...fingerprints.values()].filter(g=>g.ids.length>1).map(g=>({algorithm:g.algorithm,ids:g.ids.sort(compare)}));
 return {complete:snapshot.complete===true,reviewOnly:true,absenceSuppressed:snapshot.complete!==true,rows:rows.sort((a,b)=>compare(a.driveId,b.driveId)||compare(a.type,b.type)),duplicateGroups};
}
