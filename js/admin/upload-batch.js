/* V2-03C1: local preflight + explicit mock metadata simulation. No live transport. */
(function(root){
 'use strict';
 const LIMITS=Object.freeze({files:100,fileBytes:50*1024*1024,batchBytes:250*1024*1024,nodes:500,depth:12});
 const allowed=new Set(['pdf','doc','docx','ppt','pptx','xls','xlsx','txt','csv','jpg','jpeg','png','java','zip']);
 function fail(code){return Object.assign(new Error(code),{code});}
 function key(s){return s.normalize('NFC').toLowerCase();}
 function segment(s){
  if(typeof s!=='string'||s!==s.trim()||!s||Array.from(s).length>200||s==='.'||s==='..'||/[\\/\x00-\x1f\x7f-\x9f]/.test(s))throw fail('INVALID_PATH');
  return s;
 }
 function plan(input,{mode='files',baseDepth=0,existing=[]}={}){
  if(!['files','folder'].includes(mode)||!Number.isInteger(baseDepth)||baseDepth<0||baseDepth>=LIMITS.depth)throw fail('INVALID_PATH');
  const selected=Array.from(input||[]);
  if(!selected.length||selected.length>LIMITS.files)throw fail('FILE_COUNT');
  const occupied=new Set(existing.map(n=>key(n.title))), map=new Map(),nodes=[];let bytes=0;
  function add(parts,kind,file){
   const path=parts.join('/'), k=parts.map(key).join('/');
   if(parts.length===1&&occupied.has(key(parts[0])))throw fail('EXISTING_NAME');
   const previous=map.get(k);
   if(previous){
    if(previous.kind==='folder'&&kind==='folder'&&previous.path===path)return;
    throw fail('DUPLICATE_PATH');
   }
   if(nodes.length>=LIMITS.nodes)throw fail('NODE_COUNT');
   const n={path,parent:parts.length>1?parts.slice(0,-1).join('/'):null,title:parts.at(-1),kind,bytes:file?.size??0,file:file||null};
   map.set(k,n);nodes.push(n);
  }
  for(const f of selected){
   if(!f||!Number.isSafeInteger(f.size)||f.size<=0||f.size>LIMITS.fileBytes)throw fail('FILE_SIZE');
   const parts=mode==='folder'?String(f.webkitRelativePath||'').split('/'): [f.name];
   if(mode==='folder'&&(parts.length<2||parts.at(-1)!==f.name))throw fail('INVALID_PATH');
   parts.forEach(segment);
   if(parts.length+baseDepth>LIMITS.depth)throw fail('DEPTH');
   const ext=f.name.split('.').pop().toLowerCase();
   if(!f.name.includes('.')||!allowed.has(ext))throw fail('FILE_TYPE');
   bytes+=f.size;if(bytes>LIMITS.batchBytes)throw fail('BATCH_SIZE');
   for(let i=1;i<parts.length;i++)add(parts.slice(0,i),'folder');
   add(parts,'file',f);
  }
  return {nodes,fileCount:selected.length,bytes};
 }
 // Deliberately sequential, no automatic retry. Unknown write result stops entire batch.
 // send is injected; only the local mock metadata adapter is wired in this stage.
 async function run(batch,send,{onProgress=()=>{},cancelled=()=>false}={}){
  const results=[],byPath=new Map();let stopped=false;
  for(const n of batch.nodes){
   let result={path:n.path,status:'pending',id:null};
   const parent=n.parent?byPath.get(n.parent):null;
   if(stopped||cancelled()){stopped=true;result.status='not-started';}
   else if(n.parent&&parent?.status!=='simulated'){result.status='blocked';}
   else{
    try{
     const response=await send(n,parent?.id??null);
     if(!response||typeof response.id!=='string'||!response.id)throw fail('UNKNOWN_RESULT');
     result.status='simulated';result.id=response.id;
    }catch(e){
     const known=['22023','23505','23503','23514','55000','42501'].includes(e?.code);
     result.status=known?'failed':'uncertain';if(!known)stopped=true;
    }
   }
   byPath.set(n.path,result);results.push(result);
   onProgress(results.slice());
  }
  return results;
 }
 const messages={INVALID_PATH:'اسم أو مسار غير صالح.',FILE_COUNT:'اختار من 1 إلى 100 ملف.',FILE_SIZE:'الملف فارغ أو أكبر من 50 MiB.',FILE_TYPE:'امتداد ملف غير مدعوم في التجربة.',BATCH_SIZE:'إجمالي الدفعة أكبر من 250 MiB.',NODE_COUNT:'عدد الملفات والمجلدات أكبر من 500.',DEPTH:'المسار يتجاوز عمق 12 مستوى.',EXISTING_NAME:'اسم موجود بالفعل في المجلد، حتى لو مؤرشف.',DUPLICATE_PATH:'مسارات متكررة أو متعارضة داخل الدفعة.'};
 function mount(host,context){
  const D=root.AdminData;
  host.innerHTML='<section class="upload-preview"><h3>تجهيز دفعة رفع</h3><p>معاينة محلية فقط. النقل الفعلي إلى Google Drive غير مفعّل.</p><fieldset id="ub-fields" disabled><legend>اختيار الملفات</legend><label>ملف واحد أو عدة ملفات <input id="ub-files" type="file" multiple></label><label>مجلد كامل <input id="ub-folder" type="file" webkitdirectory multiple></label><button type="button" id="ub-simulate" class="btn" disabled>محاكاة إنشاء السجلات (تجريبي)</button><button type="button" id="ub-hash" class="btn" disabled>فحص بصمات الملفات محليًا</button><button type="button" id="ub-clear" class="btn">مسح الاختيار</button></fieldset><p id="ub-status" role="status"></p><progress id="ub-progress" hidden max="1" value="0"></progress><button type="button" id="ub-stop" class="btn" hidden>إيقاف بعد العنصر الحالي</button><ul id="ub-list"></ul></section>';
  const $=k=>host.querySelector('#ub-'+k);
  let batch=null,snapshot=null,busy=false,stop=false,livePanel=null;
  const alive=()=>host.isConnected;
  function clear(){batch=null;snapshot=null;$('files').value='';$('folder').value='';$('list').replaceChildren();$('status').textContent='';$('progress').hidden=true;sync();}
  function sync(){
   if(!alive())return;
   const c=context.get();
   $('fields').disabled=busy||!c;
   if(livePanel)livePanel.sync();
   $('simulate').disabled=busy||!batch||!c||!D.isMock()||snapshot?.token!==c.token;
   $('hash').disabled=busy||!batch||!c||!root.AdminUploadClient||snapshot?.token!==c.token;
   $('stop').hidden=!busy||$('hash').dataset.hashing==='1';
  }
  function prepare(input,mode){
   if(busy)return;
   batch=null;snapshot=null;$('list').replaceChildren();$('progress').hidden=true;
   const c=context.get();if(!c){sync();return;}
   try{
    batch=plan(input.files,{mode,baseDepth:c.depth,existing:livePanel?.isRecovery()?[]:c.existing});
    snapshot=c;
    $('status').textContent=batch.fileCount+' ملف — '+batch.nodes.length+' عنصر — '+(batch.bytes/1048576).toFixed(2)+' MiB. لم يُرفع شيء.';
    for(const n of batch.nodes){const li=document.createElement('li');li.textContent=(n.kind==='folder'?'📁 ':'📄 ')+n.path;$('list').append(li);}
   }catch(e){$('status').textContent=messages[e?.code]||'تعذّر تجهيز الدفعة.';}
   sync();
  }
  $('files').addEventListener('change',()=>{$('folder').value='';prepare($('files'),'files');});
  $('folder').addEventListener('change',()=>{$('files').value='';prepare($('folder'),'folder');});
  $('clear').addEventListener('click',clear);
  $('stop').addEventListener('click',()=>{stop=true;});
  $('hash').addEventListener('click',async()=>{
   const c=context.get();if(busy||!batch||!c||snapshot?.token!==c.token||!root.AdminUploadClient)return;
   busy=true;stop=false;$('hash').dataset.hashing='1';context.lock(true);sync();
   try{
    const prepared=await root.AdminUploadClient.prepare(batch,{onProgress:(done,total)=>{if(alive())$('status').textContent='فحص البصمات محليًا: '+done+'/'+total;}});
    if(!alive())return;
    $('status').textContent='تم حساب SHA-256 لـ '+prepared.contents.size+' ملف محليًا. لم تُرفع أي بيانات.';
    const rows=batch.nodes.slice().sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
    $('list').replaceChildren(...prepared.manifest.map((item,i)=>{const li=document.createElement('li');li.textContent=rows[i].path+(item.sha256?' — SHA-256: '+item.sha256:'');return li;}));
   }catch(e){if(alive())$('status').textContent='تعذّر فحص البصمات. لم يتم رفع شيء.';}
   finally{busy=false;if(alive())delete $('hash').dataset.hashing;context.lock(false);if(alive())sync();}
  });
  $('simulate').addEventListener('click',async()=>{
   const c=context.get();
   if(busy||!batch||!c||c.token!==snapshot?.token||!D.isMock())return;
   busy=true;stop=false;context.lock(true);sync();$('progress').hidden=false;$('progress').max=batch.nodes.length;$('progress').value=0;
   try{
    const results=await run(batch,(n,parent)=>{
      if(!D.isMock())throw fail('UNKNOWN_RESULT');
      return D.call('createMaterialNode',{source:c.source,parent:parent??c.parent,kind:n.kind,title:n.title,sortOrder:0});
    },{cancelled:()=>stop||!alive(),onProgress:results=>{
     if(!alive())return;
     $('progress').value=results.length;
     const labels={simulated:'سجل تجريبي',failed:'فشل',uncertain:'نتيجة غير مؤكدة',blocked:'الأب فشل', 'not-started':'لم يبدأ'};
     $('list').replaceChildren(...results.map(r=>{const li=document.createElement('li');li.textContent=r.path+' — '+labels[r.status];return li;}));
    }});
    if(alive())$('status').textContent='انتهت المحاكاة: '+results.filter(r=>r.status==='simulated').length+'/'+results.length+' سجل تجريبي. لم تُرفع أي بيانات إلى Drive.';
   }finally{
    batch=null;snapshot=null;busy=false;context.lock(false);if(alive()){sync();await context.reload();}
   }
  });
  if(root.AdminUploadPanel){
   const liveHost=document.createElement('div');host.append(liveHost);
   livePanel=root.AdminUploadPanel.mount(liveHost,{get:context.get,lock:context.lock,selection:()=>batch&&snapshot?.token===context.get()?.token?batch:null});
  }
  return {sync,reset(){if(!busy)clear();}};
 }
 root.AdminUploadBatch={LIMITS,plan,run,mount};
})(window);
