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
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
    var d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
    return isNaN(d.getTime()) ? null : d;
  }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function diffDays(a, b) { return Math.round((parseYmd(a).getTime() - parseYmd(b).getTime()) / 86400000); }
  function cmpVer(a, b) {
    function parts(v) { return String(v || '').trim().replace(/^v/i, '').match(/^(\d+(?:\.\d+){0,3})/); }
    var x = (parts(a) ? parts(a)[1] : '').split('.'), y = (parts(b) ? parts(b)[1] : '').split('.');
    var n = Math.max(x.length, y.length, 1);
    for (var i = 0; i < n; i++) {
      var xi = parseInt(x[i] || '0', 10) || 0, yi = parseInt(y[i] || '0', 10) || 0;
      if (xi > yi) return 1;
      if (xi < yi) return -1;
    }
    return 0;
  }
  function fmtBytes(n) {
    n = +n || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
    return n + ' B';
  }
  function fmtDateTime(ts) {
    try { return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { return ''; }
  }
  function toMin(t) { if (!/^\d{1,2}:\d{2}$/.test(t || '')) return 0; var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
  var WK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function weekCn(dateStr) { var d = parseYmd(dateStr); return d ? WK[d.getDay()] : ''; }
  function fmtMd(dateStr) { return dateStr ? (+dateStr.slice(5, 7)) + '月' + (+dateStr.slice(8, 10)) + '日' : ''; }
  function fmtSlash(dateStr) { return dateStr ? dateStr.slice(5).replace('-', '/') : ''; }
  function setPath(obj, path, value) {
    var ks = path.split('.'); var o = obj;
    for (var i = 0; i < ks.length - 1; i++) { if (!o[ks[i]]) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = value;
  }
  function getPath(obj, path) {
    var ks = path.split('.'); var o = obj;
    for (var i = 0; i < ks.length; i++) { if (o == null) return ''; o = o[ks[i]]; }
    return o == null ? '' : o;
  }

  var ICONS = {
    check: '<path d="M5 12.6l4.4 4.4L19 7.4"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    collapse: '<path d="M7 6l6 6-6 6"/><path d="M13 6l6 6-6 6"/>',
    sliders: '<path d="M4 7h7.5M17 7h3"/><circle cx="14.2" cy="7" r="2.4"/><path d="M4 12h1.8M11.2 12h8.8"/><circle cx="8.5" cy="12" r="2.4"/><path d="M4 17h9.5M19 17h1"/><circle cx="16.5" cy="17" r="2.4"/>',
    bell: '<path d="M6 16v-5a6 6 0 1112 0v5l1.6 2.2H4.4L6 16z"/><path d="M10 20.2a2.1 2.1 0 004 0"/>',
    repeat: '<path d="M4.5 12a7.5 7.5 0 0112.8-5.3l2.7 2.8"/><path d="M20 5.5v4h-4"/><path d="M19.5 12a7.5 7.5 0 01-12.8 5.3l-2.7-2.8"/><path d="M4 18.5v-4h4"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.2 10.5V8a3.8 3.8 0 017.6 0v2.5"/>',
    chev: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.8 2.6 2.8 14.4 0 17M12 3.5c-2.8 2.6-2.8 14.4 0 17"/>',
    shield: '<path d="M12 3l7.5 2.8v5.4c0 4.8-3.4 7.9-7.5 9.3-4.1-1.4-7.5-4.5-7.5-9.3V5.8L12 3z"/>',
    book: '<path d="M5.5 5.5A2.5 2.5 0 018 3h11v15.5H8a2.5 2.5 0 00-2.5 2.5V5.5z"/><path d="M5.5 18.5A2.5 2.5 0 018 16h11"/><path d="M9.2 7.4h6.2M9.2 10.6h4.6"/>',
    mail: '<rect x="3.5" y="5.8" width="17" height="12.4" rx="2.4"/><path d="M4.5 7.2l7.5 5.8 7.5-5.8"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'
  };
  function ic(name, size, sw) {
    size = size || 15; sw = sw || 1.8;
    return '<svg class="ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
  }

  var toastTimer = null;
  function toast(msg) {
    var host = $('#toastHost'); if (!host) return;
    host.innerHTML = '';
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    host.appendChild(d);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
  }

  /* ============================================================ 状态 */
  var S = null, META = {}, THEME = { id: 'dusk', dark: false, dataUrl: '' };
  var UI = {
    onboard: false, collapsed: false, panel: null, modal: null, form: null,
    pastOpen: false, locked: false, lockShowPw: false, lockForgot: false, lockPwPlain: false, pwPlain: false, lockPendingStart: false, lastActivity: Date.now(), formDraft: null, unsHot: false, slotSel: null,
    recSearch: '', recType: 'all', recForm: null, recordsFrom: null
  };
  var lastSentH = 0, sizeRaf = null, lastRenderDay = '';
  try { UI.collapsed = localStorage.getItem('pcn_collapsed') === '1'; } catch (e) {}

  function persist(part) { if (window.api && api.save) api.save(part).catch(function () {}); }

  /* ============================================================ 业务查询 */
  function allSlots() { return S.settings.slots || []; }
  function slotOf(a) { var ss = allSlots(); for (var i = 0; i < ss.length; i++) if (ss[i].id === a.slotId) return ss[i]; return null; }
  function findSlot(id) { var ss = allSlots(); for (var i = 0; i < ss.length; i++) if (ss[i].id === id) return ss[i]; return null; }
  function visibleSlots() {
    /* 节次按列表本身顺序显示，老师可自由拖动排序；旧版的“晚修节数”隐藏逻辑不再使用 */
    return allSlots().slice();
  }
  function defaultLevels() {
    /* 并非每个学生都是预警对象：无预警（绿点）默认排在第一位；后三级名称可在设置里改 */
    return [
      { id: 'none', name: '无预警', color: '#5B9A79' },
      { id: 'low', name: '一般预警', color: '#E2AC33' },
      { id: 'mid', name: '重点预警', color: '#DF7735' },
      { id: 'high', name: '特别预警', color: '#D2463A' }
    ];
  }
  /* 工作台入口（模块注册表默认项）；入口名称可在设置里改，老师自建模块存 settings.customModules */
  var WB_MODULES = [
    { id: 'apt', name: '辅导预约', dir: true },
    { id: 'tt', name: '心育课课程表', dir: false },
    { id: 'rec', name: '辅导记录', dir: true },
    { id: 'students', name: '用户管理', dir: true },
    { id: 'feedback', name: '班主任/科任老师反馈', dir: true },
    { id: 'home', name: '家校共育记录', dir: true },
    { id: 'crisis', name: '危机干预记录', dir: true },
    { id: 'follow', name: '危机学生跟进', dir: true },
    { id: 'warn', name: '预警学生名单', dir: true },
    { id: 'survey', name: '心理普查数据', dir: true }
  ];
  function orderedWbModules() {
    var map = {}, out = [];
    WB_MODULES.forEach(function (m) { map[m.id] = m; });
    var order = (S.settings && Array.isArray(S.settings.navOrder)) ? S.settings.navOrder : [];
    order.forEach(function (id) { if (map[id]) { out.push(map[id]); delete map[id]; } });
    Object.keys(map).forEach(function (id) { out.push(map[id]); });
    return out;
  }
  function navName(id) {
    var nn = (S.settings && S.settings.navNames) || {};
    var m = null; WB_MODULES.forEach(function (x) { if (x.id === id) m = x; });
    return (nn[id] && String(nn[id]).trim()) || (m ? m.name : id);
  }
  function moduleDirs() {
    if (!S.settings.moduleDirs || typeof S.settings.moduleDirs !== 'object') S.settings.moduleDirs = {};
    return S.settings.moduleDirs;
  }
  function levels() {
    var lv = S.settings.levels;
    if (!Array.isArray(lv) || !lv.length) lv = S.settings.levels = defaultLevels();
    if (!lv.some(function (l) { return l && l.id === 'none'; })) lv.unshift({ id: 'none', name: '无预警', color: '#5B9A79' });
    return lv;
  }
  function sigOf() { var g = (S.settings && S.settings.signature) || {}; return { name: String(g.name || '').trim().slice(0, 16), show: g.show !== false }; }
  function optionsOf() {
    var o = S.settings.options;
    if (!o || typeof o !== 'object') o = {};
    if (!Array.isArray(o.grades)) o.grades = ['七年级', '八年级', '九年级', '高一', '高二', '高三'];
    if (!Array.isArray(o.classes)) o.classes = ['1班', '2班', '3班', '4班', '5班', '6班', '7班', '8班', '9班', '10班', '11班', '12班'];
    S.settings.options = o;
    return o;
  }
  function levelOf(id) {
    var lv = levels();
    for (var i = 0; i < lv.length; i++) if (lv[i].id === id) return lv[i];
    return lv[0];
  }
  function findApt(id) { var list = S.appointments || []; for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function pendings() { if (!Array.isArray(S.pending)) S.pending = []; return S.pending; }
  function findPending(id) { var list = pendings(); for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function sourceLabel(s) { return ({ manual: '手动记录', import: '微信导入', api: '外部接口', inbox: '收件箱', wechat: '微信', miniapp: '小程序' })[s] || '手动记录'; }
  function unschedTimes() {
    var u = ((S.settings && S.settings.reminders) || {}).unsched || {};
    return { sameDay: u.sameDay || '15:30', morning: u.morning || '07:20', afternoon: u.afternoon || '15:30', evening: u.evening || '19:30' };
  }
  function nextOf(a) { if (!a.nextId) return null; return findApt(a.nextId); }
  function repeatLabel(r) { return r === 'weekly' ? '每周' : r === 'biweekly' ? '每半月' : '仅一次'; }

  /* 辅导记录（首次记录卡 / 追踪跟进卡）：选项与学校两份模板一一对应 */
  var REC_OPTS = {
    identity: [{ id: 'student', label: '学生' }, { id: 'teacher', label: '教师' }, { id: 'parent', label: '家长' }, { id: 'other', label: '其他' }],
    method: [{ id: 'face', label: '面谈' }, { id: 'phone', label: '电话' }, { id: 'online', label: '网络' }, { id: 'other', label: '其他' }],
    help: [{ id: 'active', label: '主动求助' }, { id: 'teacher', label: '老师转介' }, { id: 'classmate', label: '同学转介' }, { id: 'parent', label: '家长转介' }, { id: 'other', label: '其他' }],
    problems: [{ id: 'academic', label: '学业困惑' }, { id: 'adolescent', label: '青春期烦恼' }, { id: 'emotion', label: '情绪困惑' }, { id: 'interpersonal', label: '人际交往' }, { id: 'adaptation', label: '适应问题' }, { id: 'family', label: '家庭关系' }, { id: 'behavior', label: '行为习惯' }, { id: 'crisis', label: '危机干预' }, { id: 'sleep', label: '睡眠问题' }, { id: 'career', label: '升学择业' }, { id: 'personality', label: '个性发展' }, { id: 'teacherStudent', label: '师生关系' }, { id: 'anxiety', label: '焦虑倾向' }, { id: 'depression', label: '抑郁倾向' }, { id: 'other', label: '其他' }],
    severity: [{ id: 'general', label: '一般心理问题' }, { id: 'serious', label: '严重心理问题' }, { id: 'neurosis', label: '神经症' }, { id: 'mental', label: '精神类障碍' }],
    situation: [{ id: 'normal', label: '一般情况' }, { id: 'urgent', label: '紧急情况' }, { id: 'danger', label: '危险情况' }],
    advice: [{ id: 'end', label: '结束辅导' }, { id: 'continue', label: '继续辅导' }, { id: 'observe', label: '追踪观察' }, { id: 'refer', label: '转介' }]
  };
  function recOptLabel(group, id) {
    var arr = REC_OPTS[group] || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i].label;
    return '';
  }
  function records() { if (!Array.isArray(S.records)) S.records = []; return S.records; }
  function findRecord(id) { var list = records(); for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i]; return null; }
  function recTypeLabel(t) { return t === 'follow' ? '追踪跟进卡' : '首次记录卡'; }
  function recTypeShort(t) { return t === 'follow' ? '跟进' : '首次'; }
  function recordDateOrd(r) { return String(r.date || '') + '|' + String(r.createdAt || ''); }
  function countRecordsFor(name, cls) {
    name = String(name || '').trim(); cls = String(cls || '').trim();
    if (!name) return 0;
    return records().filter(function (r) { return r && String(r.studentName || '').trim() === name && (!cls || !r.cls || String(r.cls).trim() === cls); }).length;
  }
  function defaultRecord(src) {
    src = src || {};
    var today = ymd(new Date());
    var name = String(src.name || '').trim();
    var cls = String(src.cls || '').trim();
    var cnt = countRecordsFor(name, cls);
    var sig = sigOf();
    var dur = '';
    if (src.start && src.end) { var m = toMin(src.end) - toMin(src.start); if (m > 0) dur = m + '分钟'; }
    return {
      type: src.type || (cnt > 0 ? 'follow' : 'first'),
      studentName: name, gender: src.gender || '女', age: '', cls: cls, headTeacher: '', health: '',
      counselor: sig.name || '', date: src.date || today,
      slotName: src.slotName || '', start: src.start || '', end: src.end || '', duration: src.duration || dur,
      sessionNo: cnt + 1,
      identity: 'student', identityOther: '', method: 'face', methodOther: '', phone: '', memo: '',
      chiefComplaint: '', priorAssessment: '', assessment: '', selfNarrative: '', analysis: '', process: '', effect: '',
      helpSource: [], helpOther: '', problemTypes: [], problemOther: '',
      severity: '', situation: '', advice: '',
      homework: '', nextPlan: '', signature: '', signDate: today,
      sourceApptId: src.apptId || '', createdAt: '', updatedAt: ''
    };
  }
  function byTimeAsc(a, b) { return toMin((slotOf(a) || {}).start || '00:00') - toMin((slotOf(b) || {}).start || '00:00'); }
  function byDateAsc(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : byTimeAsc(a, b); }

  function offName(dateStr) {
    var h = S.settings.holidays || {};
    var map = h.years && h.years[dateStr.slice(0, 4)];
    if (map && map[dateStr]) return { type: 'legal', name: map[dateStr] };
    var c = S.settings.calendar || {};
    function inR(r) { return r && r.start && r.end && dateStr >= r.start && dateStr <= r.end; }
    if (inR(c.springBreak)) return { type: 'break', name: '春假' };
    if (inR(c.autumnBreak)) return { type: 'break', name: '秋假' };
    var lbs = c.localBreaks || [];
    for (var i = 0; i < lbs.length; i++) if (inR(lbs[i])) return { type: 'local', name: lbs[i].name || '本地假期' };
    return null;
  }
  function dutyOn(dateStr) {
    var ov = S.settings.dutyOverrides || {};
    if (typeof ov[dateStr] === 'boolean') return ov[dateStr];
    var d = parseYmd(dateStr);
    return !!d && (S.settings.dutyDays || []).indexOf(d.getDay()) >= 0;
  }
  function effectiveDuty(dateStr) { return dutyOn(dateStr) && !offName(dateStr); }
  function anyDutyConfigured() {
    return (S.settings.dutyDays || []).length > 0 || Object.keys(S.settings.dutyOverrides || {}).length > 0;
  }
  function shiftToDuty(dateStr) {
    if (!anyDutyConfigured()) return dateStr;
    var d = parseYmd(dateStr); if (!d) return dateStr;
    for (var i = 0; i < 400; i++) { var s = ymd(d); if (effectiveDuty(s)) return s; d = addDays(d, 1); }
    return dateStr;
  }
  function nextDutyAfterToday() {
    var d = addDays(new Date(), 1);
    if (!anyDutyConfigured()) return ymd(d);
    for (var i = 0; i < 400; i++) { var s = ymd(d); if (effectiveDuty(s)) return s; d = addDays(d, 1); }
    return ymd(addDays(new Date(), 1));
  }
  function defaultNextDate(repeatRule) {
    var today = new Date();
    if (repeatRule === 'weekly' || repeatRule === 'biweekly') {
      var raw = addDays(today, repeatRule === 'weekly' ? 7 : 14);
      return shiftToDuty(ymd(raw));
    }
    return nextDutyAfterToday();
  }
  function dayTag(dateStr) {
    var off = offName(dateStr);
    if (off) return { cls: 'hol', label: off.type === 'legal' ? off.name + '放假' : off.name };
    if (dutyOn(dateStr)) return { cls: 'duty', label: '值班日' };
    return { cls: 'off', label: '非值班日' };
  }
  function shadeFor(dateStr) {
    var d = diffDays(dateStr, ymd(new Date()));
    if (d <= 0) return 'd0'; if (d === 1) return 'd1'; if (d === 2) return 'd2'; return 'dn';
  }
  function metaText(a) {
    var p = []; if (a.grade) p.push(a.grade); if (a.cls) p.push(a.cls); if (a.gender) p.push(a.gender);
    return p.join(' · ');
  }
  function countdownInfo() {
    var c = S.settings.calendar || {}; var today = ymd(new Date()); var items = [];
    if (c.winterStart) items.push({ label: '寒假开始', date: c.winterStart });
    if (c.springBreak && c.springBreak.start) items.push({ label: '春假开始', date: c.springBreak.start });
    if (c.summerStart) items.push({ label: '暑假开始', date: c.summerStart });
    if (c.autumnBreak && c.autumnBreak.start) items.push({ label: '秋假开始', date: c.autumnBreak.start });
    (c.localBreaks || []).forEach(function (l) { if (l.start) items.push({ label: (l.name || '本地假期') + '开始', date: l.start }); });
    items = items.filter(function (it) { return parseYmd(it.date) && it.date >= today; });
    items.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (!items.length) return null;
    var it = items[0]; var days = diffDays(it.date, today);
    if (days === 0) it.label = it.label.replace(/开始$/, '');
    return { label: '距' + it.label, days: days, date: it.date, rawLabel: it.label };
  }
  function applyThemeVars() {
    document.documentElement.style.setProperty('--bgimg', THEME && THEME.dataUrl ? 'url("' + THEME.dataUrl + '")' : 'none');
  }

  /* ============================================================ 主便签渲染 */
  function cardHTML(a, opt) {
    opt = opt || {};
    var slot = slotOf(a), lvl = levelOf(a.level), off = offName(a.date);
    var shade = opt.over ? 'over' : shadeFor(a.date);
    var cls = 'appt ' + shade + (a.done ? ' done' : '');
    var h = '<div class="' + cls + '" data-act="card" data-id="' + esc(a.id) + '">';
    h += '<div class="tb"><span class="jd">' + esc(slot ? slot.name : '已删节次') + '</span><span class="tm">' + esc(slot ? slot.start : '--:--') + '</span></div>';
    h += '<div class="mid"><div class="l1"><span class="lvd" style="background:' + esc(lvl.color) + '"></span><span class="nm">' + esc(a.name || '未命名') + '</span>' + (lvl.id === 'none' ? '' : '<span class="lvname">' + esc(lvl.name) + '</span>') + '</div>';
    var mt = metaText(a); if (mt) h += '<div class="meta">' + esc(mt) + '</div>';
    if (a.memo) h += '<div class="memo">' + esc(a.memo) + '</div>';
    if (a.fields && a.fields.length) {
      a.fields.forEach(function (f) {
        if ((f.label || '').trim() || (f.value || '').trim()) h += '<div class="memo">' + esc(f.label || '备注') + '：' + esc(f.value || '') + '</div>';
      });
    }
    var chips = [];
    if (a.done) {
      var nx = nextOf(a);
      if (nx) {
        var ns = slotOf(nx);
        chips.push('<span class="nextchip">' + ic('repeat', 11) + '下次 ' + fmtSlash(nx.date) + ' ' + weekCn(nx.date) + ' · ' + esc(ns ? ns.name : '') + (nx.repeatRule && nx.repeatRule !== 'once' ? ' · ' + repeatLabel(nx.repeatRule) : '') + '</span>');
      }
    } else {
      if (a.repeatRule && a.repeatRule !== 'once') chips.push('<span class="nextchip rep">' + ic('repeat', 11) + repeatLabel(a.repeatRule) + '跟进</span>');
      if (opt.over) chips.push('<span class="nextchip red">已过期未完成</span>');
      else if (off) chips.push('<span class="nextchip red">' + esc(off.name) + '放假</span>');
      else if (!dutyOn(a.date)) chips.push('<span class="nextchip gray">非值班日</span>');
    }
    if (chips.length) h += '<div class="chips">' + chips.join('') + '</div>';
    h += '</div>';
    h += '<button class="chk' + (a.done ? ' on' : '') + '" data-act="toggle" data-id="' + esc(a.id) + '" title="' + (a.done ? '点击取消完成' : '点击标记已完成') + '">' + (a.done ? ic('check', 13, 2.4) : '') + '</button>';
    h += '</div>';
    return h;
  }

  function weekHTML(now, appts) {
    var today = ymd(now);
    var start = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -now.getDay());
    var h = '<div class="week">';
    for (var i = 0; i < 7; i++) {
      var d = addDays(start, i), ds = ymd(d), off = offName(ds), cls = 'wd';
      if (off) cls += ' hol'; else if (dutyOn(ds)) cls += ' duty';
      if (ds === today) cls += ' today';
      var has = appts.some(function (a) { return a.date === ds; });
      h += '<div class="' + cls + '" data-act="weekday" data-date="' + ds + '" title="' + ds + ' · ' + dayTag(ds).label + ' · 点击在这天新增预约">' +
        '<span class="dw">' + ['日', '一', '二', '三', '四', '五', '六'][i] + '</span><span class="dn">' + d.getDate() + '</span>' + (has ? '<span class="dm"></span>' : '') + '</div>';
    }
    return h + '</div>';
  }

  function headHTML(title, sub, dateStr, count, opt) {
    opt = opt || {};
    var tag = opt.tag || dayTag(dateStr);
    return '<div class="dayh' + (opt.over ? ' overdue' : '') + '"><b>' + title + '</b><span class="dsub">' + sub + '</span><span class="tg ' + tag.cls + '">' + esc(tag.label) + '</span><span class="hline"></span><span class="cnt">' + count + ' 条</span></div>';
  }

  /* 未定时预约：待排期卡片（高亮） */
  function pendingCardHTML(p) {
    var lv = levelOf(p.level);
    var when = '';
    if (p.createdAt) {
      var d = new Date(p.createdAt);
      if (!isNaN(d.getTime())) when = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    var h = '<div class="pendcard" data-act="pedit" data-id="' + esc(p.id) + '">';
    h += '<div class="pdl1"><span class="lvd" style="background:' + esc(lv.color) + '"></span><span class="pdnm">' + esc(p.name || '未命名') + '</span><span class="pdinfo">' + esc(metaText(p)) + '</span><span class="pdst">待排期</span></div>';
    if (p.memo) h += '<div class="pdmemo">' + esc(p.memo) + '</div>';
    (p.fields || []).forEach(function (f) { if ((f.label || '').trim() || (f.value || '').trim()) h += '<div class="pdmemo">' + esc(f.label || '备注') + '：' + esc(f.value || '') + '</div>'; });
    h += '<div class="pdl2"><span class="pdsrc">' + esc(when) + (when ? ' · ' : '') + esc(sourceLabel(p.source)) + '</span><button type="button" class="pdbtn" data-act="pschedule" data-id="' + esc(p.id) + '">安排时间</button></div>';
    h += '</div>';
    return h;
  }

  function pendingHTML() {
    var list = pendings().slice().sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
    if (!list.length) {
      return '<div class="pendinv"><span class="pi-t">有预约但还没定时间？</span><button type="button" class="pi-btn" data-act="add-pending">＋ 记一条未定时</button><button type="button" class="pi-btn ghost" data-act="open-import">从微信导入</button></div>';
    }
    var h = '<div class="pendbox' + (UI.unsHot ? ' hot' : '') + '" id="pendBox">';
    h += '<div class="pendhd"><span class="pd-flag">' + ic('bell', 11, 2.2) + ' 未定时</span><b>待排期</b><span class="pd-n">' + list.length + ' 条还没安排时间</span><span class="pd-tools"><button type="button" class="pd-tool" data-act="add-pending">＋ 记一条</button><button type="button" class="pd-tool" data-act="open-import">导入</button></span></div>';
    list.forEach(function (p) { h += pendingCardHTML(p); });
    h += '<div class="pdtip">' + ic('bell', 10) + ' 当天下午、之后每天早 / 中 / 晚高亮提醒，直到点「安排时间」</div></div>';
    return h;
  }

  /* 从转发文字里粗略识别：年级 / 班级 / 姓名 / 性别（结果填进表单让老师确认） */
  function parseAppointmentText(text) {
    var raw = String(text || '').replace(/\s+/g, ' ').trim();
    var out = { name: '', grade: '', cls: '', gender: '', memo: raw.slice(0, 80) };
    if (!raw) return out;
    var opt = optionsOf();
    var grades = opt.grades.slice();
    ['七年级', '八年级', '九年级', '高一', '高二', '高三'].forEach(function (g) { if (grades.indexOf(g) < 0) grades.push(g); });
    grades.sort(function (a, b) { return b.length - a.length; });
    var work = raw;
    for (var i = 0; i < grades.length; i++) {
      if (grades[i] && work.indexOf(grades[i]) >= 0) { out.grade = grades[i]; work = work.split(grades[i]).join(' '); break; }
    }
    if (!out.grade) { var gm = work.match(/(初[一二三]|高[一二三]|[一二三四五六七八九]年级)/); if (gm) { out.grade = gm[1]; work = work.replace(gm[1], ' '); } }
    var cm = work.match(/(\d{1,2})\s*班/) || raw.match(/(\d{1,2})\s*班/);
    var cn = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    if (cm) { out.cls = cm[1] + '班'; work = work.replace(cm[0], ' '); }
    else {
      var cm2 = work.match(/([一二三四五六七八九十]{1,3})\s*班/);
      if (cm2) {
        var num = cm2[1].length === 1 ? cn[cm2[1]] : (/^十(.)$/.test(cm2[1]) ? 10 + (cn[cm2[1].slice(1)] || 0) : (cn[cm2[1][0]] || 0) * 10 + (cn[cm2[1][1]] || 0));
        out.cls = (num || cm2[1]) + '班'; work = work.replace(cm2[0], ' ');
      }
    }
    if (/性别\s*[:：]?\s*男|男生|男孩|男同学/.test(raw)) out.gender = '男';
    else if (/性别\s*[:：]?\s*女|女生|女孩|女同学/.test(raw)) out.gender = '女';
    var stop = ['心理辅导', '心理咨询', '心理老师', '心理', '辅导', '咨询', '预约', '想约', '家长', '班主任', '老师', '学生', '同学', '孩子', '麻烦', '帮忙', '安排', '时间', '一下', '最近', '情绪', '低落', '睡眠', '不好', '转发', '微信', '收到', '信息', '想', '请', '给', '帮', '的', '了', '吗', '吧', '呢', '说', '和', '与', '要', '在', '是', '有', '他', '她', '约'];
    stop.sort(function (a, b) { return b.length - a.length; });
    var segs = work.split(/[^\u4e00-\u9fa5]+/);
    for (var s = 0; s < segs.length && !out.name; s++) {
      var cand = segs[s]; if (!cand) continue;
      for (var k = 0; k < stop.length; k++) cand = cand.split(stop[k]).join('');
      var mm = cand.match(/^[\u4e00-\u9fa5]{2,4}$/);
      if (mm) out.name = mm[0];
    }
    return out;
  }

  function renderNote() {
    var note = $('#note');
    note.className = 'note' + (THEME.dark ? ' dark' : '');
    var now = new Date(), today = ymd(now); lastRenderDay = today;
    var appts = (S.appointments || []).slice();
    var overdue = appts.filter(function (a) { return a.date < today && !a.done; }).sort(byDateAsc);
    var todays = appts.filter(function (a) { return a.date === today; }).sort(byTimeAsc);
    var futureDates = Array.from(new Set(appts.filter(function (a) { return a.date > today; }).map(function (a) { return a.date; }))).sort();
    var weekStart = addDays(parseYmd(today), -now.getDay()), weekEnd = ymd(addDays(weekStart, 6));
    var pastDone = appts.filter(function (a) { return a.date < today && a.done && a.date >= ymd(weekStart); }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : byTimeAsc(b, a); });

    var h = '';
    var sg = sigOf();
    h += '<div class="nhd"><div><div class="ntitle">心理辅导预约</div><div class="nsub">' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + WK[now.getDay()] + (sg.name && sg.show ? ' · ' + esc(sg.name) : '') + '</div></div>' +
      '<div class="nicons"><button class="ib" data-act="open-workbench" title="工作台（辅导预约、辅导记录、家校共育等 8 个入口）">' + ic('grid', 15) + '</button><button class="ib" data-act="open-records" title="辅导记录（撰写 / 查看 / 导出 Word）">' + ic('book', 15) + '</button><button class="ib" data-act="collapse" title="收起成一条">' + ic('collapse', 15) + '</button><button class="ib" data-act="open-settings" title="设置">' + ic('sliders', 15) + '</button><button class="ib" data-act="hide" title="隐藏到托盘（程序继续运行）">' + ic('x', 15) + '</button></div></div>';

    // 未定时预约：顶部高亮提醒条（高亮度黄）
    var allPend = pendings().slice().sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
    if (!allPend.length) UI.unsHot = false;
    if (allPend.length) {
      var pn = allPend.slice(0, 2).map(function (x) { return x.name || '未命名'; }).join('、') + (allPend.length > 2 ? ' 等' : '');
      h += '<div class="flash hot' + (UI.unsHot ? ' hit' : '') + '" data-act="jump-pend"><span class="pulse"></span><div class="ftxt"><div class="f1">' + allPend.length + ' 条预约还没定时间：' + esc(pn) + '</div><div class="f2">点这里去安排 · 当天下午起每天早 / 中 / 晚都会提醒</div></div><span class="hgo">去安排</span></div>';
    }

    // 顶部闪烁提醒条
    var pending = overdue[0] || todays.filter(function (a) { return !a.done; })[0];
    if (pending) {
      var ps = slotOf(pending);
      var f1 = (ps ? esc(ps.name) + ' ' + esc(ps.start) : '节次已删除') + ' · ' + esc(pending.name || '') + ' 还没标记完成';
      var f2 = overdue.length ? '已过期未完成 · 点右侧圆圈即标记完成' : '点右侧圆圈即可完成，提醒随之消失';
      h += '<div class="flash" data-act="flash" data-id="' + esc(pending.id) + '"><span class="pulse"></span><div class="ftxt"><div class="f1">' + f1 + '</div><div class="f2">' + f2 + '</div></div><button class="fb" data-act="toggle" data-id="' + esc(pending.id) + '">标记完成</button></div>';
    } else if (todays.length) {
      var nd = todays.filter(function (a) { return a.done && nextOf(a); })[0];
      var sub = '共 ' + todays.length + ' 条都已完成';
      if (nd) { var nx = nextOf(nd); sub += ' · 下一次 ' + fmtSlash(nx.date) + ' ' + weekCn(nx.date); }
      h += '<div class="flash ok"><span class="pulse"></span><div class="ftxt"><div class="f1">今天 ' + todays.length + ' 条辅导都已完成</div><div class="f2">' + sub + '</div></div></div>';
    } else {
      h += '<div class="flash quiet">今天没有预约，好好休息</div>';
    }

    // 有未定时预约时，待排期高亮区紧跟顶部提醒，抬眼就能看到
    if (allPend.length) h += pendingHTML();

    h += weekHTML(now, appts);

    if (pastDone.length) {
      h += '<button class="pastrow" data-act="past-toggle"><span>本周已过</span><span class="pline"></span><span>已完成 ' + pastDone.length + ' 条</span><span style="display:inline-flex;transform:rotate(' + (UI.pastOpen ? 90 : 0) + 'deg)">' + ic('chev', 11) + '</span></button>';
      if (UI.pastOpen) h += '<div class="applist" style="margin-top:6px">' + pastDone.map(function (a) { return cardHTML(a); }).join('') + '</div>';
    }

    if (overdue.length) {
      h += '<div class="dayh overdue"><b>已过期未完成</b><span class="dsub">请尽快处理</span><span class="tg hol">待处理</span><span class="hline"></span><span class="cnt">' + overdue.length + ' 条</span></div>' +
        '<div class="applist">' + overdue.map(function (a) { return cardHTML(a, { over: true }); }).join('') + '</div>';
    }

    if (todays.length) {
      h += headHTML('今天', weekCn(today) + ' ' + fmtSlash(today), today, todays.length) +
        '<div class="applist">' + todays.map(function (a) { return cardHTML(a); }).join('') + '</div>';
    }

    futureDates.forEach(function (ds) {
      var list = appts.filter(function (a) { return a.date === ds; }).sort(byTimeAsc);
      var d = parseYmd(ds), diff = diffDays(ds, today);
      var title = diff === 1 ? '明天' : WK[d.getDay()];
      var sub = diff === 1 ? WK[d.getDay()] + ' ' + fmtSlash(ds) : fmtSlash(ds);
      h += headHTML(title, sub, ds, list.length) + '<div class="applist">' + list.map(function (a) { return cardHTML(a); }).join('') + '</div>';
    });

    if (!todays.length && !futureDates.length && !overdue.length) {
      h += '<div class="empty-tip">还没有预约，点下方「新增预约」开始<br>左键拖动标题栏可移动 · 关闭按钮会收进系统托盘</div>';
    }

    // 没有待排期时，给一条不占地方的入口（记录未定时预约 / 微信导入）
    if (!allPend.length) h += pendingHTML();

    var cd = countdownInfo();
    var cdHTML = cd ? ('<div class="cl">' + esc(cd.label) + '</div><div class="cv">' + (cd.days === 0 ? '今天' : cd.days + ' <small>天</small>') + '</div>')
      : '<div class="cl" style="cursor:pointer">校历未填写</div><div class="cv">—</div>';
    h += '<div class="ft"><button class="addbtn" data-act="add">' + ic('plus', 14, 2.2) + '<span>新增预约</span></button><div class="cd" data-act="open-settings" title="设置校历">' + cdHTML + '</div></div>';
    if (sg.name && sg.show) h += '<div class="sigfoot">—— ' + esc(sg.name) + '</div>';

    note.innerHTML = h;
  }

  function renderFold() {
    var fb = $('#foldbar');
    fb.className = 'foldbar' + (THEME.dark ? ' dark' : '');
    var today = ymd(new Date()), appts = S.appointments || [];
    var overdue = appts.filter(function (a) { return a.date < today && !a.done; }).sort(byDateAsc);
    var todayPend = appts.filter(function (a) { return a.date === today && !a.done; }).sort(byTimeAsc);
    var pending = overdue.concat(todayPend);
    var uns = pendings();
    var grip = '<span class="fgrip" title="按住可拖动位置"><svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg></span>';
    if (pending.length) {
      fb.classList.remove('ok');
      var p = pending[0], ps = slotOf(p);
      fb.innerHTML = '<span class="pulse"></span><div class="fbm"><div class="fb1">心理辅导 · 今日 ' + todayPend.length + ' 条待完成' + (overdue.length ? ' · 逾期 ' + overdue.length + ' 条' : '') + (uns.length ? ' · ' + uns.length + ' 条未定时' : '') + '</div>' +
        '<div class="fb2">' + (ps ? esc(ps.name) + ' ' + esc(ps.start) : '节次已删除') + ' ' + esc(p.name || '') + (p.date < today ? ' · ' + fmtSlash(p.date) : '') + '</div></div>' + grip + '<span class="fchev">' + ic('collapse', 14) + '</span>';
    } else if (uns.length) {
      // 收起时也保持高亮：有预约但还没定时间
      fb.classList.add('uns');
      var nms = uns.slice(0, 2).map(function (x) { return x.name || '未命名'; }).join('、') + (uns.length > 2 ? ' 等' : '');
      fb.innerHTML = '<span class="pulse"></span><div class="fbm"><div class="fb1">' + uns.length + ' 条预约还没定时间</div><div class="fb2">' + esc(nms) + ' · 点一下展开去安排</div></div>' + grip + '<span class="fchev">' + ic('collapse', 14) + '</span>';
    } else {
      fb.classList.add('ok');
      var later = appts.filter(function (a) { return a.date > today && !a.done; }).length;
      fb.innerHTML = '<span class="pulse"></span><div class="fbm"><div class="fb1">心理辅导 · 今日没有待完成</div><div class="fb2">' + (later ? '后续还有 ' + later + ' 条预约' : '点一下展开便签') + '</div></div>' + grip + '<span class="fchev">' + ic('collapse', 14) + '</span>';
    }
  }

  /* ============================================================ 辅导记录（撰写 / 列表 / 导出 Word） */
  /* 新建 / 编辑辅导记录：优先打开独立的“辅导记录编辑窗口”（renderer/editor.html，大窗口便于撰写）；
     若独立窗口打开失败，则退回窗口内的小表单 modal（旧逻辑保留作兜底）。 */
  function openRecordForm(mode, opts) {
    opts = opts || {};
    var data = null, id = null;
    if (mode === 'edit') {
      var r = findRecord(opts.id);
      if (!r) { toast('这条辅导记录不存在'); return; }
      id = r.id;
      data = Object.assign(defaultRecord({ name: r.studentName || '', cls: r.cls || '', type: r.type || 'first', date: r.date || '' }), r);
      if (!Array.isArray(data.helpSource)) data.helpSource = [];
      if (!Array.isArray(data.problemTypes)) data.problemTypes = [];
      data.type = r.type === 'follow' ? 'follow' : 'first';
      data.sessionNo = +r.sessionNo || 1;
    } else {
      data = defaultRecord(opts.src || {});
      if (opts.type) data.type = opts.type;
    }
    if (window.api && api.openRecordEditor) {
      var snap = JSON.parse(JSON.stringify(data));
      api.openRecordEditor({ mode: mode, id: id, data: snap }).then(function (res) {
        if (res && res.ok) return;
        openRecordFormInline(mode, id, snap, opts.backToDone || null, (res && res.msg) || '');
      }).catch(function () {
        openRecordFormInline(mode, id, snap, opts.backToDone || null, '');
      });
      return;
    }
    openRecordFormInline(mode, id, data, opts.backToDone || null, '');
  }
  function openRecordFormInline(mode, id, data, backToDone, errMsg) {
    if (errMsg) toast(errMsg);
    UI.recForm = { mode: mode, id: id, data: data, backToDone: backToDone || null };
    UI.modal = { type: 'record' };
    renderOverlay();
    syncWindowSize();
    if (mode === 'new') setTimeout(function () { var n = $('#rf-name'); if (n && !n.value) n.focus(); }, 60);
  }
  function closeRecordModal() {
    UI.recForm = null;
    closeModal();
  }
  function autoGrowEl(ta, max) {
    if (!ta) return;
    ta.style.height = 'auto';
    var full = ta.scrollHeight, mh = max || 220;
    ta.style.height = Math.max(46, Math.min(full, mh)) + 'px';
    ta.style.overflowY = full > mh ? 'auto' : 'hidden';
  }
  function autoGrowRecTAs() {
    $all('#overlayRoot .rec-ta').forEach(function (ta) { autoGrowEl(ta, 220); });
  }
  function syncRecForm() {
    var rf = UI.recForm; if (!rf) return;
    var d = rf.data;
    $all('#overlayRoot [data-rf]').forEach(function (el) {
      var k = el.getAttribute('data-rf');
      if (k === 'sessionNo') d[k] = Math.max(1, Math.min(999, parseInt(el.value, 10) || 1));
      else d[k] = el.value;
    });
  }
  function syncRecOtherRows() {
    var rf = UI.recForm; if (!rf) return;
    var d = rf.data;
    $all('#overlayRoot .rf-other[data-other-for]').forEach(function (row) {
      var k = row.getAttribute('data-other-for');
      var on;
      if (k === 'identity') on = d.identity === 'other';
      else if (k === 'method') on = d.method === 'other';
      else on = Array.isArray(d[k]) && d[k].indexOf('other') >= 0;
      row.classList.toggle('show', on);
    });
  }
  function recordFormHTML(rf) {
    if (!rf) return '';
    var d = rf.data, isF = d.type !== 'follow';
    function rfText(k, ph, attrs) {
      return '<input class="inp" data-rf="' + k + '" value="' + esc(d[k] || '') + '" placeholder="' + esc(ph || '') + '"' + (attrs || '') + '>';
    }
    function rfArea(k, ph) {
      return '<textarea class="inp rec-ta" data-rf="' + k + '" rows="2" placeholder="' + esc(ph || '') + '">' + esc(d[k] || '') + '</textarea>';
    }
    function row(label, inner, cls) {
      return '<div class="fld' + (cls ? ' ' + cls : '') + '"><span class="fl">' + label + '</span><div class="fctrl">' + inner + '</div></div>';
    }
    function stack(label, inner, cls) {
      return '<div class="fld stack' + (cls ? ' ' + cls : '') + '"><span class="fl">' + label + '</span><div class="fctrl">' + inner + '</div></div>';
    }
    function chips(k, multi, group, sel) {
      return '<div class="chips">' + REC_OPTS[group].map(function (o) {
        var on = sel.indexOf(o.id) >= 0;
        return '<button type="button" class="rchip' + (on ? ' on' : '') + '" data-act="' + (multi ? 'rf-multi' : 'rf-single') + '" data-k="' + k + '" data-v="' + o.id + '">' + esc(o.label) + '</button>';
      }).join('') + '</div>';
    }
    function otherRow(forKey, inputKey, ph) {
      var vals = forKey === 'identity' ? [d.identity] : forKey === 'method' ? [d.method] : (Array.isArray(d[forKey]) ? d[forKey] : []);
      var on = vals.indexOf('other') >= 0;
      return '<div class="fld rf-other' + (on ? ' show' : '') + '" data-other-for="' + forKey + '"><span class="fl">其他说明</span><div class="fctrl"><input class="inp" data-rf="' + inputKey + '" value="' + esc(d[inputKey] || '') + '" placeholder="' + esc(ph || '') + '" maxlength="50"></div></div>';
    }

    var h = '<div class="modal recmodal"><div class="formhd"><div class="fh-t">' + (rf.mode === 'edit' ? '编辑辅导记录' : '写辅导记录') + '</div><button class="ib" data-act="record-cancel" title="关闭">' + ic('x', 15) + '</button></div>';
    h += '<div class="formtip" style="margin-top:0;margin-bottom:7px">字段按学校《心理辅导记录卡》与《追踪记录卡》设置，保存后可在「辅导记录」里查看、修改，或按原模板导出 Word。</div>';
    h += '<div class="seg rec-type"><button type="button" class="' + (isF ? 'on' : '') + '" data-act="rf-type" data-v="first">首次记录卡</button><button type="button" class="' + (!isF ? 'on' : '') + '" data-act="rf-type" data-v="follow">追踪跟进卡</button></div>';

    h += '<div class="sec-t">基本信息</div>';
    h += row('姓名*', rfText('studentName', '学生姓名（或代号）', ' id="rf-name" maxlength="20"'));
    h += row('性别', '<select class="inp" data-rf="gender"><option value="女"' + (d.gender === '女' ? ' selected' : '') + '>女</option><option value="男"' + (d.gender === '男' ? ' selected' : '') + '>男</option></select>');
    h += row('年龄', rfText('age', '如 14', ' maxlength="6" inputmode="numeric"'));
    h += row('班级', rfText('cls', '如 七年级3班', ' maxlength="20"'));
    h += row('班主任', rfText('headTeacher', '班主任姓名', ' maxlength="20"'));
    h += row('健康状况', rfText('health', '如 良好 / 需关注', ' maxlength="30"'));
    h += row('辅导老师', rfText('counselor', '辅导老师姓名', ' maxlength="20"'));
    h += row('辅导日期', '<input type="date" class="inp" data-rf="date" value="' + esc(d.date || '') + '">');
    if (isF) {
      h += row('节次', rfText('slotName', '如 第3节 / 晚修1', ' maxlength="12"'));
    } else {
      h += row('起止时间', '<input type="time" class="inp" data-rf="start" value="' + esc(d.start || '') + '"><span class="tsep">至</span><input type="time" class="inp" data-rf="end" value="' + esc(d.end || '') + '">');
    }
    h += row('咨询时长', rfText('duration', '如 45分钟', ' maxlength="12"'));
    h += row('咨询次数', '<span class="rec-sn">第 <input type="number" class="inp" data-rf="sessionNo" min="1" max="999" value="' + esc(d.sessionNo || 1) + '"> 次</span>');

    h += '<div class="sec-t">身份与方式</div>';
    h += stack('身份', chips('identity', false, 'identity', [d.identity || 'student']));
    h += otherRow('identity', 'identityOther', '身份选“其他”时填写，如 宿舍管理员');
    h += stack('辅导方式', chips('method', false, 'method', [d.method || 'face']));
    h += otherRow('method', 'methodOther', '方式选“其他”时填写');
    h += row(isF ? '联系电话' : '备注', rfText(isF ? 'phone' : 'memo', isF ? '家长或学生联系电话（选填）' : '本次辅导备注（选填）', ' maxlength="80"'));

    h += '<div class="sec-t">谈话内容</div>';
    if (isF) {
      h += stack('主诉', rfArea('chiefComplaint', '学生 / 家长 / 班主任反映的主要问题'));
      h += stack('已有评估或诊断', rfArea('priorAssessment', '心理测量、医院诊断等（没有可留空）'));
      h += stack('评估', rfArea('assessment', '心理与精神障碍症状评估、危险性评估'));
      h += stack('学生自述', rfArea('selfNarrative', '学生自己怎么说、主要困扰是什么'));
      h += stack('原因分析', rfArea('analysis', '诱因、维持因素，家庭 / 学校 / 个人等方面'));
      h += stack('辅导过程', rfArea('process', '谈了什么、用了什么方法、学生反应如何'));
      h += stack('辅导效果', rfArea('effect', '学生状态变化、本次达成什么'));
    } else {
      h += stack('学生自述', rfArea('selfNarrative', '学生自己怎么说、期间有什么变化'));
      h += stack('原因分析', rfArea('analysis', '问题背后的原因、本次新发现'));
      h += stack('辅导过程', rfArea('process', '谈了什么、用了什么方法、学生反应如何'));
      h += stack('辅导效果', rfArea('effect', '学生状态变化、本次达成什么'));
      h += stack('本次辅导作业', rfArea('homework', '留给学生的练习或小任务'));
      h += stack('下次辅导计划', rfArea('nextPlan', '下一步辅导重点或转介建议'));
    }

    h += '<div class="sec-t">分类与评估</div>';
    if (isF) {
      h += stack('求助方式', chips('helpSource', true, 'help', d.helpSource));
      h += otherRow('helpSource', 'helpOther', '求助方式选“其他”时填写');
      h += stack('问题类型', chips('problemTypes', true, 'problems', d.problemTypes));
      h += otherRow('problemTypes', 'problemOther', '问题类型选“其他”时填写');
      h += stack('问题程度', chips('severity', false, 'severity', [d.severity || '']));
      h += stack('情况', chips('situation', false, 'situation', [d.situation || '']));
    }
    h += stack('处理意见', chips('advice', false, 'advice', [d.advice || '']));

    h += '<div class="sec-t">签名</div>';
    h += row('辅导老师签名', '<div class="sign-hint">打印后在此处签名</div>');
    h += '<div class="sign-note">此栏留空：导出的 Word 记录卡签名处保持空白，打印后由心理老师亲笔签名。</div>';
    h += row('签名日期', '<input type="date" class="inp" data-rf="signDate" value="' + esc(d.signDate || '') + '">');

    var delBtn = rf.mode === 'edit' ? '<button type="button" class="btn danger sm" data-act="record-delete">删除</button>' : '';
    h += '<div class="formbtns">' + delBtn + '<button type="button" class="btn gho" data-act="record-cancel">取消</button><button type="button" class="btn pri" data-act="record-save">' + (rf.mode === 'edit' ? '保存修改' : '保存记录') + '</button></div></div>';
    return h;
  }

  function saveRecordForm() {
    var rf = UI.recForm; if (!rf) return;
    syncRecForm();
    var d = rf.data;
    d.studentName = String(d.studentName || '').trim();
    d.cls = String(d.cls || '').trim();
    if (!d.studentName) { toast('请填写学生姓名'); var n = $('#rf-name'); if (n) n.focus(); return; }
    if (!d.date || !parseYmd(d.date)) { toast('请选择辅导日期'); return; }
    if (d.type !== 'follow') d.type = 'first';
    d.sessionNo = Math.max(1, Math.min(999, parseInt(d.sessionNo, 10) || 1));
    if (d.type === 'follow' && !String(d.duration || '').trim() && /^\d{1,2}:\d{2}$/.test(d.start || '') && /^\d{1,2}:\d{2}$/.test(d.end || '')) {
      var mins = toMin(d.end) - toMin(d.start);
      if (mins > 0) d.duration = mins + '分钟';
    }
    if (!d.signDate || !parseYmd(d.signDate)) d.signDate = d.date;
    d.signature = '';
    d.helpSource = (Array.isArray(d.helpSource) ? d.helpSource : []).filter(function (x) { return REC_OPTS.help.some(function (o) { return o.id === x; }); });
    d.problemTypes = (Array.isArray(d.problemTypes) ? d.problemTypes : []).filter(function (x) { return REC_OPTS.problems.some(function (o) { return o.id === x; }); });
    var nowIso = new Date().toISOString();
    var backToDone = rf.backToDone;
    if (rf.mode === 'edit') {
      var r = findRecord(rf.id); if (!r) { closeRecordModal(); return; }
      Object.assign(r, d, { updatedAt: nowIso });
      persist({ records: S.records });
      UI.recForm = null;
      closeModal();
      if (UI.panel === 'records') renderRecords(); else renderAll();
      toast('已保存修改');
    } else {
      var nr = Object.assign({}, d, { id: uid(), createdAt: nowIso, updatedAt: nowIso });
      S.records = records(); S.records.push(nr);
      persist({ records: S.records });
      UI.recForm = null;
      if (backToDone && findApt(backToDone)) {
        UI.modal = { type: 'done', id: backToDone };
        renderOverlay(); syncWindowSize();
        toast('已保存辅导记录');
      } else {
        closeModal();
        if (UI.panel === 'records') renderRecords(); else renderAll();
        toast('已保存辅导记录');
      }
    }
  }

  function renderRecordsList() {
    var box = $('#recList'); if (!box) return;
    var q = String(UI.recSearch || '').trim().toLowerCase();
    var filter = UI.recType || 'all';
    var all = records().slice().sort(function (a, b) {
      if (recordDateOrd(a) === recordDateOrd(b)) return 0;
      return recordDateOrd(a) < recordDateOrd(b) ? 1 : -1;
    });
    var list = all.filter(function (r) {
      if (!r) return false;
      if (filter !== 'all' && (r.type === 'follow' ? 'follow' : 'first') !== filter) return false;
      if (!q) return true;
      var hay = [r.studentName, r.cls, r.headTeacher, r.counselor, r.slotName, r.chiefComplaint, r.selfNarrative, r.analysis, r.process, r.effect, r.homework, r.nextPlan,
        (r.problemTypes || []).map(function (x) { return recOptLabel('problems', x); }).join(' '),
        (r.helpSource || []).map(function (x) { return recOptLabel('help', x); }).join(' '),
        recOptLabel('advice', r.advice), recOptLabel('severity', r.severity), recOptLabel('situation', r.situation)].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var h = '';
    if (!all.length) {
      h += '<div class="rec-empty"><div class="re-ic">' + ic('book', 26) + '</div><b>还没有辅导记录</b><p>点右上角「+ 写记录」，会打开一个单独的大窗口按学校记录卡填写；<br>也可以在便签里点「已完成」时顺手填写，会自动带入学生、日期和节次。</p><button type="button" class="btn sm pri" data-act="rec-new">' + ic('plus', 12, 2.2) + ' 写第一条记录</button></div>';
      box.innerHTML = h;
      return;
    }
    h += '<div class="rec-sum">共 <b>' + all.length + '</b> 条记录' + (filter !== 'all' || q ? '，当前显示 <b>' + list.length + '</b> 条' : '') + '</div>';
    if (!list.length) {
      h += '<div class="rec-empty sm"><b>没有符合条件的记录</b><p>换个关键词，或把筛选切回“全部”。</p></div>';
      box.innerHTML = h;
      return;
    }
    list.forEach(function (r) {
      var isFollow = r.type === 'follow';
      var dt = r.date || '';
      var sub = [r.cls, r.sessionNo ? '第 ' + r.sessionNo + ' 次' : '', r.duration, r.counselor].filter(Boolean).join(' · ');
      var issues = (r.problemTypes || []).map(function (x) { return recOptLabel('problems', x); }).filter(Boolean);
      var adv = recOptLabel('advice', r.advice);
      var fullEx = String(r.process || r.selfNarrative || r.chiefComplaint || r.effect || '').replace(/\s+/g, ' ').trim();
      var ex = fullEx.length > 72 ? fullEx.slice(0, 72) + '…' : fullEx;
      h += '<div class="rec-card">';
      h += '<div class="rec-top"><span class="rec-date">' + (dt ? esc(fmtMd(dt)) + ' <small>' + esc(weekCn(dt)) + '</small>' : '日期未填') + '</span><span class="rec-kind ' + (isFollow ? 'follow' : 'first') + '">' + recTypeLabel(r.type) + '</span>' + (adv ? '<span class="rec-adv">' + esc(adv) + '</span>' : '') + '</div>';
      h += '<div class="rec-name">' + esc(r.studentName || '未命名') + '</div>';
      if (sub) h += '<div class="rec-meta">' + esc(sub) + '</div>';
      if (issues.length) h += '<div class="rec-tags">' + issues.slice(0, 6).map(function (x) { return '<span class="rec-tag">' + esc(x) + '</span>'; }).join('') + (issues.length > 6 ? '<span class="rec-tag more">+' + (issues.length - 6) + '</span>' : '') + '</div>';
      if (ex) h += '<div class="rec-ex">' + esc(ex) + '</div>';
      h += '<div class="rec-acts"><button type="button" class="btn sm pri" data-act="rec-export" data-id="' + esc(r.id) + '">导出 Word</button><button type="button" class="btn sm gho" data-act="rec-edit" data-id="' + esc(r.id) + '">编辑</button><button type="button" class="btn sm danger" data-act="rec-del" data-id="' + esc(r.id) + '">删除</button></div>';
      h += '</div>';
    });
    box.innerHTML = h;
  }

  function renderRecords() {
    var panel = $('#panel');
    var oldBody = $('#panelBody');
    var keepScroll = (oldBody && !panel.classList.contains('hidden')) ? oldBody.scrollTop : 0;
    panel.className = 'panel';
    var h = '<div class="panel-h"><button class="ib" data-act="rec-back" title="返回"><span style="display:inline-flex;transform:rotate(180deg)">' + ic('chev', 15) + '</span></button><span class="pt">辅导记录</span><button class="btn sm pri" data-act="rec-new">' + ic('plus', 12, 2.2) + ' 写记录</button><button class="ib" data-act="hide" title="隐藏到托盘">' + ic('x', 15) + '</button></div><div class="panel-b" id="panelBody">';
    h += '<div class="rec-tools"><input id="recSearch" class="inp" placeholder="搜索姓名、班级、问题类型或内容" value="' + esc(UI.recSearch || '') + '" maxlength="40"><div class="seg rec-filter">' +
      [['all', '全部'], ['first', '首次'], ['follow', '跟进']].map(function (t) {
        var on = (UI.recType || 'all') === t[0];
        return '<button type="button" class="' + (on ? 'on' : '') + '" data-act="rec-filter" data-v="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div></div>';
    h += '<div id="recList"></div>';
    h += '<div class="setnote">记录保存在这台电脑的数据文件里，不上传；导出的 Word 和备份文件含学生姓名，请妥善保管。</div>';
    h += '</div>';
    panel.innerHTML = h;
    var nb = $('#panelBody');
    if (nb && keepScroll) nb.scrollTop = keepScroll;
    renderRecordsList();
  }

  /* ============================================================ 弹层渲染 */
  function renderOverlay() {
    var root = $('#overlayRoot');
    if (!UI.modal) { root.className = ''; root.innerHTML = ''; return; }
    root.className = 'overlay';
    if (UI.modal.type === 'done') {
      var a = findApt(UI.modal.id);
      if (!a) { UI.modal = null; root.className = ''; root.innerHTML = ''; return; }
      root.innerHTML = doneHTML(a);
    } else if (UI.modal.type === 'form') {
      root.innerHTML = formHTML(UI.form);
      autoGrowMemo();
    } else if (UI.modal.type === 'record') {
      root.innerHTML = recordFormHTML(UI.recForm);
      autoGrowRecTAs();
      syncRecOtherRows();
    } else if (UI.modal.type === 'import') {
      root.innerHTML = importHTML();
    } else if (UI.modal.type === 'confirm') {
      var c = UI.modal;
      root.innerHTML = '<div class="modal center"><h4>' + esc(c.title || '请确认') + '</h4><div class="msub" style="margin-top:6px;white-space:pre-line">' + esc(c.text || '') + '</div><div class="mbtns" style="margin-top:14px"><button class="btn ' + (c.danger ? 'danger' : 'pri') + '" data-act="confirm-ok">' + esc(c.okText || '确定') + '</button><button class="btn gho" data-act="confirm-cancel">取消</button></div></div>';
    } else if (UI.modal.type === 'recovery') {
      var rc = UI.modal;
      root.innerHTML = '<div class="modal center"><h4>' + esc(rc.title || '应急恢复码（只显示这一次）') + '</h4>' +
        '<div class="msub" style="margin-top:6px">请抄写并保存在便签之外（如纸质备忘）。本机只保存哈希，无法再次查看；重新生成后旧码立即失效。</div>' +
        '<div style="font:700 20px/1.4 Consolas,monospace;letter-spacing:2px;padding:12px;margin:12px 0;background:#F5ECE0;border-radius:12px;color:#2E2722">' + esc(rc.code || '') + '</div>' +
        '<div class="mbtns"><button class="btn pri" data-act="recovery-ok">我已抄好</button></div></div>';
    }
  }
  function openModal(m) { UI.modal = m; renderOverlay(); syncWindowSize(); }
  function closeModal() { UI.modal = null; UI.form = null; UI.formDraft = null; UI.recForm = null; renderOverlay(); syncWindowSize(); }

  function doneHTML(a) {
    var slot = slotOf(a), mt = metaText(a), rule = a.repeatRule || 'once', isRep = rule !== 'once';
    var sug = defaultNextDate(isRep ? rule : 'once');
    var mh = isRep ? (repeatLabel(rule) + '跟进：下次自动排到 ' + fmtSlash(sug) + ' ' + weekCn(sug) + '（遇假或非值班日顺延）') : '选“已预约”会自动带入学生信息，只需确认时间';
    var fullCls = (a.grade || '') + (a.cls || '');
    var recCnt = records().filter(function (r) { return r && r.studentName === (a.name || '') && (!fullCls || !r.cls || r.cls === fullCls); }).length;
    return '<div class="modal center"><div class="mic">' + ic('check', 22, 2.4) + '</div><h4>这次辅导已完成</h4>' +
      '<div class="msub">' + esc(a.name || '') + ' · ' + (slot ? esc(slot.name) : '') + (mt ? ' · ' + esc(mt) : '') + '</div>' +
      '<button type="button" class="btn gho block rec-entry-btn" data-act="done-record">' + ic('book', 14) + ' 填写辅导记录' + (recCnt ? '（第 ' + (recCnt + 1) + ' 次）' : '（首次）') + '</button>' +
      '<div class="mq">有没有预约下一次？</div><div class="mh">' + esc(mh) + '</div>' +
      '<div class="mbtns"><button class="btn pri" data-act="next-yes">已预约，去安排时间</button><button class="btn gho" data-act="next-no">暂时没有</button></div>' +
      '<div class="mfoot">选“暂时没有”：本次流程结束，卡片保持已完成。<br><button class="linkbtn" data-act="undo-done">点错了？撤销完成</button></div></div>';
  }

  function openForm(mode, opts) {
    opts = opts || {};
    var src = opts.src || {};
    var unscheduled = (mode === 'edit-pending') || (mode === 'new' && opts.scheduled === false);
    var repeatRule;
    if (mode === 'edit') repeatRule = src.repeatRule || 'once';
    else if (mode === 'next') repeatRule = opts.repeatRule || src.repeatRule || S.settings.repeatDefault || 'weekly';
    else repeatRule = opts.repeatRule || 'once';
    var slots = visibleSlots();
    var slotId = opts.slotId || src.slotId || (slots[0] && slots[0].id) || '';
    if (!slots.some(function (s) { return s.id === slotId; })) slotId = (slots[0] && slots[0].id) || '';
    UI.form = {
      mode: mode, id: opts.id || null, prevId: opts.prevId || null, pendingId: opts.pendingId || null, source: opts.source || null,
      fields: (src.fields || []).map(function (x) { return { label: x.label || '', value: x.value || '' }; }),
      data: {
        scheduled: !unscheduled,
        name: src.name || '', grade: src.grade || '', cls: src.cls || '', gender: src.gender || '女',
        level: src.level || levels()[0].id, date: opts.date || src.date || nextDutyAfterToday(),
        slotId: slotId, repeatRule: repeatRule, memo: src.memo || ''
      }
    };
    UI.modal = { type: 'form' };
    renderOverlay(); updateFormHint(); syncWindowSize();
    if (mode === 'new') setTimeout(function () { var n = $('#f-name'); if (n) n.focus(); }, 60);
  }

  function importHTML() {
    return '<div class="modal"><div class="formhd"><div class="fh-t">从微信 / 小程序转发导入</div><button class="ib" data-act="imp-cancel" title="关闭">' + ic('x', 15) + '</button></div>' +
      '<div class="formtip" style="margin-top:0;margin-bottom:8px">把班主任、家长或学生发来的预约消息粘贴到下面（在微信里复制后可直接点「读取剪贴板」）。系统会识别年级、班级、姓名，打开表单让你确认后存为<b>未定时预约</b>，再统一安排时间。</div>' +
      '<textarea id="imp-text" class="inp imp-ta" placeholder="例如：七年级3班张三，家长说最近情绪低落，想预约心理辅导" maxlength="500"></textarea>' +
      '<div class="improw"><button type="button" class="btn gho sm" data-act="imp-clip">' + ic('shield', 12) + ' 读取剪贴板</button><span class="sd">识别不准时可在下一步表单里改</span></div>' +
      '<div class="formbtns"><button class="btn gho" data-act="imp-cancel">取消</button><button class="btn pri" data-act="imp-parse">识别并打开表单</button></div></div>';
  }

  function openImport() {
    UI.modal = { type: 'import' };
    UI.unsHot = false;
    renderOverlay(); syncWindowSize();
    setTimeout(function () { var t = $('#imp-text'); if (t) t.focus(); }, 80);
  }

  function formHTML(f) {
    if (!f) return '';
    var d = f.data, slots = visibleSlots();
    var sch = d.scheduled !== false;
    var title = f.mode === 'edit' ? '编辑预约' : f.mode === 'next' ? '预约下一次' : f.mode === 'edit-pending' ? '编辑未定时预约' : f.mode === 'schedule' ? '安排时间' : (sch ? '新增预约' : '记一条未定时预约');
    var h = '<div class="modal"><div class="formhd"><div class="fh-t">' + title + '</div><button class="ib" data-act="form-cancel" title="关闭">' + ic('x', 15) + '</button></div>';
    if (f.mode === 'next') h += '<div class="formtip" style="margin-top:0;margin-bottom:8px">已带入 ' + esc(d.name) + ' 的信息，只需确认时间和周期。</div>';
    if (f.mode === 'schedule') h += '<div class="formtip" style="margin-top:0;margin-bottom:8px">给 <b>' + esc(d.name) + '</b> 安排时间：选好日期和节次保存后，这条「未定时」会自动转为正式预约并停止高亮提醒。</div>';
    if (f.mode === 'edit-pending') h += '<div class="formtip" style="margin-top:0;margin-bottom:8px">这条还没有定时间。保存后回到便签点「安排时间」再排进日历。</div>';

    /* 预约类型：已定时间 / 未定时（先记录），仅新增时可选 */
    if (f.mode === 'new') {
      h += '<div class="fld"><span class="fl">预约类型</span><div class="fctrl"><div class="seg"><button type="button" class="' + (sch ? 'on' : '') + '" data-act="form-timing" data-v="1">已定时间</button><button type="button" class="' + (!sch ? 'on' : '') + '" data-act="form-timing" data-v="0">未定时（先记录）</button></div></div></div>';
    }

    if (sch) {
      h += '<div class="fld"><span class="fl">日期</span><div class="fctrl"><input type="date" id="f-date" class="inp" value="' + esc(d.date) + '"><div class="quickchips"><button type="button" class="qchip" data-act="quick-date" data-v="today">今天</button><button type="button" class="qchip" data-act="quick-date" data-v="tomorrow">明天</button><button type="button" class="qchip" data-act="quick-date" data-v="nextduty">下个值班日</button></div></div></div>';
      h += '<div class="fld"><span class="fl">节次</span><div class="fctrl"><select id="f-slot" class="inp">' + slots.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === d.slotId ? ' selected' : '') + '>' + esc(s.name) + ' · ' + esc(s.start) + '–' + esc(s.end) + '</option>'; }).join('') + '</select></div></div>';
    } else {
      h += '<div class="formtip" style="margin-top:0;margin-bottom:2px">只记学生信息，不用选日期和节次。保存后进入便签<b>「待排期 · 未定时」</b>：当天下午、第二天早上 / 下午 / 晚上以及之后每天高亮提醒，直到你为 TA 安排时间。</div>';
    }
    h += '<div class="fld"><span class="fl">姓名</span><div class="fctrl"><input id="f-name" class="inp" value="' + esc(d.name) + '" placeholder="学生姓名" maxlength="20"></div></div>';
    var opt = optionsOf();
    var gradeList = opt.grades.slice(); if (d.grade && gradeList.indexOf(d.grade) < 0) gradeList.push(d.grade);
    var classList = opt.classes.slice(); if (d.cls && classList.indexOf(d.cls) < 0) classList.push(d.cls);
    h += '<div class="fld"><span class="fl">年级</span><div class="fctrl"><select id="f-grade" class="inp"><option value="">未选择</option>' + gradeList.map(function (g) { return '<option value="' + esc(g) + '"' + (g === d.grade ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select><button type="button" class="qchip" data-act="goto-options" title="去设置里增删年级与班级">增删选项</button></div></div>';
    h += '<div class="fld"><span class="fl">班级</span><div class="fctrl"><select id="f-cls" class="inp"><option value="">未选择</option>' + classList.map(function (c) { return '<option value="' + esc(c) + '"' + (c === d.cls ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div></div>';
    h += '<div class="fld"><span class="fl">性别</span><div class="fctrl"><select id="f-gender" class="inp"><option value="女"' + (d.gender === '女' ? ' selected' : '') + '>女</option><option value="男"' + (d.gender === '男' ? ' selected' : '') + '>男</option></select></div></div>';
    h += '<div class="fld"><span class="fl">预警级别</span><div class="fctrl"><div class="seg lvseg">' + levels().map(function (lv) {
      return '<button type="button" class="' + (lv.id === d.level ? 'on' : '') + '" data-act="form-level" data-v="' + esc(lv.id) + '"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + esc(lv.color) + ';margin-right:4px;vertical-align:1px"></span>' + esc(lv.name) + '</button>';
    }).join('') + '</div></div></div>';
    if (sch) {
      h += '<div class="fld"><span class="fl">重复跟进</span><div class="fctrl"><div class="seg">' + ['once', 'weekly', 'biweekly'].map(function (r) {
        return '<button type="button" class="' + (r === d.repeatRule ? 'on' : '') + '" data-act="form-repeat" data-v="' + r + '">' + repeatLabel(r) + '</button>';
      }).join('') + '</div></div></div>';
    }
    h += '<div class="fld top"><span class="fl">备注</span><div class="fctrl"><textarea id="f-memo" class="inp memoarea" rows="1" maxlength="300" placeholder="' + (sch ? '如 情绪低落 · 近期睡眠差' : '如 班主任转达：最近情绪低落') + '">' + esc(d.memo) + '</textarea></div></div>';
    h += '<div id="f-fields">' + f.fields.map(function (x, i) {
      return '<div class="fld"><span class="fl">栏目</span><div class="fctrl"><input class="inp ff-label" style="flex:1" value="' + esc(x.label) + '" placeholder="栏目名，如 辅导主题"><input class="inp ff-val" style="flex:1.2" value="' + esc(x.value) + '" placeholder="内容"><button type="button" class="tdel" data-act="form-del-field" data-i="' + i + '">×</button></div></div>';
    }).join('') + '</div>';
    h += '<button type="button" class="linkbtn" data-act="form-add-field">+ 添加自定义栏目</button>';
    h += '<div class="formtip" id="f-hint"></div>';
    var delBtn = (f.mode === 'edit' || f.mode === 'edit-pending') ? '<button class="btn danger sm" style="height:36px;flex:0 0 auto" data-act="form-delete">删除</button>' : '';
    var saveTxt = (f.mode === 'edit' || f.mode === 'edit-pending') ? '保存修改' : f.mode === 'schedule' ? '确认安排' : (sch ? '保存预约' : '记下这条');
    h += '<div class="formbtns">' + delBtn + '<button class="btn gho" data-act="form-cancel">取消</button><button class="btn pri" data-act="form-save">' + saveTxt + '</button></div></div>';
    return h;
  }

  function syncFormDraft() {
    var f = UI.form; if (!f) return;
    var gn = $('#f-name'); if (!gn) return;
    f.data.name = gn.value; f.data.grade = $('#f-grade').value; f.data.cls = $('#f-cls').value;
    f.data.gender = $('#f-gender').value;
    if ($('#f-date')) f.data.date = $('#f-date').value;
    if ($('#f-slot')) f.data.slotId = $('#f-slot').value;
    f.data.memo = $('#f-memo').value;
    var lbs = $all('#f-fields .ff-label'), vals = $all('#f-fields .ff-val');
    f.fields = f.fields.map(function (x, i) { return { label: lbs[i] ? lbs[i].value : x.label, value: vals[i] ? vals[i].value : x.value }; });
  }

  /* 备注框随内容自动增高（多行全部可见），最高 240px 后框内滚动 */
  function autoGrowMemo() {
    var ta = $('#f-memo'); if (!ta) return;
    ta.style.height = 'auto';
    var full = ta.scrollHeight;
    var max = 240;
    var h = Math.max(30, Math.min(full, max));
    ta.style.height = h + 'px';
    ta.style.overflowY = full > max ? 'auto' : 'hidden';
    syncWindowSize();
  }

  function updateFormHint() {
    var f = UI.form; if (!f) return;
    var box = $('#f-hint'), dt = $('#f-date'), sl = $('#f-slot'); if (!box) return;
    if (f.data.scheduled === false) {
      var u = unschedTimes();
      box.className = 'formtip';
      box.innerHTML = '不占节次、不进日历。保存后进入<b>待排期</b>：记录当天 <b>' + esc(u.sameDay) + '</b> 起，之后每天 <b>' + esc(u.morning) + ' / ' + esc(u.afternoon) + ' / ' + esc(u.evening) + '</b> 高亮提醒，直到安排时间（时刻可在设置里改）。';
      return;
    }
    var date = dt ? dt.value : f.data.date;
    var rule = f.data.repeatRule || 'once';
    var parts = []; var warn = false;
    if (!date || !parseYmd(date)) { parts.push('请选择预约日期。'); }
    else {
      var off = offName(date), tag = dayTag(date);
      if (off) { warn = true; parts.push('<b>' + esc(tag.label) + '</b>：这一天按放假处理' + (rule !== 'once' ? '，自动生成时会顺延到下一个值班日' : '，仍可手动预约并会标出提示') + '。'); }
      else if (tag.cls === 'off') { warn = true; parts.push('<b>非值班日</b>：仍可手动添加预约，卡片会标出“非值班日”。'); }
    }
    if (rule !== 'once') {
      parts.push('按<b>' + repeatLabel(rule) + '跟进</b>：每次标记完成后，从完成当天起算 ' + (rule === 'weekly' ? '7' : '14') + ' 天后，遇法定节假日、春秋假、本地假期或非值班日，自动顺延到下一个值班日。');
    } else {
      parts.push('仅这一次；完成后会问你是否预约下一次。');
    }
    var chosen = sl && sl.value ? findSlot(sl.value) : null;
    if (chosen) parts.push('本次提醒按「' + esc(chosen.name) + ' ' + esc(chosen.start) + '」的作息计算。');
    box.className = 'formtip' + (warn ? ' warn' : '');
    box.innerHTML = parts.join('<br>');
  }

  /* ============================================================ 设置面板 */
  function provOptions(sel) {
    return Object.keys(window.CITIES || {}).map(function (p) { return '<option value="' + esc(p) + '"' + (p === sel ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('');
  }
  function cityOptions(prov, sel) {
    var cs = (window.CITIES || {})[prov] || [];
    return cs.map(function (c) { return '<option value="' + esc(c) + '"' + (c === sel ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
  }

  function renderSettings() {
    var panel = $('#panel');
    var oldBody = $('#panelBody');
    var keepScroll = (oldBody && !panel.classList.contains('hidden')) ? oldBody.scrollTop : 0;
    panel.className = 'panel';
    var st = S.settings, r = st.reminders || {}, c = st.calendar || {}, h = st.holidays || {}, lock = st.lock || {}, theme = st.theme || {};
    var cd = countdownInfo();
    var holYears = Object.keys(h.years || {}).filter(function (y) { return h.years[y] && Object.keys(h.years[y]).length; });
    var holCached = holYears.length ? '可用：' + holYears.map(function (y) { return y + ' 年（' + ((h.sources && h.sources[y]) || '内置') + '）'; }).join('、') : '尚无数据';
    var holStatus = '';
    if (h.allow !== true) holStatus = (h.allow === false ? '当前未允许联网，可在下方重新开启；' : '尚未选择是否允许联网；') + (holYears.length ? holCached + '（内置数据不联网也能用）。' : '');
    else if (h.updatedAt) holStatus = '上次联网更新：' + esc(new Date(h.updatedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) + '；' + esc(holCached);
    else holStatus = esc(holCached) + '。点“重新获取”可联网更新其他年份。';
    var ov = st.dutyOverrides || {};
    var ovDates = Object.keys(ov).sort();

    var htm = '<div class="panel-h"><button class="ib" data-act="back" title="返回便签"><span style="display:inline-flex;transform:rotate(180deg)">' + ic('chev', 15) + '</span></button><span class="pt">设置</span><button class="ib" data-act="hide" title="隐藏到托盘">' + ic('x', 15) + '</button></div><div class="panel-b" id="panelBody">';

    /* 1 值班日 */
    htm += '<div class="sec-t">值班日</div><div class="setrow"><div class="days">' +
      [1, 2, 3, 4, 5, 6, 0].map(function (dw) {
        var on = (st.dutyDays || []).indexOf(dw) >= 0;
        return '<button class="day' + (on ? ' on' : '') + '" data-act="duty-day" data-d="' + dw + '">' + ['日', '一', '二', '三', '四', '五', '六'][dw] + '</button>';
      }).join('') + '</div></div><div class="sd">点圆点切换平时哪几天值班；非值班日也可以手动加预约，只是续约自动排期时会跳过。</div>';
    htm += '<div class="sec-t" style="margin-top:12px">临时调整（某一天换班）</div>';
    if (ovDates.length) {
      htm += ovDates.map(function (ds) {
        return '<div class="setrow"><div class="grow1"><span class="sl">' + ds + ' ' + weekCn(ds) + '</span> <span class="sd" style="display:inline">→ ' + (ov[ds] ? '临时值班' : '临时不值班') + '</span></div><button class="tdel" data-act="ov-del" data-date="' + ds + '" title="删除">×</button></div>';
      }).join('');
    } else htm += '<div class="sd">暂无临时调整。</div>';
    htm += '<div class="setrow" style="border-bottom:0;padding-top:4px"><input type="date" id="ov-date" class="inp" style="flex:1"><select id="ov-val" class="inp" style="width:98px;flex:none"><option value="true">当天值班</option><option value="false">当天不值班</option></select><button class="btn sm pri" data-act="ov-add">添加</button></div>';

    /* 2 节次（可拖动排序；添加时插在当前选中节次之后） */
    htm += '<div class="sec-t">节次时间表（可拖动排序）</div>';
    htm += '<div class="sd" style="margin:-1px 0 4px">按住每行左侧的 ⠿ 上下拖动可自由调整顺序；点“添加一节”会在当前选中的节次<b>后面</b>新增。晚修节也在这张表里，少就加、多就删，名称和时间都能改。</div>';
    htm += '<div class="ttable"><div class="trow thead"><span></span><span>节次名称</span><span>开始</span><span></span><span>结束</span><span></span></div>' +
      visibleSlots().map(function (s) {
        return '<div class="trow' + (UI.slotSel === s.id ? ' sel' : '') + '" data-sid="' + esc(s.id) + '"><span class="tdrag" draggable="true" title="按住拖动调整顺序">' + ic('grip', 14, 2.8) + '</span><input class="tin name" data-slot="' + esc(s.id) + '" data-k="name" value="' + esc(s.name) + '" maxlength="6" title="点这里改节次名称">' +
          '<input class="tin" type="time" data-slot="' + esc(s.id) + '" data-k="start" value="' + esc(s.start) + '"><span style="text-align:center;color:#B3A594">–</span>' +
          '<input class="tin" type="time" data-slot="' + esc(s.id) + '" data-k="end" value="' + esc(s.end) + '"><button class="tdel" data-act="slot-del" data-id="' + esc(s.id) + '" title="删除该节">×</button></div>';
      }).join('') + '</div>';
    htm += '<button class="tadd" data-act="slot-add">' + ic('plus', 12, 2.2) + ' 添加一节</button><div class="thint">先点一下某一节（名称或时间框都可以）选中它，再点“添加一节”就会排在它后面；没选中时排在最后。点名称直接改字，如「大课间」「课后服务」「晚修1」；预约卡片、提醒和续约都会沿用改后的名字。</div>';

    /* 3 提醒 */
    htm += '<div class="sec-t">提醒时刻</div>';
    htm += '<div class="ckrow"><button class="cbox' + (r.prevDay ? ' on' : '') + '" data-act="rem-toggle" data-k="prevDay">' + (r.prevDay ? ic('check', 11, 3) : '') + '</button><span>前一天提醒明天</span><span class="rt"><input type="time" class="mini-time" data-remtime="prevDayTime" value="' + esc(r.prevDayTime || '18:00') + '"></span></div>';
    htm += '<div class="ckrow"><button class="cbox' + (r.dayMorning ? ' on' : '') + '" data-act="rem-toggle" data-k="dayMorning">' + (r.dayMorning ? ic('check', 11, 3) : '') + '</button><span>当天到校时提醒</span><span class="rt"><input type="time" class="mini-time" data-remtime="dayMorningTime" value="' + esc(r.dayMorningTime || '07:20') + '"></span></div>';
    htm += '<div class="ckrow"><button class="cbox' + (r.before1h ? ' on' : '') + '" data-act="rem-toggle" data-k="before1h">' + (r.before1h ? ic('check', 11, 3) : '') + '</button><span>辅导时间前 1 小时</span><span class="rt">课前 60 分钟</span></div>';
    htm += '<div class="ckrow"><button class="cbox' + (r.before10m ? ' on' : '') + '" data-act="rem-toggle" data-k="before10m">' + (r.before10m ? ic('check', 11, 3) : '') + '</button><span>辅导时间前 10 分钟</span><span class="rt">可选</span></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">未完成时重复提醒</div><div class="sd">已开始或已过期仍未完成，就按间隔提醒并持续闪烁，直到标记完成（22:00–07:00 不重复）</div></div><select id="rem-repeat" class="inp" style="width:94px;flex:none">' +
      [0, 10, 15, 20, 30, 60].map(function (m) { return '<option value="' + m + '"' + (+r.repeatMin === m ? ' selected' : '') + '>' + (m === 0 ? '关闭' : '每 ' + m + ' 分钟') + '</option>'; }).join('') + '</select></div>';
    htm += '<div class="toggle-row" data-act="rem-onlyfirst"><button class="sw' + (r.onlyFirstOfDay ? ' on' : '') + '"></button><div class="tt"><div class="sl">只提醒当天第一个预约</div><div class="sd">关闭后，当天每个预约都按上述时刻提醒</div></div></div>';
    var u = unschedTimes();
    htm += '<div class="sec-t" style="margin-top:14px">未定时预约的提醒时刻（高亮提醒）</div>';
    htm += '<div class="ckrow"><span class="rt" style="margin-left:0;color:#B0653A;font-weight:700">记录当天下午</span><span class="rt" style="margin-left:auto"><input type="time" class="mini-time" data-unstime="sameDay" value="' + esc(u.sameDay) + '"></span></div>';
    htm += '<div class="ckrow"><span class="rt" style="margin-left:0;color:#B0653A;font-weight:700">之后每天：早上</span><span class="rt" style="margin-left:auto"><input type="time" class="mini-time" data-unstime="morning" value="' + esc(u.morning) + '"></span></div>';
    htm += '<div class="ckrow"><span class="rt" style="margin-left:0;color:#B0653A;font-weight:700">之后每天：下午</span><span class="rt" style="margin-left:auto"><input type="time" class="mini-time" data-unstime="afternoon" value="' + esc(u.afternoon) + '"></span></div>';
    htm += '<div class="ckrow"><span class="rt" style="margin-left:0;color:#B0653A;font-weight:700">之后每天：晚上</span><span class="rt" style="margin-left:auto"><input type="time" class="mini-time" data-unstime="evening" value="' + esc(u.evening) + '"></span></div>';
    htm += '<div class="setnote">记下「未定时预约」后：当天到「记录当天下午」提醒一次；第二天起每天早 / 下午 / 晚各高亮提醒一次，同时发系统通知；安排时间或删除后自动停止。</div>';

    /* 4 重复跟进默认 */
    htm += '<div class="sec-t">重复跟进默认周期</div><div class="setrow"><div class="grow1"><div class="sl">完成后提议的下次周期</div><div class="sd">每次完成时仍可改成仅一次 / 每周 / 每半月；周期从实际完成当天起算，遇假或非值班日顺延。</div></div><div class="seg"><button class="' + (st.repeatDefault !== 'biweekly' ? 'on' : '') + '" data-act="repeat-default" data-v="weekly">每周</button><button class="' + (st.repeatDefault === 'biweekly' ? 'on' : '') + '" data-act="repeat-default" data-v="biweekly">每半月</button></div></div>';

    /* 4.5 年级与班级选项（可增删，适配初中 / 高中等不同学段） */
    var opt = optionsOf();
    function optChips(kind, arr) {
      if (!arr.length) return '<div class="sd">暂无，可在下面输入框添加。</div>';
      return '<div class="opt-chips">' + arr.map(function (v, i) {
        return '<span class="editchip">' + esc(v) + '<button type="button" data-act="opt-del" data-kind="' + kind + '" data-i="' + i + '" title="删除">×</button></span>';
      }).join('') + '</div>';
    }
    htm += '<div class="sec-t">年级与班级选项（可自行增删）</div>';
    htm += '<div class="sl" style="margin-top:2px">年级</div>' + optChips('grades', opt.grades) +
      '<div style="display:flex;gap:5px;margin-top:6px"><input id="add-grade" class="inp" style="height:28px" placeholder="新增年级，如 高一" maxlength="12"><button class="btn sm gho" data-act="opt-add" data-kind="grades">添加</button></div>';
    htm += '<div class="sl" style="margin-top:10px">班级</div>' + optChips('classes', opt.classes) +
      '<div style="display:flex;gap:5px;margin-top:6px"><input id="add-class" class="inp" style="height:28px" placeholder="新增班级，如 13班" maxlength="12"><button class="btn sm gho" data-act="opt-add" data-kind="classes">添加</button></div>';
    htm += '<div class="setnote">这里增删后，预约表单里的“年级”“班级”下拉选项会立刻更新；编辑旧预约时，若原值不在列表里也会自动带上。小学 / 初中 / 高中老师按自己学校改就行。</div>';

    /* 5 城市与节假日 */
    htm += '<div class="sec-t">所在城市与法定节假日</div>';
    htm += '<div class="setrow" style="border-bottom:0;padding-bottom:2px"><div class="grow1"><div class="sl">所在城市</div><div class="sd">用于识别节假日与校历归属（默认广东省清远市，可改）</div></div></div>';
    htm += '<div style="display:flex;gap:6px"><select id="prov" class="inp">' + provOptions(st.city && st.city.province) + '</select><select id="city" class="inp">' + cityOptions(st.city && st.city.province, st.city && st.city.city) + '</select></div>';
    htm += '<div class="authbox"><div class="ah">' + ic('globe', 14) + ' 法定节假日联网</div><p>' + holStatus + '</p><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      (h.allow === true
        ? '<button class="btn sm pri" data-act="hol-fetch">重新获取</button><button class="btn sm gho" data-act="hol-off">关闭自动获取</button>'
        : '<button class="btn sm pri" data-act="hol-on">允许并获取</button><span class="sd" style="margin:0">只获取国务院放假安排，缓存本机，不上传任何学生信息</span>') +
      '</div></div>';
    htm += '<div class="setnote">遇到法定节假日、春假、秋假、本地特色假期或非值班日，自动续约会顺延到下一个值班日；手动仍可预约，卡片会标出“放假 / 非值班日”。</div>';

    /* 6 校历 */
    htm += '<div class="sec-t">本学期校历（寒暑假 · 春秋假 · 本地假期）</div>';
    function dateRow(label, sd, path, val) {
      return '<div class="setrow"><div class="grow1"><div class="sl">' + label + '</div><div class="sd">' + sd + '</div></div><input type="date" class="inp" style="width:138px;flex:none" data-cal="' + path + '" value="' + esc(val || '') + '"></div>';
    }
    htm += dateRow('寒假开始', '按学校通知填写，填完即倒计时', 'winterStart', c.winterStart);
    htm += dateRow('春季开学', '开学后倒计时自动切到暑假', 'springStart', c.springStart);
    htm += dateRow('暑假开始', '各地市校历无统一公开数据，由老师填写', 'summerStart', c.summerStart);
    function rangeRow(label, sd, prefix, obj) {
      obj = obj || {};
      return '<div class="setrow" style="border-bottom:0;padding-bottom:2px"><div class="grow1"><div class="sl">' + label + '</div><div class="sd">' + sd + '</div></div></div><div class="setrow" style="padding-top:2px"><input type="date" class="inp" data-cal="' + prefix + '.start" value="' + esc(obj.start || '') + '"><span style="color:#B3A594">→</span><input type="date" class="inp" data-cal="' + prefix + '.end" value="' + esc(obj.end || '') + '"></div>';
    }
    htm += rangeRow('春假', '起止日期按学校通知填写', 'springBreak', c.springBreak);
    htm += rangeRow('秋假', '起止日期按学校通知填写', 'autumnBreak', c.autumnBreak);
    htm += '<div class="sl" style="margin:9px 0 2px">本地特色假期 <span class="sd" style="font-weight:400">如三月三、盘王节、县庆等，按当地通知添加名称与起止</span></div>';
    (c.localBreaks || []).forEach(function (l) {
      htm += '<div style="padding:5px 0;border-bottom:1px dashed rgba(120,95,70,.12)"><div style="display:flex;gap:5px;align-items:center;margin-bottom:4px"><input class="inp" style="flex:1;height:28px" data-lb="' + esc(l.id) + '" data-k="name" value="' + esc(l.name || '') + '" placeholder="假期名称" maxlength="16"><button class="tdel" data-act="lb-del" data-id="' + esc(l.id) + '" title="删除">×</button></div><div style="display:flex;gap:5px;align-items:center"><input type="date" class="inp" style="flex:1;height:28px" data-lb="' + esc(l.id) + '" data-k="start" value="' + esc(l.start || '') + '"><span style="color:#B3A594">→</span><input type="date" class="inp" style="flex:1;height:28px" data-lb="' + esc(l.id) + '" data-k="end" value="' + esc(l.end || '') + '"></div></div>';
    });
    htm += '<button class="tadd" data-act="lb-add">' + ic('plus', 12, 2.2) + ' 添加本地特色假期</button>';
    htm += '<div class="formtip" id="calPreview">' + (cd ? ('倒计时：<b>' + esc(cd.label) + ' ' + cd.days + ' 天</b>（' + esc(cd.rawLabel || '') + ' ' + esc(cd.date) + '）') : '校历未填写：填写任意一个未来假期日期后，便签底部就会显示倒计时。') + '</div>';

    /* 7 主题 */
    htm += '<div class="sec-t">背景主题</div><div class="thumbs">';
    function thumb(id, name, bg) {
      return '<div class="thumb' + (theme.id === id ? ' sel' : '') + '" data-act="theme" data-id="' + id + '"><div class="tim" style="' + (bg ? 'background-image:url(\'' + bg + '\')' : '') + '">' + (bg ? '' : ic('plus', 18)) + '</div><div class="tn">' + name + '</div></div>';
    }
    htm += thumb('paper', '浅纸感', '../assets/%E6%B5%85%E7%BA%B8%E6%84%9F.png');
    htm += thumb('dusk', '暮色山景', '../assets/%E6%9A%AE%E8%89%B2%E5%B1%B1%E6%99%AF.png');
    htm += thumb('forest', '深林暮霭', '../assets/%E6%B7%B1%E6%9E%97%E6%9A%AE%E9%9C%AD.png');
    htm += '<div class="thumb' + (theme.id === 'custom' ? ' sel' : '') + '" data-act="theme" data-id="custom"><div class="tim" style="' + (theme.id === 'custom' && THEME.dataUrl ? 'background-image:url(\'' + THEME.dataUrl + '\')' : '') + '">' + (theme.id === 'custom' && THEME.dataUrl ? '' : ic('plus', 18)) + '</div><div class="tn">自定义图片</div></div>';
    htm += '</div><div class="setrow" style="margin-top:6px"><div class="grow1"><div class="sl">配色模式</div><div class="sd">自动＝按背景明暗切换深字浅底 / 浅字深底</div></div><div class="seg tiny">' +
      [['auto', '自动'], ['light', '浅色'], ['dark', '深色']].map(function (m) { return '<button class="' + ((theme.mode || 'auto') === m[0] ? 'on' : '') + '" data-act="theme-mode" data-v="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div>';
    htm += '<div class="setnote">当前以' + (THEME.dark ? '浅字深底' : '深字浅底') + '配色显示；自定义图片会复制到本机数据目录。</div>';

    /* 8 预警级别 */
    htm += '<div class="sec-t">预警级别（姓名旁圆点颜色与名称）</div>';
    levels().forEach(function (lv, i) {
      var canDel = ['none', 'low', 'mid', 'high'].indexOf(lv.id) < 0;
      htm += '<div class="levels-row"><input type="color" data-lv-color="' + esc(lv.id) + '" value="' + esc(lv.color) + '" title="圆点颜色"><input class="inp" data-lv-name="' + esc(lv.id) + '" value="' + esc(lv.name) + '" maxlength="6">' + (canDel ? '<button class="tdel" data-act="lv-del" data-id="' + esc(lv.id) + '" title="删除这个级别">×</button>' : '') + '</div>';
    });
    htm += '<button class="tadd" data-act="lv-add">' + ic('plus', 12, 2.2) + ' 添加级别</button>';

    /* 9 离开锁定 */
    var lockOff = lock.enabled === false;
    htm += '<div class="sec-t">离开锁定与隐私</div>';
    htm += '<div class="toggle-row" data-act="lock-toggle"><button class="sw' + (lockOff ? '' : ' on') + '"></button><div class="tt"><div class="sl">自动锁定（离开一会儿模糊内容）</div><div class="sd">打开后，连续无操作达到下方分钟数，或锁屏 / 睡眠时立即锁定；解锁前看不到学生姓名</div></div></div>';
    htm += '<div class="setrow"' + (lockOff ? ' style="opacity:.55"' : '') + '><div class="grow1"><div class="sl">自动锁定时间（分钟）</div><div class="sd">' + (lockOff ? '自动锁定已关闭，打开上方开关后生效' : '连续无操作达到该时间后模糊并锁定') + '</div></div><input type="number" id="lock-min" class="inp" style="width:72px;text-align:center;flex:none" min="1" max="120" value="' + esc(lock.autoLockMin || 5) + '"></div>';
    htm += '<div class="toggle-row" data-act="lock-start-toggle"><button class="sw' + (lock.lockOnStart ? ' on' : '') + '"></button><div class="tt"><div class="sl">启动软件时要求输入密码</div><div class="sd">配合「开机自动启动」，开机后必须输入密码才能看到便签内容；需先设置解锁密码</div></div></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">解锁密码</div><div class="sd">' + (META.hasPassword ? '已设置密码；锁定时可输入密码解锁，也可点「显示」用明码核对。' : '未设置密码（点击即可解锁）；建议设置密码，更稳妥。') + '</div></div>' +
      (META.hasPassword ? '<button class="btn sm gho" data-act="pw-clear">清除密码</button>' : '<div style="display:flex;gap:5px;align-items:center"><input type="' + (UI.pwPlain ? 'text' : 'password') + '" id="pw-new" class="inp" style="width:92px;height:28px" placeholder="新密码" maxlength="24"><button class="btn sm gho" data-act="pw-show" title="显示或隐藏密码">' + (UI.pwPlain ? '隐藏' : '显示') + '</button><button class="btn sm pri" data-act="pw-set">设置</button></div>') + '</div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">忘记密码 · 应急恢复码</div><div class="sd">' + (META.hasRecovery ? '已生成 1 组一次性恢复码（仅显示一次，本机只保存哈希）。忘记密码时在锁定界面点「忘记密码」重设；重新生成后旧码立即失效。' : '尚未生成恢复码；设置解锁密码时会自动生成 1 组，请抄写保存在便签之外。') + '</div></div>' +
      (META.hasPassword ? '<input type="' + (UI.pwPlain ? 'text' : 'password') + '" id="reg-curpw" class="inp" style="width:92px;height:28px" placeholder="当前密码" maxlength="24">' : '') +
      '<button class="btn sm gho" data-act="recovery-gen">' + (META.hasRecovery ? '重新生成' : '生成恢复码') + '</button></div>';

    /* 9.5 外部预约接入（微信转发 / 小程序 / 快捷指令） */
    var apiCfg = st.api || {}, am = META.api || {};
    htm += '<div class="sec-t">外部预约接入（微信转发 / 小程序 / 快捷指令）</div>';
    htm += '<div class="toggle-row" data-act="api-toggle"><button class="sw' + (apiCfg.enabled !== false ? ' on' : '') + '"></button><div class="tt"><div class="sl">启用本机预约接口</div><div class="sd">' + (apiCfg.enabled === false ? '已停用；外部工具暂时无法写入' : (am.running ? '运行中：' + esc(am.base) + '（仅本机 127.0.0.1 可访问）' : '未运行' + (am.error ? '：' + esc(am.error) : ''))) + '</div></div></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">接口端口</div><div class="sd">POST /api/appointment · 不带 date / slot 就记为未定时</div></div><input id="api-port" class="inp" type="number" min="1024" max="65535" style="width:78px;flex:none;text-align:center" value="' + esc(apiCfg.port || 47821) + '"><button class="btn sm gho" data-act="api-port">保存</button></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">接口口令（可选）</div><div class="sd">' + (apiCfg.token ? '已设置口令；调用时带 X-Api-Token 或 JSON 里的 token' : '未设置口令；只监听本机地址，仅这台电脑能调用') + '</div></div>' +
      (apiCfg.token ? '<button class="btn sm gho" data-act="api-clear-token">清除口令</button>' : '<input id="api-token" class="inp" style="width:82px;flex:none" placeholder="口令" maxlength="32"><button class="btn sm gho" data-act="api-token">保存</button>') + '</div>';
    htm += '<div class="authbox"><div class="ah">' + ic('globe', 14) + ' 调用示例（留给后续小程序 / 快捷指令）</div><p>POST ' + esc(am.base || ('http://127.0.0.1:' + (apiCfg.port || 47821))) + '/api/appointment<br>{"text":"七年级3班张三预约心理辅导"}<br>{"name":"张三","grade":"七年级","cls":"3班","memo":"家长转达"}<br>带 "date":"2026-12-18","slot":"第2节" 则直接排进日历；不带走待排期并高亮提醒。</p></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">收件箱（放文件自动导入）</div><div class="sd" style="word-break:break-all">' + esc(META.inboxPath || '') + ' · 支持 .json / .txt，处理完移到 processed</div></div><button class="btn sm gho" data-act="inbox-open">打开</button></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">从微信转发导入</div><div class="sd">在微信复制消息后，点这里粘贴识别（便签上的「从微信导入」同样可用）</div></div><button class="btn sm pri" data-act="open-import">导入</button></div>';

    /* 10 署名与转发安全 */
    var sg = sigOf();
    htm += '<div class="sec-t">署名与转发安全</div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">我的署名</div><div class="sd">显示在便签署名与系统提醒标题里，如“阿辉老师”；只保存在本机</div></div><div style="display:flex;gap:5px"><input id="sig-name" class="inp" style="width:96px;height:28px" value="' + esc(sg.name) + '" placeholder="如 阿辉老师" maxlength="16"><button class="btn sm pri" data-act="sig-save">保存</button></div></div>';
    htm += '<div class="toggle-row" data-act="sig-show"><button class="sw' + (sg.show ? ' on' : '') + '"></button><div class="tt"><div class="sl">在便签上显示署名</div><div class="sd">关闭后便签不显示，但系统提醒标题里仍会带上</div></div></div>';
    htm += '<div class="setrow" style="display:block;border-bottom:0"><div class="sl">转发与防篡改</div><div class="sd" style="margin-top:3px;line-height:1.65">安装包可以转给同事安装，预约数据不会跟着走（每人本机各存一份）。为避免被别人改过再转发，建议把安装包和 <b>SHA256SUMS.txt</b> 一起发，对方用 <code>certutil -hashfile 安装包.exe SHA256</code> 核对。本程序已开启应用包完整性校验，内部代码被改动后无法正常启动。</div>' +
      '<div class="fpbox"><span class="fpl">应用包指纹</span><b class="fpv">' + esc(META.fingerprint || '—') + '</b><span class="fpr">v' + esc(META.version || '1.0.0') + '</span><button class="btn sm gho" data-act="copy-fp">复制校验信息</button></div></div>';

    /* 10.5 反馈与联系 */
    var fb = String(st.feedbackEmail || '').trim();
    htm += '<div class="sec-t">反馈与联系</div>';
    htm += '<div class="setrow" style="display:block"><div class="sl">反馈邮箱</div><div class="sd" style="margin-top:2px">填写你的邮箱（可以随时改），别人有建议时可在设置里一键打开邮箱发给你</div>' +
      '<div style="display:flex;gap:5px;margin-top:7px"><input id="fb-email" class="inp" style="flex:1;height:28px" value="' + esc(fb) + '" placeholder="name@example.com" maxlength="80"><button class="btn sm pri" data-act="fb-save">保存</button></div></div>';
    htm += '<div class="fb-actions"><button class="btn sm gho" data-act="fb-mail"' + (fb ? '' : ' disabled') + '>' + ic('mail', 12) + ' 写反馈邮件</button><button class="btn sm gho" data-act="fb-copy">复制反馈信息</button></div>';
    htm += '<div class="thint">“写反馈邮件”只调用电脑自带的邮箱程序（Outlook / QQ 邮箱 / Foxmail 等），收件人就是上面的邮箱，正文会自动带上版本号和指纹；不会上传任何预约或学生信息。要改邮箱，直接改上方输入框再点保存。</div>';

    /* 10.8 辅导记录 */
    var recN = records().length;
    htm += '<div class="sec-t">辅导记录</div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">撰写与导出辅导记录卡</div><div class="sd">已保存 ' + recN + ' 条；点“写记录”、卡片上的“编辑”或便签“已完成”里的“填写辅导记录”，会在单独的大编辑窗口里打开记录卡（可最大化），保存后自动关闭。支持首次记录卡 / 追踪跟进卡，可按学校模板导出 Word。</div></div><button class="btn sm pri" data-act="open-records">打开</button></div>';

    /* 10.9 工作台与入口（改名 / 数据文件夹 / 模板库） */
    htm += '<div class="sec-t">工作台与入口</div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">心理辅导工作台</div><div class="sd">在独立的大窗口里集中使用 10 个入口：辅导预约、心育课课程表、辅导记录、用户管理、班主任/科任老师反馈、家校共育记录、危机干预记录、危机学生跟进、预警学生名单、心理普查数据。顺序可拖动或点小箭头调整，名称可直接改。</div></div><button class="btn sm pri" data-act="open-workbench">打开工作台</button></div>';
    htm += '<div class="setrow" style="display:block"><div class="sl">入口顺序与名称</div><div class="sd" style="margin-top:2px">↑↓ 调顺序（也可在工作台左侧「调整排序 / 改名」里拖动），直接改名字（留空恢复默认），改完立即生效</div><div class="navname-grid">';
    orderedWbModules().forEach(function (m, ix, arr) {
      htm += '<label class="navname-it"><span>' + esc(m.name) + '</span><div style="display:flex;gap:4px;align-items:center"><input class="inp" style="flex:1;min-width:0" data-nav-name="' + m.id + '" value="' + esc(navName(m.id)) + '" maxlength="12">' +
        '<button class="btn sm gho" data-act="nav-order" data-id="' + m.id + '" data-dir="up"' + (ix === 0 ? ' disabled' : '') + ' title="上移" style="padding:0 5px;font-size:10px;opacity:.65">↑</button>' +
        '<button class="btn sm gho" data-act="nav-order" data-id="' + m.id + '" data-dir="down"' + (ix === arr.length - 1 ? ' disabled' : '') + ' title="下移" style="padding:0 5px;font-size:10px;opacity:.65">↓</button></div></label>';
    });
    htm += '</div><div style="margin-top:8px"><button class="btn sm gho" data-act="nav-order-reset">恢复默认顺序</button></div></div>';
    htm += '<div class="setrow" style="display:block"><div class="sl">本地数据库文件夹</div><div class="sd" style="margin-top:2px">各入口的本地数据可各自指定存放文件夹（心育课课程表共用预约数据，不单独设置）；未设置时用默认数据目录。路径立即保存，对应板块开放后按此文件夹读写。</div>';
    var dirs = moduleDirs();
    WB_MODULES.filter(function (m) { return m.dir; }).forEach(function (m) {
      var p = String(dirs[m.id] || '').trim();
      htm += '<div class="dirrow"><span class="dn">' + esc(navName(m.id)) + '</span><span class="dp' + (p ? '' : ' none') + '" title="' + esc(p || '') + '">' + esc(p || '默认（本机数据目录）') + '</span>' +
        '<button class="btn sm gho" data-act="dir-pick" data-k="' + m.id + '">选择</button>' +
        (p ? '<button class="btn sm gho" data-act="dir-open" data-k="' + m.id + '">打开</button><button class="btn sm gho" data-act="dir-clear" data-k="' + m.id + '">清除</button>' : '') + '</div>';
    });
    htm += '</div>';
    var tpls = (META.templates || []);
    htm += '<div class="setrow" style="display:block"><div class="sl">模板库（导出空白 Word）</div><div class="sd" style="margin-top:2px">学校模板统一放在这里，点一下即可导出空白 .docx 打印使用；界面与文件名不带“附表X”前缀，以后新增模板也在这里加入。</div><div class="tpl-list">';
    var tplGroups = {};
    tpls.forEach(function (t) { (tplGroups[t.group] = tplGroups[t.group] || []).push(t); });
    Object.keys(tplGroups).forEach(function (g) {
      htm += '<div class="tpl-g">' + esc(g) + '</div>';
      tplGroups[g].forEach(function (t) {
        htm += '<div class="tpl-row"><span class="tn">' + esc(t.name) + '</span><button class="btn sm gho" data-act="tpl-blank" data-id="' + esc(t.id) + '">导出空白 Word</button></div>';
      });
    });
    htm += '<div class="tpl-g">心理普查 / 汇报模板</div><div class="tpl-row"><span class="tn" style="color:var(--ink3)">接口已预留，待补充模板后在此加入</span><button class="btn sm gho" disabled>暂未开放</button></div></div></div>';

    /* 11 启动与数据 */
    htm += '<div class="sec-t">启动与数据</div>';
    var pinTop = S.settings.pinTop !== false;
    htm += '<div class="toggle-row" data-act="pintop"><button class="sw' + (pinTop ? ' on' : '') + '"></button><div class="tt"><div class="sl">窗口始终置顶</div><div class="sd">' + (pinTop ? '便签始终盖在其他窗口上方，方便随时看到预约（默认）。不想挡住别的窗口可关掉' : '已关闭：便签会像普通窗口一样被其他窗口盖住；要找回它，点屏幕右下角托盘图标，或看桌面上的便签小条') + '</div></div></div>';
    var inTb = S.settings.showInTaskbar === true;
    htm += '<div class="toggle-row" data-act="taskbar"><button class="sw' + (inTb ? ' on' : '') + '"></button><div class="tt"><div class="sl">在任务栏显示</div><div class="sd">' + (inTb ? '任务栏会多一个便签按钮；关掉窗口或收起后仍可从任务栏找回' : '不在任务栏占位置（默认）。需要时点屏幕右下角托盘图标打开；便签收起成小条时本来就不占任务栏，点小条即可展开') + '</div></div></div>';
    htm += '<div class="toggle-row" data-act="autolaunch"><button class="sw' + (META.autoLaunch ? ' on' : '') + '"></button><div class="tt"><div class="sl">开机自动启动</div><div class="sd">登录 Windows 后在桌面右侧自动出现便签</div></div></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">数据位置</div><div class="sd" style="word-break:break-all">' + esc(META.dataPath || '') + '</div></div><button class="btn sm gho" data-act="open-data">打开文件夹</button></div>';
    htm += '<div class="setrow" style="display:block"><div class="sl">数据备份与迁移</div><div class="sd" style="margin-top:2px">换电脑时用：把这台电脑上的预约、待排期和全部设置导出成一个备份文件（自定义背景图也会一起带走）；在新电脑上装好本程序后点“导入备份”，选回这个文件即可恢复</div><div class="fb-actions"><button class="btn sm gho" data-act="data-export">导出备份</button><button class="btn sm gho" data-act="data-import">导入备份</button></div><div class="thint">备份文件里含学生姓名和班级，请只通过自己的 U 盘 / 微信文件传输等方式保管，不要发到公开群里。</div></div>';
    htm += '<div class="setrow" style="display:block"><div class="sl">预约记录统计（Excel）</div><div class="sd" style="margin-top:2px">把历次预约（含已完成、未完成、逾期未完成、未定时待排期）导出成 Excel 表格（.xlsx）：一张「预约记录」明细表 + 一张「统计汇总」表（按年级、班级、预警级别、月份、完成情况统计），可用 Excel / WPS 打开查看和做进一步统计。</div><div class="fb-actions"><button class="btn sm gho" data-act="excel-export">导出 Excel 统计表</button></div><div class="thint">导出的是这台电脑上保存的全部记录；文件含学生姓名和班级，请妥善保管，不要发到公开群。</div></div>';
    htm += '<div class="setrow"><div class="grow1"><div class="sl">卸载本程序</div><div class="sd">' + (META.uninstaller ? '会打开系统卸载向导；预约数据默认保留，需要时可先在这里打开数据文件夹备份' : '当前是免安装版，没有卸载程序：直接删除整个程序文件夹即可；数据可另外删除') + '</div></div>' + (META.uninstaller ? '<button class="btn sm danger" data-act="uninstall">卸载</button>' : '') + '</div>';

    /* 12 检查更新 */
    var upCfg = st.update || {};
    var upSt = META.update || {};
    var ur = upSt.result || null;
    var curVer = META.version || '1.0.0';
    var skipThis = !!(ur && ur.ok && ur.latest && upCfg.skippedVersion && cmpVer(upCfg.skippedVersion, ur.latest) === 0);
    var staleRes = !!(ur && ur.feedUrl && String(upCfg.feedUrl || '').trim() && ur.feedUrl !== String(upCfg.feedUrl || '').trim());
    htm += '<div class="sec-t">检查更新</div>';
    htm += '<div class="updbox"><div class="updtop"><span class="updcur">当前版本 v' + esc(curVer) + '</span>';
    if (upSt.checking) htm += '<span class="updtag mut">正在检查…</span>';
    else if (ur && !ur.ok) htm += '<span class="updtag err">检查未成功</span>';
    else if (ur && ur.ok && ur.status === 'newer' && !skipThis) htm += '<span class="updtag new">发现新版本 v' + esc(ur.latest) + '</span>';
    else if (ur && ur.ok && ur.status === 'newer' && skipThis) htm += '<span class="updtag mut">已忽略 v' + esc(ur.latest) + '</span>';
    else if (ur && ur.ok) htm += '<span class="updtag ok">已是最新</span>';
    htm += '</div>';
    var upWhen = upCfg.lastCheckAt ? ('上次检查成功：' + fmtDateTime(upCfg.lastCheckAt)) : '还没有成功检查过';
    if (staleRes) upWhen += ' · 清单地址改过了，下面还是上一次的结果，请重新检查';
    htm += '<div class="updmsg">' + esc(upWhen) + '</div>';

    if (upSt.downloading && ur && ur.ok && ur.status === 'newer') {
      var pr = upSt.progress || {};
      htm += '<div class="updbar"><i id="updBarFill" style="width:' + (pr.percent || 0) + '%"></i></div>' +
        '<div class="updprog" id="updProg">正在下载 v' + esc(ur.latest) + ' 安装包… ' + fmtBytes(pr.received || 0) + (pr.total ? ' / ' + fmtBytes(pr.total) : '') + (pr.percent ? '（' + pr.percent + '%）' : '') + '</div>';
    } else if (ur && !ur.ok) {
      htm += '<div class="updmsg" style="color:#B23A2E">' + esc(ur.msg || '检查更新失败') + (ur.feedUrl ? '（' + esc(ur.feedUrl) + '）' : '') + '</div>';
    } else if (ur && ur.ok && ur.status === 'newer') {
      if (skipThis) {
        htm += '<div class="updmsg">新版本 v' + esc(ur.latest) + ' 的提示已忽略，不再自动提醒；<button class="linkbtn" data-act="upd-unignore">取消忽略</button></div>';
      } else {
        var dl = upSt.downloaded;
        htm += '<div class="updnew"><div class="uv">新版本 v' + esc(ur.latest) + '</div>' +
          '<div class="ud">' + (ur.publishedAt ? '发布日期：' + esc(ur.publishedAt) : '') + (ur.size ? (ur.publishedAt ? ' · ' : '') + '安装包约 ' + fmtBytes(ur.size) : '') +
          (!ur.publishedAt && !ur.size ? '从更新清单读取到新版本' : '') + '</div>' +
          (ur.notes ? '<div class="updnotes">' + esc(ur.notes) + '</div>' : '') + '</div>';
        if (dl && dl.path && cmpVer(dl.version, ur.latest) === 0) {
          htm += '<div class="updmsg">' + (dl.verified ? '安装包已下载，并通过 ' + esc(String(dl.verified).toUpperCase()) + ' 校验（' + fmtBytes(dl.bytes) + '）' : '安装包已下载（' + fmtBytes(dl.bytes) + '）；清单未提供校验值，安装前请确认来源可信') + '</div>' +
            '<div class="updpath">' + esc(dl.path) + '</div>' +
            '<div class="updacts"><button class="btn sm pri" data-act="upd-install">立即安装 v' + esc(ur.latest) + '</button><button class="btn sm gho" data-act="upd-download">重新下载</button>' +
            (ur.pageUrl ? '<button class="btn sm gho" data-act="upd-page">打开发布页</button>' : '') + '<button class="btn sm gho" data-act="upd-ignore">忽略此版本</button></div>';
        } else {
          htm += '<div class="updacts">' +
            (ur.url ? '<button class="btn sm pri" data-act="upd-download">下载并安装</button>' : '') +
            (ur.pageUrl || ur.url ? '<button class="btn sm gho" data-act="upd-page">用浏览器打开发布页</button>' : '') +
            (ur.url ? '<button class="btn sm gho" data-act="upd-copy-link">复制下载链接</button>' : '') +
            '<button class="btn sm gho" data-act="upd-ignore">忽略此版本</button></div>';
        }
        if (ur.sha256) htm += '<div class="thint">安装包 SHA256：' + esc(String(ur.sha256).toLowerCase()) + '</div>';
        else if (ur.sha512) htm += '<div class="thint">安装包已提供 SHA512 校验值，下载完成后会自动校验。</div>';
        else htm += '<div class="thint">清单里没有提供 SHA256 / SHA512 校验值，下载后无法自动核对安装包完整性。</div>';
      }
    } else if (ur && ur.ok && ur.status === 'ahead') {
      htm += '<div class="updmsg">' + esc(ur.msg || ('当前版本 v' + curVer + ' 已比清单里的版本新，无需更新')) + '</div>';
    } else if (ur && ur.ok) {
      htm += '<div class="updmsg">' + esc(ur.msg || ('当前已是最新版本 v' + curVer)) + '</div>';
    } else {
      htm += '<div class="updmsg">点“检查更新”，从更新清单读取最新版本号并与当前版本对比。</div>';
    }
    htm += '<div class="updacts"><button class="btn sm pri" data-act="upd-check"' + (upSt.checking ? ' disabled' : '') + '>' + (upSt.checking ? '正在检查…' : '检查更新') + '</button><button class="btn sm gho" data-act="upd-example">复制清单示例</button></div></div>';
    htm += '<div class="setrow" style="display:block;margin-top:6px"><div class="sl">更新清单地址</div><div class="sd" style="margin-top:2px">填一个公开可访问的地址：本程序推荐的 update.json，或 electron-builder 打包生成的 latest.yml，也支持 GitHub / Gitee 的 Releases 最新版接口地址。留空则不检查更新。</div>' +
      '<div style="display:flex;gap:5px;margin-top:7px"><input id="upd-feed" class="inp" style="flex:1;height:28px" placeholder="https://…/update.json" maxlength="300" value="' + esc(upCfg.feedUrl || '') + '"><button class="btn sm pri" data-act="upd-save-feed">保存</button></div></div>';
    htm += '<div class="toggle-row" data-act="upd-auto"><button class="sw' + (upCfg.autoCheck !== false ? ' on' : '') + '"></button><div class="tt"><div class="sl">每天自动检查一次更新</div><div class="sd">启动后自动比对版本，发现新版本时弹系统提醒（已忽略的版本不再提醒）；只读取公开的更新清单，不发送本机数据。</div></div></div>';
    htm += '<div class="thint">检查更新只比对版本号；点“下载并安装”会把清单里的 .exe 安装包下载到本机临时目录，清单带 SHA256 / SHA512 时先校验再允许安装；安装时先关闭便签再启动安装程序，预约数据与设置都会保留。下载链接打不开时可用浏览器打开发布页手动下载。</div>';

    htm += '<div class="setrow"><div class="grow1"><div class="sl">心理辅导预约便签 v' + esc(META.version || '1.0.0') + '</div><div class="sd">所有预约数据只保存在这台电脑，不上传。数据文件可自行备份。</div></div><button class="btn sm danger" data-act="quit">退出程序</button></div>';

    htm += '<div style="height:8px"></div></div>';
    panel.innerHTML = htm;
    var nb = $('#panelBody');
    if (nb) {
      if (keepScroll) nb.scrollTop = keepScroll;
      $all('.trow[data-sid]', nb).forEach(function (row) { row.classList.toggle('sel', !!UI.slotSel && row.dataset.sid === UI.slotSel); });
    }
  }

  function renderOnboard() {
    var ob = $('#onboard'); ob.className = 'onboard';
    var city = S.settings.city || { province: '广东省', city: '清远市' };
    if (!(window.CITIES || {})[city.province]) city = { province: '广东省', city: '清远市' };
    ob.innerHTML = '<div class="obtag">首次使用 · 两步就好</div><h3>心理辅导预约便签</h3>' +
      '<p>贴在桌面右侧的一条窄便签：本周预约、临近三档浅橙、预警圆点、完成勾选与续约；学生说好要来但还没定时间，也能先记下并持续高亮提醒。数据只保存在这台电脑，不上传。</p>' +
      '<div class="sec-t">1 · 你所在的省份与地级市</div>' +
      '<div class="setrow" style="border-bottom:0;padding-bottom:2px"><div class="grow1"><div class="sl">所在城市</div><div class="sd">用于识别校历与本地安排的归属</div></div></div>' +
      '<div style="display:flex;gap:6px"><select id="ob-prov" class="inp">' + provOptions(city.province) + '</select><select id="ob-city" class="inp">' + cityOptions(city.province, city.city) + '</select></div>' +
      '<div class="sec-t">2 · 是否允许联网获取法定节假日？</div>' +
      '<div class="authbox"><b>' + ic('globe', 14) + ' 只取国家放假与调休安排</b><p>从公开接口获取国务院发布的放假安排并缓存到本机，用来标注放假、把落在假期里的预约自动顺延到下一个值班日。不上传任何预约或学生信息；不联网时也可以手动添加假期。</p>' +
      '<div class="obrow"><button class="btn pri" data-act="ob-allow">允许并获取</button><button class="btn gho" data-act="ob-deny">暂不，稍后手动添加</button></div></div>' +
      '<p style="margin-top:12px">接下来可在「设置」里改：值班日与临时换班、作息表（晚修节数、自定义节次名）、提醒时刻、未定时提醒、重复跟进周期、校历（寒暑假、春秋假、本地特色假期）、背景主题、离开锁定、外部接入（微信转发 / 小程序）和开机自启。</p>' +
      '<button class="btn link" data-act="ob-deny">直接进入便签</button>';
  }

  /* ============================================================ 锁定 */
  function renderLock() {
    var el = $('#lockover');
    if (!UI.locked) { el.className = 'lockover hidden'; el.innerHTML = ''; el.removeAttribute('data-act'); return; }
    el.className = 'lockover locked';
    var lk = S.settings.lock || {}, min = lk.autoLockMin || 5;
    var tip = lk.lockOnStart ? '启动需要密码解锁' : ('连续 ' + min + ' 分钟无操作自动锁定');
    if (UI.lockForgot) {
      el.removeAttribute('data-act');
      el.innerHTML = '<div class="locklay"><span class="lockc">' + ic('lock', 20) + '</span><b>用应急恢复码重设密码</b>' +
        '<span>输入之前抄写的 12 位恢复码与新密码</span>' +
        '<div class="lockpw" style="width:220px"><input id="lock-code" class="inp" type="text" placeholder="恢复码 XXXX-XXXX-XXXX" maxlength="14" style="text-transform:uppercase"></div>' +
        '<div class="lockpw" style="width:220px"><input id="lock-newpw" class="inp" type="' + (UI.lockPwPlain ? 'text' : 'password') + '" placeholder="新密码" maxlength="24"><button class="btn sm gho" data-act="lock-pw-show">' + (UI.lockPwPlain ? '隐藏' : '显示') + '</button></div>' +
        '<div class="lockpw" style="width:220px"><button class="btn sm pri" data-act="lock-recovery-reset">重设并解锁</button><button class="btn sm gho" data-act="lock-forgot-cancel">返回</button></div>' +
        '<em id="lock-forgot-msg"></em></div>';
      setTimeout(function () { var i = $('#lock-code'); if (i) i.focus(); }, 60);
    } else if (META.hasPassword && UI.lockShowPw) {
      el.removeAttribute('data-act');
      el.innerHTML = '<div class="locklay"><span class="lockc">' + ic('lock', 20) + '</span><b>已锁定</b><span>输入密码解锁</span>' +
        '<div class="lockpw" style="width:220px"><input id="lock-pw" class="inp" type="' + (UI.lockPwPlain ? 'text' : 'password') + '" placeholder="密码" maxlength="24"><button class="btn sm gho" data-act="lock-pw-show" title="显示或隐藏密码">' + (UI.lockPwPlain ? '隐藏' : '显示') + '</button><button class="btn sm pri" data-act="lock-unlock">解锁</button></div>' +
        (META.hasRecovery ? '<button class="linkbtn" data-act="lock-forgot" style="font-size:10.5px">忘记密码？用应急恢复码重设</button>' : '') +
        '<em>' + tip + '</em></div>';
      setTimeout(function () { var i = $('#lock-pw'); if (i) i.focus(); }, 60);
    } else {
      el.setAttribute('data-act', 'lock-click');
      el.innerHTML = '<div class="locklay"><span class="lockc">' + ic('lock', 20) + '</span><b>已锁定</b><span>' + (META.hasPassword ? '点击输入密码解锁' : '点击任意处解锁') + '</span><em>' + tip + '</em></div>';
    }
  }
  function lockNow() {
    if (!S.settings.onboarded) return;
    UI.locked = true; UI.lockShowPw = !!META.hasPassword; UI.lockForgot = false; UI.lockPwPlain = false;
    if (UI.modal && UI.modal.type === 'done') { UI.modal = null; renderOverlay(); }
    renderLock();
    if (api.notifyLock) api.notifyLock();
  }
  function unlockNow() {
    UI.locked = false; UI.lockShowPw = false; UI.lockForgot = false; UI.lockPwPlain = false;
    UI.lastActivity = Date.now(); renderLock();
    if (api.notifyUnlocked) api.notifyUnlocked();
  }
  function applyStartLock() {
    UI.lockPendingStart = false;
    if (!S || !S.settings.onboarded) return;
    UI.locked = true; UI.lockShowPw = true; UI.lockForgot = false; UI.lockPwPlain = false;
    renderLock();
  }
  function showRecoveryOnce(code, title) {
    UI.modal = { type: 'recovery', code: code, title: title || '应急恢复码（只显示这一次）' };
    renderOverlay(); syncWindowSize();
  }

  /* ============================================================ 尺寸与总渲染 */
  function syncWindowSize() {
    if (!window.api || !api.resize) return;
    if (sizeRaf) cancelAnimationFrame(sizeRaf);
    sizeRaf = requestAnimationFrame(function () {
      /* 收起成小条的状态要告诉主进程：收起时始终不占任务栏 */
      var folded = !!(UI.collapsed && !UI.onboard && UI.panel !== 'settings');
      try { if (api.setCollapsed) api.setCollapsed(folded); } catch (err) {}
      var h;
      if (UI.panel) h = 2400;
      else if (UI.modal) {
        var md = UI.modal.type === 'confirm' ? null : $('#overlayRoot .modal');
        if (md) h = Math.max(200, Math.min(880, Math.ceil(md.scrollHeight) + 54));
        else h = UI.modal.type === 'form' ? 880 : 440;
      }
      else if (UI.onboard) h = Math.ceil($('#onboard').scrollHeight + 22);
      else if (UI.collapsed) h = Math.ceil($('#foldbar').offsetHeight + 18);
      else { var n = $('#note'); h = Math.ceil(n.scrollHeight + 22); }
      if (Math.abs(h - lastSentH) >= 1) { lastSentH = h; api.resize(h); }
    });
  }

  function renderAll() {
    applyThemeVars();
    var onboardEl = $('#onboard'), note = $('#note'), fold = $('#foldbar'), panel = $('#panel');
    var showOnboard = UI.onboard || (S && !S.settings.onboarded);
    if (showOnboard) {
      UI.onboard = true;
      note.classList.add('hidden'); fold.classList.add('hidden'); panel.classList.add('hidden');
      onboardEl.classList.remove('hidden');
      renderOnboard(); renderOverlay(); renderLock(); syncWindowSize(); return;
    }
    UI.onboard = false; onboardEl.classList.add('hidden');
    if (UI.panel === 'settings') {
      note.classList.add('hidden'); fold.classList.add('hidden'); panel.classList.remove('hidden');
      renderSettings(); renderLock(); syncWindowSize();
      var pb0 = $('#panelBody'); if (pb0) pb0.scrollTop = 0;
      return;
    }
    if (UI.panel === 'records') {
      note.classList.add('hidden'); fold.classList.add('hidden'); panel.classList.remove('hidden');
      renderRecords(); renderLock(); syncWindowSize();
      return;
    }
    panel.classList.add('hidden');
    if (UI.collapsed) { note.classList.add('hidden'); fold.classList.remove('hidden'); renderFold(); }
    else { fold.classList.add('hidden'); note.classList.remove('hidden'); renderNote(); }
    renderOverlay(); renderLock(); syncWindowSize();
  }

  /* ============================================================ 操作：完成、表单、删除 */
  function toggleDone(id) {
    var a = findApt(id); if (!a) return;
    var goingDone = !a.done;
    a.done = goingDone; a.doneAt = goingDone ? new Date().toISOString() : null;
    persist({ appointments: S.appointments });
    if (goingDone) { renderAll(); UI.modal = { type: 'done', id: id }; renderOverlay(); syncWindowSize(); }
    else { if (UI.modal && UI.modal.type === 'done') closeModal(); renderAll(); }
  }

  function saveForm() {
    var f = UI.form; if (!f) return;
    var lbs = $all('#f-fields .ff-label'), vals = $all('#f-fields .ff-val');
    var fields = f.fields.map(function (x, i) { return { label: lbs[i] ? lbs[i].value.trim() : x.label, value: vals[i] ? vals[i].value.trim() : x.value }; }).filter(function (x) { return x.label || x.value; });
    var name = ($('#f-name').value || '').trim();
    if (!name) { toast('请填写学生姓名'); var n = $('#f-name'); if (n) n.focus(); return; }
    var base = {
      name: name, grade: ($('#f-grade').value || '').trim(), cls: ($('#f-cls').value || '').trim(),
      gender: $('#f-gender').value, level: f.data.level, memo: ($('#f-memo').value || '').trim(), fields: fields
    };

    /* 未定时预约（待排期）：不占日期与节次 */
    if (f.data.scheduled === false) {
      if (f.mode === 'edit-pending') {
        var pp = findPending(f.id); if (!pp) { closeModal(); return; }
        Object.assign(pp, base);
        persist({ pending: S.pending });
        closeModal(); renderAll(); toast('已保存修改');
      } else {
        var np = Object.assign({ id: uid(), createdAt: new Date().toISOString(), source: f.source || 'manual' }, base);
        S.pending = S.pending || []; S.pending.push(np);
        persist({ pending: S.pending });
        closeModal(); renderAll(); toast('已记下 · 未定时预约会按时提醒你安排');
      }
      return;
    }

    var data = Object.assign({ date: $('#f-date').value, slotId: $('#f-slot').value, repeatRule: f.data.repeatRule }, base);
    if (!data.date || !parseYmd(data.date)) { toast('请选择预约日期'); return; }
    if (!data.slotId) { toast('请先在设置里添加节次'); return; }
    if (f.mode === 'edit') {
      var a = findApt(f.id); if (!a) { closeModal(); return; }
      Object.assign(a, data);
      persist({ appointments: S.appointments });
      closeModal(); renderAll(); toast('已保存修改');
    } else if (f.mode === 'schedule') {
      /* 给未定时预约安排时间：生成正式预约，同时移出待排期 */
      var pd = findPending(f.pendingId);
      if (!pd) { closeModal(); renderAll(); toast('这条未定时预约已不存在'); return; }
      var sa = Object.assign({ id: uid(), done: false, doneAt: null, createdAt: new Date().toISOString(), nextId: null, prevId: null, source: pd.source || 'manual' }, data);
      S.appointments.push(sa);
      S.pending = pendings().filter(function (x) { return x.id !== pd.id; });
      if (!S.pending.length) UI.unsHot = false;
      persist({ appointments: S.appointments, pending: S.pending });
      closeModal(); renderAll(); toast('已安排好时间，并移出待排期');
    } else {
      var na = Object.assign({ id: uid(), done: false, doneAt: null, createdAt: new Date().toISOString(), nextId: null, prevId: f.mode === 'next' ? f.prevId : null, source: 'manual' }, data);
      if (f.mode === 'next' && f.prevId) { var prev = findApt(f.prevId); if (prev) prev.nextId = na.id; }
      S.appointments.push(na);
      persist({ appointments: S.appointments });
      closeModal(); renderAll(); toast(f.mode === 'next' ? '已保存下次预约' : '已保存预约');
    }
  }

  function askConfirm(title, text, okText, danger, onOk) {
    UI.modal = { type: 'confirm', title: title, text: text, okText: okText, danger: danger, onOk: onOk };
    renderOverlay(); syncWindowSize();
  }
  function pickImportFile() {
    api.importPick().then(function (res) {
      if (!res || res.canceled) return;
      if (!res.ok) { toast((res && res.msg) || '读取备份文件失败'); return; }
      var sm = res.summary || {};
      var when = '';
      try { when = sm.exportedAt ? new Date(sm.exportedAt).toLocaleString('zh-CN', { hour12: false }) : ''; } catch (e) {}
      var lines = [
        '备份导出时间：' + (when || '未知'),
        '备份里含 ' + (sm.appointments || 0) + ' 条预约、' + (sm.pending || 0) + ' 条未定时记录' + (sm.hasTheme ? '，以及自定义背景图' : '') + '。',
        '导入后，现在这台电脑上的预约、待排期和全部设置会被整个替换，不能撤销。'
      ];
      askConfirm('确认导入这份备份？', lines.join('\n'), '导入并替换', true, function () {
        api.importApply().then(function (r) {
          if (r && r.ok) { location.reload(); }
          else { toast((r && r.msg) || '导入失败'); }
        });
      });
    });
  }
  function deleteApt(id) {
    var a = findApt(id); if (!a) return;
    if (a.prevId) { var p = findApt(a.prevId); if (p && p.nextId === id) p.nextId = null; }
    if (a.nextId) { var n = findApt(a.nextId); if (n && n.prevId === id) n.prevId = null; }
    S.appointments = S.appointments.filter(function (x) { return x.id !== id; });
    persist({ appointments: S.appointments });
  }

  /* ============================================================ 设置面板动作 */
  function ensureEveningSlots(n) {
    var slots = S.settings.slots;
    var eve = slots.filter(function (s) { return s.evening; });
    var defaults = [['19:00', '19:50'], ['20:00', '20:50'], ['20:55', '21:40']];
    while (eve.length < n) {
      var idx = eve.length + 1; var d = defaults[idx - 1] || ['21:00', '21:40'];
      var ns = { id: uid(), name: '晚修' + idx, start: d[0], end: d[1], evening: true };
      slots.push(ns); eve.push(ns);
    }
  }
  function refreshCalPreview() {
    var el = $('#calPreview'); if (!el) return;
    var cd = countdownInfo();
    el.innerHTML = cd ? ('倒计时：<b>' + esc(cd.label) + ' ' + cd.days + ' 天</b>（' + esc(cd.rawLabel || '') + ' ' + esc(cd.date) + '）') : '校历未填写：填写任意一个未来假期日期后，便签底部就会显示倒计时。';
  }

  /* 节次选中与拖动排序 */
  var slotDragSid = null;
  function selectSlotRow(sid) {
    if (!sid) return;
    UI.slotSel = sid;
    $all('#panelBody .trow[data-sid]').forEach(function (row) { row.classList.toggle('sel', row.dataset.sid === sid); });
  }
  function clearSlotDropMarks() {
    $all('#panelBody .trow').forEach(function (row) { row.classList.remove('drop-before', 'drop-after', 'dragging'); });
  }
  document.addEventListener('pointerdown', function (e) {
    var row = e.target && e.target.closest ? e.target.closest('#panelBody .trow[data-sid]') : null;
    if (row) selectSlotRow(row.dataset.sid);
  });
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.dataset && t.dataset.slot) selectSlotRow(t.dataset.slot);
  });
  document.addEventListener('dragstart', function (e) {
    var h = e.target && e.target.closest ? e.target.closest('.tdrag') : null;
    if (!h) return;
    var row = h.closest('.trow[data-sid]'); if (!row) return;
    slotDragSid = row.dataset.sid;
    selectSlotRow(slotDragSid);
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', slotDragSid);
      e.dataTransfer.setDragImage(row, 24, 16);
    } catch (err) {}
    row.classList.add('dragging');
  });
  document.addEventListener('dragover', function (e) {
    if (!slotDragSid) return;
    var row = e.target && e.target.closest ? e.target.closest('#panelBody .trow[data-sid]') : null;
    if (!row) return;
    e.preventDefault();
    try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
    var rect = row.getBoundingClientRect();
    var after = e.clientY > rect.top + rect.height / 2;
    $all('#panelBody .trow[data-sid]').forEach(function (r) { r.classList.remove('drop-before', 'drop-after'); });
    if (row.dataset.sid !== slotDragSid) row.classList.add(after ? 'drop-after' : 'drop-before');
  });
  document.addEventListener('drop', function (e) {
    if (!slotDragSid) return;
    var row = e.target && e.target.closest ? e.target.closest('#panelBody .trow[data-sid]') : null;
    if (!row) return;
    e.preventDefault();
    var srcSid = slotDragSid;
    var targetSid = row.dataset.sid;
    var rect = row.getBoundingClientRect();
    var after = e.clientY > rect.top + rect.height / 2;
    slotDragSid = null;
    clearSlotDropMarks();
    if (srcSid === targetSid) return;
    var arr = S.settings.slots;
    var from = -1;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === srcSid) { from = i; break; }
    if (from < 0) return;
    var item = arr.splice(from, 1)[0];
    var t1 = -1;
    for (var j = 0; j < arr.length; j++) if (arr[j].id === targetSid) { t1 = j; break; }
    if (t1 < 0) { arr.splice(from, 0, item); return; }
    arr.splice(after ? t1 + 1 : t1, 0, item);
    UI.slotSel = srcSid;
    persist({ settings: { slots: arr } });
    renderSettings();
    toast('已调整节次顺序');
  });
  document.addEventListener('dragend', function () { slotDragSid = null; clearSlotDropMarks(); });

  /* ============================================================ 全局事件 */
  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    var id = el.getAttribute('data-id');
    var ds = el.dataset || {};

    switch (act) {
      /* 主便签 */
      case 'toggle': e.stopPropagation(); toggleDone(id); break;
      case 'flash': toggleDone(id); break;
      case 'card': openForm('edit', { id: id, src: findApt(id) || {}, date: (findApt(id) || {}).date, slotId: (findApt(id) || {}).slotId, repeatRule: (findApt(id) || {}).repeatRule || 'once' }); break;
      case 'collapse': UI.collapsed = true; try { localStorage.setItem('pcn_collapsed', '1'); } catch (err) {} renderAll(); break;
      case 'expand': UI.collapsed = false; try { localStorage.setItem('pcn_collapsed', '0'); } catch (err) {} renderAll(); break;
      case 'past-toggle': UI.pastOpen = !UI.pastOpen; renderNote(); syncWindowSize(); break;
      case 'weekday': openForm('new', { src: { date: ds.date } }); break;
      case 'add': openForm('new', {}); break;

      /* 辅导记录：面板 / 表单 / 导出 */
      case 'open-records': {
        UI.recordsFrom = UI.panel === 'settings' ? 'settings' : null;
        UI.panel = 'records'; UI.collapsed = false; UI.recSearch = ''; UI.recType = 'all';
        try { localStorage.setItem('pcn_collapsed', '0'); } catch (err) {}
        renderAll(); break;
      }
      case 'open-workbench': {
        if (!api.openWorkbench) { toast('当前版本不支持工作台'); break; }
        api.openWorkbench().then(function (r) { if (r && r.ok === false) toast(r.msg || '打不开工作台'); });
        break;
      }
      case 'tpl-blank': {
        if (!api.exportBlankTemplate) { toast('当前版本不支持导出模板'); break; }
        toast('正在导出空白模板…');
        api.exportBlankTemplate(id).then(function (r) {
          if (r && r.ok) toast('已导出：' + r.fileName);
          else if (r && r.canceled) toast('已取消');
          else toast((r && r.msg) || '导出失败');
        }).catch(function () { toast('导出失败'); });
        break;
      }
      case 'dir-pick': {
        if (!api.pickModuleDir) { toast('当前版本不支持设置文件夹'); break; }
        api.pickModuleDir().then(function (r) {
          if (!r || !r.ok) return;
          var dm = moduleDirs(); dm[ds.k] = r.path;
          persist({ settings: { moduleDirs: dm } });
          renderSettings(); toast('已设置「' + navName(ds.k) + '」的数据文件夹');
        }).catch(function () {});
        break;
      }
      case 'dir-open': {
        api.openModuleDir((moduleDirs()[ds.k] || '')).then(function (r) { if (r && r.ok === false) toast(r.msg || '打不开文件夹'); });
        break;
      }
      case 'dir-clear': {
        var dm2 = moduleDirs(); dm2[ds.k] = '';
        persist({ settings: { moduleDirs: dm2 } });
        renderSettings(); toast('已恢复默认数据文件夹');
        break;
      }
      case 'rec-back': {
        UI.panel = UI.recordsFrom === 'settings' ? 'settings' : null;
        UI.recordsFrom = null;
        if (UI.panel === 'settings') UI.slotSel = null;
        renderAll(); break;
      }
      case 'rec-new': openRecordForm('new', {}); break;
      case 'rec-edit': openRecordForm('edit', { id: id }); break;
      case 'rec-filter': UI.recType = ds.v || 'all'; renderRecords(); break;
      case 'rec-export': {
        if (!api.exportRecordDocx) { toast('当前版本不支持导出 Word'); break; }
        toast('正在生成 Word 记录卡…');
        api.exportRecordDocx(id).then(function (res) {
          if (!res || res.canceled) return;
          if (!res.ok) { toast('导出失败：' + ((res && res.msg) || '未知错误')); return; }
          toast('已导出 Word：' + (res.fileName || res.path || ''));
        });
        break;
      }
      case 'rec-del': {
        var rdel = findRecord(id); if (!rdel) break;
        askConfirm('删除这条辅导记录？', '将删除「' + (rdel.studentName || '未命名') + '」' + recTypeLabel(rdel.type) + '（' + (rdel.date || '') + '）。删除后无法恢复，已导出的 Word 文件不受影响。', '删除', true, function () {
          S.records = records().filter(function (x) { return x.id !== id; });
          persist({ records: S.records });
          renderRecords(); toast('已删除辅导记录');
        });
        break;
      }
      case 'done-record': {
        if (!UI.modal || UI.modal.type !== 'done') break;
        var da = findApt(UI.modal.id); if (!da) break;
        var dsl = slotOf(da);
        openRecordForm('new', {
          backToDone: da.id,
          src: {
            name: da.name || '', gender: da.gender || '女', cls: ((da.grade || '') + (da.cls || '')),
            date: da.date || '', slotName: dsl ? dsl.name : '', start: dsl ? dsl.start : '', end: dsl ? dsl.end : '', apptId: da.id
          }
        });
        break;
      }
      case 'record-cancel': closeRecordModal(); break;
      case 'record-save': saveRecordForm(); break;
      case 'record-delete': {
        if (!UI.recForm || UI.recForm.mode !== 'edit' || !UI.recForm.id) break;
        var rdId = UI.recForm.id;
        askConfirm('删除这条辅导记录？', '删除后无法恢复，已导出的 Word 文件不受影响。', '删除', true, function () {
          S.records = records().filter(function (x) { return x.id !== rdId; });
          persist({ records: S.records });
          UI.recForm = null;
          if (UI.panel === 'records') renderRecords(); else renderAll();
          toast('已删除辅导记录');
        });
        break;
      }
      case 'rf-type': {
        if (!UI.recForm) break;
        syncRecForm();
        UI.recForm.data.type = ds.v === 'follow' ? 'follow' : 'first';
        renderOverlay(); syncWindowSize();
        break;
      }
      case 'rf-single': {
        if (!UI.recForm) break;
        syncRecForm();
        var rfd = UI.recForm.data, kk = ds.k, vv = ds.v;
        if (kk !== 'identity' && kk !== 'method' && kk !== 'helpSource' && kk !== 'problemTypes') rfd[kk] = (rfd[kk] === vv ? '' : vv);
        else rfd[kk] = vv;
        var pgrp = el.parentNode;
        if (pgrp && pgrp.classList && pgrp.classList.contains('chips')) $all('.rchip', pgrp).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === rfd[kk]); });
        syncRecOtherRows();
        break;
      }
      case 'rf-multi': {
        if (!UI.recForm) break;
        syncRecForm();
        var rfd2 = UI.recForm.data, k2 = ds.k, v2 = ds.v;
        if (!Array.isArray(rfd2[k2])) rfd2[k2] = [];
        var ix2 = rfd2[k2].indexOf(v2);
        if (ix2 >= 0) rfd2[k2].splice(ix2, 1); else rfd2[k2].push(v2);
        el.classList.toggle('on', ix2 < 0);
        syncRecOtherRows();
        break;
      }

      /* 未定时预约（待排期）与微信导入 */
      case 'add-pending': UI.collapsed = false; openForm('new', { scheduled: false }); break;
      case 'open-import': openImport(); break;
      case 'jump-pend': {
        UI.unsHot = true; renderNote(); syncWindowSize();
        var pb = $('#pendBox'); if (pb) pb.scrollIntoView({ block: 'center', behavior: 'smooth' });
        break;
      }
      case 'pschedule': {
        var pp = findPending(id); if (!pp) { toast('这条未定时预约已不存在'); break; }
        UI.unsHot = false;
        openForm('schedule', { pendingId: id, src: pp, date: nextDutyAfterToday(), repeatRule: 'once' });
        break;
      }
      case 'pedit': {
        var pe = findPending(id); if (!pe) break;
        openForm('edit-pending', { id: id, src: pe, repeatRule: 'once' });
        break;
      }
      case 'imp-clip': {
        api.readClipboard().then(function (t) {
          t = String(t || '').trim();
          var ta = $('#imp-text'); if (!ta) return;
          if (t) { ta.value = t.slice(0, 500); toast('已读取剪贴板，可修改后点「识别并打开表单」'); }
          else toast('剪贴板里没有文字');
        });
        break;
      }
      case 'imp-parse': {
        var ta = $('#imp-text'); var txt = ta ? ta.value.trim() : '';
        if (!txt) { toast('请先粘贴预约消息'); break; }
        var info = parseAppointmentText(txt);
        UI.modal = null; renderOverlay();
        openForm('new', { scheduled: false, source: 'import', src: { name: info.name, grade: info.grade, cls: info.cls, gender: info.gender || '女', level: levels()[0].id, memo: info.memo } });
        toast(info.name ? '已识别，请核对后保存' : '没认出姓名，请在表单里补上');
        break;
      }
      case 'imp-cancel': closeModal(); break;

      case 'open-settings': UI.panel = 'settings'; renderAll(); break;
      case 'hide': api.hide(); break;
      case 'back': {
        UI.panel = null;
        if (UI.formDraft) {
          UI.form = UI.formDraft; UI.formDraft = null; UI.modal = { type: 'form' };
          renderAll(); updateFormHint(); syncWindowSize(); break;
        }
        renderAll(); break;
      }
      case 'quit': uiConfirmQuit(); break;
      case 'open-data': api.openDataFolder(); break;
      case 'data-export': {
        api.exportData().then(function (res) {
          if (!res || res.canceled) return;
          if (!res.ok) { toast('导出失败：' + ((res && res.msg) || '未知错误')); return; }
          toast('已导出备份（' + (res.appointments || 0) + ' 条预约、' + (res.pending || 0) + ' 条未定时），请妥善保管');
        });
        break;
      }
      case 'excel-export': {
        if (api.exportExcel) api.exportExcel().then(function (res) {
          if (!res || res.canceled) return;
          if (!res.ok) { toast('导出失败：' + ((res && res.msg) || '未知错误')); return; }
          toast('已导出 Excel 统计表（预约 ' + (res.appointments || 0) + ' 条、未定时 ' + (res.pending || 0) + ' 条）');
        });
        else toast('当前版本不支持导出 Excel');
        break;
      }
      case 'data-import': {
        if (S.appointments.length || S.pending.length) {
          askConfirm('导入备份会覆盖现有数据', '导入后，这台电脑上现在的预约、待排期和全部设置会被备份文件里的内容整个替换，不能撤销。\n如果现在的数据还用得上，请先点“导出备份”存一份。', '继续选择备份文件', true, function () { pickImportFile(); });
        } else {
          pickImportFile();
        }
        break;
      }
      case 'sig-save': {
        var sv = ($('#sig-name') ? $('#sig-name').value : '').trim().slice(0, 16);
        S.settings.signature = { name: sv, show: sigOf().show };
        persist({ settings: { signature: S.settings.signature } });
        renderSettings(); toast(sv ? '已保存署名：' + sv : '已清除署名'); break;
      }
      case 'sig-show': {
        var sc = sigOf();
        S.settings.signature = { name: sc.name, show: !sc.show };
        persist({ settings: { signature: S.settings.signature } });
        renderSettings(); break;
      }
      case 'copy-fp': {
        var sc2 = sigOf();
        api.copyText('心理辅导预约便签 v' + (META.version || '1.0.0') + ' · 应用包指纹 ' + (META.fingerprint || '未知') + (sc2.name ? ' · 署名 ' + sc2.name : ''));
        toast('已复制校验信息'); break;
      }
      case 'fb-save': {
        var ev = ($('#fb-email') ? $('#fb-email').value : '').trim();
        if (ev && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ev)) { toast('邮箱格式不对，请检查'); var fe = $('#fb-email'); if (fe) fe.focus(); break; }
        S.settings.feedbackEmail = ev;
        persist({ settings: { feedbackEmail: ev } });
        renderSettings(); toast(ev ? '已保存反馈邮箱：' + ev : '已清除反馈邮箱'); break;
      }
      case 'fb-mail': {
        var em = String(S.settings.feedbackEmail || '').trim();
        if (!em) { toast('请先填写并保存反馈邮箱'); break; }
        var sc3 = sigOf();
        var subj = '心理辅导预约便签 v' + (META.version || '1.0.0') + ' 使用反馈';
        var body = '你好，我想反馈：\n\n\n\n—— 程序信息（请保留，方便定位问题）——\n版本：v' + (META.version || '1.0.0') + '\n应用包指纹：' + (META.fingerprint || '未知') + (sc3.name ? '\n署名：' + sc3.name : '') + '\n系统：Windows';
        api.openMailto('mailto:' + encodeURIComponent(em) + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body)).then(function (res) {
          if (!res || !res.ok) toast('没能打开邮箱程序，可先点“复制反馈信息”再手动发邮件');
          else toast('已打开邮箱程序，请检查收件人和内容');
        });
        break;
      }
      case 'fb-copy': {
        var sc4 = sigOf();
        api.copyText('心理辅导预约便签 v' + (META.version || '1.0.0') + '\n应用包指纹：' + (META.fingerprint || '未知') + (sc4.name ? '\n署名：' + sc4.name : '') + '\n系统：Windows\n反馈内容：');
        toast('已复制反馈信息，可直接粘贴到邮件或微信'); break;
      }
      case 'uninstall': {
        askConfirm('卸载心理辅导预约便签？', '会打开系统卸载向导，按提示完成即可（如提示程序正在运行，选“是/确定”关闭）。预约数据默认保留在本机数据目录，不会自动删除；如需一并清除，可先备份或打开数据文件夹手动删除。', '打开卸载', true, function () {
          api.uninstall().then(function (res) { if (!res || !res.ok) toast((res && res.msg) || '没有找到卸载程序'); });
        });
        break;
      }

      /* 检查更新 */
      case 'upd-check': {
        if (!api.checkUpdate) { toast('当前版本不支持检查更新'); break; }
        var feedNow = String((S.settings.update || {}).feedUrl || '').trim();
        var feedEl = $('#upd-feed');
        var feedTyped = feedEl ? feedEl.value.trim() : '';
        if (feedEl && feedTyped !== feedNow) { toast('更新清单地址改过了，请先点“保存”再检查'); feedEl.focus(); break; }
        if (!feedNow) { toast('请先填写更新清单地址并保存'); if (feedEl) feedEl.focus(); break; }
        api.checkUpdate().then(function (res) {
          if (!res) return;
          if (res.ok) toast(res.msg || '检查完成');
          else toast(res.msg || '检查更新失败');
        });
        break;
      }
      case 'upd-save-feed': {
        var fv = ($('#upd-feed') ? $('#upd-feed').value : '').trim();
        if (fv && !/^https?:\/\/[^\s]+$/i.test(fv)) { toast('更新清单地址需以 http:// 或 https:// 开头'); var uf = $('#upd-feed'); if (uf) uf.focus(); break; }
        S.settings.update = Object.assign({ feedUrl: '', autoCheck: true, skippedVersion: '', lastCheckAt: 0 }, S.settings.update || {}, { feedUrl: fv, skippedVersion: '' });
        persist({ settings: { update: S.settings.update } });
        renderSettings();
        toast(fv ? '已保存更新清单地址，可点“检查更新”试试' : '已清空更新清单地址，不再检查更新');
        break;
      }
      case 'upd-auto': {
        var autoNow = (S.settings.update || {}).autoCheck !== false;
        S.settings.update = Object.assign({ feedUrl: '', autoCheck: true, skippedVersion: '', lastCheckAt: 0 }, S.settings.update || {}, { autoCheck: !autoNow });
        persist({ settings: { update: S.settings.update } });
        renderSettings();
        toast(!autoNow ? '已开启每天自动检查更新' : '已关闭自动检查更新');
        break;
      }
      case 'upd-example': {
        api.copyText(JSON.stringify({
          version: '2.1.0',
          pubDate: '2026-12-25',
          notes: '1. 更新说明第一条\n2. 更新说明第二条',
          url: 'https://你的域名或仓库/PsychConsultNote-Setup-2.1.0.exe',
          pageUrl: 'https://你的发布页',
          sha256: '安装包文件的 SHA256（64 位十六进制，可用 certutil -hashfile 安装包.exe SHA256 计算）'
        }, null, 2));
        toast('已复制 update.json 示例：改成你的版本信息后放到可公开访问的地址');
        break;
      }
      case 'upd-download': {
        if (!api.downloadUpdate) { toast('当前版本不支持在线下载安装包，请用浏览器打开发布页下载'); break; }
        api.downloadUpdate().then(function (res) {
          if (!res) return;
          if (!res.ok) { toast(res.msg || '下载失败'); if (res.usePage && api.openUpdatePage) api.openUpdatePage(); }
          else toast(res.verified ? ('安装包下载完成，并通过 ' + String(res.verified).toUpperCase() + ' 校验') : '安装包下载完成（清单未提供校验值，安装前请确认来源可信）');
        });
        break;
      }
      case 'upd-install': {
        var udl = (META.update && META.update.downloaded) || null;
        var urr = (META.update && META.update.result) || null;
        if (!udl || !udl.path) { toast('还没有下载好的安装包，请先点“下载并安装”'); break; }
        var verTxt = (urr && urr.latest) || udl.version || '';
        var warnTxt = udl.verified ? '' : '\n\n注意：更新清单没有提供 SHA256 / SHA512 校验值，无法核对安装包是否完整，请确认来源可信再安装。';
        askConfirm('安装新版本 v' + verTxt + '？', '会先关闭当前便签，再启动刚下载好的安装程序（' + (udl.fileName || '安装包') + '）；按提示点“下一步”覆盖安装即可，预约数据、设置和开机自启都会保留。' + warnTxt, '启动安装', true, function () {
          api.runInstaller().then(function (res) { if (!res || !res.ok) toast((res && res.msg) || '启动安装程序失败，请手动打开下载好的安装包'); });
        });
        break;
      }
      case 'upd-page': {
        if (!api.openUpdatePage) { toast('当前版本不支持打开下载页'); break; }
        api.openUpdatePage().then(function (res) { if (!res || !res.ok) toast((res && res.msg) || '没有可打开的发布页地址'); });
        break;
      }
      case 'upd-copy-link': {
        var ulink = ((META.update && META.update.result) || {});
        var link = ulink.url || ulink.pageUrl || '';
        if (!link) { toast('没有可复制的下载链接'); break; }
        api.copyText(link); toast('已复制下载链接');
        break;
      }
      case 'upd-ignore': {
        api.ignoreUpdate().then(function (res) {
          if (res && res.ok) {
            S.settings.update = Object.assign({ feedUrl: '', autoCheck: true, skippedVersion: '', lastCheckAt: 0 }, S.settings.update || {}, { skippedVersion: res.latest || '' });
            if (UI.panel === 'settings') renderSettings();
            toast('已忽略 v' + (res.latest || '') + '；有新版本时仍会提示');
          } else toast((res && res.msg) || '操作失败');
        });
        break;
      }
      case 'upd-unignore': {
        S.settings.update = Object.assign({ feedUrl: '', autoCheck: true, skippedVersion: '', lastCheckAt: 0 }, S.settings.update || {}, { skippedVersion: '' });
        persist({ settings: { update: S.settings.update } });
        renderSettings(); toast('已取消忽略');
        break;
      }

      /* 完成后的续约询问 */
      case 'next-yes': {
        if (!UI.modal || UI.modal.type !== 'done') break;
        var a = findApt(UI.modal.id); if (!a) { closeModal(); break; }
        var rule = (a.repeatRule && a.repeatRule !== 'once') ? a.repeatRule : (S.settings.repeatDefault || 'weekly');
        var nd = defaultNextDate(rule);
        openForm('next', { prevId: a.id, src: a, date: nd, slotId: a.slotId, repeatRule: rule });
        break;
      }
      case 'next-no': closeModal(); break;
      case 'undo-done': {
        if (!UI.modal || UI.modal.type !== 'done') break;
        var ua = findApt(UI.modal.id); if (ua) { ua.done = false; ua.doneAt = null; persist({ appointments: S.appointments }); }
        closeModal(); renderAll(); break;
      }

      /* 表单 */
      case 'form-cancel': closeModal(); break;
      case 'form-save': saveForm(); break;
      case 'form-delete': {
        if (!UI.form || !UI.form.id) break;
        var did = UI.form.id;
        if (UI.form.mode === 'edit-pending') {
          askConfirm('删除这条未定时预约？', '删除后不再提醒安排时间，也不会出现在便签里。', '删除', true, function () {
            S.pending = pendings().filter(function (x) { return x.id !== did; });
            if (!S.pending.length) UI.unsHot = false;
            persist({ pending: S.pending });
            closeModal(); renderAll(); toast('已删除');
          });
          break;
        }
        askConfirm('删除这条预约？', '删除后无法恢复；如果它带有“下次预约”的关联，关联标记也会解除。', '删除', true, function () { deleteApt(did); closeModal(); renderAll(); toast('已删除'); });
        break;
      }
      case 'form-timing': {
        if (!UI.form || UI.form.mode !== 'new') break;
        syncFormDraft();
        var wantSch = ds.v === '1';
        UI.form.data.scheduled = wantSch;
        if (wantSch && (!UI.form.data.date || !parseYmd(UI.form.data.date))) UI.form.data.date = nextDutyAfterToday();
        renderOverlay(); updateFormHint(); syncWindowSize();
        break;
      }
      case 'quick-date': {
        var v = ds.v; var dt = $('#f-date'); if (!dt) break;
        if (v === 'today') dt.value = ymd(new Date());
        else if (v === 'tomorrow') dt.value = ymd(addDays(new Date(), 1));
        else dt.value = nextDutyAfterToday();
        if (UI.form) UI.form.data.date = dt.value;
        updateFormHint(); break;
      }
      case 'form-repeat': syncFormDraft(); UI.form.data.repeatRule = ds.v; renderOverlay(); updateFormHint(); break;
      case 'form-level': syncFormDraft(); UI.form.data.level = ds.v; renderOverlay(); break;
      case 'form-add-field': syncFormDraft(); UI.form.fields.push({ label: '', value: '' }); renderOverlay(); updateFormHint(); break;
      case 'form-del-field': syncFormDraft(); UI.form.fields.splice(+ds.i, 1); renderOverlay(); updateFormHint(); break;

      /* 首次引导 */
      case 'ob-allow': finishOnboard(true); break;
      case 'ob-deny': finishOnboard(false); break;

      /* 锁定 */
      case 'lock-click': if (!META.hasPassword) unlockNow(); else { UI.lockShowPw = true; renderLock(); } break;
      case 'lock-unlock': {
        var pwEl = $('#lock-pw'); var pw = pwEl ? pwEl.value : '';
        api.checkPassword(pw).then(function (ok) { if (ok) unlockNow(); else { toast('密码不正确'); if (pwEl) { pwEl.select(); pwEl.focus(); } } });
        break;
      }
      case 'lock-pw-show':
      case 'pw-show': {
        var isLock = act === 'lock-pw-show';
        if (isLock) UI.lockPwPlain = !UI.lockPwPlain; else UI.pwPlain = !UI.pwPlain;
        var plain = isLock ? UI.lockPwPlain : UI.pwPlain;
        var targets = isLock ? [$(UI.lockForgot ? '#lock-newpw' : '#lock-pw')] : [$('#pw-new'), $('#reg-curpw')];
        targets.forEach(function (t) { if (t) t.type = plain ? 'text' : 'password'; });
        if (targets[0]) targets[0].focus();
        el.textContent = plain ? '隐藏' : '显示';
        break;
      }
      case 'lock-forgot': UI.lockForgot = true; UI.lockPwPlain = false; renderLock(); break;
      case 'lock-forgot-cancel': UI.lockForgot = false; UI.lockPwPlain = false; renderLock(); break;
      case 'lock-recovery-reset': {
        var codeEl = $('#lock-code'), npEl = $('#lock-newpw');
        var code = codeEl ? codeEl.value.trim() : '', np = npEl ? npEl.value : '';
        if (!code || !np) { toast('请填写恢复码和新密码'); break; }
        api.recoveryReset({ code: code, newPassword: np }).then(function (r) {
          if (r && r.ok) {
            META.hasPassword = true; META.hasRecovery = true;
            unlockNow();
            showRecoveryOnce(r.recoveryCode, '密码已重设 · 新恢复码（只显示这一次）');
            toast('密码已重设，旧恢复码已作废');
          } else {
            var m = (r && r.msg) || '恢复失败';
            var msgEl = $('#lock-forgot-msg'); if (msgEl) msgEl.textContent = m;
            toast(m);
          }
        }).catch(function () { toast('恢复失败'); });
        break;
      }
      case 'recovery-ok': closeModal(); break;

      /* 设置：值班日 */
      case 'duty-day': {
        var dnum = +ds.d; var arr = (S.settings.dutyDays || []).slice();
        var idx = arr.indexOf(dnum); if (idx >= 0) arr.splice(idx, 1); else arr.push(dnum);
        S.settings.dutyDays = arr.sort();
        persist({ settings: { dutyDays: S.settings.dutyDays } });
        renderSettings(); break;
      }
      case 'ov-add': {
        var od = $('#ov-date') ? $('#ov-date').value : ''; var oval = $('#ov-val').value === 'true';
        if (!parseYmd(od)) { toast('请选择要调整的日期'); break; }
        S.settings.dutyOverrides = S.settings.dutyOverrides || {};
        S.settings.dutyOverrides[od] = oval;
        persist({ settings: { dutyOverrides: S.settings.dutyOverrides } });
        renderSettings(); toast(od + ' 已设为' + (oval ? '值班' : '不值班')); break;
      }
      case 'ov-del': {
        if (S.settings.dutyOverrides) delete S.settings.dutyOverrides[ds.date];
        persist({ settings: { dutyOverrides: S.settings.dutyOverrides || {} } });
        renderSettings(); break;
      }

      /* 设置：节次 */
      case 'evening': {
        var n = +ds.n; ensureEveningSlots(n); S.settings.eveningCount = n;
        persist({ settings: { slots: S.settings.slots, eveningCount: n } });
        renderSettings(); break;
      }
      case 'slot-add': {
        var sarr = S.settings.slots;
        var ns = { id: uid(), name: '新节次', start: '12:00', end: '12:45' };
        var at = -1, selName = '';
        if (UI.slotSel) { for (var si = 0; si < sarr.length; si++) { if (sarr[si].id === UI.slotSel) { at = si; selName = sarr[si].name; break; } } }
        if (at < 0) at = sarr.length - 1;
        sarr.splice(at + 1, 0, ns);
        UI.slotSel = ns.id;
        persist({ settings: { slots: sarr } });
        renderSettings();
        requestAnimationFrame(function () {
          var inp = document.querySelector('#panelBody .trow[data-sid="' + ns.id + '"] .tin.name');
          if (inp) { try { inp.focus(); inp.select(); } catch (e) {} }
          var row = document.querySelector('#panelBody .trow[data-sid="' + ns.id + '"]');
          if (row && row.scrollIntoView) { try { row.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
        });
        toast(selName ? ('已在「' + selName + '」后新增一节') : '已在末尾新增一节');
        break;
      }
      case 'slot-del': {
        var sid = ds.id; var used = (S.appointments || []).filter(function (a) { return a.slotId === sid && !a.done; }).length;
        askConfirm('删除这个节次？', used ? ('还有 ' + used + ' 条未完成预约在用这个节次，删除后它们会显示“已删节次”，需要重新编辑选择新节次。') : '删除后可在预约时选其他节次。', '删除', true, function () {
          S.settings.slots = S.settings.slots.filter(function (s) { return s.id !== sid; });
          var eveCount = S.settings.slots.filter(function (s) { return s.evening; }).length;
          if (+S.settings.eveningCount > eveCount) S.settings.eveningCount = eveCount;
          if (UI.slotSel === sid) UI.slotSel = null;
          persist({ settings: { slots: S.settings.slots, eveningCount: S.settings.eveningCount } });
          closeModal(); renderSettings();
        });
        break;
      }

      /* 设置：提醒 */
      case 'rem-toggle': {
        var rk = ds.k; var rr = S.settings.reminders;
        rr[rk] = !rr[rk];
        persist({ settings: { reminders: rr } });
        renderSettings(); break;
      }
      case 'rem-onlyfirst': {
        var r2 = S.settings.reminders; r2.onlyFirstOfDay = !r2.onlyFirstOfDay;
        persist({ settings: { reminders: r2 } });
        renderSettings(); break;
      }
      case 'repeat-default': {
        S.settings.repeatDefault = ds.v;
        persist({ settings: { repeatDefault: ds.v } });
        renderSettings(); break;
      }

      case 'goto-options': {
        syncFormDraft(); UI.formDraft = UI.form; UI.form = null; UI.modal = null; renderOverlay();
        UI.panel = 'settings'; renderAll();
        setTimeout(function () { var b = $('#panelBody'); if (b) { var els = $all('.sec-t', b); for (var i = 0; i < els.length; i++) { if (els[i].textContent.indexOf('年级与班级选项') >= 0) { els[i].scrollIntoView({ block: 'start' }); break; } } } }, 80);
        toast('增删后点左上角返回，刚才填的内容会保留');
        break;
      }
      case 'opt-add': {
        var kind = ds.kind; var inp = $('#add-' + (kind === 'grades' ? 'grade' : 'class'));
        var val = inp ? inp.value.trim() : '';
        if (!val) { toast('请先输入要添加的' + (kind === 'grades' ? '年级' : '班级')); break; }
        var o = optionsOf();
        if (o[kind].indexOf(val) >= 0) { toast('已经存在“' + val + '”了'); break; }
        o[kind].push(val);
        persist({ settings: { options: o } });
        renderSettings(); toast('已添加“' + val + '”');
        break;
      }
      case 'opt-del': {
        var kind2 = ds.kind; var idx2 = +ds.i; var o2 = optionsOf();
        if (o2[kind2] && idx2 >= 0 && idx2 < o2[kind2].length) o2[kind2].splice(idx2, 1);
        persist({ settings: { options: o2 } });
        renderSettings(); break;
      }

      /* 设置：城市与节假日 */
      case 'hol-on': S.settings.holidays.allow = true; persist({ settings: { holidays: S.settings.holidays } }); doFetchHolidays(false); renderSettings(); break;
      case 'hol-off': S.settings.holidays.allow = false; persist({ settings: { holidays: S.settings.holidays } }); renderSettings(); break;
      case 'hol-fetch': doFetchHolidays(true); break;

      /* 设置：校历 */
      case 'lb-add': {
        S.settings.calendar.localBreaks = S.settings.calendar.localBreaks || [];
        S.settings.calendar.localBreaks.push({ id: uid(), name: '', start: '', end: '' });
        persist({ settings: { calendar: S.settings.calendar } });
        renderSettings(); break;
      }
      case 'lb-del': {
        S.settings.calendar.localBreaks = (S.settings.calendar.localBreaks || []).filter(function (l) { return l.id !== ds.id; });
        persist({ settings: { calendar: S.settings.calendar } });
        renderSettings(); break;
      }

      /* 设置：主题 */
      case 'theme': {
        if (ds.id === 'custom') {
          api.pickTheme().then(function (res) {
            if (!res || !res.ok) return;
            THEME = res.theme || THEME; if (res.data) S = res.data;
            renderSettings(); toast('已更换自定义背景');
          });
        } else {
          api.setTheme({ id: ds.id }).then(function (res) { if (res && res.theme) THEME = res.theme; renderSettings(); });
        }
        break;
      }
      case 'theme-mode': {
        api.setTheme({ mode: ds.v }).then(function (res) { if (res && res.theme) THEME = res.theme; renderSettings(); });
        break;
      }

      /* 设置：工作台入口顺序 */
      case 'nav-order': {
        var order = orderedWbModules().map(function (m) { return m.id; });
        var ix = order.indexOf(ds.id), dx = ds.dir === 'up' ? -1 : 1;
        if (ix >= 0 && order[ix + dx]) {
          var t0 = order[ix]; order[ix] = order[ix + dx]; order[ix + dx] = t0;
          S.settings.navOrder = order;
          persist({ settings: { navOrder: order } });
          renderSettings();
        }
        break;
      }
      case 'nav-order-reset': {
        var defOrder = WB_MODULES.map(function (m) { return m.id; });
        S.settings.navOrder = defOrder;
        persist({ settings: { navOrder: defOrder } });
        renderSettings(); toast('已恢复默认顺序');
        break;
      }

      /* 设置：级别 */
      case 'lv-add': {
        var palette = ['#7C8FB0', '#8FA37C', '#B58AB5', '#C2A15C', '#6FA6A0'];
        S.settings.levels.push({ id: uid(), name: '新级别', color: palette[(S.settings.levels.length) % palette.length] });
        persist({ settings: { levels: S.settings.levels } });
        renderSettings(); break;
      }
      case 'lv-del': {
        S.settings.levels = S.settings.levels.filter(function (l) { return l.id !== ds.id; });
        var validIds = S.settings.levels.map(function (l) { return l.id; });
        (S.appointments || []).forEach(function (a) { if (validIds.indexOf(a.level) < 0) a.level = validIds[0]; });
        persist({ settings: { levels: S.settings.levels }, appointments: S.appointments });
        renderSettings(); break;
      }

      /* 设置：锁定 / 启动 */
      case 'lock-toggle': {
        S.settings.lock = S.settings.lock || {};
        S.settings.lock.enabled = S.settings.lock.enabled === false ? true : false;
        persist({ settings: { lock: S.settings.lock } });
        renderSettings();
        if (S.settings.lock.enabled !== false && !META.hasPassword) toast('自动锁定已开启；建议再设置一个解锁密码');
        break;
      }
      case 'lock-start-toggle': {
        S.settings.lock = S.settings.lock || {};
        if (!S.settings.lock.lockOnStart && !META.hasPassword) { toast('请先设置解锁密码，再开启启动锁定'); break; }
        S.settings.lock.lockOnStart = !S.settings.lock.lockOnStart;
        persist({ settings: { lock: S.settings.lock } });
        renderSettings();
        toast(S.settings.lock.lockOnStart ? (META.autoLaunch ? '已开启：开机后需输入密码解锁' : '已开启；再打开「开机自动启动」即可开机后输密码使用') : '已关闭启动锁定');
        break;
      }
      case 'pw-set': {
        var np = $('#pw-new') ? $('#pw-new').value : '';
        if (!np) { toast('请先输入新密码'); break; }
        api.setPassword({ password: np, generateRecovery: true }).then(function (r) {
          META.hasPassword = true; META.hasRecovery = true; UI.pwPlain = false;
          renderSettings();
          toast('已设置解锁密码');
          if (r && r.recoveryCode) showRecoveryOnce(r.recoveryCode);
        });
        break;
      }
      case 'pw-clear': {
        api.setPassword('').then(function () { META.hasPassword = false; META.hasRecovery = false; renderSettings(); toast('已清除密码，点击即可解锁'); });
        break;
      }
      case 'recovery-gen': {
        var cur = $('#reg-curpw') ? $('#reg-curpw').value : '';
        if (META.hasPassword && !cur) { toast('请先输入当前密码'); break; }
        api.recoveryGenerate({ password: cur }).then(function (r) {
          if (r && r.ok) {
            META.hasRecovery = true; UI.pwPlain = false;
            var regEl = $('#reg-curpw'); if (regEl) regEl.value = '';
            showRecoveryOnce(r.recoveryCode, '新应急恢复码（旧码已失效）');
            toast('已重新生成恢复码，旧码已作废');
          } else toast((r && r.msg) || '生成失败');
        }).catch(function () { toast('生成失败'); });
        break;
      }
      case 'pintop': {
        var nowPin = !(S.settings.pinTop !== false);
        S.settings.pinTop = nowPin;
        persist({ settings: { pinTop: nowPin } });
        renderSettings();
        toast(nowPin ? '已开启窗口置顶' : '已关闭窗口置顶：便签会像普通窗口一样被盖住，可从托盘图标点开');
        break;
      }
      case 'taskbar': {
        var nowTb = S.settings.showInTaskbar !== true;
        S.settings.showInTaskbar = nowTb;
        persist({ settings: { showInTaskbar: nowTb } });
        renderSettings();
        toast(nowTb ? '已开启：在任务栏显示便签按钮' : '已关闭：任务栏不再显示便签，可从托盘图标打开');
        break;
      }
      case 'autolaunch': {
        api.setAutoLaunch(!META.autoLaunch).then(function (res) {
          if (res && res.ok) { META.autoLaunch = !!res.autoLaunch; renderSettings(); toast(META.autoLaunch ? '已开启开机自动启动' : '已关闭开机自动启动'); }
          else toast('设置失败：' + ((res && res.msg) || '未知错误'));
        });
        break;
      }

      /* 设置：外部预约接入 */
      case 'api-toggle': {
        var curA = S.settings.api || {}; var enA = curA.enabled === false;
        api.apiSet({ enabled: enA }).then(function (res) {
          if (res && res.ok) { S.settings.api = Object.assign({}, S.settings.api, { enabled: enA }); META.api = res.meta; renderSettings(); toast(enA ? '已启用本机预约接口' : '已停用本机预约接口'); }
          else toast('设置失败');
        });
        break;
      }
      case 'api-port': {
        var pv = $('#api-port') ? $('#api-port').value : '';
        api.apiSet({ port: pv }).then(function (res) {
          if (res && res.ok) { S.settings.api = Object.assign({}, S.settings.api, { port: +pv }); META.api = res.meta; renderSettings(); toast('端口已保存'); }
          else toast((res && res.msg) || '端口不可用');
        });
        break;
      }
      case 'api-token': {
        var tv = $('#api-token') ? $('#api-token').value.trim() : '';
        if (!tv) { toast('请先输入口令'); break; }
        api.apiSet({ token: tv }).then(function (res) {
          if (res && res.ok) { S.settings.api = Object.assign({}, S.settings.api, { token: tv }); META.api = res.meta; renderSettings(); toast('已设置接口口令'); }
        });
        break;
      }
      case 'api-clear-token': {
        api.apiSet({ token: '' }).then(function (res) {
          if (res && res.ok) { S.settings.api = Object.assign({}, S.settings.api, { token: '' }); META.api = res.meta; renderSettings(); toast('已清除接口口令'); }
        });
        break;
      }
      case 'inbox-open': api.openInbox(); break;

      /* 确认弹窗 */
      case 'confirm-ok': { var cb = UI.modal && UI.modal.onOk; closeModal(); if (typeof cb === 'function') cb(); break; }
      case 'confirm-cancel': closeModal(); break;
      default: break;
    }
  });

  function uiConfirmQuit() {
    askConfirm('退出心理辅导预约便签？', '退出后不再弹出提醒；需要时双击桌面快捷方式重新打开。', '退出', true, function () { api.quit(); });
  }

  function finishOnboard(allow) {
    var provEl = $('#ob-prov'), cityEl = $('#ob-city');
    if (provEl && cityEl && window.CITIES && window.CITIES[provEl.value]) {
      S.settings.city = { province: provEl.value, city: cityEl.value || window.CITIES[provEl.value][0] };
    }
    S.settings.onboarded = true;
    if (allow) S.settings.holidays.allow = true; else if (S.settings.holidays.allow === null) S.settings.holidays.allow = false;
    persist({ settings: { onboarded: true, city: S.settings.city, holidays: S.settings.holidays } });
    UI.onboard = false;
    renderAll();
    // 首次完成引导后自动开启开机自启（仅安装版；之后可在 设置 → 开机自动启动 随时关闭）
    if (META.isPackaged) {
      api.setAutoLaunch(true).then(function (res) {
        if (res && res.ok) { META.autoLaunch = !!res.autoLaunch; if (UI.panel === 'settings') renderSettings(); }
      });
    }
    if (allow) doFetchHolidays(false);
  }

  function doFetchHolidays(force) {
    toast(force ? '正在联网获取节假日安排…' : '正在联网获取节假日安排…');
    api.fetchHolidays(force).then(function (res) {
      toast((res && res.msg) || '获取结束');
      return api.getState();
    }).then(function (st) {
      if (!st || !st.data) return;
      S = st.data; META = st.meta || META; if (st.theme) THEME = st.theme;
      applyThemeVars();
      if (UI.panel === 'settings') renderSettings();
      else if (!UI.modal && !UI.onboard) renderAll();
    }).catch(function () { toast('获取失败，请检查网络后重试'); });
  }

  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.dataset) return;
    if (t.dataset.navName) {
      var nk = t.dataset.navName;
      var nn = S.settings.navNames || (S.settings.navNames = {});
      nn[nk] = String(t.value || '').trim().slice(0, 12);
      persist({ settings: { navNames: nn } });
      t.value = navName(nk);
      toast(nn[nk] ? '已改名为：' + nn[nk] : '已恢复默认名称');
      return;
    }
    if (t.dataset.rf === 'start' || t.dataset.rf === 'end') {
      var stEl = document.querySelector('#overlayRoot [data-rf="start"]'), enEl = document.querySelector('#overlayRoot [data-rf="end"]'), duEl = document.querySelector('#overlayRoot [data-rf="duration"]');
      if (stEl && enEl && duEl && !duEl.value.trim() && /^\d{1,2}:\d{2}$/.test(stEl.value) && /^\d{1,2}:\d{2}$/.test(enEl.value)) {
        var dm = toMin(enEl.value) - toMin(stEl.value);
        if (dm > 0) duEl.value = dm + '分钟';
      }
      return;
    }
    if (t.id === 'ob-prov') {
      var p = t.value; var cs = (window.CITIES || {})[p] || [];
      if ($('#ob-city')) $('#ob-city').innerHTML = cityOptions(p, cs[0]);
      return;
    }
    if (t.id === 'ob-city') return;
    if (t.dataset.slot) {
      var s = findSlot(t.dataset.slot); if (!s) return;
      var k = t.dataset.k, val = t.value;
      if (k === 'name') val = val.trim() || '节次';
      s[k] = val; persist({ settings: { slots: S.settings.slots } });
      return;
    }
    if (t.dataset.remtime) {
      S.settings.reminders[t.dataset.remtime] = t.value || '18:00';
      persist({ settings: { reminders: S.settings.reminders } }); return;
    }
    if (t.id === 'rem-repeat') {
      S.settings.reminders.repeatMin = +t.value; persist({ settings: { reminders: S.settings.reminders } }); return;
    }
    if (t.dataset.unstime) {
      var rr0 = S.settings.reminders || (S.settings.reminders = {});
      rr0.unsched = Object.assign({ sameDay: '15:30', morning: '07:20', afternoon: '15:30', evening: '19:30' }, rr0.unsched || {});
      if (t.value) rr0.unsched[t.dataset.unstime] = t.value;
      persist({ settings: { reminders: rr0 } }); return;
    }
    if (t.dataset.cal) {
      setPath(S.settings.calendar, t.dataset.cal, t.value || '');
      persist({ settings: { calendar: S.settings.calendar } });
      refreshCalPreview(); return;
    }
    if (t.dataset.lb) {
      var lbs = S.settings.calendar.localBreaks || [];
      for (var i = 0; i < lbs.length; i++) if (lbs[i].id === t.dataset.lb) { lbs[i][t.dataset.k] = t.value || ''; break; }
      persist({ settings: { calendar: S.settings.calendar } });
      refreshCalPreview(); return;
    }
    if (t.dataset.lvName) {
      var lv = levels().filter(function (x) { return x.id === t.dataset.lvName; })[0];
      if (lv) { lv.name = (t.value || '').trim() || '级别'; persist({ settings: { levels: S.settings.levels } }); }
      return;
    }
    if (t.dataset.lvColor) {
      var lv2 = levels().filter(function (x) { return x.id === t.dataset.lvColor; })[0];
      if (lv2) { lv2.color = t.value; persist({ settings: { levels: S.settings.levels } }); }
      return;
    }
    if (t.id === 'prov') {
      var np = t.value; var list = (window.CITIES || {})[np] || [];
      S.settings.city = { province: np, city: list[0] || '' };
      persist({ settings: { city: S.settings.city } });
      renderSettings(); return;
    }
    if (t.id === 'city') {
      S.settings.city = { province: (S.settings.city && S.settings.city.province) || '广东省', city: t.value };
      persist({ settings: { city: S.settings.city } }); return;
    }
    if (t.id === 'lock-min') {
      var n = Math.max(1, Math.min(120, parseInt(t.value || '5', 10) || 5)); t.value = n;
      S.settings.lock = S.settings.lock || {}; S.settings.lock.autoLockMin = n;
      persist({ settings: { lock: S.settings.lock } }); return;
    }
    if (t.id === 'f-date' || t.id === 'f-slot') { updateFormHint(); return; }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t && (t.id === 'f-date' || t.id === 'f-slot')) updateFormHint();
    if (t && t.id === 'f-memo') autoGrowMemo();
    if (t && t.classList && t.classList.contains('rec-ta')) autoGrowEl(t, 220);
    if (t && t.id === 'recSearch') { UI.recSearch = t.value; renderRecordsList(); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (UI.locked) return;
      if (UI.modal && UI.modal.type !== 'done') closeModal();
      else if (UI.panel) { UI.panel = null; renderAll(); }
    }
    if (e.key === 'Enter') {
      if (UI.locked && UI.lockShowPw && e.target && e.target.id === 'lock-pw') { var btn = $('[data-act="lock-unlock"]'); if (btn) btn.click(); }
      if (UI.locked && UI.lockForgot && e.target && (e.target.id === 'lock-code' || e.target.id === 'lock-newpw')) { var rbtn = $('[data-act="lock-recovery-reset"]'); if (rbtn) rbtn.click(); }
      if (e.target && e.target.id === 'sig-name') { var sb = $('[data-act="sig-save"]'); if (sb) sb.click(); }
      if (e.target && e.target.id === 'fb-email') { var fbb = $('[data-act="fb-save"]'); if (fbb) fbb.click(); }
    }
  });

  /* 活动检测与自动锁定 */
  function activity() { if (!UI.locked) UI.lastActivity = Date.now(); }
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, activity, { passive: true });
  });
  setInterval(function () {
    if (!S || !S.settings.onboarded || UI.locked) return;
    var lk = S.settings.lock || {};
    if (lk.enabled === false) return;
    var min = Math.max(1, +lk.autoLockMin || 5);
    if (Date.now() - UI.lastActivity >= min * 60000) lockNow();
  }, 10000);
  setInterval(function () {
    if (!S || !S.settings.onboarded) return;
    var today = ymd(new Date());
    if (today !== lastRenderDay && !UI.panel && !UI.modal && !UI.onboard) renderAll();
  }, 60000);

  function patchUpdProgress(u) {
    var fill = $('#updBarFill'), txt = $('#updProg');
    if (!fill || !txt) { renderSettings(); return; }
    var p = (u && u.progress) || {};
    var latest = (META.update && META.update.result && META.update.result.latest) || '';
    fill.style.width = (p.percent || 0) + '%';
    txt.textContent = '正在下载' + (latest ? ' v' + latest + ' ' : '') + '安装包… ' + fmtBytes(p.received || 0) + (p.total ? ' / ' + fmtBytes(p.total) : '') + (p.percent ? '（' + p.percent + '%）' : '');
  }

  /* ============================================================ 启动 */
  window.addEventListener('DOMContentLoaded', function () {
    api.getState().then(function (res) {
      S = res.data; META = res.meta || {}; THEME = res.theme || { id: 'dusk', dark: false, dataUrl: '' };
      renderAll();
      if (UI.lockPendingStart) applyStartLock();
      // 字体与背景加载完成后再校准一次高度
      setTimeout(function () { if (!UI.panel && !UI.modal && !UI.onboard) syncWindowSize(); }, 500);
      setTimeout(function () { if (!UI.panel && !UI.modal && !UI.onboard) syncWindowSize(); }, 1600);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!UI.panel && !UI.modal && !UI.onboard) syncWindowSize(); });
    });

    api.onState(function (s) {
      if (!s || !s.data) return;
      S = s.data; META = s.meta || META;
      if (UI.onboard) return;
      if (UI.panel === 'settings') return;
      if (UI.modal) { if (UI.modal.type === 'done') renderOverlay(); return; }
      renderAll();
    });
    if (api.onRecordSaved) api.onRecordSaved(function (p) {
      if (!p) return;
      var nm = p.kind === 'home' ? '家校共育记录' : p.kind === 'track' ? '跟进记录' : '辅导记录';
      if (p.action === 'delete') toast('已删除' + nm);
      else toast(p.mode === 'edit' ? '已保存修改' : ('已保存' + nm));
    });

    api.onAlert(function (p) {
      if (p && p.kind === 'pending') {
        UI.unsHot = true;
        if (!UI.onboard && !UI.panel && !UI.modal) renderAll();
      }
      var note = $('#note'); if (!note) return;
      note.classList.add('alerting');
      setTimeout(function () { note.classList.remove('alerting'); }, 5000);
    });
    api.onLock(function () { lockNow(); });
    if (api.onLockStart) api.onLockStart(function () { UI.lockPendingStart = true; if (S) applyStartLock(); });
    if (api.onUnlock) api.onUnlock(function () { if (UI.locked) unlockNow(); });
    api.onOpenSettings(function () { UI.panel = 'settings'; UI.collapsed = false; renderAll(); });
    if (api.onUpdate) api.onUpdate(function (u) {
      META.update = u || {};
      if (UI.panel !== 'settings') return;
      if (u && u.downloading) { patchUpdProgress(u); return; }
      // 同时刷新 S / META（上次检查时间、忽略版本等保存在设置里）
      api.getState().then(function (st) {
        if (st && st.data) { S = st.data; if (st.meta) META = st.meta; }
        if (UI.panel === 'settings') renderSettings();
      }).catch(function () { if (UI.panel === 'settings') renderSettings(); });
    });
  });
})();
