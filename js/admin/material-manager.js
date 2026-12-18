/* V2-03B — draft metadata explorer. No upload or student publication. */
(function(root){
 'use strict';
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 const fail=(code='22023')=>Object.assign(new Error('Material validation'),{code});
 function id(v,nullable=false){if(nullable&&(v===null||v===''))return null;if(typeof v!=='string'||!uuid.test(v))throw fail();return v;}
 function title(v){v=String(v??'').trim();if(!v||Array.from(v).length>200||/[\\/\x00-\x1f\x7f-\x9f]/.test(v)||v==='.'||v==='..')throw fail();return v;}
 function order(v){if(v===null||v===undefined||v==='')throw fail();v=Number(v);if(!Number.isInteger(v)||v<0||v>100000)throw fail();return v;}
 function createRequest(x){if(!['folder','file'].includes(x.kind))throw fail();return {source:id(x.source),parent:id(x.parent,true),kind:x.kind,title:title(x.title),sortOrder:order(x.sortOrder)};}
 function changeRequest(x){if(!['edit','move','archive','restore'].includes(x.action)||!Number.isInteger(x.revision)||x.revision<1)throw fail();return {id:id(x.id),revision:x.revision,action:x.action,title:x.action==='edit'?title(x.title):null,sortOrder:x.action==='edit'?order(x.sortOrder):null,parent:x.action==='move'?id(x.parent,true):null};}
 function indexTree(rows,source){
  const map=new Map(),children=new Map();
  for(const n of rows){
   if(!n||id(n.id)!==n.id||n.source_id!==source||map.has(n.id)||!['folder','file'].includes(n.kind)||typeof n.title!=='string'||typeof n.archived!=='boolean'||!Number.isInteger(n.revision)||n.revision<1)throw fail('TREE_INVALID');
   id(n.parent_id,true);map.set(n.id,n);
   if(!children.has(n.parent_id))children.set(n.parent_id,[]);children.get(n.parent_id).push(n);
  }
  function chain(key){
   const result=[],seen=new Set();
   while(key!==null){
    const n=map.get(key);
    if(!n||seen.has(key)||result.length>=12)throw fail('TREE_INVALID');
    result.unshift(n);seen.add(key);key=n.parent_id;
   }
   return result;
  }
  for(const n of rows){
   const path=chain(n.id);
   if(path.slice(0,-1).some(p=>p.kind!=='folder'||(p.archived&&!n.archived)))throw fail('TREE_INVALID');
  }
  for(const group of children.values())group.sort((a,b)=>a.sort_order-b.sort_order||a.title.localeCompare(b.title,'ar')||a.id.localeCompare(b.id));
  return {map,children,chain};
 }
 function destinations(tree,node){
  const height=key=>(tree.children.get(key)||[]).reduce((h,n)=>Math.max(h,1+height(n.id)),1);
  const subtree=height(node.id);
  return Array.from(tree.map.values()).filter(n=>n.kind==='folder'&&n.id!==node.id&&tree.chain(n.id).every(p=>!p.archived&&p.id!==node.id)&&tree.chain(n.id).length+subtree<=12);
 }
 async function readAll(call,source){
  id(source);const all=[];let after=null;
  for(let page=0;page<50;page++){
   let timer;
   const rows=await Promise.race([Promise.resolve().then(()=>call('listMaterialNodes',source,after,100)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail('READ_TIMEOUT')),15000);})]).finally(()=>clearTimeout(timer));
   if(!Array.isArray(rows)||rows.length>100)throw fail('TREE_INVALID');
   for(const row of rows){if(!row||!uuid.test(row.id)||(after!==null&&row.id<=after))throw fail('TREE_INVALID');after=row.id;all.push(row);}
   if(rows.length<100){indexTree(all,source);return all;}
  }
  throw fail('LIST_LIMIT');
 }
 function message(e,write){
  if(e?.code==='PT409')return 'العنصر اتغير منذ آخر قراءة. حدّث الشجرة قبل إعادة التعديل.';
  if(e?.code==='TREE_INVALID')return 'الهيكل غير مكتمل أو غير متسق. تم إيقاف التعديل لحد ما يتم مراجعته.';
  if(e?.code==='55000')return 'العملية غير متاحة: راجع المصدر والعناصر المؤرشفة والمجلدات التابعة.';
  if(e?.code==='22023'||e?.code==='23514')return 'راجع الاسم والترتيب والمجلد المختار وحدود التداخل.';
  if(e?.code==='23505')return 'الاسم مستخدم في نفس المجلد، بما في ذلك العناصر المؤرشفة.';
  return root.AdminAcademic.errorText(e,write);
 }
 function render(main){
  const D=root.AdminData;
  main.innerHTML='<section class="card academic-manager material-manager" aria-labelledby="mm-heading"><h2 id="mm-heading" class="card-t">إدارة المجلدات والملفات</h2>'+
   '<p class="muted">مسودات تنظيمية فقط. الملف هنا سجل بدون محتوى مرفوع، ولا يظهر للطلاب.</p>'+
   '<div class="academic-toolbar"><label>مصدر المادة <select id="mm-source"></select></label><button type="button" class="btn" id="mm-refresh">تحديث</button></div>'+
   '<p id="mm-status" role="status"></p><p id="mm-save-status" role="status"></p>'+
   '<div class="mm-layout"><aside><h3>شجرة المجلدات</h3><div id="mm-tree"></div></aside><div class="mm-content">'+
   '<nav aria-label="مسار المجلد" id="mm-path"></nav><form id="mm-create"><fieldset id="mm-fields" disabled><legend>إضافة مسودة</legend>'+
   '<label>النوع <select id="mm-kind"><option value="folder">مجلد</option><option value="file">سجل ملف (بدون رفع)</option></select></label>'+
   '<label>الاسم <input id="mm-title" required maxlength="200"></label><label>الترتيب <input type="number" id="mm-order" min="0" max="100000" value="0" required></label>'+
   '<button type="submit" class="btn btn-primary">إضافة</button></fieldset></form>'+
   '<div id="mm-upload"></div><label>بحث داخل المجلد <input type="search" id="mm-search"></label><div id="mm-list"></div></div></div></section>';
  const panel=main.querySelector('.material-manager'),$=key=>panel.querySelector('#mm-'+key);
  let sources=[],tree=null,current=null,loading=false,writing=false,uncertain=false,expanded=new Set(),upload=null,viewVersion=0;
  const alive=()=>panel.isConnected;
  const status=(key,value)=>{if(alive())$(key).textContent=value;};
  function node(tag,value){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;}
  function button(label,action,fn){const b=node('button',label);b.type='button';b.className='btn btn-sm';b.dataset.mmAction=action;b.addEventListener('click',fn);return b;}
  function source(){return sources.find(x=>x.id===$('source').value);}
  function editable(){return !!(tree&&source()?.editable===true&&!source().archived&&!loading&&!writing&&!uncertain);}
  function pathActive(){return current===null||tree.chain(current).every(n=>!n.archived);}
  function sync(){
   if(!alive())return;
   $('source').disabled=loading||writing||uncertain;
   $('refresh').disabled=loading||writing;
   $('fields').disabled=!editable()||!pathActive();
   panel.querySelectorAll('[data-mm-write]').forEach(b=>{b.disabled=!editable();});
   panel.querySelectorAll('[data-mm-action="open"]').forEach(b=>{b.disabled=loading||writing;});
   if(upload)upload.sync();
  }
  function openFolder(key){if(loading||writing||!tree)return;current=key;viewVersion++;if(upload)upload.reset();$('search').value='';if(key)tree.chain(key).forEach(n=>expanded.add(n.id));draw();}
  function draw(){
   if(!alive())return;
   const list=$('list'),nav=$('path'),sidebar=$('tree');list.replaceChildren();nav.replaceChildren();sidebar.replaceChildren();
   if(!tree){sync();return;}
   nav.append(button('الجذر','open',()=>openFolder(null)));
   if(current)tree.chain(current).forEach(n=>nav.append(button(n.title,'open',()=>openFolder(n.id))));
   sidebar.append(button('كل المجلدات','open',()=>openFolder(null)));
   function branch(parent,host){
    for(const n of (tree.children.get(parent)||[]).filter(n=>n.kind==='folder')){
     const details=node('details');details.open=expanded.has(n.id);
     details.addEventListener('toggle',()=>{if(details.open)expanded.add(n.id);else expanded.delete(n.id);});
     const summary=node('summary',(n.archived?'[مؤرشف] ':'')+n.title);details.append(summary);
     const enter=button('فتح المجلد','open',()=>openFolder(n.id));if(current===n.id)enter.setAttribute('aria-current','location');details.append(enter);
     const sub=node('div');sub.className='mm-subtree';branch(n.id,sub);details.append(sub);host.append(details);
    }
   }
   branch(null,sidebar);
   const q=$('search').value.trim().toLowerCase();
   const rows=(tree.children.get(current)||[]).filter(n=>n.title.toLowerCase().includes(q));
   if(!rows.length)list.append(node('p','لا توجد عناصر مطابقة داخل المجلد.'));
   for(const n of rows){
    const card=node('article');card.className='mm-row';card.dataset.mmId=n.id;
    const heading=node('strong',(n.kind==='folder'?'📁 ':'📄 ')+n.title);
    const meta=node('small',n.archived?'مؤرشف':n.kind==='folder'?'مجلد مسودة':'سجل ملف — لم يُرفع');card.append(heading,meta);
    const actions=node('div');actions.className='academic-row-actions';
    if(n.kind==='folder')actions.append(button('فتح','open',()=>openFolder(n.id)));
    function writeButton(label,action,fn){const b=button(label,action,fn);b.dataset.mmWrite='1';actions.append(b);}
    if(n.archived){if(pathActive())writeButton('استرجاع','restore',()=>mutate('changeMaterialNode',()=>changeRequest({...n,action:'restore'})));}
    else{
     writeButton('تعديل','edit',()=>editor(card,n,'edit'));
     writeButton('نقل','move',()=>editor(card,n,'move'));
     writeButton('أرشفة','archive',()=>mutate('changeMaterialNode',()=>changeRequest({...n,action:'archive'})));
    }
    card.append(actions);list.append(card);
   }
   sync();
  }
  function editor(card,n,action){
   if(!editable()||card.querySelector('form'))return;
   const form=node('form');form.className='academic-inline-edit';let input,position,target;
   if(action==='edit'){
    const label=node('label','الاسم الجديد');input=node('input');input.value=n.title;input.required=true;input.maxLength=200;label.append(input);form.append(label);
    const l=node('label','الترتيب');position=node('input');position.type='number';position.min=0;position.max=100000;position.required=true;position.value=n.sort_order;l.append(position);form.append(l);
   }else{
    const l=node('label','انقل إلى');target=node('select');const opt=node('option','الجذر');opt.value='';target.append(opt);
    for(const folder of destinations(tree,n)){const o=node('option',tree.chain(folder.id).map(p=>p.title).join(' / '));o.value=folder.id;target.append(o);}
    target.value=n.parent_id||'';l.append(target);form.append(l);
   }
   const save=node('button','حفظ');save.type='submit';save.className='btn btn-primary';save.dataset.mmWrite='1';save.dataset.mmAction='save';
   form.append(save,button('إلغاء','cancel',()=>form.remove()));card.append(form);(input||target).focus();
   form.addEventListener('submit',event=>{event.preventDefault();if(!form.reportValidity())return;mutate('changeMaterialNode',()=>changeRequest({...n,action,title:input?.value,sortOrder:position?.value,parent:target?.value}));});
  }
  async function load(refreshSources=false){
   if(!alive()||loading||writing)return;
   loading=true;viewVersion++;tree=null;draw();status('status','جاري تحميل المكتبة…');
   try{
    if(refreshSources){
     const old=$('source').value;
     const [ss,cc,tt,ll]=await Promise.all(['source','course','term','level'].map(k=>root.AdminAcademic.readAll(D.call,k)));
     if(!alive())return;
     sources=ss.filter(s=>uuid.test(s.id)).map(s=>{
      const c=cc.find(x=>x.key===s.course_key),t=tt.find(x=>x.key===c?.term_key),l=ll.find(x=>x.key===t?.level_key);
      return {...s,editable:s.editable===true&&!!c&&!!t&&!!l&&![c,t,l].some(x=>x.archived),context:[l?.title,t?.title,c?.title,s.title].filter(Boolean).join(' / ')};
     });
     $('source').replaceChildren();const prompt=node('option','اختار مصدر المادة');prompt.value='';$('source').append(prompt);
     for(const s of sources){const o=node('option',s.context+(s.archived?' — مؤرشف':''));o.value=s.id;$('source').append(o);}
     if(sources.some(s=>s.id===old))$('source').value=old;
    }
    const selected=$('source').value;
    if(selected){const rows=await readAll(D.call,selected);if(!alive())return;tree=indexTree(rows,selected);if(current&&!tree.map.has(current))current=null;status('status',rows.length+' عنصر — '+(source()?.editable&&!source().archived?'مسودات قابلة للإدارة':'عرض فقط'));}
    else status('status','اختار مصدرًا من القائمة، أو أضف مصدرًا في الهيكل الأكاديمي.');
    uncertain=false;
   }catch(e){status('status',message(e,false));}
   finally{loading=false;if(alive())draw();}
  }
  async function mutate(method,build){
   if(!editable())return;
   let req;try{req=build();}catch(e){status('save-status',message(e,false));return;}
   writing=true;sync();status('save-status','جاري الحفظ…');let saved=false;
   try{
    const res=await D.call(method,req);
    if(!res||!uuid.test(res.id)||res.source_id!==$('source').value||(method==='changeMaterialNode'&&(res.id!==req.id||res.revision!==req.revision+1)))throw fail('BAD_RESPONSE');
    saved=true;status('save-status','تم حفظ المسودة. لم يُرفع أو يُنشر ملف.');
    if(method==='createMaterialNode'&&alive())$('create').reset();
   }catch(e){if(!['42501','22023','23514','23505','23503','55000','PGRST202','42883','UNAVAILABLE'].includes(e?.code))uncertain=true;status('save-status',message(e,true));}
   finally{writing=false;if(alive()){sync();if(saved)await load(true);}}
  }
  $('source').addEventListener('change',()=>{current=null;if(upload)upload.reset();expanded.clear();$('search').value='';status('save-status','');load();});
  $('refresh').addEventListener('click',()=>load(true));$('search').addEventListener('input',draw);
  $('create').addEventListener('submit',event=>{event.preventDefault();if(!editable()||!pathActive()||!$('create').reportValidity())return;mutate('createMaterialNode',()=>createRequest({source:$('source').value,parent:current,kind:$('kind').value,title:$('title').value,sortOrder:$('order').value}));});
  if(root.AdminUploadBatch)upload=root.AdminUploadBatch.mount($('upload'),{
   get:()=>editable()&&pathActive()?{source:$('source').value,parent:current,depth:current===null?0:tree.chain(current).length,existing:tree.children.get(current)||[],token:viewVersion}:null,
   lock:value=>{writing=value;sync();},
   reload:()=>load(true)
  });
  load(true);
 }
 root.AdminMaterialManager={render,createRequest,changeRequest,indexTree,destinations,readAll};
})(window);
