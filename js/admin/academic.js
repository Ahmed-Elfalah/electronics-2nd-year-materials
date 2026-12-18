/* V2-02A: create/list academic nodes through AdminData only. */
(function (root) {
  'use strict';
  const kinds = ['level','term','course','source'];
  const labels = {level:'الفرق الدراسية',term:'الترمات',course:'المواد',source:'مصادر المواد والدكاترة'};
  const parents = {term:'level',course:'term',source:'course'};
  const parentLabels = {term:'الفرقة',course:'الترم',source:'المادة'};
  const pageSize = 100, maxPages = 50;

  function invalid() { const e = new Error('Invalid academic input'); e.code = '22023'; return e; }
  function makeRequest(input) {
    const kind = input.kind, title = String(input.title || '').trim();
    const parentKey = parents[kind] ? String(input.parentKey || '') : null;
    const number = kind === 'term' ? Number(input.termNumber) : null;
    const order = kind === 'term' ? 0 : Number(input.sortOrder);
    const key = kind === 'term' ? parentKey + '-t' + number : String(input.key || '').trim();
    if (!kinds.includes(kind) || !title || Array.from(title).length > 160 ||
        !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key) || key.length > 64 ||
        (parents[kind] && (!parentKey || parentKey.length > 160)) ||
        !Number.isInteger(order) || order < 0 || order > 100000 ||
        (kind === 'term' && (!Number.isInteger(number) || number < 1 || number > 20))) throw invalid();
    return {kind,key,title,parentKey,sortOrder:order,termNumber:number};
  }
  function makeChange(input) {
    const kind=input.kind,key=input.key,revision=input.revision,action=input.action;
    if(!kinds.includes(kind)||typeof key!=='string'||!key||key.length>512||
      !Number.isInteger(revision)||revision<1||!['edit','archive','restore'].includes(action))throw invalid();
    const title=action==='edit'?String(input.title||'').trim():null;
    const sortOrder=action==='edit'?(kind==='term'?0:Number(input.sortOrder)):null;
    if(action==='edit'&&(!title||Array.from(title).length>160||!Number.isInteger(sortOrder)||sortOrder<0||sortOrder>100000))throw invalid();
    return {kind,key,revision,action,title,sortOrder};
  }
  function suggestKey(title,kind,randomId) {
    const slug = String(title || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,44).replace(/-+$/,'');
    const suffix = String(randomId || '').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12);
    if (!suffix) throw invalid();
    return (slug || kind) + '-' + suffix;
  }
  async function readAll(call,kind) {
    const result = [], seen = new Set();
    let after = '';
    for (let page=0;page<maxPages;page++) {
      let timer;
      const rows = await Promise.race([
        Promise.resolve().then(()=>call('listAcademicNodes',kind,after,pageSize)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Academic read timeout')),15000);})
      ]).finally(()=>clearTimeout(timer));
      if (!Array.isArray(rows) || rows.length>pageSize) throw new Error('Invalid list response');
      for (const row of rows) {
        if (!row || typeof row.key !== 'string' || !row.key || row.key===after || seen.has(row.key)) throw new Error('Invalid academic cursor');
        seen.add(row.key); result.push(row);
      }
      if (rows.length<pageSize) return result;
      after=rows[rows.length-1].key;
    }
    throw Object.assign(new Error('Academic list limit'),{code:'LIST_LIMIT'});
  }
  function errorText(error,write) {
    const code=error && error.code;
    if (code==='PGRST202'||code==='42883'||code==='UNAVAILABLE') return 'إدارة الهيكل الأكاديمي تحتاج تفعيل تحديث قاعدة البيانات أولًا.';
    if (code==='42501') return 'الحساب غير مصرح له بإدارة الهيكل الأكاديمي.';
    if (code==='23505') return 'المعرّف مستخدم بالفعل. راجع القائمة أو اختر معرّفًا مختلفًا.';
    if (code==='23503') return 'العنصر الأب غير موجود. حدّث القائمة واختاره مرة أخرى.';
    if (code==='22023'||code==='23514') return 'راجع الاسم والمعرّف والترتيب والعنصر الأب.';
    if (code==='PT409') return 'العنصر اتغير في جلسة أخرى. حدّث القائمة قبل التعديل.';
    if (code==='55000') return 'العملية غير متاحة. للأرشفة: أرشف العناصر التابعة أولًا. للاسترجاع: استرجع العنصر الأب أولًا. المحتوى القديم للعرض فقط.';
    if (code==='LIST_LIMIT') return 'القائمة أكبر من الحد الحالي. يلزم تحديث نظام التصفح قبل الإضافة.';
    return write ? 'لم نتأكد من نتيجة الحفظ. حدّث القائمة قبل إعادة المحاولة حتى لا يتكرر العنصر.' : 'تعذّر تحميل الهيكل. حدّث القائمة وحاول مرة أخرى.';
  }
  function render(main) {
    const D=root.AdminData;
    main.innerHTML = '<section class="card academic-manager" aria-labelledby="academic-title">'+
      '<h2 class="card-t" id="academic-title">إدارة الهيكل الأكاديمي</h2>'+
      '<p class="muted">أضف وعدّل ونظّم المسودات الجديدة. الأرشفة قابلة للتراجع، ولا تعني حذف الملفات. المحتوى القديم للعرض فقط، والنشر غير متاح حاليًا.</p>'+
      '<div class="academic-toolbar"><label>القسم <select id="academic-kind"><option value="level">الفرق الدراسية</option><option value="term">الترمات</option><option value="course">المواد</option><option value="source">مصادر المواد والدكاترة</option></select></label>'+
      '<button type="button" class="btn" id="academic-refresh">تحديث القائمة</button></div>'+
      '<p id="academic-load-status" role="status" aria-live="polite"></p>'+
      '<form id="academic-form" class="academic-form"><fieldset id="academic-fields" disabled><legend>إضافة عنصر</legend>'+
      '<label id="academic-parent-label" hidden><span id="academic-parent-caption"></span><select id="academic-parent"></select></label>'+
      '<label>الاسم <input id="academic-name" required maxlength="160" autocomplete="off"></label>'+
      '<label id="academic-number-label" hidden>رقم الترم <input id="academic-number" type="number" min="1" max="20" value="1"></label>'+
      '<label id="academic-order-label">الترتيب <input id="academic-order" type="number" min="0" max="100000" value="0" required></label>'+
      '<details id="academic-key-details"><summary>معرّف متقدم (اختياري)</summary><label>المعرّف <input id="academic-key" dir="ltr" maxlength="64" autocomplete="off" placeholder="يُنشأ تلقائيًا"></label></details>'+
      '<button type="submit" class="btn btn-primary" id="academic-submit">إضافة</button></fieldset></form>'+
      '<p id="academic-save-status" role="status" aria-live="polite"></p>'+
      '<h3 class="card-t" id="academic-list-title"></h3><label>بحث في القسم <input id="academic-search" type="search" autocomplete="off"></label>'+
      '<div id="academic-list"></div></section>';
    const panel=main.querySelector('.academic-manager');
    const el=id=>panel.querySelector('#academic-'+id);
    const kind=el('kind'), parent=el('parent'), name=el('name'), number=el('number'), order=el('order'), key=el('key');
    const fields=el('fields'), form=el('form'), refresh=el('refresh'), search=el('search');
    let data=null, loading=false, writing=false, uncertain=false;
    const connected=()=>panel.isConnected;
    function status(id,message) { if(connected()) el(id).textContent=message; }
    function syncControls() {
      if (!connected()) return;
      fields.disabled=loading||writing||uncertain||!data;
      el('submit').disabled=fields.disabled|| (!!parents[kind.value]&&!parent.value);
      refresh.disabled=loading||writing;
      kind.disabled=writing||loading;
      panel.querySelectorAll('[data-academic-action]').forEach(button=>{button.disabled=loading||writing||uncertain||!data;});
    }
    function setParents() {
      const k=kind.value, pk=parents[k], previous=parent.value;
      el('parent-label').hidden=!pk;parent.required=!!pk;parent.disabled=!pk;
      el('parent-caption').textContent=parentLabels[k]||'';
      parent.replaceChildren();
      if(pk) {
        const prompt=document.createElement('option'); prompt.value='';prompt.textContent='اختار '+parentLabels[k];parent.append(prompt);
        const rows=data?data[pk].filter(row=>!row.archived):[];
        rows.forEach(row=>{
          const option=document.createElement('option');option.value=row.key;
          const ancestor=row.level_key||row.term_key||row.course_key;
          const source=ancestor && data[parents[pk]] ? data[parents[pk]].find(p=>p.key===ancestor) : null;
          option.textContent=(row.title||row.key)+(source?' — '+source.title:'')+' ('+row.key+')';parent.append(option);
        });
        if(rows.some(row=>row.key===previous)) parent.value=previous;
      }
      el('number-label').hidden=k!=='term';number.disabled=k!=='term';number.required=k==='term';
      el('order-label').hidden=k==='term';order.disabled=k==='term';
      el('key-details').hidden=k==='term';key.disabled=k==='term';
      syncControls();
    }
    function renderList() {
      if(!connected()) return;
      const list=el('list');list.replaceChildren();
      const k=kind.value, term=search.value.trim().toLowerCase();
      el('list-title').textContent=labels[k];
      if(!data) return;
      const rows=data[k].filter(row=>[row.title,row.key,row.level_key,row.term_key,row.course_key].some(x=>String(x||'').toLowerCase().includes(term)))
        .sort((a,b)=>(Number(a.sort_order??a.number??0)-Number(b.sort_order??b.number??0))||String(a.title).localeCompare(String(b.title),'ar'));
      if(!rows.length) {const p=document.createElement('p');p.className='muted';p.textContent='لا توجد عناصر مطابقة.';list.append(p);return;}
      const ul=document.createElement('ul');ul.className='academic-list';
      rows.forEach(row=>{
        const li=document.createElement('li'), title=document.createElement('strong'), meta=document.createElement('small'), code=document.createElement('bdi');
        title.textContent=row.title||row.key;code.textContent=row.key;code.dir='ltr';
        const state=row.archived?'مؤرشف':row.status==='published'?'منشور':row.status==='planned'||row.status==='draft'?'مسودة':row.status==='archived'?'مؤرشف':row.is_active===true?'نشط':row.is_active===false?'غير نشط':'';
        const ancestor=row.level_key||row.term_key||row.course_key;
        const related=ancestor&&parents[k]?data[parents[k]].find(p=>p.key===ancestor):null;
        meta.textContent=[related?related.title:ancestor,state].filter(Boolean).join(' · ');
        li.append(title,meta,code);
        if(row.editable===true&&Number.isInteger(row.revision)&&D.has('changeAcademicNode')) {
          const actions=document.createElement('div');actions.className='academic-row-actions';
          function button(action,label,handler) {
            const b=document.createElement('button');b.type='button';b.className='btn btn-sm';b.dataset.academicAction=action;
            b.textContent=label;b.addEventListener('click',handler);actions.append(b);return b;
          }
          if(!row.archived) {
            button('edit','تعديل',()=>{
              if(writing||loading||uncertain||li.querySelector('.academic-inline-edit'))return;
              const editor=document.createElement('form');editor.className='academic-inline-edit';
              const nameLabel=document.createElement('label'), input=document.createElement('input');nameLabel.textContent='الاسم الجديد';
              input.required=true;input.maxLength=160;input.value=row.title;nameLabel.append(input);editor.append(nameLabel);
              const orderLabel=document.createElement('label'), position=document.createElement('input');
              orderLabel.textContent='الترتيب';position.type='number';position.min='0';position.max='100000';position.required=true;
              position.value=String(row.sort_order??0);orderLabel.append(position);if(k!=='term')editor.append(orderLabel);
              const save=document.createElement('button');save.type='submit';save.className='btn btn-primary';save.dataset.academicAction='save';save.textContent='حفظ التعديل';
              const cancel=document.createElement('button');cancel.type='button';cancel.className='btn';cancel.textContent='إلغاء';
              cancel.addEventListener('click',()=>editor.remove());editor.append(save,cancel);li.append(editor);input.focus();
              editor.addEventListener('submit',event=>{
                event.preventDefault();if(!editor.reportValidity())return;
                change(row,k,'edit',input.value,position.value);
              });
            });
            button('archive','أرشفة المسودة',()=>change(row,k,'archive'));
          }else button('restore','استرجاع المسودة',()=>change(row,k,'restore'));
          li.append(actions);
        }else{
          const note=document.createElement('small');note.textContent='للعرض فقط';li.append(note);
        }
        ul.append(li);
      });list.append(ul);syncControls();
    }
    async function change(row,k,action,title,sortOrder) {
      if(writing||loading||uncertain||!data||!connected())return;
      let request;
      try {request=makeChange({kind:k,key:row.key,revision:row.revision,action,title,sortOrder});}
      catch(error){status('save-status',errorText(error,false));return;}
      writing=true;syncControls();status('save-status','جاري الحفظ…');
      let saved=false;
      try {
        const result=await D.call('changeAcademicNode',request);
        if(!result||result.key!==request.key||result.kind!==k||result.revision!==request.revision+1)throw new Error('Invalid change response');
        saved=true;
        status('save-status',action==='edit'?'تم حفظ التعديل.':action==='archive'?'تمت الأرشفة بدون حذف.':'تم استرجاع المسودة.');
      }catch(error){
        if(!['42501','22023','55000','23514','PGRST202','42883','UNAVAILABLE'].includes(error&&error.code))uncertain=true;
        status('save-status',errorText(error,true));
      }finally{writing=false;if(connected()){syncControls();if(saved)await load();}}
    }
    async function load() {
      if(loading||writing||!connected())return;
      loading=true;data=null;syncControls();renderList();
      status('load-status','جاري تحميل الهيكل الأكاديمي…');
      try {
        const rows=await Promise.all(kinds.map(k=>readAll(D.call,k)));
        if(!connected())return;
        data=Object.fromEntries(kinds.map((k,i)=>[k,rows[i]]));uncertain=false;
        status('load-status','تم تحميل الهيكل الأكاديمي.');
      } catch(error) {status('load-status',errorText(error,false));}
      finally {loading=false;if(connected()){setParents();renderList();syncControls();}}
    }
    kind.addEventListener('change',()=>{form.reset();search.value='';status('save-status','');setParents();renderList();});
    parent.addEventListener('change',syncControls);
    search.addEventListener('input',renderList);
    refresh.addEventListener('click',load);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(writing||loading||uncertain||!data||el('submit').disabled||!form.reportValidity())return;
      let request;
      try {
        if(kind.value!=='term'&&!key.value.trim())key.value=suggestKey(name.value,kind.value,root.crypto.randomUUID());
        request=makeRequest({kind:kind.value,title:name.value,key:key.value,parentKey:parent.value,termNumber:number.value,sortOrder:order.value});
      }catch(error){status('save-status',errorText(error,false));return;}
      writing=true;syncControls();status('save-status','جاري الحفظ…');
      let saved=false;
      try {
        const result=await D.call('createAcademicNode',request);
        if(!result||result.kind!==request.kind||typeof result.key!=='string'||!result.key)throw new Error('Invalid create response');
        saved=true;
        if(connected()){form.reset();status('save-status','تمت الإضافة. لم يتم نشر محتوى جديد للطلاب.');}
      }catch(error){
        const known=['42501','23505','23503','22023','23514','55000','PGRST202','42883','UNAVAILABLE'].includes(error&&error.code);
        if(!known)uncertain=true;
        status('save-status',errorText(error,true));
      }finally {writing=false;if(connected()){syncControls();if(saved)await load();}}
    });
    setParents();renderList();load();
  }
  root.AdminAcademic={render,makeRequest,makeChange,suggestKey,readAll,errorText};
})(window);
