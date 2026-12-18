/* Candidate upload controls. No local persistence of file bytes or tokens. */
(function(root){
 'use strict';
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 function mount(host,ctx){
  const D=root.AdminData;
  host.innerHTML='<section class="upload-preview"><h3>عمليات الرفع</h3><p id="up-status" role="status">الرفع الحقيقي غير مفعّل.</p><fieldset id="up-controls" hidden disabled><legend>إدارة الدفعة (جذر المصدر فقط)</legend><label>طلب سابق <select id="up-recent"><option value="">طلب جديد</option></select></label><label>معرّف الطلب <input id="up-id" dir="ltr" readonly></label><button type="button" class="btn" id="up-refresh">تحديث الطلبات</button><button type="button" class="btn" id="up-new">طلب جديد</button><button type="button" class="btn" id="up-send">بدء / استكمال الرفع بعد اختيار الملفات</button><button type="button" class="btn" id="up-pause">إيقاف مؤقت</button><button type="button" class="btn" id="up-resume">السماح بالاستكمال</button><button type="button" class="btn" id="up-cancel">طلب إلغاء (بدون حذف)</button><button type="button" class="btn" id="up-finalize">إنهاء طلب لم يبدأ نقله (بدون حذف)</button><button type="button" class="btn" id="up-blockers">عرض العمليات المعلقة</button><progress id="up-progress" max="1" value="0"></progress><ul id="up-details"></ul></fieldset></section>';
  const $=id=>host.querySelector('#up-'+id),alive=()=>host.isConnected;
  let enabled=false,busy=false,source=null,receipt=null,revision=null,state=null,generation=0,prior=false,attempted=false,canFinalize=false,finalized=false;
  const msg=s=>{if(alive())$('status').textContent=s;};
  function controls(){
   if(!alive())return;
   const c=ctx.get();
   $('controls').hidden=!enabled;
   $('controls').disabled=busy||!enabled||!c||c.parent!==null;
   $('send').disabled=!ctx.selection()||!receipt||(prior&&revision===null)||state==='paused'||state==='cancel_requested'||state==='verified';
   $('pause').disabled=state!=='active'||revision===null;
   $('resume').disabled=state!=='paused'||revision===null;
   $('cancel').disabled=!['active','paused'].includes(state)||revision===null;
   $('blockers').disabled=revision===null;
   $('finalize').disabled=!canFinalize||finalized||revision===null||!D.has('finalizeUnusedUpload');
  }
  function resetReceipt(id=null,isPrior=false){receipt=id;revision=null;state=null;prior=isPrior;attempted=isPrior;canFinalize=false;finalized=false;$('id').value=id||'';$('progress').value=0;$('details').replaceChildren();}
  function show(s){
   if(!s||s.request_id!==receipt||s.source_id!==source||!Number.isInteger(s.control_revision)||!Array.isArray(s.items))throw Error('status mismatch');
   revision=s.control_revision;state=s.state;canFinalize=s.can_finalize===true;finalized=!!s.finalized_at;
   const done=s.items.filter(x=>x.state==='verified').length,total=s.items.length;
   $('progress').max=Math.max(1,total);$('progress').value=done;
   msg('حالة الطلب: '+(finalized?'منتهي إدارياً — ':'')+({'active':'نشط','paused':'متوقف مؤقتًا','cancel_requested':'إلغاء مطلوب','verified':'تم التحقق'}[state]||'غير معروفة')+' — '+done+'/'+total+' عنصر. لا يعني النشر.');
   controls();
  }
  async function list(){
   const c=ctx.get();if(!enabled||busy||!c||c.parent!==null)return;
   const gen=++generation;
   try{
    const rows=await D.call('listUploadReservations',c.source);
    if(!alive()||gen!==generation||ctx.get()?.source!==c.source)return;
    if(!Array.isArray(rows)||rows.length>50)throw Error('invalid list');
    $('recent').replaceChildren();
    const prompt=document.createElement('option');prompt.value='';prompt.textContent='اختار طلبًا سابقًا';$('recent').append(prompt);
    for(const r of rows){
     if(!UUID.test(r.request_id||''))throw Error('invalid receipt');
     const option=document.createElement('option');option.value=r.request_id;option.textContent=r.request_id+' — '+(r.finalized_at?'منتهي إدارياً':r.state);$('recent').append(option);
    }
    if(receipt&&rows.some(r=>r.request_id===receipt))$('recent').value=receipt;
   }catch{if(alive()&&gen===generation)msg('تعذّر تحميل الطلبات. لم تبدأ عملية جديدة.');}
   controls();
  }
  function sync(){
   if(!alive())return;
   const c=ctx.get();
   if(!busy&&c&&source!==c.source){source=c.source;generation++;resetReceipt();$('recent').replaceChildren();if(enabled)list();}
   controls();
  }
  async function task(fn){
   if(busy||!enabled||ctx.get()?.parent!==null)return;
   busy=true;ctx.lock(true);controls();
   try{await fn();}catch{msg('العملية لم تتأكد. راجع نفس معرّف الطلب ولا تنشئ طلبًا بديلًا قبل المراجعة.');}
   finally{busy=false;ctx.lock(false);if(alive()){controls();await list();}}
  }
  $('refresh').addEventListener('click',list);
  $('new').addEventListener('click',()=>{
   if(busy||!enabled)return;
   if(receipt&&attempted&&state!=='verified'&&!finalized){msg('راجع الطلب الحالي أولًا. لتحديد طلب جديد بعد المراجعة اختار طلبًا من القائمة أو غيّر المصدر.');return;}
   resetReceipt(root.crypto.randomUUID());msg('احتفظ بمعرّف الطلب. لم يبدأ الرفع.');controls();
  });
  $('recent').addEventListener('change',()=>{
   if(busy||!UUID.test($('recent').value))return;
   resetReceipt($('recent').value,true);task(async()=>show(await D.call('getUploadReservation',receipt)));
  });
  $('send').addEventListener('click',()=>{
   const c=ctx.get(),batch=ctx.selection(),id=receipt;
   if(!c||c.parent!==null||!batch||!id||busy||(prior&&revision===null)||['paused','cancel_requested','verified'].includes(state))return;
   task(async()=>{
    const prepared=await root.AdminUploadClient.prepare(batch);
    if(!alive())return;
    // For a selected previous request, require server lookup before replay.
    if(prior)root.AdminUploadClient.validateStatus(await D.call('getUploadReservation',id),id,c.source,prepared.manifest);
    attempted=true;
    const result=await root.AdminUploadClient.transfer({call:D.call,requestId:id,source:c.source,prepared,
     shouldStop:()=>!alive(),onProgress:p=>{if(alive()){$('progress').max=Math.max(1,p.total);$('progress').value=p.verified;msg(p.verified+'/'+p.total+' عنصر متحقق — '+p.acknowledged+'/'+p.bytes+' بايت مؤكد.');}}});
    if(alive())show(result);
   });
  });
  for(const action of ['pause','resume','cancel'])$(''+action).addEventListener('click',()=>{
   if(revision===null||!receipt)return;
   if(action==='cancel'&&!root.confirm('إرسال طلب إلغاء؟ لن تُحذف الملفات تلقائيًا.'))return;
   task(async()=>show(await D.call('controlUpload',{requestId:receipt,revision,action})));
  });
  $('finalize').addEventListener('click',()=>{
   if(!canFinalize||finalized||revision===null||!receipt)return;
   if(!root.confirm('إنهاء الطلب غير المرفوع وتحرير مكان في حد الطلبات؟ ستظل الأسماء والسجلات محفوظة.'))return;
   task(async()=>show(await D.call('finalizeUnusedUpload',{requestId:receipt,revision})));
  });
  $('blockers').addEventListener('click',()=>task(async()=>{
   const rows=await D.call('listUploadBlockers',receipt);
   if(!alive())return;
   $('details').replaceChildren();
   for(const row of rows){const li=document.createElement('li');li.textContent='عنصر '+row.ordinal+' — '+row.operation+' — '+row.started_at;$('details').append(li);}
   msg(rows.length?'عمليات تحتاج مراجعة قبل إعادة النقل.':'لا توجد أقفال عمليات مسجلة.');
  }));
  if(!D.isMock()&&D.has('uploadAvailable'))D.call('uploadAvailable').then(v=>{if(alive()&&v===true){enabled=true;source=null;sync();}}).catch(()=>{});
  return {sync,isRecovery:()=>enabled&&revision!==null&&!!receipt};
 }
 root.AdminUploadPanel={mount};
})(window);
