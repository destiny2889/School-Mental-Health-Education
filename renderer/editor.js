(function () {
  'use strict';

  /* ============================================================ 基础工具 */
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toMin(t) { if (!/^\d{1,2}:\d{2}$/.test(t || '')) return 0; var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }

  var ICON_BOOK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 5.5A2.5 2.5 0 0 1 8 3h11v15.5H8a2.5 2.5 0 0 0-2.5 2.5V5.5z"/><path d="M5.5 18.5A2.5 2.5 0 0 1 8 16h11"/><path d="M9.2 7.4h6.2M9.2 10.6h4.6"/></svg>';

  /* 与便签里的记录选项保持一致（保存时主进程还会再做一次白名单整理） */
  var REC_OPTS = {
    identity: [{ id: 'student', label: '学生' }, { id: 'teacher', label: '教师' }, { id: 'parent', label: '家长' }, { id: 'other', label: '其他' }],
    method: [{ id: 'face', label: '面谈' }, { id: 'phone', label: '电话' }, { id: 'online', label: '网络' }, { id: 'other', label: '其他' }],
    help: [{ id: 'active', label: '主动求助' }, { id: 'teacher', label: '老师转介' }, { id: 'classmate', label: '同学转介' }, { id: 'parent', label: '家长转介' }, { id: 'other', label: '其他' }],
    problems: [{ id: 'academic', label: '学业困惑' }, { id: 'adolescent', label: '青春期烦恼' }, { id: 'emotion', label: '情绪困惑' }, { id: 'interpersonal', label: '人际交往' }, { id: 'adaptation', label: '适应问题' }, { id: 'family', label: '家庭关系' }, { id: 'behavior', label: '行为习惯' }, { id: 'crisis', label: '危机干预' }, { id: 'sleep', label: '睡眠问题' }, { id: 'career', label: '升学择业' }, { id: 'personality', label: '个性发展' }, { id: 'teacherStudent', label: '师生关系' }, { id: 'anxiety', label: '焦虑倾向' }, { id: 'depression', label: '抑郁倾向' }, { id: 'other', label: '其他' }],
    severity: [{ id: 'general', label: '一般心理问题' }, { id: 'serious', label: '严重心理问题' }, { id: 'neurosis', label: '神经症' }, { id: 'mental', label: '精神类障碍' }],
    situation: [{ id: 'normal', label: '一般情况' }, { id: 'disorder', label: '符合心理障碍' }, { id: 'urgent', label: '紧急情况' }, { id: 'danger', label: '危险情况' }],
    advice: [{ id: 'end', label: '结束辅导' }, { id: 'continue', label: '继续辅导' }, { id: 'observe', label: '追踪观察' }, { id: 'refer', label: '转介' }]
  };
  var TIPS = {
    first: '首次记录卡：用于第一次辅导，含主诉、已有评估或诊断、评估、求助方式、问题类型等；保存后可在「辅导记录」里按学校模板导出 Word（一页）。',
    follow: '追踪跟进卡：用于第 2 次及之后的跟进，含起止时间、本次辅导作业、下次辅导计划等；保存后可在「辅导记录」里按学校模板导出 Word（一页）。'
  };
  var PH = {
    chiefComplaint: '学生 / 家长 / 班主任反映的主要问题',
    priorAssessment: '心理测量、医院诊断等（没有可留空）',
    assessment: '心理与精神障碍症状评估、危险性评估',
    selfNarrative: { first: '学生自己怎么说、主要困扰是什么', follow: '学生自己怎么说、期间有什么变化' },
    analysis: { first: '诱因、维持因素，家庭 / 学校 / 个人等方面', follow: '问题背后的原因、本次新发现' },
    process: { first: '谈了什么、用了什么方法、学生反应如何', follow: '谈了什么、用了什么方法、学生反应如何' },
    effect: { first: '学生状态变化、本次达成什么', follow: '学生状态变化、本次达成什么' },
    homework: '留给学生的练习或小任务',
    nextPlan: '下一步辅导重点或转介建议'
  };

  var mode = 'new', recId = null, data = {}, dirty = false, saving = false, confirmCb = null;
  var root = $('#edRoot');

  function toast(msg) {
    var host = $('#edToast'); if (!host) return;
    var d = document.createElement('div'); d.className = 'ed-toast'; d.textContent = msg;
    host.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
  }
  function markDirty() { dirty = true; }

  function autoGrow(ta, max) {
    if (!ta) return;
    ta.style.height = 'auto';
    var full = ta.scrollHeight, mh = max || 440;
    ta.style.height = Math.max(96, Math.min(full, mh)) + 'px';
    ta.style.overflowY = full > mh ? 'auto' : 'hidden';
  }
  function autoGrowAll() { $all('#edRoot textarea[data-rf]').forEach(function (ta) { autoGrow(ta, 440); }); }

  /* 把表单当前值收回 data（选项等不在 DOM 字段里的保留） */
  function collect() {
    var d = Object.assign({}, data);
    $all('#edRoot [data-rf]').forEach(function (el) {
      var k = el.getAttribute('data-rf');
      if (k === 'sessionNo') d[k] = Math.max(1, Math.min(999, parseInt(el.value, 10) || 1));
      else d[k] = el.value;
    });
    data = d;
    return d;
  }

  function syncOtherRows() {
    $all('#edRoot .rf-other[data-other-for]').forEach(function (row) {
      var k = row.getAttribute('data-other-for'), on;
      if (k === 'identity') on = data.identity === 'other';
      else if (k === 'method') on = data.method === 'other';
      else on = Array.isArray(data[k]) && data[k].indexOf('other') >= 0;
      row.classList.toggle('show', on);
    });
  }
  function phOf(k) { var p = PH[k]; if (!p) return ''; if (typeof p === 'string') return p; return p[data.type === 'follow' ? 'follow' : 'first']; }

  function applyType() {
    var follow = data.type === 'follow';
    root.classList.toggle('mode-first', !follow);
    root.classList.toggle('mode-follow', follow);
    $all('#edRoot .ed-type button').forEach(function (b) { b.classList.toggle('on', (b.getAttribute('data-v') === 'follow') === follow); });
    var tip = $('#edTypeTip'); if (tip) tip.textContent = follow ? TIPS.follow : TIPS.first;
    $all('#edRoot textarea[data-rf]').forEach(function (ta) {
      var k = ta.getAttribute('data-rf'); if (!PH[k]) return;
      ta.setAttribute('placeholder', phOf(k));
    });
    autoGrowAll();
  }

  /* ============================================================ 渲染 */
  function chipGroup(k, group, sel) {
    return '<div class="chips" data-chips="' + k + '">' + REC_OPTS[group].map(function (o) {
      var on = sel.indexOf(o.id) >= 0;
      return '<button type="button" class="rchip' + (on ? ' on' : '') + '" data-act="chip" data-k="' + k + '" data-v="' + o.id + '">' + esc(o.label) + '</button>';
    }).join('') + '</div>';
  }
  function ef(labelHtml, inner, cls, key) {
    return '<div class="ef' + (cls ? ' ' + cls : '') + '"' + (key ? ' data-ef="' + key + '"' : '') + '><span class="efl">' + labelHtml + '</span>' + inner + '<span class="ed-err"></span></div>';
  }
  function inp(k, ph, attrs) {
    return '<input class="ed-inp" data-rf="' + k + '" value="' + esc(data[k] || '') + '" placeholder="' + esc(ph || '') + '"' + (attrs || '') + '>';
  }
  function ta(k) {
    return '<textarea class="ed-inp" data-rf="' + k + '" placeholder="' + esc(phOf(k)) + '">' + esc(data[k] || '') + '</textarea>';
  }
  function otherRow(forKey, inputKey, ph, forCls) {
    var vals = forKey === 'identity' ? [data.identity] : forKey === 'method' ? [data.method] : (Array.isArray(data[forKey]) ? data[forKey] : []);
    var on = vals.indexOf('other') >= 0;
    return '<div class="ef full rf-other' + (forCls ? ' ' + forCls : '') + (on ? ' show' : '') + '" data-other-for="' + forKey + '">' +
      '<span class="efl">其他说明 <span class="opt">选“其他”时填写</span></span>' +
      '<input class="ed-inp" data-rf="' + inputKey + '" value="' + esc(data[inputKey] || '') + '" placeholder="' + esc(ph || '') + '" maxlength="50"></div>';
  }

  function render() {
    var follow = data.type === 'follow';
    var h = '';
    h += '<header class="ed-topbar">';
    h += '<div class="ed-brand"><div class="ed-logo">' + ICON_BOOK + '</div><div><div class="ed-title">' + (mode === 'edit' ? '编辑辅导记录' : '写辅导记录') +
      '</div><div class="ed-sub">按学校记录卡填写 · 保存后自动关闭本窗口</div></div></div>';
    h += '<div class="ed-type" role="tablist"><button type="button" data-act="type" data-v="first" class="' + (!follow ? 'on' : '') + '">首次记录卡</button>' +
      '<button type="button" data-act="type" data-v="follow" class="' + (follow ? 'on' : '') + '">追踪跟进卡</button></div>';
    h += '<div class="ed-actions">' + (mode === 'edit' ? '<button type="button" class="btn danger" data-act="del">删除</button>' : '') +
      '<button type="button" class="btn gho" data-act="cancel">取消</button>' +
      '<button type="button" class="btn pri" data-act="save">' + (mode === 'edit' ? '保存修改' : '保存记录') + '</button></div>';
    h += '</header>';

    h += '<main class="ed-body">';
    h += '<div class="ed-tip"><span id="edTypeTip">' + esc(follow ? TIPS.follow : TIPS.first) + '</span></div>';

    /* 基本信息 */
    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>基本信息</h3><div class="ed-grid">';
    h += ef('姓名 <b class="req">*</b>', inp('studentName', '学生姓名（或代号）', ' maxlength="20"'), '', 'studentName');
    h += ef('性别', '<select class="ed-inp" data-rf="gender"><option value="女"' + (data.gender === '女' ? ' selected' : '') + '>女</option><option value="男"' + (data.gender === '男' ? ' selected' : '') + '>男</option></select>');
    h += ef('年龄', inp('age', '如 14', ' maxlength="6" inputmode="numeric"'));
    h += ef('班级', inp('cls', '如 七年级3班', ' maxlength="20"'));
    h += ef('班主任', inp('headTeacher', '班主任姓名', ' maxlength="20"'));
    h += ef('健康状况', inp('health', '如 良好 / 需关注', ' maxlength="30"'));
    h += ef('辅导老师', inp('counselor', '辅导老师姓名', ' maxlength="20"'));
    h += ef('辅导日期 <b class="req">*</b>', '<input type="date" class="ed-inp" data-rf="date" value="' + esc(data.date || '') + '">', '', 'date');
    h += ef('节次', inp('slotName', '如 第3节 / 晚修1', ' maxlength="12"'), 'for-first');
    h += ef('起止时间', '<div class="ed-timerow"><input type="time" class="ed-inp" data-rf="start" value="' + esc(data.start || '') + '"><span class="tsep">至</span><input type="time" class="ed-inp" data-rf="end" value="' + esc(data.end || '') + '"></div>', 'for-follow w2');
    h += ef('咨询时长', inp('duration', '如 45分钟', ' maxlength="12"'));
    h += ef('咨询次数', '<span class="ed-sn">第 <input type="number" class="ed-inp" data-rf="sessionNo" min="1" max="999" value="' + esc(data.sessionNo || 1) + '"> 次</span>');
    h += '</div></section>';

    /* 身份与方式 */
    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>身份与方式</h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">身份</span>' + chipGroup('identity', 'identity', [data.identity || 'student']) + '</div>';
    h += otherRow('identity', 'identityOther', '如 宿舍管理员');
    h += '<div class="ef full"><span class="efl">辅导方式</span>' + chipGroup('method', 'method', [data.method || 'face']) + '</div>';
    h += otherRow('method', 'methodOther', '方式选“其他”时填写');
    h += ef('联系电话 <span class="opt">选填</span>', inp('phone', '家长或学生联系电话', ' maxlength="40"'), 'for-first');
    h += ef('备注 <span class="opt">选填</span>', inp('memo', '本次辅导备注', ' maxlength="120"'), 'for-follow w2');
    h += '</div></section>';

    /* 谈话内容 */
    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>谈话内容</h3><div class="ed-grid">';
    h += ef('主诉', ta('chiefComplaint'), 'full for-first');
    h += ef('已有评估或诊断', ta('priorAssessment'), 'full for-first');
    h += ef('评估', ta('assessment'), 'full for-first');
    h += ef('学生自述', ta('selfNarrative'), 'full');
    h += ef('原因分析', ta('analysis'), 'full');
    h += ef('辅导过程', ta('process'), 'full');
    h += ef('辅导效果', ta('effect'), 'full');
    h += ef('本次辅导作业', ta('homework'), 'full for-follow');
    h += ef('下次辅导计划', ta('nextPlan'), 'full for-follow');
    h += '</div></section>';

    /* 分类与评估 */
    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>分类与评估</h3><div class="ed-grid">';
    h += '<div class="ef full for-first"><span class="efl">求助方式 <span class="opt">可多选</span></span>' + chipGroup('helpSource', 'help', data.helpSource || []) + '</div>';
    h += otherRow('helpSource', 'helpOther', '求助方式选“其他”时填写', 'for-first');
    h += '<div class="ef full for-first"><span class="efl">问题类型 <span class="opt">可多选</span></span>' + chipGroup('problemTypes', 'problems', data.problemTypes || []) + '</div>';
    h += otherRow('problemTypes', 'problemOther', '问题类型选“其他”时填写', 'for-first');
    h += '<div class="ef full for-first"><span class="efl">问题程度</span>' + chipGroup('severity', 'severity', [data.severity || '']) + '</div>';
    h += '<div class="ef full for-first"><span class="efl">情况</span>' + chipGroup('situation', 'situation', [data.situation || '']) + '</div>';
    h += '<div class="ef full"><span class="efl">处理意见</span>' + chipGroup('advice', 'advice', [data.advice || '']) + '</div>';
    h += '</div></section>';

    /* 签名 */
    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>签名</h3><div class="ed-grid">';
    h += ef('辅导老师签名', inp('signature', '签名（可填姓名）', ' maxlength="20"'));
    h += ef('签名日期', '<input type="date" class="ed-inp" data-rf="signDate" value="' + esc(data.signDate || '') + '">');
    h += '</div></section>';

    h += '<div class="ed-end"><span class="ed-hint">提示：按 Ctrl + S 可直接保存；保存后窗口自动关闭并回到便签。</span><span class="sp"></span>' +
      '<button type="button" class="btn gho" data-act="cancel">取消</button>' +
      '<button type="button" class="btn pri" data-act="save">' + (mode === 'edit' ? '保存修改' : '保存记录') + '</button></div>';
    h += '</main>';

    root.className = 'ed-root ' + (follow ? 'mode-follow' : 'mode-first');
    root.innerHTML = h;
    syncOtherRows();
    autoGrowAll();
  }

  /* ============================================================ 交互 */
  root.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn || !root.contains(btn)) return;
    var act = btn.getAttribute('data-act');
    if (act === 'type') {
      collect();
      data.type = btn.getAttribute('data-v') === 'follow' ? 'follow' : 'first';
      markDirty();
      applyType();
      return;
    }
    if (act === 'chip') {
      collect();
      var k = btn.getAttribute('data-k'), v = btn.getAttribute('data-v');
      if (k === 'identity' || k === 'method') data[k] = v;
      else if (k === 'helpSource' || k === 'problemTypes') {
        if (!Array.isArray(data[k])) data[k] = [];
        var ix = data[k].indexOf(v);
        if (ix >= 0) data[k].splice(ix, 1); else data[k].push(v);
      } else data[k] = data[k] === v ? '' : v;
      var box = btn.parentNode;
      $all('.rchip', box).forEach(function (b) {
        var kk = b.getAttribute('data-k'), vv = b.getAttribute('data-v');
        var on = (kk === 'helpSource' || kk === 'problemTypes') ? (data[kk] || []).indexOf(vv) >= 0 : data[kk] === vv;
        b.classList.toggle('on', on);
      });
      syncOtherRows();
      markDirty();
      return;
    }
    if (act === 'save') { save(); return; }
    if (act === 'cancel') { askCancel(); return; }
    if (act === 'del') { askDelete(); return; }
  });

  root.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('ed-inp')) return;
    markDirty();
    var f = t.closest('.ef'); if (f && f.classList.contains('err')) f.classList.remove('err');
    if (t.tagName === 'TEXTAREA') autoGrow(t, 440);
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('ed-inp')) return;
    markDirty();
    var k = t.getAttribute('data-rf');
    if (k === 'start' || k === 'end') {
      var st = root.querySelector('[data-rf="start"]'), en = root.querySelector('[data-rf="end"]'), du = root.querySelector('[data-rf="duration"]');
      if (st && en && du && !du.value.trim() && /^\d{1,2}:\d{2}$/.test(st.value) && /^\d{1,2}:\d{2}$/.test(en.value)) {
        var mins = toMin(en.value) - toMin(st.value);
        if (mins > 0) du.value = mins + '分钟';
      }
    }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      if (!confirmOpen()) save();
      return;
    }
    if (e.key === 'Escape' && confirmOpen()) { e.preventDefault(); hideConfirm(); }
  });

  /* ============================================================ 弹窗 */
  function showConfirm(opts) {
    var host = $('#edConfirm');
    confirmCb = opts.onOk || null;
    host.innerHTML = '<div class="ed-mask"><div class="ed-dialog" role="dialog" aria-modal="true"><h4>' + esc(opts.title || '请确认') + '</h4><p>' + esc(opts.text || '') +
      '</p><div class="bs"><button type="button" class="btn gho" data-cact="cancel">' + esc(opts.cancelText || '取消') + '</button>' +
      '<button type="button" class="btn ' + (opts.danger ? 'danger' : 'pri') + '" data-cact="ok">' + esc(opts.okText || '确定') + '</button></div></div></div>';
    var f = host.querySelector('[data-cact="' + (opts.focusCancel ? 'cancel' : 'ok') + '"]');
    if (f) f.focus();
  }
  function hideConfirm() { confirmCb = null; var host = $('#edConfirm'); if (host) host.innerHTML = ''; }
  function confirmOpen() { return !!$('#edConfirm .ed-mask'); }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-cact]') : null;
    if (!b) return;
    var act = b.getAttribute('data-cact'), cb = confirmCb;
    if (act === 'cancel') { hideConfirm(); return; }
    hideConfirm();
    if (typeof cb === 'function') cb();
  });

  /* ============================================================ 保存 / 取消 / 删除 */
  function clearFieldErrs() { $all('#edRoot .ef.err').forEach(function (f) { f.classList.remove('err'); }); }
  function showFieldErr(key, msg) {
    clearFieldErrs();
    var f = root.querySelector('[data-ef="' + key + '"]');
    if (f) {
      f.classList.add('err');
      var e = f.querySelector('.ed-err'); if (e) e.textContent = msg;
      var el = f.querySelector('[data-rf="' + key + '"]'); if (el) el.focus();
    }
    toast(msg);
  }
  function setSaving(on) {
    saving = !!on;
    $all('#edRoot [data-act="save"]').forEach(function (b) {
      b.disabled = !!on;
      b.textContent = on ? '正在保存…' : (mode === 'edit' ? '保存修改' : '保存记录');
    });
  }
  function save() {
    if (saving) return;
    var d = collect();
    d.studentName = String(d.studentName || '').trim();
    d.cls = String(d.cls || '').trim();
    if (!d.studentName) { showFieldErr('studentName', '请填写学生姓名'); return; }
    if (!d.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) { showFieldErr('date', '请选择辅导日期'); return; }
    clearFieldErrs();
    setSaving(true);
    window.api.recEditorSave(d).then(function (res) {
      if (!res || !res.ok) { setSaving(false); toast('保存失败：' + ((res && res.msg) || '未知错误')); return; }
      dirty = false;
      toast(res.mode === 'edit' ? '已保存修改' : '已保存辅导记录');
      setTimeout(function () { window.api.recEditorClose(); }, 260);
    }).catch(function (err) {
      setSaving(false);
      toast('保存失败：' + String(err && err.message || err || '未知错误'));
    });
  }
  function askCancel() {
    if (saving) return;
    collect();
    if (!dirty) { window.api.recEditorClose(); return; }
    showConfirm({
      title: '还有没保存的内容', text: '关闭后刚才填写或修改的内容不会保留。确定不保存并关闭吗？',
      okText: '不保存并关闭', cancelText: '继续填写', danger: true, focusCancel: true,
      onOk: function () { window.api.recEditorClose(); }
    });
  }
  function askDelete() {
    if (mode !== 'edit' || !recId) return;
    showConfirm({
      title: '删除这条辅导记录？',
      text: '将删除「' + (data.studentName || '未命名') + '」的这条辅导记录，删除后无法恢复（已导出的 Word 文件不受影响）。',
      okText: '删除', cancelText: '取消', danger: true, focusCancel: true,
      onOk: function () {
        window.api.recEditorDelete().then(function (res) {
          if (!res || !res.ok) { toast((res && res.msg) || '删除失败'); return; }
          dirty = false;
          window.api.recEditorClose();
        });
      }
    });
  }

  /* ============================================================ 载入 */
  function applyInit(init) {
    mode = init.mode === 'edit' ? 'edit' : 'new';
    recId = init.id || null;
    data = Object.assign({
      type: 'first', studentName: '', gender: '女', age: '', cls: '', headTeacher: '', health: '', counselor: '',
      date: '', slotName: '', start: '', end: '', duration: '', sessionNo: 1,
      identity: 'student', identityOther: '', method: 'face', methodOther: '', phone: '', memo: '',
      chiefComplaint: '', priorAssessment: '', assessment: '', selfNarrative: '', analysis: '', process: '', effect: '',
      helpSource: [], helpOther: '', problemTypes: [], problemOther: '', severity: '', situation: '', advice: '',
      homework: '', nextPlan: '', signature: '', signDate: ''
    }, init.data || {});
    if (!Array.isArray(data.helpSource)) data.helpSource = [];
    if (!Array.isArray(data.problemTypes)) data.problemTypes = [];
    data.type = data.type === 'follow' ? 'follow' : 'first';
    if (!data.identity) data.identity = 'student';
    if (!data.method) data.method = 'face';
    dirty = false; saving = false;
    hideConfirm();
    render();
    document.title = (mode === 'edit' ? '编辑' : '写') + '辅导记录 · ' + (data.studentName || '心理辅导预约便签');
    if (mode === 'new') {
      setTimeout(function () {
        var n = root.querySelector('[data-rf="studentName"]');
        if (n && !n.value) n.focus();
      }, 90);
    }
  }
  function load() {
    root.className = 'ed-root';
    root.innerHTML = '<div class="ed-loading">正在载入辅导记录…</div>';
    hideConfirm();
    window.api.recEditorInit().then(function (res) {
      if (!res || !res.ok) {
        root.innerHTML = '<div class="ed-loading">' + esc((res && res.msg) || '编辑内容已失效，请关闭本窗口后重新打开') + '</div>';
        return;
      }
      applyInit(res);
    }).catch(function (err) {
      root.innerHTML = '<div class="ed-loading">载入失败：' + esc(String(err && err.message || err)) + '</div>';
    });
  }

  load();
  if (window.api && window.api.onRecEditorReload) window.api.onRecEditorReload(function () { load(); });
  if (window.api && window.api.onRecEditorAskClose) window.api.onRecEditorAskClose(function () { if (!saving) askCancel(); });
})();
