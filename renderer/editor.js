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
  function getPath(obj, path) {
    var ps = String(path).split('.'), o = obj;
    for (var i = 0; i < ps.length; i++) { if (o == null) return ''; o = o[ps[i]]; }
    return o == null ? '' : o;
  }
  function setPath(obj, path, val) {
    var ps = String(path).split('.'), o = obj;
    for (var i = 0; i < ps.length - 1; i++) {
      if (o[ps[i]] == null || typeof o[ps[i]] !== 'object') o[ps[i]] = {};
      o = o[ps[i]];
    }
    o[ps[ps.length - 1]] = val;
  }
  function mergeDef(def, src) {
    if (Array.isArray(def)) return Array.isArray(src) ? src.slice() : def.slice();
    if (def && typeof def === 'object') {
      var out = {};
      Object.keys(def).forEach(function (k) { out[k] = mergeDef(def[k], (src && typeof src === 'object') ? src[k] : undefined); });
      if (src && typeof src === 'object') Object.keys(src).forEach(function (k) { if (!(k in out)) out[k] = src[k]; });
      return out;
    }
    return (src === undefined || src === null) ? def : src;
  }

  var ICON_BOOK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 5.5A2.5 2.5 0 0 1 8 3h11v15.5H8a2.5 2.5 0 0 0-2.5 2.5V5.5z"/><path d="M5.5 18.5A2.5 2.5 0 0 1 8 16h11"/><path d="M9.2 7.4h6.2M9.2 10.6h4.6"/></svg>';

  /* 所有选项（与主进程白名单一致；保存时主进程还会再做一次整理） */
  var OPTS = {
    identity: [{ id: 'student', label: '学生' }, { id: 'teacher', label: '教师' }, { id: 'parent', label: '家长' }, { id: 'other', label: '其他' }],
    method: [{ id: 'face', label: '面谈' }, { id: 'phone', label: '电话' }, { id: 'online', label: '网络' }, { id: 'other', label: '其他' }],
    help: [{ id: 'active', label: '主动求助' }, { id: 'teacher', label: '老师转介' }, { id: 'classmate', label: '同学转介' }, { id: 'parent', label: '家长转介' }, { id: 'other', label: '其他' }],
    problems: [{ id: 'academic', label: '学业困惑' }, { id: 'adolescent', label: '青春期烦恼' }, { id: 'emotion', label: '情绪困惑' }, { id: 'interpersonal', label: '人际交往' }, { id: 'adaptation', label: '适应问题' }, { id: 'family', label: '家庭关系' }, { id: 'behavior', label: '行为习惯' }, { id: 'crisis', label: '危机干预' }, { id: 'sleep', label: '睡眠问题' }, { id: 'career', label: '升学择业' }, { id: 'personality', label: '个性发展' }, { id: 'teacherStudent', label: '师生关系' }, { id: 'anxiety', label: '焦虑倾向' }, { id: 'depression', label: '抑郁倾向' }, { id: 'other', label: '其他' }],
    severity: [{ id: 'general', label: '一般心理问题' }, { id: 'serious', label: '严重心理问题' }, { id: 'neurosis', label: '神经症' }, { id: 'mental', label: '精神类障碍' }],
    situation: [{ id: 'normal', label: '一般情况' }, { id: 'urgent', label: '紧急情况' }, { id: 'danger', label: '危险情况' }],
    advice: [{ id: 'end', label: '结束辅导' }, { id: 'continue', label: '继续辅导' }, { id: 'observe', label: '追踪观察' }, { id: 'refer', label: '转介' }],
    /* 家校共育记录卡 / 联席会议记录表 */
    headPresent: [{ id: 'yes', label: '在场' }, { id: 'no', label: '不在场' }],
    accommodation: [{ id: 'full', label: '全宿' }, { id: 'half', label: '半宿' }, { id: 'day', label: '走读' }],
    study: [{ id: 'excellent', label: '优秀' }, { id: 'good', label: '良好' }, { id: 'pass', label: '合格' }, { id: 'fail', label: '待合格' }],
    healthState: [{ id: 'normal', label: '正常' }, { id: 'ill', label: '有疾病' }],
    parentAttend: [{ id: 'parents', label: '父母' }, { id: 'father', label: '父' }, { id: 'mother', label: '母' }, { id: 'guardian', label: '其他监护人' }],
    marriage: [{ id: 'married', label: '在婚' }, { id: 'divorced', label: '离异' }, { id: 'remarried', label: '再婚' }, { id: 'separated', label: '分居' }, { id: 'longDistance', label: '异地' }],
    parentChild: [{ id: 'close', label: '亲近亲密' }, { id: 'conflict', label: '冲突争吵' }, { id: 'distant', label: '冷漠疏远' }],
    /* 预警学生心理健康跟踪表 */
    harmStatus: [{ id: 'none', label: '无' }, { id: 'yes', label: '有' }],
    harmPresent: [{ id: 'yes', label: '旁边有人，能制止' }, { id: 'no', label: '旁边有人，未能制止' }, { id: 'none', label: '旁边无人' }],
    nssi: [{ id: 'yes', label: '是（非自杀式自伤）' }, { id: 'no', label: '否' }, { id: 'pending', label: '待评估' }],
    suiStatus: [{ id: 'none', label: '无' }, { id: 'yes', label: '有' }],
    suiPattern: [{ id: 'flash', label: '一闪而过' }, { id: 'linger', label: '反复出现 / 徘徊很久' }],
    suiPlan: [{ id: 'no', label: '无具体计划' }, { id: 'yes', label: '有具体计划' }, { id: 'unknown', label: '不清楚' }],
    suiRisk: [{ id: 'low', label: '低' }, { id: 'mid', label: '中' }, { id: 'high', label: '高' }, { id: 'unknown', label: '待专科评估' }]
  };
  var MULTI_KEYS = ['helpSource', 'problemTypes', 'parentAttend'];
  var KIND_INFO = {
    record: { titleNew: '写辅导记录', titleEdit: '编辑辅导记录', sub: '按学校记录卡填写 · 保存后自动关闭本窗口', doc: '辅导记录', saved: '已保存辅导记录' },
    home: { titleNew: '写家校共育记录', titleEdit: '编辑家校共育记录', sub: '家校共育记录卡 / 联席会议记录表 · 保存后自动关闭本窗口', doc: '家校共育记录', saved: '已保存家校共育记录' },
    track: { titleNew: '写危机学生跟进记录', titleEdit: '编辑危机学生跟进记录', sub: '按《预警学生心理健康跟踪表》填写 · 保存后自动关闭本窗口', doc: '危机学生跟进记录', saved: '已保存危机学生跟进记录' }
  };
  var TIPS = {
    first: '一张卡填到底：首次与追踪已合并，所有项目都在这张表单里；咨询次数按该生已有记录自动带出（可改），咨询时长默认取所选节次时长、以 5 分钟为一格。每个板块右上角可拖动排序、↑↓ 微调、✕ 删除。',
    follow: '一张卡填到底：首次与追踪已合并，所有项目都在这张表单里；咨询次数按该生已有记录自动带出（可改），咨询时长默认取所选节次时长、以 5 分钟为一格。每个板块右上角可拖动排序、↑↓ 微调、✕ 删除。'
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
    nextPlan: '下一步辅导重点或转介建议',
    crisisNote: '发生了什么危险情况、如何处置、是否已联系家长 / 班主任 / 转介等'
  };
  var TRACK_DIMS = [
    { k: 'sleep', label: '睡眠状况', ph: '学生状态自述：可以询问：很晚才睡 / 睡不着 / 睡着了容易醒 / 多次醒来等' },
    { k: 'diet', label: '饮食状况', ph: '学生状态自述：可以询问：三餐是否稳定 / 吃的份量 / 是否经常有呕吐 / 肠胃是否不舒服等' },
    { k: 'mood', label: '情绪状况', ph: '学生状态自述：可以询问：情绪波动情况 / 负面情绪强度 / 出现频率及引发事件等' },
    { k: 'study', label: '学习状况', ph: '学生状态自述：可以询问：听课状态 / 作业完成状态 / 记忆状态 / 专注力状态等' },
    { k: 'sport', label: '运动状况', ph: '学生状态自述：可以询问：最近 7 天是否有运动 / 运动项目 / 时间 / 强度 / 频率等' },
    { k: 'social', label: '人际状况', ph: '学生状态自述：可以询问：同班同学关系 / 和朋友关系 / 和宿舍同学关系质量等' },
    { k: 'family', label: '家庭状况', ph: '学生状态自述：可以询问：和双亲亲子关系质量 / 和双亲吵架情况 / 父母彼此关系状况等' }
  ];

  var kind = 'record', mode = 'new', recId = null, data = {}, dirty = false, saving = false, confirmCb = null;
  var levels = [], students = [], classRoster = [], slots = [], gradeMap = {}, allRecords = [];
  var sectionRegistry = {}, sectionLayouts = {}, secOrder = [], secHidden = [], secDragId = null;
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
    var d = data;
    $all('#edRoot [data-rf]').forEach(function (el) {
      var k = el.getAttribute('data-rf'), v;
      if (k === 'studentPick' || k === 'clsPick') return;
      if (k === 'sessionNo') v = Math.max(1, Math.min(99, parseInt(el.value, 10) || 1));
      else if (k === 'durationMin') v = String(el.value || '').trim() === '' ? '' : Math.max(1, Math.min(600, parseInt(el.value, 10) || 5));
      else if (/^(scores|suicide\.score)$/.test(k)) {
        v = String(el.value || '').trim();
        if (v === '') v = '';
        else { var n = parseInt(v, 10); v = (n >= 1 && n <= 10) ? n : ''; }
      } else v = el.value;
      setPath(d, k, v);
    });
    /* 签名栏不接受软件内填写：保存前一律清空，导出 Word 时签名处留白 */
    if (kind === 'record' || kind === 'home') d.signature = '';
    data = d;
    return d;
  }

  function otherOn(k) {
    if (k === 'identity' || k === 'method') return data[k] === 'other';
    if (k === 'parentAttend') { var pa = data.parentAttend; return Array.isArray(pa) && pa.indexOf('guardian') >= 0; }
    var arr = getPath(data, k);
    return Array.isArray(arr) && arr.indexOf('other') >= 0;
  }
  function syncCond() {
    $all('#edRoot .rf-other[data-other-for]').forEach(function (row) {
      row.classList.toggle('show', otherOn(row.getAttribute('data-other-for')));
    });
    var sh = data.selfHarm || {}, su = data.suicide || {};
    var map = {
      danger: data.situation === 'danger',
      harmYes: sh.status === 'yes',
      suicideYes: su.status === 'yes',
      planDetail: su.status === 'yes' && su.plan === 'yes',
      ill: data.healthState === 'ill'
    };
    $all('#edRoot .rf-cond[data-cond]').forEach(function (el) {
      el.classList.toggle('show', !!map[el.getAttribute('data-cond')]);
    });
  }
  function phOf(k) { var p = PH[k]; if (!p) return ''; if (typeof p === 'string') return p; return kind === 'home' ? p.follow : p.first; }

  function applyType() {
    var follow = data.type === 'joint';
    root.classList.toggle('mode-first', !follow);
    root.classList.toggle('mode-follow', follow);
    $all('#edRoot .ed-type button').forEach(function (b) { b.classList.toggle('on', (b.getAttribute('data-v') === 'joint') === follow); });
    $all('#edRoot textarea[data-rf]').forEach(function (ta) {
      var k = ta.getAttribute('data-rf'); if (!PH[k]) return;
      ta.setAttribute('placeholder', phOf(k));
    });
    autoGrowAll();
  }

  /* ============================================================ 通用控件 */
  function chipSelected(k, v) {
    if (MULTI_KEYS.indexOf(k) >= 0) { var a = getPath(data, k); return Array.isArray(a) && a.indexOf(v) >= 0; }
    return String(getPath(data, k) || '') === v;
  }
  function chips(k, group) {
    return '<div class="chips" data-chips="' + k + '">' + OPTS[group].map(function (o) {
      var on = chipSelected(k, o.id);
      return '<button type="button" class="rchip' + (on ? ' on' : '') + '" data-act="chip" data-k="' + k + '" data-v="' + o.id + '">' + esc(o.label) + '</button>';
    }).join('') + '</div>';
  }
  function levelChips() {
    var list = (levels && levels.length) ? levels : [{ id: 'none', name: '无预警' }, { id: 'low', name: '一般预警' }, { id: 'mid', name: '重点预警' }, { id: 'high', name: '特别预警' }];
    return '<div class="chips" data-chips="level">' + list.map(function (l) {
      var on = String(data.level || '') === l.id;
      return '<button type="button" class="rchip' + (on ? ' on' : '') + '" data-act="chip" data-k="level" data-v="' + esc(l.id) + '">' + esc(l.name) + '</button>';
    }).join('') + '</div>';
  }
  function ef(labelHtml, inner, cls, key, cond) {
    return '<div class="ef' + (cls ? ' ' + cls : '') + (cond ? ' rf-cond' : '') + '"' + (key ? ' data-ef="' + key + '"' : '') + (cond ? ' data-cond="' + cond + '"' : '') + '><span class="efl">' + labelHtml + '</span>' + inner + '<span class="ed-err"></span></div>';
  }
  function inp(k, ph, attrs) {
    return '<input class="ed-inp" data-rf="' + k + '" value="' + esc(getPath(data, k)) + '" placeholder="' + esc(ph || '') + '"' + (attrs || '') + '>';
  }
  function numInp(k, ph, min, max, attrs) {
    var v = getPath(data, k);
    return '<input type="number" class="ed-inp" data-rf="' + k + '" min="' + min + '" max="' + max + '" placeholder="' + esc(ph || '') + '" value="' + esc(v === '' || v == null ? '' : v) + '"' + (attrs || '') + '>';
  }
  function ta(k, ph) {
    return '<textarea class="ed-inp" data-rf="' + k + '" placeholder="' + esc(ph || phOf(k)) + '">' + esc(getPath(data, k)) + '</textarea>';
  }
  function genderSelect() {
    return '<select class="ed-inp" data-rf="gender"><option value="女"' + (data.gender === '女' ? ' selected' : '') + '>女</option><option value="男"' + (data.gender === '男' ? ' selected' : '') + '>男</option></select>';
  }
  function timerow() {
    return '<div class="ed-timerow"><input type="time" class="ed-inp" data-rf="start" value="' + esc(data.start || '') + '"><span class="tsep">至</span><input type="time" class="ed-inp" data-rf="end" value="' + esc(data.end || '') + '"></div>';
  }
  function otherRow(forKey, inputKey, ph, forCls) {
    var on = otherOn(forKey);
    return '<div class="ef full rf-other' + (forCls ? ' ' + forCls : '') + (on ? ' show' : '') + '" data-other-for="' + forKey + '">' +
      '<span class="efl">其他说明 <span class="opt">选“其他”时填写</span></span>' +
      '<input class="ed-inp" data-rf="' + inputKey + '" value="' + esc(data[inputKey] || '') + '" placeholder="' + esc(ph || '') + '" maxlength="50"></div>';
  }
  function studentPicker() {
    if (!students || !students.length) return '';
    return '<select class="ed-inp" data-rf="studentPick"><option value="">— 从学生名单选择（自动填写学号 / 班级 / 班主任）—</option>' +
      students.map(function (s) {
        var nm = String(s.studentNo || '') + (s.name ? ' · ' + s.name : '') + (s.cls ? '（' + s.cls + '）' : '');
        return '<option value="' + esc(s.studentNo || '') + '">' + esc(nm) + '</option>';
      }).join('') + '</select>';
  }
  function applyStudentPick(no) {
    var stu = null;
    students.forEach(function (s) { if (s && String(s.studentNo || '') === String(no || '')) stu = s; });
    if (!stu) return;
    var head = '';
    classRoster.forEach(function (r) { if (r && r.clsFull === stu.cls) head = String(r.substituteHeadTeacher || '').trim() || String(r.headTeacher || '').trim(); });
    data.studentNo = stu.studentNo || '';
    /* 软件内统一以学号作为学生身份名称，姓名保存在学生信息里便于搜索 */
    data.studentName = stu.studentNo || '';
    data.gender = stu.gender || data.gender;
    data.gradeNo = String(stu.grade || '').trim();
    data.gradeName = String(stu.gradeName || (data.gradeNo ? gradeInfoOf(data.gradeNo).gradeName : '')).trim();
    data.cls = stu.cls || '';
    if (stu.health) data.health = stu.health;
    if (head) data.headTeacher = head;
    dirty = true;
    render();
    toast('已带入学号 ' + (stu.studentNo || '') + (stu.name ? '（' + stu.name + '）' : '') + ' 的信息');
  }
  /* ---------- 第四期：年级 / 班级 / 节次 / 板块组合 ---------- */
  function gradeInfoOf(no) {
    no = String(no || '').trim();
    if (!no) return { gradeNo: '', gradeName: '', status: '在校' };
    var gm = gradeMap || {};
    if (gm[no]) return { gradeNo: no, gradeName: String(gm[no].gradeName || ''), status: String(gm[no].status || '在校') };
    var hit = null;
    classRoster.forEach(function (r) { if (r && String(r.gradeNo || '') === no && !hit) hit = r; });
    allRecords.forEach(function (r) { if (r && String(r.gradeNo || '') === no && !hit) hit = r; });
    return { gradeNo: no, gradeName: hit ? String(hit.gradeName || '') : '', status: '在校' };
  }
  function gradeNoOfClassStr(cls) {
    var s = String(cls || '').trim(), m = s.match(/(\d{4}级)/);
    if (m) return m[1];
    var hit = null;
    classRoster.forEach(function (r) { if (r && String(r.clsFull || '') === s && r.gradeNo) hit = String(r.gradeNo); });
    if (!hit) students.forEach(function (s2) { if (s2 && String(s2.cls || '') === s && s2.grade) hit = String(s2.grade); });
    return hit || '';
  }
  function gradeDisplayOf(no, name) {
    no = String(no || '').trim(); name = String(name || '').trim();
    return (no && name) ? (name + '（' + no + '）') : (no || name || '');
  }
  function gradeSelect() {
    var nos = [], gm = gradeMap || {};
    Object.keys(gm).forEach(function (no) { if (nos.indexOf(no) < 0) nos.push(no); });
    classRoster.forEach(function (r) { var no = String(r && r.gradeNo || ''); if (no && nos.indexOf(no) < 0) nos.push(no); });
    allRecords.forEach(function (r) { var no = String(r && r.gradeNo || ''); if (no && nos.indexOf(no) < 0) nos.push(no); });
    if (data.gradeNo && nos.indexOf(String(data.gradeNo)) < 0) nos.push(String(data.gradeNo));
    nos.sort(function (a, b) { return b.localeCompare(a); });
    return '<select class="ed-inp" data-rf="gradeNo"><option value="">— 选择年级 —</option>' + nos.map(function (no) {
      var gi = gradeInfoOf(no);
      return '<option value="' + esc(no) + '"' + (String(data.gradeNo || '') === no ? ' selected' : '') + '>' + esc(gradeDisplayOf(no, gi.gradeName)) + '</option>';
    }).join('') + '</select>';
  }
  function clsSelect() {
    var no = String(data.gradeNo || '');
    var list = classRoster.filter(function (r) { return r && String(r.gradeNo || '') === no && r.clsFull; });
    var h = '<select class="ed-inp" data-rf="clsPick"><option value="">— 从名单选班级 —</option>' +
      list.map(function (r) {
        return '<option value="' + esc(r.clsFull) + '"' + (String(data.cls || '') === String(r.clsFull) ? ' selected' : '') + '>' + esc(r.cls || r.clsFull) + '</option>';
      }).join('') + '<option value="__other__"' + (String(data.cls || '') === '__other__' || (list.length && data.cls && !list.some(function (r) { return r.clsFull === data.cls; })) ? ' selected' : '') + '>其他（手填）</option></select>';
    return h;
  }
  function slotOfId(id) {
    var ss = slots || [];
    for (var i = 0; i < ss.length; i++) if (String(ss[i].id || '') === String(id || '')) return ss[i];
    return null;
  }
  function slotSelect() {
    var h = '<select class="ed-inp" data-rf="slotId"><option value="">— 选择辅导节次 —</option>' +
      (slots || []).map(function (s) {
        var label = String(s.name || '') + (s.start && s.end ? '（' + s.start + '–' + s.end + '）' : '');
        return '<option value="' + esc(s.id || '') + '"' + (String(data.slotId || '') === String(s.id || '') ? ' selected' : '') + '>' + esc(label) + '</option>';
      }).join('') + '<option value="__other__"' + (String(data.slotId || '') === '__other__' ? ' selected' : '') + '>其他（临时调课 / 手填）</option></select>';
    return h;
  }
  function slotCustom() { return String(data.slotId || '') === '__other__' || !slotOfId(data.slotId); }
  function loadSectionLayout() {
    var reg = (sectionRegistry && Array.isArray(sectionRegistry.record)) ? sectionRegistry.record.map(function (x) { return x.id; }) : ['base', 'identity', 'talk', 'assess', 'sign'];
    var lay = (sectionLayouts && sectionLayouts.record) || {};
    secOrder = Array.isArray(lay.order) ? lay.order.slice() : reg.slice();
    secHidden = Array.isArray(lay.hidden) ? lay.hidden.slice() : [];
    reg.forEach(function (id) { if (secOrder.indexOf(id) < 0 && secHidden.indexOf(id) < 0) secOrder.push(id); });
  }
  function saveSectionLayout() {
    if (!window.api || !window.api.sectionsSave) return;
    window.api.sectionsSave({ key: 'record', order: secOrder, hidden: secHidden }).then(function (r) {
      if (r && r.ok) sectionLayouts.record = r.layout;
    }).catch(function () {});
  }
  function secToolsHtml(id) {
    if (id === 'sign') return '';
    return '<div class="sec-tools"><span class="drag" draggable="true" data-sec-drag="' + esc(id) + '" title="按住拖动调整板块顺序">⠿</span>' +
      '<button type="button" class="st" data-act="sec-move" data-id="' + esc(id) + '" data-dir="up" title="上移">↑</button>' +
      '<button type="button" class="st" data-act="sec-move" data-id="' + esc(id) + '" data-dir="down" title="下移">↓</button>' +
      '<span class="sep"></span><button type="button" class="st del" data-act="sec-del" data-id="' + esc(id) + '" title="删除此板块（可在「＋ 添加板块」里加回）">✕</button></div>';
  }
  function secCard(id, title, inner, hint) {
    return '<section class="ed-card" data-sec="' + esc(id) + '"><h3 class="ed-card-h"><span class="dot"></span>' + esc(title) +
      (hint ? '<span class="sec-hint">' + esc(hint) + '</span>' : '') + secToolsHtml(id) + '</h3><div class="ed-grid">' + inner + '</div></section>';
  }
  function addSecHtml() {
    var reg = (sectionRegistry && Array.isArray(sectionRegistry.record)) ? sectionRegistry.record : [];
    var hidden = reg.filter(function (x) { return x.id !== 'sign' && (secHidden.indexOf(x.id) >= 0 || secOrder.indexOf(x.id) < 0); });
    return '<div class="ed-addsec"><b>＋ 添加板块</b> <small>预留接口：新增板块在 main.js 的 SECTION_REGISTRY.record 登记即可接入；删除只隐藏板块，历史数据与导出不受影响</small>' +
      (hidden.length ? '<div class="ed-addsec-btns">' + hidden.map(function (x) {
        return '<button type="button" class="btn gho sm" data-act="sec-add" data-id="' + esc(x.id) + '">＋ ' + esc(x.name) + '</button>';
      }).join('') + '<button type="button" class="btn gho sm" data-act="sec-reset">恢复默认板块</button></div>' : '') + '</div>';
  }

  function endBar() {
    return '<div class="ed-end"><span class="ed-hint">提示：按 Ctrl + S 可直接保存；保存后窗口自动关闭并回到原页面。</span><span class="sp"></span>' +
      '<button type="button" class="btn gho" data-act="cancel">取消</button>' +
      '<button type="button" class="btn pri" data-act="save">' + (mode === 'edit' ? '保存修改' : '保存记录') + '</button></div>';
  }
  function signSection(note) {
    var h = '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>签名</h3><div class="ed-grid">';
    h += ef('辅导老师签名', '<div class="ed-signbox" aria-readonly="true"><span class="ed-signtext">打印后在此处签名</span></div>', 'w2');
    h += ef('签名日期', '<input type="date" class="ed-inp" data-rf="signDate" value="' + esc(data.signDate || '') + '">');
    h += '<div class="ef full"><div class="ed-signnote">' + note + '</div></div>';
    h += '</div></section>';
    return h;
  }

  /* ============================================================ 顶栏 */
  function topbar() {
    var info = KIND_INFO[kind];
    var h = '<header class="ed-topbar">';
    h += '<div class="ed-brand"><div class="ed-logo">' + ICON_BOOK + '</div><div><div class="ed-title">' + (mode === 'edit' ? info.titleEdit : info.titleNew) +
      '</div><div class="ed-sub">' + info.sub + '</div></div></div>';
    if (kind === 'record') {
      h += '<div class="ed-merged">一张卡填写 · 首次 / 追踪已合并</div>';
    } else if (kind === 'home') {
      h += '<div class="ed-type" role="tablist"><button type="button" data-act="type" data-v="family" class="' + (data.type !== 'joint' ? 'on' : '') + '">家校共育记录卡</button>' +
        '<button type="button" data-act="type" data-v="joint" class="' + (data.type === 'joint' ? 'on' : '') + '">联席会议记录表</button></div>';
    }
    h += '<div class="ed-actions">' + (mode === 'edit' ? '<button type="button" class="btn danger" data-act="del">删除</button>' : '') +
      '<button type="button" class="btn gho" data-act="cancel">取消</button>' +
      '<button type="button" class="btn pri" data-act="save">' + (mode === 'edit' ? '保存修改' : '保存记录') + '</button></div>';
    h += '</header>';
    return h;
  }

  /* ============================================================ 辅导记录（合并卡：首次 + 追踪） */
  function recordBody() {
    var h = '<div class="ed-tip"><span id="edTypeTip">' + esc(TIPS.first) + '</span></div>';
    var sections = {};
    var slot = slotOfId(data.slotId), custom = slotCustom();
    var durVal = data.durationMin === '' || data.durationMin == null ? (slot && slot.start && slot.end ? (toMin(slot.end) - toMin(slot.start)) : '') : data.durationMin;

    /* 基本信息 */
    var base = '';
    base += ef('从学生名单选择 <span class="opt">选填，自动填写学号/班级/班主任</span>', studentPicker(), 'full');
    base += ef('姓名（学号） <b class="req">*</b>', inp('studentName', '学号 / 学生姓名（或代号）', ' maxlength="20"'), '', 'studentName');
    base += ef('性别', genderSelect());
    base += ef('年龄', inp('age', '如 14', ' maxlength="6" inputmode="numeric"'));
    base += ef('年级', gradeSelect());
    base += ef('班级 <span class="opt">从名单选</span>', clsSelect());
    base += ef('班级名称 <span class="opt">可手填 / 临时调班</span>', inp('cls', '如 3班 或 2026级3班', ' maxlength="30"'));
    base += ef('班主任', inp('headTeacher', '班主任姓名', ' maxlength="20"'));
    base += ef('健康状况', inp('health', '如 良好 / 需关注', ' maxlength="30"'));
    base += ef('辅导老师', inp('counselor', '辅导老师姓名', ' maxlength="20"'));
    base += ef('辅导日期 <b class="req">*</b>', '<input type="date" class="ed-inp" data-rf="date" value="' + esc(data.date || '') + '">', '', 'date');
    base += ef('辅导节次 <span class="opt">跟着「心育课课程表」节次走</span>', slotSelect());
    if (custom) {
      base += ef('节次名称 <span class="opt">手填</span>', inp('slotName', '如 第3节 / 晚修1', ' maxlength="20"'));
      base += ef('起止时间', timerow(), 'w2');
    } else {
      base += '<div class="ef"><span class="efl">节次时间</span><div class="ed-ro-time">' + esc((slot && slot.start) || '') + ' – ' + esc((slot && slot.end) || '') + '</div></div>';
    }
    base += ef('咨询时长 <span class="opt">5 分钟一格，可改</span>',
      '<div class="ed-stepper"><button type="button" class="btn gho sm" data-act="dur-step" data-d="-5">−</button>' +
      '<input type="number" class="ed-inp" data-rf="durationMin" min="1" max="600" step="5" value="' + esc(durVal) + '">' +
      '<span class="ur">分钟</span><button type="button" class="btn gho sm" data-act="dur-step" data-d="5">＋</button></div>' +
      '<span class="hint">默认取节次时长；－/＋ 每次 5 分钟，也可直接输入任意分钟</span>');
    base += ef('咨询次数 <span class="opt">自由选择</span>',
      '<div class="ed-stepper"><button type="button" class="btn gho sm" data-act="ses-step" data-d="-1">−</button>' +
      '<input type="number" class="ed-inp" data-rf="sessionNo" min="1" max="99" value="' + esc(data.sessionNo || 1) + '">' +
      '<button type="button" class="btn gho sm" data-act="ses-step" data-d="1">＋</button></div>' +
      '<span class="hint">新建时默认取该生上次次数 + 1（无记录为第 1 次）</span>');
    sections.base = secCard('base', '基本信息', base);

    /* 身份与方式 */
    var identity = '';
    identity += '<div class="ef full"><span class="efl">身份</span>' + chips('identity', 'identity') + '</div>';
    identity += otherRow('identity', 'identityOther', '如 宿舍管理员');
    identity += '<div class="ef full"><span class="efl">辅导方式</span>' + chips('method', 'method') + '</div>';
    identity += otherRow('method', 'methodOther', '方式选“其他”时填写');
    identity += ef('联系电话 <span class="opt">选填</span>', inp('phone', '家长或学生联系电话', ' maxlength="40"'));
    identity += ef('备注 <span class="opt">选填</span>', inp('memo', '本次辅导备注', ' maxlength="120"'), 'w2');
    sections.identity = secCard('identity', '身份与方式', identity);

    /* 谈话内容（首次 + 追踪合并） */
    var talk = '';
    talk += ef('主诉', ta('chiefComplaint', '学生 / 家长 / 班主任反映的主要问题（首次常填，之后可留空）'), 'full');
    talk += ef('已有评估或诊断', ta('priorAssessment'), 'full');
    talk += ef('评估', ta('assessment'), 'full');
    talk += ef('学生自述', ta('selfNarrative'), 'full');
    talk += ef('原因分析', ta('analysis'), 'full');
    talk += ef('辅导过程', ta('process'), 'full');
    talk += ef('辅导效果', ta('effect'), 'full');
    talk += ef('本次辅导作业 <span class="opt">首次、追踪都能填</span>', ta('homework'), 'w2');
    talk += ef('下次辅导计划 <span class="opt">首次、追踪都能填</span>', ta('nextPlan'));
    sections.talk = secCard('talk', '谈话内容', talk, '首次、追踪要填的都在这张卡里');

    /* 分类与评估 */
    var assess = '';
    assess += '<div class="ef full"><span class="efl">求助方式 <span class="opt">可多选</span></span>' + chips('helpSource', 'help') + '</div>';
    assess += otherRow('helpSource', 'helpOther', '求助方式选“其他”时填写');
    assess += '<div class="ef full"><span class="efl">问题类型 <span class="opt">可多选</span></span>' + chips('problemTypes', 'problems') + '</div>';
    assess += otherRow('problemTypes', 'problemOther', '问题类型选“其他”时填写');
    assess += '<div class="ef full"><span class="efl">问题程度</span>' + chips('severity', 'severity') + '</div>';
    assess += '<div class="ef full"><span class="efl">情况</span>' + chips('situation', 'situation') + '</div>';
    assess += ef('危机干预情况 <span class="opt">情况选“危险情况”时填写；会自动记入台账「辅导情况」列</span>', ta('crisisNote'), 'full', '', 'danger');
    assess += '<div class="ef full"><span class="efl">预警级别 <span class="opt">选任一预警：保存后自动生成 / 追加两张危机表</span></span>' + levelChips() + '</div>';
    assess += '<div class="ef full"><span class="efl">处理意见</span>' + chips('advice', 'advice') + '</div>';
    sections.assess = secCard('assess', '分类与评估', assess);

    /* 按板块组合顺序输出 */
    var visible = secOrder.filter(function (id) { return secHidden.indexOf(id) < 0; });
    visible.forEach(function (id) { if (sections[id]) h += sections[id]; });
    if (visible.indexOf('sign') < 0) h += signSection('此栏不需要在软件里填写：导出的 Word 记录卡签名处会保持空白，打印后由心理老师在纸上亲笔签名。');
    h += addSecHtml();
    return h;
  }

  /* ============================================================ 家校共育记录卡 */
  function familyBody() {
    var h = '';
    h += '<div class="ed-tip"><span>家校共育记录卡：记录家长、班主任与心理老师共同参与的情况叙述、原因分析、共育过程与共育效果；保存后可按《家校共育记录卡》模板导出 Word（一页）。</span></div>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>基本信息</h3><div class="ed-grid">';
    h += ef('从学生名单选择 <span class="opt">选填</span>', studentPicker(), 'full');
    h += ef('姓名（学号） <b class="req">*</b>', inp('studentName', '学号 / 学生姓名（或代号）', ' maxlength="20"'), '', 'studentName');
    h += ef('性别', genderSelect());
    h += ef('年龄', inp('age', '如 14', ' maxlength="6" inputmode="numeric"'));
    h += ef('班级', inp('cls', '如 2026级3班', ' maxlength="20"'));
    h += ef('班主任', inp('headTeacher', '班主任姓名', ' maxlength="20"'));
    h += ef('健康状况', inp('health', '如 良好 / 需关注', ' maxlength="30"'));
    h += ef('辅导老师', inp('counselor', '辅导老师姓名', ' maxlength="20"'));
    h += ef('日期 <b class="req">*</b>', '<input type="date" class="ed-inp" data-rf="date" value="' + esc(data.date || '') + '">', '', 'date');
    h += ef('起止时间', timerow(), 'w2');
    h += ef('咨询时长', inp('duration', '如 45分钟', ' maxlength="12"'));
    h += ef('咨询次数', '<span class="ed-sn">第 <input type="number" class="ed-inp" data-rf="sessionNo" min="1" max="999" value="' + esc(data.sessionNo || 1) + '"> 次</span>');
    h += ef('家庭成员人数', inp('familyCount', '如 4', ' maxlength="6" inputmode="numeric"'));
    h += '<div class="ef full"><span class="efl">班主任是否在场</span>' + chips('headPresent', 'headPresent') + '</div>';
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>身份与方式</h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">身份</span>' + chips('identity', 'identity') + '</div>';
    h += otherRow('identity', 'identityOther', '如 宿舍管理员');
    h += '<div class="ef full"><span class="efl">辅导方式</span>' + chips('method', 'method') + '</div>';
    h += otherRow('method', 'methodOther', '方式选“其他”时填写');
    h += ef('联系电话 <span class="opt">选填</span>', inp('phone', '家长或学生联系电话', ' maxlength="40"'));
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>共育内容</h3><div class="ed-grid">';
    h += ef('家长及班主任情况叙述', ta('narrative', '家长、班主任反映的情况与叙述'), 'full');
    h += ef('原因分析', ta('analysis', '问题背后的原因，家庭 / 学校 / 个人等方面'), 'full');
    h += ef('共育过程', ta('process', '心理老师与家长、班主任做了哪些沟通与共育工作'), 'full');
    h += ef('共育效果', ta('effect', '家长、班主任、学生的变化与本次达成'), 'full');
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>分类与评估</h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">家长求助方式 <span class="opt">可多选</span></span>' + chips('helpSource', 'help') + '</div>';
    h += otherRow('helpSource', 'helpOther', '求助方式选“其他”时填写');
    h += '<div class="ef full"><span class="efl">学生问题类型 <span class="opt">可多选</span></span>' + chips('problemTypes', 'problems') + '</div>';
    h += otherRow('problemTypes', 'problemOther', '问题类型选“其他”时填写');
    h += '<div class="ef full"><span class="efl">处理意见</span>' + chips('advice', 'advice') + '</div>';
    h += '</div></section>';

    h += signSection('此栏不需要在软件里填写：导出的 Word 记录卡签名处会保持空白，打印后由心理老师亲笔签名。');
    return h;
  }

  /* ============================================================ 联席会议记录表 */
  function jointBody() {
    var h = '';
    h += '<div class="ed-tip"><span>联席会议记录表：学校、家长、班主任、心理老师等联合会议时填写；出席人员没出席的写“无”。保存后可导出 Word。</span></div>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>学生基本信息</h3><div class="ed-grid">';
    h += ef('从学生名单选择 <span class="opt">选填</span>', studentPicker(), 'full');
    h += ef('姓名（学号） <b class="req">*</b>', inp('studentName', '学号 / 学生姓名', ' maxlength="20"'), '', 'studentName');
    h += ef('性别', genderSelect());
    h += ef('年龄', inp('age', '如 14', ' maxlength="6" inputmode="numeric"'));
    h += ef('班级', inp('cls', '如 2026级3班（导出时自动拆成年级与班号）', ' maxlength="20"'));
    h += ef('会议日期 <b class="req">*</b>', '<input type="date" class="ed-inp" data-rf="date" value="' + esc(data.date || '') + '">', '', 'date');
    h += ef('会议时间', timerow(), 'w2');
    h += ef('会议地点', inp('location', '如 行政楼二楼会议室', ' maxlength="40"'));
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>学生情况</h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">住宿情况</span>' + chips('accommodation', 'accommodation') + '</div>';
    h += '<div class="ef full"><span class="efl">学习情况</span>' + chips('study', 'study') + '</div>';
    h += '<div class="ef full"><span class="efl">身体状况</span>' + chips('healthState', 'healthState') + '</div>';
    h += ef('疾病情况 <span class="opt">身体状况选“有疾病”时填写</span>', inp('illness', '如 哮喘，需随身带药', ' maxlength="60"'), '', '', 'ill');
    h += '<div class="ef full"><span class="efl">学生父母婚姻质量</span>' + chips('marriage', 'marriage') + '</div>';
    h += '<div class="ef full"><span class="efl">亲子关系</span>' + chips('parentChild', 'parentChild') + '</div>';
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>出席人员 <span class="opt" style="font-weight:600;color:#9C8D7D;font-size:12px">没出席则写“无”</span></h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">学生家长 <span class="opt">可多选；都没出席可不选，导出自动写“无”</span></span>' + chips('parentAttend', 'parentAttend') + '</div>';
    h += otherRow('parentAttend', 'parentOther', '如 外婆 / 姑姑（选“其他监护人”时填写）');
    h += ef('班主任', inp('attHeadTeacher', '姓名，未出席写“无”', ' maxlength="30"'));
    h += ef('心理教师', inp('attPsy', '姓名，未出席写“无”', ' maxlength="30"'));
    h += ef('科任教师代表', inp('attSubject', '姓名，未出席写“无”', ' maxlength="30"'));
    h += ef('年级长', inp('attGrade', '姓名，未出席写“无”', ' maxlength="30"'));
    h += ef('政教处主任', inp('attMoral', '姓名，未出席写“无”', ' maxlength="30"'));
    h += ef('德育副校长', inp('attVice', '姓名，未出席写“无”', ' maxlength="30"'));
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>会议内容记录</h3><div class="ed-grid">';
    h += ef('会议内容', ta('content', '家长的反馈情况、学校方面给予的建议等（可分行）'), 'full');
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>记录信息</h3><div class="ed-grid">';
    h += ef('记录人', inp('recorder', '记录人姓名', ' maxlength="20"'));
    h += ef('记录时间', '<input type="date" class="ed-inp" data-rf="recordDate" value="' + esc(data.recordDate || '') + '">');
    h += '</div></section>';
    return h;
  }

  /* ============================================================ 预警学生心理健康跟踪表 */
  function trackBody() {
    var h = '';
    h += '<div class="ed-tip warn"><span>预警学生心理健康跟踪表：确认学生存在危机情况后定期跟进时使用。本表含自伤、轻生等敏感信息，只保存在本机，请妥善保管；导出后学生签名、访谈教师签名两栏保留横线，打印后手签。</span></div>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>基本信息</h3><div class="ed-grid">';
    h += ef('从学生名单选择 <span class="opt">选填</span>', studentPicker(), 'full');
    h += ef('姓名（学号） <b class="req">*</b>', inp('studentName', '学号 / 学生姓名（或代号）', ' maxlength="20"'), '', 'studentName');
    h += ef('班级', inp('cls', '如 2026级3班', ' maxlength="20"'));
    h += ef('跟进日期 <b class="req">*</b>', '<input type="date" class="ed-inp" data-rf="date" value="' + esc(data.date || '') + '">', '', 'date');
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>各维度评分与自述</h3>';
    h += '<div class="ed-subtip">评分填写区间为 1–10 分，取整数：1 分代表很糟糕，10 分代表很好。</div><div class="ed-grid">';
    TRACK_DIMS.forEach(function (d) {
      var sc = getPath(data, 'scores.' + d.k);
      h += '<div class="ef full trk-dim" data-ef="scores.' + d.k + '"><span class="efl">' + d.label + '</span><div class="trk-row">' +
        '<input type="number" class="ed-inp trk-score" data-rf="scores.' + d.k + '" min="1" max="10" placeholder="评分" value="' + esc(sc === '' || sc == null ? '' : sc) + '">' +
        '<textarea class="ed-inp trk-note" data-rf="notes.' + d.k + '" placeholder="' + esc(d.ph) + '">' + esc(getPath(data, 'notes.' + d.k)) + '</textarea></div></div>';
    });
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>自伤行为评估</h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">自伤行为</span>' + chips('selfHarm.status', 'harmStatus') + '<span class="hint">先选“无”或“有”；选“有”后填写下面的细项，导出时自动汇总写进《预警学生心理健康跟踪表》对应格。</span></div>';
    h += ef('自伤强度 / 次数', inp('selfHarm.intensity', '如 轻 / 中 / 重，或近一月 2 次', ' maxlength="30"'), '', '', 'harmYes');
    h += ef('发生时间', inp('selfHarm.time', '如 2026-12-18 晚自习后', ' maxlength="40"'), '', '', 'harmYes');
    h += ef('地点', inp('selfHarm.place', '如 宿舍 / 家中 / 卫生间', ' maxlength="30"'), '', '', 'harmYes');
    h += ef('工具', inp('selfHarm.tool', '如 美工刀 / 圆规', ' maxlength="30"'), '', '', 'harmYes');
    h += '<div class="ef full rf-cond" data-cond="harmYes"><span class="efl">旁边是否有人</span>' + chips('selfHarm.present', 'harmPresent') + '</div>';
    h += ef('伤口情况', ta('selfHarm.wound', '部位、数量、出血、深度等'), '', '', 'harmYes');
    h += ef('发生原因', ta('selfHarm.reason', '引发自伤的原因 / 事件'), '', '', 'harmYes');
    h += '<div class="ef full rf-cond" data-cond="harmYes"><span class="efl">非自杀式自伤（NSSI）评估 <span class="opt">不以结束生命为目的、反复的自我伤害行为</span></span>' + chips('selfHarm.nssi', 'nssi') + '</div>';
    h += ef('NSSI 评估说明', inp('selfHarm.nssiNote', '评估依据或说明（如：为缓解情绪、非求死目的）', ' maxlength="80"'), '', '', 'harmYes');
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>轻生念头评估</h3><div class="ed-grid">';
    h += '<div class="ef full"><span class="efl">轻生念头</span>' + chips('suicide.status', 'suiStatus') + '<span class="hint">先选“无”或“有”；选“有”后填写评估细项。</span></div>';
    h += ef('自评轻生念头强度评分', numInp('suicide.score', '1–10', 1, 10), '', '', 'suicideYes');
    h += ef('出现时间', inp('suicide.time', '如 2026-12-20 夜里', ' maxlength="40"'), '', '', 'suicideYes');
    h += ef('引发事件', inp('suicide.trigger', '如 与家人争吵 / 考试失利', ' maxlength="80"'), '', '', 'suicideYes');
    h += '<div class="ef full rf-cond" data-cond="suicideYes"><span class="efl">情形</span>' + chips('suicide.pattern', 'suiPattern') + '</div>';
    h += '<div class="ef full rf-cond" data-cond="suicideYes"><span class="efl">具体计划</span>' + chips('suicide.plan', 'suiPlan') + '</div>';
    h += ef('计划时间', inp('suicide.planTime', '如 本周五晚上', ' maxlength="40"'), '', '', 'planDetail');
    h += ef('计划方式', inp('suicide.planWay', '如 服药 / 跳楼', ' maxlength="60"'), '', '', 'planDetail');
    h += ef('计划地点', inp('suicide.planPlace', '如 家中', ' maxlength="40"'), '', '', 'planDetail');
    h += ef('准备行为', ta('suicide.prep', '是否已准备药物、刀具、遗书等'), '', '', 'planDetail');
    h += ef('未遂行动', ta('suicide.attempt', '是否有过行动或未遂'), '', '', 'planDetail');
    h += '<div class="ef full rf-cond" data-cond="suicideYes"><span class="efl">风险判断</span>' + chips('suicide.risk', 'suiRisk') + '</div>';
    h += '<div class="ef full rf-cond" data-cond="suicideYes"><div class="ed-signnote">有具体计划、准备行为或未遂行动的，风险较高，请及时联系家长、班主任并做好转介 / 上报记录。</div></div>';
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>其他情况</h3><div class="ed-grid">';
    h += ef('就诊及服药情况', ta('medical', '就诊医院 / 科室 / 服用何种药物 / 频率 / 吃多少等'), 'full');
    h += ef('需要老师帮助的地方', ta('helpNeeded', '学生希望得到哪些帮助，或需要学校配合的地方'), 'full');
    h += '</div></section>';

    h += '<section class="ed-card"><h3 class="ed-card-h"><span class="dot"></span>签名</h3><div class="ed-grid">';
    h += '<div class="ef full"><div class="ed-signbox" aria-readonly="true"><span class="ed-signtext">打印后在此处签名（学生签名 / 访谈教师签名）</span></div></div>';
    h += '<div class="ef full"><div class="ed-signnote">此表不在软件里填写签名：导出的 Word 保留学生签名、访谈教师签名两栏的签字横线，打印后由学生与访谈教师亲笔签名。</div></div>';
    h += '</div></section>';
    return h;
  }

  /* ============================================================ 渲染 */
  function render() {
    var body;
    if (kind === 'home') body = (data.type === 'joint') ? jointBody() : familyBody();
    else if (kind === 'track') body = trackBody();
    else body = recordBody();
    root.className = 'ed-root kind-' + kind + (kind === 'home' ? (data.type === 'joint' ? ' mode-follow' : ' mode-first') : '');
    root.innerHTML = topbar() + '<main class="ed-body">' + body + endBar() + '</main>';
    syncCond();
    autoGrowAll();
    document.title = (mode === 'edit' ? '编辑' : '写') + KIND_INFO[kind].doc + ' · 心理辅导预约便签';
  }

  /* ============================================================ 交互 */
  root.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn || !root.contains(btn)) return;
    var act = btn.getAttribute('data-act');
    if (act === 'type') {
      collect();
      var v = btn.getAttribute('data-v');
      if (kind === 'home') {
        data.type = v === 'joint' ? 'joint' : 'family';
        markDirty();
        render();
      }
      return;
    }
    if (act === 'dur-step' || act === 'ses-step') {
      var inpEl = root.querySelector(act === 'dur-step' ? '[data-rf="durationMin"]' : '[data-rf="sessionNo"]');
      if (!inpEl) return;
      var delta = parseInt(btn.getAttribute('data-d'), 10) || 0;
      var isDur = act === 'dur-step';
      var dflt = 40;
      if (isDur) { var sl = slotOfId(data.slotId); if (sl && sl.start && sl.end) dflt = Math.max(1, toMin(sl.end) - toMin(sl.start)); }
      var cur = parseInt(inpEl.value, 10);
      if (!isFinite(cur) || cur < 1) cur = dflt;
      var nxt = Math.max(isDur ? 1 : 1, Math.min(isDur ? 600 : 99, cur + delta));
      inpEl.value = String(nxt);
      if (isDur) { data.durationMin = nxt; data.duration = nxt + '分钟'; } else data.sessionNo = nxt;
      markDirty();
      return;
    }
    if (act === 'sec-move' || act === 'sec-del' || act === 'sec-add' || act === 'sec-reset') {
      collect();
      var sid = btn.getAttribute('data-id');
      if (act === 'sec-reset') {
        secOrder = (sectionRegistry.record || []).map(function (x) { return x.id; });
        secHidden = [];
      } else if (act === 'sec-move') {
        var ix = secOrder.indexOf(sid), dx = btn.getAttribute('data-dir') === 'up' ? -1 : 1;
        if (ix >= 0 && secOrder[ix + dx]) { var tmp = secOrder[ix]; secOrder[ix] = secOrder[ix + dx]; secOrder[ix + dx] = tmp; }
      } else if (act === 'sec-del') {
        var hi = secOrder.indexOf(sid); if (hi >= 0) secOrder.splice(hi, 1);
        if (secHidden.indexOf(sid) < 0) secHidden.push(sid);
      } else if (act === 'sec-add') {
        var di = secHidden.indexOf(sid); if (di >= 0) secHidden.splice(di, 1);
        if (secOrder.indexOf(sid) < 0) secOrder.push(sid);
      }
      saveSectionLayout();
      render();
      return;
    }
    if (act === 'chip') {
      collect();
      var k = btn.getAttribute('data-k'), val = btn.getAttribute('data-v');
      if (k === 'identity' || k === 'method') data[k] = val;
      else if (MULTI_KEYS.indexOf(k) >= 0) {
        var arr = getPath(data, k); if (!Array.isArray(arr)) { arr = []; setPath(data, k, arr); }
        var ix = arr.indexOf(val); if (ix >= 0) arr.splice(ix, 1); else arr.push(val);
      } else setPath(data, k, String(getPath(data, k) || '') === val ? '' : val);
      var box = btn.closest('.chips');
      if (box) $all('.rchip', box).forEach(function (b) { b.classList.toggle('on', chipSelected(b.getAttribute('data-k'), b.getAttribute('data-v'))); });
      syncCond();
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
    if (k === 'studentPick') { if (t.value) applyStudentPick(t.value); return; }
    if (k === 'gradeNo') {
      var gi = gradeInfoOf(t.value);
      data.gradeNo = String(t.value || '');
      data.gradeName = String(gi.gradeName || '');
      data.cls = '';
      render();
      return;
    }
    if (k === 'clsPick') {
      if (t.value && t.value !== '__other__') { data.cls = t.value; render(); }
      return;
    }
    if (k === 'slotId') {
      var sl = slotOfId(t.value);
      data.slotId = String(t.value || '');
      if (sl) {
        data.slotName = String(sl.name || '');
        data.start = String(sl.start || '');
        data.end = String(sl.end || '');
        var mins = (sl.start && sl.end) ? (toMin(sl.end) - toMin(sl.start)) : 40;
        if (mins > 0) { data.durationMin = mins; data.duration = mins + '分钟'; }
      } else {
        data.slotName = '';
        data.start = '';
        data.end = '';
      }
      render();
      return;
    }
    if (k === 'durationMin') {
      var dv = parseInt(t.value, 10);
      data.durationMin = isFinite(dv) && dv > 0 ? dv : '';
      data.duration = data.durationMin ? (data.durationMin + '分钟') : '';
      return;
    }
    if (k === 'start' || k === 'end') {
      var st = root.querySelector('[data-rf="start"]'), en = root.querySelector('[data-rf="end"]'), du = root.querySelector('[data-rf="durationMin"]');
      if (st && en && du && /^\d{1,2}:\d{2}$/.test(st.value) && /^\d{1,2}:\d{2}$/.test(en.value)) {
        var mins2 = toMin(en.value) - toMin(st.value);
        if (mins2 > 0) { du.value = mins2 + '分钟'; data.durationMin = mins2; data.duration = mins2 + '分钟'; }
      }
    }
  });
  /* 板块拖动排序 */
  root.addEventListener('dragstart', function (e) {
    var h = e.target && e.target.closest ? e.target.closest('[data-sec-drag]') : null;
    if (!h) return;
    secDragId = h.getAttribute('data-sec-drag');
    try { e.dataTransfer.setData('text/plain', secDragId); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}
  });
  root.addEventListener('dragover', function (e) {
    if (!secDragId || kind !== 'record') return;
    var card = e.target && e.target.closest ? e.target.closest('[data-sec]') : null;
    if (card && card.getAttribute('data-sec') !== 'sign') e.preventDefault();
  });
  root.addEventListener('drop', function (e) {
    if (!secDragId || kind !== 'record') return;
    var card = e.target && e.target.closest ? e.target.closest('[data-sec]') : null;
    if (!card) return;
    e.preventDefault();
    var toId = card.getAttribute('data-sec');
    if (toId === secDragId || toId === 'sign') return;
    var fi = secOrder.indexOf(secDragId), ti = secOrder.indexOf(toId);
    if (fi < 0 || ti < 0) return;
    collect();
    secOrder.splice(fi, 1);
    var r = card.getBoundingClientRect();
    secOrder.splice(e.clientY < r.top + r.height / 2 ? ti : ti + 1, 0, secDragId);
    saveSectionLayout();
    render();
  });
  root.addEventListener('dragend', function () { secDragId = null; });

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
  function dateLabel() { return kind === 'track' ? '请选择跟进日期' : (kind === 'home' ? '请选择日期' : '请选择辅导日期'); }
  function save() {
    if (saving) return;
    var d = collect();
    d.studentName = String(d.studentName || '').trim();
    d.cls = String(d.cls || '').trim();
    if (!d.studentName) { showFieldErr('studentName', '请填写学生姓名'); return; }
    if (!d.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) { showFieldErr('date', dateLabel()); return; }
    clearFieldErrs();
    setSaving(true);
    window.api.recEditorSave(d).then(function (res) {
      if (!res || !res.ok) { setSaving(false); toast('保存失败：' + ((res && res.msg) || '未知错误')); return; }
      dirty = false;
      toast(res.mode === 'edit' ? '已保存修改' : KIND_INFO[kind].saved);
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
    var what = kind === 'home' ? '家校共育记录' : kind === 'track' ? '跟进记录' : '辅导记录';
    showConfirm({
      title: '删除这条' + what + '？',
      text: '将删除「' + (data.studentName || '未命名') + '」的这条' + what + '，删除后无法恢复（已导出的 Word 文件不受影响）。',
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

  /* ============================================================ 默认值 / 载入 */
  function defaultsFor(k) {
    if (k === 'home') {
      return {
        type: 'family', studentName: '', gender: '女', age: '', cls: '', headTeacher: '', health: '', counselor: '',
        date: '', start: '', end: '', duration: '', signDate: '', sessionNo: 1,
        identity: 'student', identityOther: '', method: 'face', methodOther: '', phone: '',
        familyCount: '', headPresent: '', narrative: '', analysis: '', process: '', effect: '',
        helpSource: [], helpOther: '', problemTypes: [], problemOther: '', advice: '',
        accommodation: '', study: '', healthState: '', illness: '', parentAttend: [], parentOther: '',
        attHeadTeacher: '', attPsy: '', attSubject: '', attGrade: '', attMoral: '', attVice: '',
        marriage: '', parentChild: '', content: '', location: '', recorder: '', recordDate: ''
      };
    }
    if (k === 'track') {
      var sc = {}, nt = {};
      TRACK_DIMS.forEach(function (d) { sc[d.k] = ''; nt[d.k] = ''; });
      return {
        type: 'track', studentName: '', cls: '', date: '', signDate: '',
        scores: sc, notes: nt,
        selfHarm: { status: '', intensity: '', time: '', place: '', tool: '', wound: '', reason: '', present: '', nssi: '', nssiNote: '' },
        suicide: { status: '', score: '', time: '', trigger: '', pattern: '', plan: '', planTime: '', planWay: '', planPlace: '', prep: '', attempt: '', risk: '' },
        medical: '', helpNeeded: ''
      };
    }
    return {
      type: 'first', studentName: '', studentNo: '', gender: '女', age: '', gradeNo: '', gradeName: '', cls: '',
      headTeacher: '', health: '', counselor: '',
      date: '', slotId: '', slotName: '', start: '', end: '', duration: '', durationMin: '', sessionNo: 1,
      identity: 'student', identityOther: '', method: 'face', methodOther: '', phone: '', memo: '',
      chiefComplaint: '', priorAssessment: '', assessment: '', selfNarrative: '', analysis: '', process: '', effect: '',
      helpSource: [], helpOther: '', problemTypes: [], problemOther: '', severity: '', situation: '', advice: '',
      level: '', crisisNote: '', crisisFollow: false,
      homework: '', nextPlan: '', signature: '', signDate: ''
    };
  }
  function applyInit(init) {
    kind = (init.kind === 'home' || init.kind === 'track') ? init.kind : 'record';
    levels = Array.isArray(init.levels) ? init.levels : [];
    students = Array.isArray(init.students) ? init.students : [];
    classRoster = Array.isArray(init.classRoster) ? init.classRoster : [];
    slots = Array.isArray(init.slots) ? init.slots : [];
    gradeMap = (init.gradeMap && typeof init.gradeMap === 'object') ? init.gradeMap : {};
    allRecords = Array.isArray(init.records) ? init.records : [];
    sectionRegistry = (init.sectionRegistry && typeof init.sectionRegistry === 'object') ? init.sectionRegistry : {};
    sectionLayouts = (init.sectionLayouts && typeof init.sectionLayouts === 'object') ? init.sectionLayouts : {};
    loadSectionLayout();
    mode = init.mode === 'edit' ? 'edit' : 'new';
    recId = init.id || null;
    data = mergeDef(defaultsFor(kind), init.data || {});
    if (!Array.isArray(data.helpSource)) data.helpSource = [];
    if (!Array.isArray(data.problemTypes)) data.problemTypes = [];
    if (!Array.isArray(data.parentAttend)) data.parentAttend = [];
    if (kind === 'record') {
      data.type = data.type === 'follow' ? 'follow' : 'first';
      if (!data.identity) data.identity = 'student';
      if (!data.method) data.method = 'face';
      data.signature = '';
      /* 合并卡：不再按类型切换字段；新建时默认带出节次与咨询次数 */
      if (mode === 'new') {
        if (!data.slotId && slots.length) {
          var firstSlot = slots[0];
          data.slotId = String(firstSlot.id || '');
          data.slotName = String(firstSlot.name || '');
          data.start = String(firstSlot.start || '');
          data.end = String(firstSlot.end || '');
          var dm = (firstSlot.start && firstSlot.end) ? (toMin(firstSlot.end) - toMin(firstSlot.start)) : 40;
          if (dm > 0) { data.durationMin = dm; data.duration = dm + '分钟'; }
        }
        if (!data.sessionNo || data.sessionNo === 1) {
          var key = String(data.studentNo || data.studentName || '').trim();
          var maxNo = 0;
          if (key) {
            allRecords.forEach(function (r) {
              if (!r) return;
              var rk = String(r.studentNo || r.studentName || '').trim();
              if (rk && rk === key) maxNo = Math.max(maxNo, parseInt(r.sessionNo, 10) || 1);
            });
          }
          if (maxNo > 0) data.sessionNo = Math.min(99, maxNo + 1);
        }
      } else {
        /* 编辑旧记录：把节次名称匹配到课程表节次，时长补 durationMin */
        if (!data.slotId && data.slotName) {
          var matched = null;
          slots.forEach(function (s) { if (s && String(s.name || '') === String(data.slotName)) matched = s; });
          if (matched) data.slotId = String(matched.id || '');
          else data.slotId = '__other__';
        }
        if (data.durationMin === '' || data.durationMin == null) {
          var mm = String(data.duration || '').match(/(\d+)/);
          data.durationMin = mm ? parseInt(mm[1], 10) : '';
        }
      }
      if (!data.gradeNo && data.cls) {
        var gno = gradeNoOfClassStr(data.cls);
        if (gno) { data.gradeNo = gno; var gi = gradeInfoOf(gno); data.gradeName = gi.gradeName || ''; }
      }
    } else if (kind === 'home') {
      data.type = data.type === 'joint' ? 'joint' : 'family';
      if (!data.identity) data.identity = 'student';
      if (!data.method) data.method = 'face';
      data.signature = '';
    }
    dirty = false; saving = false;
    hideConfirm();
    render();
    if (mode === 'new') {
      setTimeout(function () {
        var n = root.querySelector('[data-rf="studentName"]');
        if (n && !n.value) n.focus();
      }, 90);
    }
  }
  function load() {
    root.className = 'ed-root';
    root.innerHTML = '<div class="ed-loading">正在载入…</div>';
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
