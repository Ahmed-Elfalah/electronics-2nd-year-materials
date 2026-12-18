// Registry is an identity mapping, not proof of Drive names/parents/permissions.
const ID=/^[A-Za-z0-9_-]{10,150}$/;
const KEY=/^[A-Za-z0-9_-]{1,150}$/;
export function registryBaseline(registry,approvedRoot){
 if(!ID.test(approvedRoot||'')||registry?.rootDrive?.driveId!==approvedRoot||!Array.isArray(registry.subjects))throw Error('INVALID_REGISTRY_SCOPE');
 const map=new Map(),keys=new Map();
 function walk(value){
  if(!value||typeof value!=='object')return;
  if(Array.isArray(value)){value.forEach(walk);return;}
  if(value.driveId!=null){
   const id=value.driveId,k=value.id;
   if(!ID.test(id)||!KEY.test(k)||typeof value.url!=='string')throw Error('INVALID_REGISTRY_MAPPING');
   const match=/^https:\/\/drive\.google\.com\/(?:drive\/folders\/|file\/d\/)([A-Za-z0-9_-]{10,150})(?:\/view)?(?:\?[^#]*)?$/.exec(value.url);
   if(!match||match[1]!==id)throw Error('REGISTRY_ID_MISMATCH');
   if(keys.has(k)&&keys.get(k)!==id)throw Error('CONFLICTING_RESOURCE_KEY');
   keys.set(k,id);
   if(!map.has(id))map.set(id,{id,name:null,parentId:null,resourceKeys:[],displayLabels:[]});
   const entry=map.get(id),label=value.nameAr??value.title??value.name;
   if(!entry.resourceKeys.includes(k))entry.resourceKeys.push(k);
   if(typeof label==='string'&&!entry.displayLabels.includes(label))entry.displayLabels.push(label);
  }
  Object.values(value).forEach(walk);
 }
 walk(registry.rootDrive);walk(registry.subjects);
 return [...map.values()].map(x=>({...x,resourceKeys:x.resourceKeys.sort(),displayLabels:x.displayLabels.sort()})).sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
