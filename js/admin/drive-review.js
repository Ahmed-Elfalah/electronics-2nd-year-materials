(function (root) {
  'use strict';
  const kinds = {
    new_file:'ملف جديد', new_folder:'مجلد جديد', move_candidate:'نقل محتمل',
    rename_candidate:'تغيّر الاسم', duplicate_review:'تكرار محتمل',
    not_observed_review:'لم يظهر في الفحص', content_change_candidate:'تغيّر المحتوى',
    shared_identity_review:'أكثر من مرجع', unsupported_review:'نوع غير مدعوم'
  };
  const decisions = {pending:'بانتظار المراجعة', reviewed:'تمت المراجعة', deferred:'مؤجل', approved:'معتمد مبدئيًا', applied:'طُبّق على المسودة', restored:'تمت الاستعادة'};
  const actions = {pending:'إعادة للمراجعة', reviewed:'تسجيل المراجعة', deferred:'تأجيل'};
  const size = 20;
  const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{10,150}$/.test(id);
  function check(ok) { if (!ok) throw Error('Invalid review data'); }

  function validatePage(page, scope, cursor) {
    check(page?.snapshot_id === scope.snapshot_id && page.generation === scope.generation &&
      page.complete === scope.complete && typeof page.current === 'boolean' &&
      Array.isArray(page.items) && page.items.length <= size + 1);
    for (const row of page.items) {
      const d = row.details;
      check(typeof row.id === 'string' && /^[1-9]\d{0,18}$/.test(row.id) &&
        BigInt(row.id) > BigInt(cursor) && BigInt(row.id) <= 9223372036854775807n &&
        Number.isSafeInteger(row.revision) && row.revision > 0 &&
        typeof row.decision === 'string' && Object.hasOwn(decisions,row.decision) &&
        typeof row.kind === 'string' && Object.hasOwn(kinds,row.kind) &&
        validId(row.drive_id) && d?.driveId === row.drive_id && d.type === row.kind &&
        (scope.complete || row.kind !== 'not_observed_review'));
      for (const id of [d.from,d.to,d.parentId,d.priorParentId,d.folderId]) check(id == null || validId(id));
      for (const name of [d.name,d.priorName]) check(name == null || typeof name === 'string');
      if (row.kind === 'move_candidate') check(validId(d.from) && validId(d.to) && (!d.parentId || d.to === d.parentId));
      if (d.resourceKeys != null) check(Array.isArray(d.resourceKeys) && d.resourceKeys.every(k => typeof k === 'string'));
      if (d.peers != null) check(Array.isArray(d.peers) && d.peers.length <= 2 &&
        d.peers.every(p => validId(p.id) && p.id !== row.drive_id && ['md5','sha256'].includes(p.algorithm)
          && Number.isSafeInteger(p.count) && p.count >= 2 && typeof p.name === 'string'));
      cursor = row.id;
    }
  }

  // Display every exact match. Catalog ancestry never proves a Drive move.
  function catalogPaths(registry, id) {
    if (!validId(id) || !registry) return [];
    return registry.getAllResources().filter(x => x.driveId === id).map(x => {
      const term = registry.getTerm(x.termKey);
      const level = registry.getLevels().find(l => l.key === term?.levelKey);
      const trail = [], visited = new Set();
      for (let node=x; node && node.type !== 'root'; node=registry.getResourceById(node.parentKey)) {
        if (visited.has(node.id)) return '';
        visited.add(node.id);
        trail.unshift(node.title || node.name || node.id);
      }
      return [level?.name,term?.name,...trail].filter(Boolean);
    }).filter(Boolean);
  }

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function button(title, run, primary=false) {
    const el = node('button',title,primary ? 'btn btn-primary' : 'btn');
    el.type = 'button';
    el.onclick = run;
    return el;
  }
  function select(label, choices) {
    const el = node('select');
    el.setAttribute('aria-label',label);
    for (const [value,title] of Object.entries(choices)) el.add(new Option(title,value));
    return el;
  }
  function line(parent, label, value, ltr=false) {
    const p = node('p',label + ' ');
    const text = node('bdi',value);
    text.dir = ltr ? 'ltr' : 'auto';
    p.append(text);
    parent.append(p);
  }
  function evidence(row) {
    const d = row.details, box = node('div',null,'dr-info');
    const heading = node('h3');
    heading.append(node('span',kinds[row.kind],'dr-kind'),node('bdi',d.name || d.priorName || row.drive_id));
    box.append(heading);
    const more = node('details');
    more.append(node('summary','معرّفات الملف والمجلدات'));
    line(more,'Drive',row.drive_id,true);
    if (d.resourceKeys?.length) line(more,'مفاتيح المنصة',d.resourceKeys.join(' · '),true);
    function location(label,id,ancestor) {
      const paths = catalogPaths(root.ResourceRegistry,id);
      const fallback = !paths.length && catalogPaths(root.ResourceRegistry,ancestor);
      if (id) line(more,label,id,true);
      function trail(path, prefix) {
        const p = node('p',prefix + ' ');
        for (const part of path) {
          if (p.childElementCount) p.append(' / ');
          p.append(node('bdi',part));
        }
        box.append(p);
      }
      if (paths.length) paths.forEach(p => trail(p,label));
      else if (fallback.length) fallback.forEach(p => trail(p,label + ' (أقرب مجلد مسجّل)'));
      else line(box,label,'غير مرتبط بالكتالوج');
    }
    if (row.kind === 'rename_candidate' && d.priorName) line(box,'الاسم السابق',d.priorName);
    if (row.kind === 'move_candidate') location('من',d.from);
    if (row.kind === 'not_observed_review') {
      location('الموقع السابق',d.priorParentId);
      box.append(node('p','غياب الملف عن الفحص لا يعني حذفه.'));
    } else location(row.kind === 'move_candidate' ? 'إلى' : 'الموقع',d.parentId || d.to,d.folderId);
    for (const peer of d.peers || []) {
      line(box,'تطابق الحجم وبصمة ' + peer.algorithm.toUpperCase() + ' ضمن ' + peer.count + ' ملفات مع',peer.name);
      line(more,'النسخة المحتملة',peer.id,true);
      location('موقع النسخة',peer.parentId,peer.folderId);
    }
    box.append(more);
    return box;
  }

  function render(main) {
    const api = root.AdminData;
    const view = node('section',null,'drive-review');
    const scopeSelect = select('نطاق الفحص',{});
    const refresh = button('تحديث النتائج',loadScopes);
    const summary = node('div',null,'dr-summary');
    const controls = node('div',null,'dr-bar');
    const stamp = node('strong');
    const scan = button('بدء فحص',requestScan,true);
    const progress = node('p');
    const monitor = node('div',null,'dr-monitor');
    function renderSchedule(s) {
      monitor.replaceChildren();
      if(!s) { monitor.append(node('p','الجدولة غير مهيأة لهذا النطاق.')); return; }
      const date=value=>value ? new Date(value).toLocaleString('ar-EG') : 'لم يُسجّل بعد';
      const heading=!s.enabled?'الجدولة معطّلة':s.blocked?'الجدولة متوقفة للمراجعة':'فحص تلقائي كل '+s.minutes+' دقيقة';
      monitor.append(node('strong',heading));
      if(s.enabled && s.late) monitor.append(node('p','لم تصل إشارة حديثة من عامل المزامنة.','dr-error'));
      if(s.active) monitor.append(node('p',s.active==='scheduled'?'طلب مجدول':'طلب يدوي'));
      if(s.reason) {
        const reason=['HTTP_401','HTTP_403'].includes(s.reason)?'راجع صلاحيات الوصول':
          s.blocked?'راجع إعدادات الفحص':'تعذّر الاتصال أو انتهت المهلة';
        monitor.append(node('p',reason+' · '+s.reason,'dr-error'));
      }
      line(monitor,'آخر فحص ناجح',date(s.lastSuccess));
      if(s.lastEnd) line(monitor,'آخر محاولة',date(s.lastEnd));
      if(s.due) line(monitor,s.retries?'إعادة المحاولة '+s.retries+' من 2':'الفحص التالي',date(s.due));
    }
    const labels = {
      idle:'', queued:'الفحص في قائمة الانتظار. حدّث النتائج لمتابعته.',
      running:'الفحص جارٍ. حدّث النتائج لمتابعته.', complete:'اكتمل الفحص اليدوي.',
      partial:'تعذّر فحص بعض العناصر. أعد الفحص قبل الاعتماد.',
      expired:'انتهت مهلة الفحص. يمكنك طلب فحص جديد.',
      failed:'تعذّر إكمال الفحص. النتائج السابقة محفوظة. أعد المحاولة.'
    };
    controls.append(scopeSelect,stamp,refresh,scan);
    const warning = node('p');
    summary.append(controls,progress,monitor,node('p','الاعتماد يسبق التطبيق على المسودة. لن تتغير ملفات Drive أو المواد المنشورة للطلاب.'),warning);
    const status = node('p',null,'dr-status');
    status.setAttribute('role','status');
    status.tabIndex = -1;
    const state = select('حالة المراجعة',{'':'كل الحالات',...decisions});
    const type = select('نوع التغيير',{'':'كل التغييرات',...kinds});
    const filters = node('div',null,'dr-bar');
    const count = node('strong');
    filters.append(count,state,type);
    const list = node('div',null,'dr-list');
    const pager = node('div',null,'dr-bar');
    const history=node('div',null,'dr-list');
    const tools=node('div',null,'dr-bar');
    const selected=new Set();
    const batch=button('تطبيق المحدد',()=>execute(null),true);
    const log=button('سجل العمليات',()=>showHistory(null));
    tools.append(log,batch);
    view.append(summary,status,tools,history,filters,list,pager);
    async function showHistory(before) {
      if(busy || !scope) return;
      lock(true);
      try {
        const data=await api.call('driveHistory',scope.scope_key,before);
        check(Array.isArray(data) && data.length<=11);
        history.replaceChildren(button('إغلاق السجل',()=>history.replaceChildren()));
        if(!data.length) history.append(node('p','لا توجد عمليات سابقة.'));
        for(const op of data.slice(0,10)) {
          const detail=node('details');
          const date=t=>new Date(t).toLocaleString('ar-EG');
          detail.append(node('summary','عملية '+op.operation+' · فحص '+op.generation+' · '+date(op.applied_at)+' · '+op.items.length+' عناصر'));
          for(const item of op.items) line(detail,kinds[item.kind],(item.priorTitle && item.priorTitle!==item.title ? item.priorTitle+' ← ' : '')+item.title+' · '+item.driveId);
          history.append(detail);
          if(op.restored_at) detail.append(node('p','تمت الاستعادة · '+date(op.restored_at)));
          else detail.append(button('استعادة العملية بالكامل',()=>execute(op)));
        }
        if(before) history.append(button('الأحدث',()=>showHistory(null)));
        if(data.length>10) history.append(button('عمليات أقدم',()=>showHistory(data[9].operation)));
      } catch(err) { history.replaceChildren(); failure(err); }
      finally {lock(false);}
    }
    async function execute(op) {
      if(busy || locked || !view.isConnected) return;
      const rows=op?op.items:[...selected];
      if(!op && rows.length<2) return;
      if(!root.confirm((op?'استعادة العملية '+op.operation:'تطبيق المجموعة على المسودة')+'؟\\n'+
        rows.map(x=>op?x.title:x.details.name).join('\\n'))) return;
      lock(true);
      try {
        const result=op ? await api.call('restoreDriveOperation',scope.scope_key,op.operation)
          : await api.call('applyDriveBatch',scope.snapshot_id,rows.map(({id,revision})=>({id,revision})));
        check(result?.count===rows.length && (op?result.operation===op.operation:result.operation));
        lock(false);
        await loadScopes();
        if(!locked) message((op?'تمت استعادة العملية ':'تم تطبيق العملية ')+result.operation+' · '+result.count+' عناصر');
      } catch(err) {
        failure(err,true);
        if(['55000','40001','23505','23514','22023'].includes(err?.code))
          message('لم يتغيّر أي عنصر. راجع التعارضات وترتيب المجلدات وحدّث النتائج.',true);
      } finally {lock(false);}
    }
    main.replaceChildren(view);
    let scopes = [], scope, page, cursors, busy = false, locked = true;
    function message(text, error=false) {
      status.textContent = text;
      status.classList.toggle('dr-error',error);
    }
    function lock(value) {
      busy = value;
      view.setAttribute('aria-busy',String(value));
      for (const el of view.querySelectorAll('button,select,input')) {
        const blocked = locked && (list.contains(el) || (page?.current && pager.contains(el)));
        el.disabled = value || blocked || (locked && (tools.contains(el) || history.contains(el))) || (el===batch && selected.size<2) || (el===scan && ['queued','running'].includes(scope?.manual)) || (el === scopeSelect && !scopeSelect.options.length);
      }
    }
    async function requestScan() {
      if (busy || scan.disabled || !scope) return;
      lock(true);
      message('جارٍ إرسال طلب الفحص…');
      try {
        const result=await api.call('requestDriveScan',scope.scope_key,scope.generation);
        check(result?.id && ['queued','running'].includes(result.state));
      } catch (err) {
        failure(err);
        if (!['40001','42501','55000'].includes(err?.code))
          message('لم نتأكد من استلام طلب الفحص. حدّث النتائج قبل المحاولة من جديد.',true);
        scan.hidden=true;
        lock(false);
        return;
      }
      lock(false);
      await loadScopes();
    }
    function clear() {
      tools.hidden=true; history.replaceChildren(); selected.clear();
      list.replaceChildren();
      pager.replaceChildren();
      filters.hidden = true;
      locked = true;
    }
    function failure(err, writing=false) {
      locked = true;
      if (err?.code === '42501') {
        clear();
        scopeSelect.replaceChildren();
        scan.hidden=true; progress.textContent=''; monitor.replaceChildren();
        stamp.textContent = warning.textContent = '';
        message('تعذّر تأكيد صلاحية المشرف. سجّل الدخول من جديد.',true);
      } else if (['40001','55000'].includes(err?.code)) {
        message('تغيّرت النتائج أو عدّل مشرف آخر القرار. حدّث النتائج قبل المتابعة.',true);
      } else {
        message(writing ? 'لم نتأكد من حفظ القرار. حدّث النتائج للتحقق قبل تكرار المحاولة.' :
          'تعذّر تحميل نتائج موثوقة. حدّث النتائج للمحاولة من جديد.',true);
      }
      if (view.isConnected) status.focus();
    }

    async function decide(row, choice) {
      if (busy || locked || !view.isConnected || !page.current) return;
      lock(true);
      message('جارٍ حفظ القرار…');
      try {
        const result = ['applied','restored'].includes(choice)
          ? await api.call('applyDriveChange',scope.snapshot_id,row.id,row.revision,choice==='restored')
          : choice==='approved'
          ? await api.call('approveDriveProposal',scope.snapshot_id,row.id,row.revision)
          : await api.call('reviewDriveProposal',scope.snapshot_id,row.id,row.revision,choice);
        check(result?.id === row.id && result.decision === choice && result.revision === row.revision + 1);
        row.decision = choice;
        row.revision = result.revision;
        draw();
        message('حُفظ القرار · ' + decisions[choice]);
        status.focus({preventScroll:true});
      } catch (err) {
        failure(err,true);
        if (['55000','23505','23514','22023'].includes(err?.code))
          message('تعذّر التنفيذ. للتراجع الجماعي استخدم سجل العمليات. راجع ربط المجلد والأسماء والعناصر التابعة ثم حدّث النتائج.',true);
      }
      finally { lock(false); }
    }
    function draw() {
      selected.clear();
      tools.hidden=false;
      history.replaceChildren();
      batch.textContent='تطبيق المحدد (0)';
      const rows = page.items.slice(0,size);
      const shown = rows.filter(r => (!state.value || state.value === r.decision) && (!type.value || type.value === r.kind));
      count.textContent = 'نتائج الصفحة · ' + shown.length + ' من ' + rows.length;
      filters.hidden = !rows.length;
      list.replaceChildren();
      if (!shown.length) list.append(node('p',rows.length ? 'لا توجد نتائج مطابقة في هذه الصفحة.' : 'لا توجد تغييرات مسجّلة في هذا الفحص.'));
      for (const row of shown) {
        const article = node('article');
        const side = node('div',null,'dr-choice');
        side.append(node('strong',decisions[row.decision],'dr-' + row.decision));
        if (page.current && scope.complete && ['idle','complete'].includes(scope.manual) && row.decision==='reviewed') {
          side.append(button('اعتماد التغيير',() => {
            if (root.confirm('اعتماد هذا التغيير للمراجعة النهائية؟ لن يتم نشر أو تعديل أي ملف.')) decide(row,'approved');
          },true));
        }
        const restore=row.decision==='applied';
        if (restore || (page.current && scope.complete && row.decision==='approved' &&
            ['idle','complete'].includes(scope.manual) &&
            ['new_file','new_folder','move_candidate','rename_candidate'].includes(row.kind))) {
          if(!restore) {
            const label=node('label','تحديد للمجموعة ');
            const input=node('input'); input.type='checkbox';
            input.onchange=()=>{
              if(input.checked) selected.add(row); else selected.delete(row);
              batch.textContent='تطبيق المحدد ('+selected.size+')';
              lock(busy);
            };
            label.append(input);side.append(label);
          }
          const label=restore?'استعادة الحالة السابقة':'تطبيق على المسودة';
          side.append(button(label,()=>{
            if (root.confirm(label+' — '+(row.details.name || row.drive_id)+'؟')) decide(row,restore?'restored':'applied');
          },true));
        }
        if (page.current && !['applied','restored'].includes(row.decision)) for (const [key,label] of Object.entries(actions)) {
          if (row.decision !== key) side.append(button(label,() => decide(row,key),key === 'reviewed'));
        }
        article.append(evidence(row),side);
        list.append(article);
      }
      pager.replaceChildren();
      if (cursors.length > 1) pager.append(button('السابق',() => { cursors.pop(); loadPage(); }));
      if (cursors.length > 1 || page.items.length > size) pager.append(node('span','صفحة ' + cursors.length));
      if (page.items.length > size) pager.append(button('التالي',() => { cursors.push(rows.at(-1).id); loadPage(); }));
      lock(busy);
    }
    async function loadPage() {
      clear();
      if (!scope.snapshot_id) { message('لم يُسجّل فحص لهذا النطاق بعد.'); return; }
      lock(true);
      message('جارٍ تحميل التغييرات…');
      try {
        const cursor = cursors.at(-1);
        page = await api.call('listDriveReview',scope.snapshot_id,cursor,size+1);
        validatePage(page,scope,cursor);
        locked = !page.current;
        draw();
        message(locked ? 'هذا الفحص قديم ومتاح للقراءة فقط. حدّث النتائج لعرض أحدث فحص.' : '',locked);
      } catch (err) { clear(); failure(err); }
      finally { lock(false); }
    }
    function choose() {
      scope = scopes.find(x => x.scope_key === scopeSelect.value);
      renderSchedule(scope.schedule);
      scan.hidden=!Object.hasOwn(labels,scope.manual);
      progress.textContent=scan.hidden?'':scope.manual==='complete' && scope.schedule?.lastEnd?'اكتمل الفحص.':labels[scope.manual];
      scan.textContent=['failed','expired','partial'].includes(scope.manual)?'إعادة الفحص':'بدء فحص';
      cursors = ['0'];
      state.value = type.value = '';
      stamp.textContent = scope.snapshot_id ? 'فحص ' + scope.generation + ' · ' +
        new Date(scope.captured_at).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'}) +
        (scope.complete ? ' · مكتمل' : ' · جزئي') : '';
      warning.textContent = scope.complete === false ? 'الفحص غير مكتمل. تظهر التغييرات المرصودة فقط، ولا يمكن استنتاج غياب أي ملف.' : '';
      return loadPage();
    }
    async function loadScopes() {
      if (busy) return;
      const previous = scopeSelect.value;
      scan.hidden=true;
      progress.textContent=''; monitor.replaceChildren();
      clear();
      scopeSelect.replaceChildren();
      stamp.textContent = warning.textContent = '';
      lock(true);
      message('جارٍ تحميل نطاقات الفحص…');
      try {
        scopes = await api.call('listDriveReviewScopes');
        check(Array.isArray(scopes) && scopes.every(s => typeof s?.scope_key === 'string' &&
          /^[a-z0-9][a-z0-9_-]{0,79}$/.test(s.scope_key) &&
          (s.snapshot_id === null ? s.generation === 0 && s.complete === null :
            typeof s.snapshot_id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s.snapshot_id) &&
            Number.isSafeInteger(s.generation) && s.generation > 0 && typeof s.complete === 'boolean' &&
            typeof s.captured_at === 'string' && Number.isFinite(Date.parse(s.captured_at)))));
        check(new Set(scopes.map(s => s.scope_key)).size === scopes.length);
        if (!scopes.length) { message('لم يتم إعداد أي نطاق للفحص بعد.'); return; }
        scopes.forEach(s => scopeSelect.add(new Option(s.scope_key,s.scope_key)));
        if (scopes.some(s => s.scope_key === previous)) scopeSelect.value = previous;
        await choose();
      } catch (err) { failure(err); }
      finally { lock(false); }
    }
    scopeSelect.dir = 'ltr';
    scopeSelect.onchange = () => { if (!busy && scopeSelect.value) choose(); };
    state.onchange = type.onchange = draw;
    loadScopes();
  }
  root.AdminDriveReview = {render, catalogPaths, validatePage};
})(window);
