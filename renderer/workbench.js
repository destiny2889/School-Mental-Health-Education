(function () {
  'use strict';
  function $(s) { return document.querySelector(s); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function weekCn(s) { var d = new Date(s + 'T00:00:00'); return isNaN(d.getTime()) ? '' : ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]; }
  function toMin(t) { if (!/^\d{1,2}:\d{2}$/.test(t || '')) return 0; var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }

  /* 内置入口（模块注册表默认项）。自定义模块存在 settings.customModules，与内置模块同一套结构，后期会出现在左侧导航 */
  var MODULES = [
    { id: 'apt', name: '辅导预约', sub: '预约、未定时与完成情况', icon: 'cal', dir: true },
    { id: 'tt', name: '心育课课程表', sub: '周课表排课与导出', icon: 'grid', dir: false },
    { id: 'rec', name: '辅导记录', sub: '首次记录卡 / 追踪跟进卡，导出 Word', icon: 'book', dir: true },
    { id: 'students', name: '学生信息', sub: '按学号 / 姓名搜索，点学号看完整档案', icon: 'users', dir: true },
    { id: 'feedback', name: '班主任/科任老师反馈', sub: '按模板填写，选年级班级自动带出班主任', icon: 'note', dir: true },
    { id: 'home', name: '家校共育记录', sub: '家校共育记录卡 / 联席会议记录表', icon: 'home', dir: true },
    { id: 'crisis', name: '危机干预记录', sub: '心理评估访谈 / 学生心理危机预警登记', icon: 'shield', dir: true },
    { id: 'follow', name: '危机学生跟进', sub: '预警学生心理健康跟踪', icon: 'heart', dir: true },
    { id: 'warn', name: '预警学生名单', sub: '一般 / 重点 / 特别预警', icon: 'list', dir: true },
    { id: 'survey', name: '心理普查数据', sub: '导入与结果（接口预留）', icon: 'chart', dir: true }
  ];
  var IC = {
    cal: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/>',
    grid: '<rect x="4" y="5" width="16" height="14" rx="2.4"/><path d="M4 10h16M10 5v14M15 5v14"/>',
    book: '<path d="M5.5 5.5A2.5 2.5 0 018 3h11v15.5H8a2.5 2.5 0 00-2.5 2.5V5.5z"/><path d="M5.5 18.5A2.5 2.5 0 018 16h11"/>',
    home: '<path d="M4 11.2L12 4l8 7.2"/><path d="M6 9.8V20h12V9.8"/><path d="M10 20v-5h4v5"/>',
    shield: '<path d="M12 3l7.5 2.8v5.4c0 4.8-3.4 7.9-7.5 9.3-4.1-1.4-7.5-4.5-7.5-9.3V5.8L12 3z"/><path d="M9 12l2.2 2.2L15.4 10"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"/>',
    list: '<path d="M8 6.5h12M8 12h12M8 17.5h12"/><circle cx="4.4" cy="6.5" r="1"/><circle cx="4.4" cy="12" r="1"/><circle cx="4.4" cy="17.5" r="1"/>',
    chart: '<path d="M4 20h16"/><path d="M7 20v-6M12 20V6M17 20v-9"/>',
    more: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><path d="M16.5 13.5v6M13.5 16.5h6"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.4-4.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.3-3.3 2.5-5.2 5.5-5.2s5.2 1.9 5.5 5.2"/><path d="M16 5.5a3 3 0 010 5.6M17 14.5c2 .5 3.2 2.2 3.5 5"/>',
    note: '<path d="M6 3.5h9l4 4V20a1 1 0 01-1 1H6a1 1 0 01-1-1V4.5a1 1 0 011-1z"/><path d="M14.5 3.5V8H19M8 12h8M8 16h6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>'
  };
  function ic(name, size) {
    return '<svg width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || IC.more) + '</svg>';
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('#wbToast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  var S = null, META = {}, cur = 'apt', recSearch = '', recFilter = 'all';
  /* 界面状态：搜索/筛选、辅导记录页的「记录列表 / 自动台账 / 每月统计汇报」视图以及各缓存 */
  var UI = {
    homeSearch: '', homeFilter: 'all', followSearch: '', followFilter: 'all',
    recView: 'list', ledger: null, ledgerS: null, ledgerBusy: false,
    summaries: null, summariesS: null, summariesBusy: false,
    reportMonth: '', report: null, reportS: null, reportBusy: false,
    stu: { search: '', grade: '', cls: '', account: '', name: '', gender: '', tag: '', status: '', committee: '', phone: '' },
    stuProfile: '', stuProfileSec: '', stuAnalysis: null, stuAnalysisNo: '',
    fbSearch: '', fbForm: null
  };
  var PROFILE_SECS = [
    { k: '个人信息', icon: 'users' }, { k: '综合信息', icon: 'list' }, { k: '测评记录', icon: 'chart' },
    { k: '预警趋势', icon: 'chart' }, { k: '访谈记录', icon: 'book' }, { k: '辅导记录', icon: 'book' },
    { k: '倾听记录', icon: 'heart' }, { k: '团体辅导', icon: 'users' }, { k: '跟进记录', icon: 'heart' },
    { k: '干预记录', icon: 'shield' }, { k: '家校联动', icon: 'home' }, { k: '教师反馈', icon: 'note' },
    { k: '沙盘游戏', icon: 'more' }, { k: '附件', icon: 'more' }, { k: '心理普查信息', icon: 'chart' }
  ];
  var focusSearch = null;
  var OPT = {
    problems: { academic: '学业困惑', adolescent: '青春期烦恼', emotion: '情绪困惑', interpersonal: '人际交往', adaptation: '适应问题', family: '家庭关系', behavior: '行为习惯', crisis: '危机干预', sleep: '睡眠问题', career: '升学择业', personality: '个性发展', teacherStudent: '师生关系', anxiety: '焦虑倾向', depression: '抑郁倾向', other: '其他' },
    help: { active: '主动求助', teacher: '老师转介', classmate: '同学转介', parent: '家长转介', other: '其他' },
    severity: { general: '一般心理问题', serious: '严重心理问题', neurosis: '神经症', mental: '精神类障碍' },
    situation: { normal: '一般情况', disorder: '符合心理障碍', urgent: '紧急情况', danger: '危险情况' },
    advice: { end: '结束辅导', continue: '继续辅导', observe: '追踪观察', refer: '转介' }
  };
  /* 家校共育 / 联席会议 / 心理健康跟踪表的选项中文名（只用于列表展示，存储用 id） */
  var HOME_TXT = {
    headPresent: { yes: '在场', no: '不在场' },
    accommodation: { full: '全宿', half: '半宿', day: '走读' },
    study: { excellent: '优秀', good: '良好', pass: '合格', fail: '待合格' },
    healthState: { normal: '正常', ill: '有疾病' },
    parentAttend: { parents: '父母', father: '父', mother: '母', guardian: '其他监护人' },
    marriage: { married: '在婚', divorced: '离异', remarried: '再婚', separated: '分居', longDistance: '异地' },
    parentChild: { close: '亲近亲密', conflict: '冲突争吵', distant: '冷漠疏远' }
  };
  var TRACK_TXT = {
    harmPresent: { yes: '旁边有人，能制止', no: '旁边有人，未能制止', none: '旁边无人' },
    nssi: { yes: '是（非自杀式自伤）', no: '否', pending: '待评估' },
    suiPattern: { flash: '一闪而过', linger: '反复出现 / 徘徊很久' },
    suiPlan: { no: '无具体计划', yes: '有具体计划', unknown: '不清楚' },
    suiRisk: { low: '低', mid: '中', high: '高', unknown: '待专科评估' }
  };
  var TRACK_DIMS = [
    { k: 'sleep', label: '睡眠' }, { k: 'diet', label: '饮食' }, { k: 'mood', label: '情绪' },
    { k: 'study', label: '学习' }, { k: 'sport', label: '运动' }, { k: 'social', label: '人际' }, { k: 'family', label: '家庭' }
  ];
  function navName(m) {
    var nn = (S && S.settings && S.settings.navNames) || {};
    return (nn[m.id] && String(nn[m.id]).trim()) || m.name;
  }
  function allModules() {
    var list = MODULES.slice();
    var cm = (S && S.settings && Array.isArray(S.settings.customModules)) ? S.settings.customModules : [];
    cm.forEach(function (m) {
      if (m && m.id && m.name) list.push({ id: m.id, name: m.name, sub: m.sub || '自定义模块', icon: 'more', dir: true, custom: true });
    });
    return list;
  }
  function levels() { return (S && S.settings && Array.isArray(S.settings.levels)) ? S.settings.levels : []; }
  function levelOf(id) { var lv = levels(); for (var i = 0; i < lv.length; i++) if (lv[i] && lv[i].id === id) return lv[i]; return null; }
  function slots() { return (S && S.settings && S.settings.slots) || []; }
  function slotOf(a) { var ss = slots(); for (var i = 0; i < ss.length; i++) if (ss[i].id === a.slotId) return ss[i]; return null; }
  function records() { return (S && Array.isArray(S.records)) ? S.records : []; }
  function homes() { return (S && Array.isArray(S.homeRecords)) ? S.homeRecords : []; }
  function follows() { return (S && Array.isArray(S.followRecords)) ? S.followRecords : []; }
  function students() { return (S && Array.isArray(S.students)) ? S.students : []; }
  function roster() { return (S && Array.isArray(S.classRoster)) ? S.classRoster : []; }
  function feedbacks() { return (S && Array.isArray(S.teacherFeedback)) ? S.teacherFeedback : []; }
  function studentOf(no) {
    var list = students();
    for (var i = 0; i < list.length; i++) if (list[i] && String(list[i].studentNo || '') === String(no || '')) return list[i];
    return null;
  }
  function stuMatches(stu, r) {
    if (!stu || !r) return false;
    if (stu.studentNo && String(r.studentNo || '') === String(stu.studentNo)) return true;
    return String(r.studentName || '') === String(stu.name || '') && String(r.cls || '') === String(stu.cls || '');
  }
  function recsOfStudent(no) {
    var stu = studentOf(no);
    return records().filter(function (r) { return r && (String(r.studentNo || '') === String(no || '') || (stu ? stuMatches(stu, r) : false)); });
  }
  function listOfStudent(arr, no) {
    var stu = studentOf(no);
    return arr.filter(function (r) { return r && (String(r.studentNo || '') === String(no || '') || (stu ? stuMatches(stu, r) : false)); });
  }
  function highestLevelOf(recs) {
    var lv = levels(), ids = {};
    recs.forEach(function (r) { if (r && r.level) ids[r.level] = 1; });
    for (var i = lv.length - 1; i >= 0; i--) if (ids[lv[i].id]) return lv[i];
    return null;
  }
  function ensureSummaries() {
    if (!api.recordSummaries || UI.summariesBusy) return;
    UI.summariesBusy = true;
    var snap = S;
    api.recordSummaries().then(function (r) {
      UI.summariesBusy = false;
      UI.summaries = (r && r.ok && r.map) ? r.map : {};
      UI.summariesS = snap;
      if (cur === 'rec' && UI.recView === 'list') renderMain();
    }).catch(function () { UI.summariesBusy = false; UI.summaries = {}; UI.summariesS = snap; });
  }
  function summaryOf(r) {
    return (UI.summaries && UI.summaries[r.id]) || '';
  }
  /* 危机学生跟进里用「心理辅导追踪记录卡（跟进）」的记录：存在 records 里，带 crisisFollow 标记 */
  function followCards() { return records().filter(function (r) { return r && r.crisisFollow === true; }); }
  function distinctStu(list) {
    var seen = {}, n = 0;
    list.forEach(function (r) { if (!r) return; var k = String(r.studentName || '') + '|' + String(r.cls || ''); if (!seen[k]) { seen[k] = 1; n++; } });
    return n;
  }
  function byDateDesc(list) {
    return list.slice().sort(function (a, b) {
      var ka = String(a.date || '') + '|' + String(a.updatedAt || a.createdAt || '');
      var kb = String(b.date || '') + '|' + String(b.updatedAt || b.createdAt || '');
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
  }
  function openEditor(payload) {
    if (!api.openRecordEditor) { toast('当前版本不支持编辑窗口'); return; }
    api.openRecordEditor(payload).then(function (r) { if (r && r.ok === false) toast(r.msg || '打不开编辑窗口'); }).catch(function () { toast('打不开编辑窗口'); });
  }
  function templates() { return (META && Array.isArray(META.templates)) ? META.templates : []; }
  function clsOf(o) { return String((o && (o.grade || '')) + (o && (o.cls || '')) || '').trim(); }

  /* ---------------- 导航 ---------------- */
  function renderNav() {
    var mods = allModules();
    if (!mods.some(function (m) { return m.id === cur; })) cur = 'apt';
    var h = '';
    mods.forEach(function (m) {
      h += '<button class="nav-it' + (m.id === cur ? ' on' : '') + '" data-nav="' + esc(m.id) + '"><span class="ni">' + ic(m.icon) + '</span><span class="nt">' + esc(navName(m)) + '</span></button>';
    });
    $('#wbNav').innerHTML = h;
    $('#wbFoot').innerHTML = '<b>v' + esc(META.version || '') + '</b> · 入口名称与数据文件夹在便签「设置」里改<div style="margin-top:6px"><button class="btn gho sm" data-act="to-note" style="height:26px;font-size:11.5px;padding:0 8px">打开便签</button></div>';
  }
  function viewTitle() {
    var mods = allModules();
    for (var i = 0; i < mods.length; i++) if (mods[i].id === cur) return { name: navName(mods[i]), sub: mods[i].sub || '' };
    return { name: '', sub: '' };
  }
  function headHtml(extraActs) {
    var t = viewTitle();
    return '<div class="wb-head"><div><div class="wb-title">' + esc(t.name) + '</div><div class="wb-sub">' + esc(t.sub) + '</div></div><div class="wb-acts">' + (extraActs || '') + '</div></div>';
  }

  /* ---------------- 辅导预约 ---------------- */
  function renderApt() {
    var today = ymd(new Date());
    var appts = (S && Array.isArray(S.appointments)) ? S.appointments.slice() : [];
    var pend = (S && Array.isArray(S.pending)) ? S.pending : [];
    var todayN = appts.filter(function (a) { return a.date === today; }).length;
    var undone = appts.filter(function (a) { return !a.done && a.date >= today; });
    var done = appts.filter(function (a) { return a.done; }).length;
    var up = appts.filter(function (a) { return a.date >= today; }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var sa = slotOf(a), sb = slotOf(b);
      return toMin(sa && sa.start) - toMin(sb && sb.start);
    }).slice(0, 40);

    var h = headHtml('<button class="btn gho" data-act="to-note">在便签中管理</button>');
    h += '<div class="stats">' +
      '<div class="stat"><div class="sv">' + todayN + '</div><div class="sl">今日预约</div></div>' +
      '<div class="stat"><div class="sv">' + undone.length + '</div><div class="sl">待完成（今天及以后）</div></div>' +
      '<div class="stat"><div class="sv">' + done + '</div><div class="sl">已完成</div></div>' +
      '<div class="stat"><div class="sv">' + pend.length + '</div><div class="sl">未定时待排期</div></div></div>';

    if (pend.length) {
      h += '<div class="card" style="margin-bottom:14px"><h3>未定时预约</h3><div style="display:flex;gap:8px;flex-wrap:wrap">' +
        pend.map(function (p) { return '<span class="tag">' + esc((p.name || '未命名') + (p.grade || p.cls ? ' · ' + (p.grade || '') + (p.cls || '') : '')) + '</span>'; }).join('') + '</div></div>';
    }
    h += '<div class="card" style="padding:6px 10px"><table class="apt-table"><thead><tr><th style="width:120px">日期</th><th style="width:150px">时间</th><th>学生</th><th style="width:130px">年级班级</th><th style="width:110px">预警级别</th><th style="width:80px">状态</th></tr></thead><tbody>';
    if (!up.length) h += '<tr><td colspan="6" style="text-align:center;color:var(--ink3);padding:26px">今天及以后还没有预约</td></tr>';
    up.forEach(function (a) {
      var sl = slotOf(a), lv = levelOf(a.level);
      var time = sl ? esc(sl.name || '') + ' <span style="color:var(--ink3)">' + esc((sl.start || '') + '–' + (sl.end || '')) + '</span>' : (a.time || '<span style="color:var(--ink3)">未定节次</span>');
      h += '<tr><td>' + esc(a.date || '') + ' <span style="color:var(--ink3)">' + weekCn(a.date) + '</span></td><td>' + time + '</td><td class="nm">' + esc(a.name || '（未填姓名）') + '</td><td>' + esc(clsOf(a)) + '</td><td>' +
        (lv ? '<span class="lv-it" style="padding:3px 9px;font-size:11.5px"><span class="lv-dot" style="background:' + esc(lv.color || '#999') + '"></span>' + esc(lv.name) + '</span>' : '') + '</td><td>' + (a.done ? '<span class="badge g">已完成</span>' : '<span class="badge">待完成</span>') + '</td></tr>';
    });
    h += '</tbody></table></div>';
    return h;
  }

  /* ---------------- 辅导记录 ---------------- */
  function recFiltered() {
    var kw = recSearch.trim().toLowerCase();
    return records().filter(function (r) {
      if (!r) return false;
      if (recFilter !== 'all' && (r.type === 'follow' ? 'follow' : 'first') !== recFilter) return false;
      if (!kw) return true;
      var blob = [r.studentNo, r.studentName, r.cls, r.chiefComplaint, r.assessment, r.selfNarrative, r.process, r.effect, r.homework, r.nextPlan, r.counselor].join(' ').toLowerCase();
      return blob.indexOf(kw) >= 0;
    }).sort(function (a, b) {
      var ka = String(a.date || '') + '|' + String(a.updatedAt || a.createdAt || '');
      var kb = String(b.date || '') + '|' + String(b.updatedAt || b.createdAt || '');
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
  }
  function renderRec() {
    var ledgerOn = UI.recView === 'ledger', reportOn = UI.recView === 'report';
    var h = headHtml(
      '<div class="seg">' +
        '<button class="seg-btn' + (UI.recView === 'list' ? ' on' : '') + '" data-act="rec-view" data-v="list">记录列表</button>' +
        '<button class="seg-btn' + (ledgerOn ? ' on' : '') + '" data-act="rec-view" data-v="ledger">自动台账</button>' +
        '<button class="seg-btn' + (reportOn ? ' on' : '') + '" data-act="rec-view" data-v="report">每月统计汇报</button>' +
      '</div>' +
      (ledgerOn
        ? '<button class="btn pri" data-act="ledger-export">导出 Excel 台账</button>'
        : reportOn
          ? '<button class="btn pri" data-act="report-export">导出 Word 月报</button>'
          : '<button class="btn pri" data-act="rec-new">' + ic('plus', 14) + ' 写记录</button>')
    );
    if (ledgerOn) return h + renderLedger();
    if (reportOn) return h + renderReport();
    var list = recFiltered();
    if (!UI.summaries && !UI.summariesBusy) ensureSummaries();
    if (UI.summariesS !== S && !UI.summariesBusy) ensureSummaries();
    h += '<div class="toolbar"><div class="search">' + ic('search', 15) + '<input id="wbSearch" data-search="rec" placeholder="搜索学号、姓名、班级、主诉、过程、作业…" value="' + esc(recSearch) + '"></div><div class="chips">' +
      [['all', '全部'], ['first', '首次记录卡'], ['follow', '追踪跟进卡']].map(function (x) { return '<button class="chip' + (recFilter === x[0] ? ' on' : '') + '" data-act="rec-filter" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    if (!list.length) {
      h += '<div class="card"><div class="empty"><b>' + (records().length ? '没有符合条件的记录' : '还没有辅导记录') + '</b><p>' + (records().length ? '换个关键词或筛选条件试试。' : '点右上角「写记录」按学校记录卡填写；每条记录可一键导出 Word。') + '</p>' + (records().length ? '' : '<button class="btn pri" data-act="rec-new">' + ic('plus', 14) + ' 写第一条记录</button>') + '</div></div>';
      return h;
    }
    h += '<div class="rec-list">';
    list.forEach(function (r) {
      var follow = r.type === 'follow';
      var probs = (Array.isArray(r.problemTypes) ? r.problemTypes : []).map(function (p) { return OPT.problems[p] || p; });
      var meta = [r.cls, r.counselor, (r.date || '')].filter(function (x) { return x; }).map(esc).join(' · ');
      var line = summaryOf(r);
      h += '<div class="rec' + (follow ? ' follow' : '') + '"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.studentName || '（未填姓名）') + '</span>' +
        (r.studentNo ? '<span class="badge b">' + esc(r.studentNo) + '</span>' : '') +
        '<span class="badge' + (follow ? ' g' : '') + '">' + (follow ? '追踪跟进' : '首次') + (r.sessionNo ? ' · 第 ' + esc(r.sessionNo) + ' 次' : '') + '</span>' +
        (r.crisisFollow ? '<span class="badge r">危机跟进</span>' : '') +
        (r.severity ? '<span class="badge b">' + esc(OPT.severity[r.severity] || r.severity) + '</span>' : '') +
        (r.level && levelOf(r.level) ? '<span class="lv-it" style="padding:2px 9px;font-size:11.5px"><span class="lv-dot" style="background:' + esc(levelOf(r.level).color || '#999') + '"></span>' + esc(levelOf(r.level).name) + '</span>' : '') +
        '<span class="rec-meta">' + meta + '</span></div>' +
        (line ? '<div class="rec-line">' + esc(String(line).replace(/\s+/g, ' ')) + '</div>' : '') +
        (probs.length ? '<div class="rec-tags">' + probs.map(function (p) { return '<span class="tag">' + esc(p) + '</span>'; }).join('') + (r.advice ? '<span class="tag">' + esc(OPT.advice[r.advice] || r.advice) + '</span>' : '') + '</div>' : '') +
        '</div><div class="rec-acts"><button class="btn gho sm" data-act="rec-export" data-id="' + esc(r.id) + '">导出 Word</button><button class="btn gho sm" data-act="rec-edit" data-id="' + esc(r.id) + '">编辑</button><button class="btn gho sm" data-act="rec-del" data-id="' + esc(r.id) + '">删除</button></div></div>';
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 自动台账（由辅导记录实时汇总，只读预览 + 导出 Excel） ---------------- */
  function ensureLedger() {
    if (UI.ledgerBusy || !api.getLedgerRows) return;
    UI.ledgerBusy = true;
    var snap = S;
    api.getLedgerRows().then(function (r) {
      UI.ledgerBusy = false;
      UI.ledger = (r && r.ok) ? r : { ok: false, cols: [], rows: [], msg: (r && r.msg) || '台账汇总失败' };
      UI.ledgerS = snap;
      if (cur === 'rec' && UI.recView === 'ledger') renderMain();
    }).catch(function () {
      UI.ledgerBusy = false;
      UI.ledger = { ok: false, cols: [], rows: [], msg: '台账汇总失败' };
      UI.ledgerS = snap;
      if (cur === 'rec' && UI.recView === 'ledger') renderMain();
    });
  }
  function renderLedger() {
    var d = UI.ledger;
    if (!d) {
      ensureLedger();
      return '<div class="card"><div class="empty"><b>正在汇总台账…</b><p>台账由辅导记录自动汇总，不需要老师填写。</p></div></div>';
    }
    if (UI.ledgerS !== S && !UI.ledgerBusy) ensureLedger();
    if (!d.ok) {
      return '<div class="card"><div class="empty"><b>台账暂时读不出来</b><p>' + esc(d.msg || '请稍后再试') + '</p><button class="btn pri" data-act="ledger-retry">重新汇总</button></div></div>';
    }
    var rows = Array.isArray(d.rows) ? d.rows : [];
    var cols = Array.isArray(d.cols) ? d.cols : [];
    var persons = 0, visits = 0, crisis = 0;
    rows.forEach(function (r) { persons += (+r.persons || 0); visits += (+r.visits || 0); if (r.crisis) crisis++; });
    var h = '<div class="stats">' +
      '<div class="stat"><div class="sv">' + rows.length + '</div><div class="sl">台账记录（含危机干预）</div></div>' +
      '<div class="stat"><div class="sv">' + persons + '</div><div class="sl">人数（首次来询学生数）</div></div>' +
      '<div class="stat"><div class="sv">' + visits + '</div><div class="sl">人次（含重复跟进）</div></div>' +
      '<div class="stat"><div class="sv">' + crisis + '</div><div class="sl">危机干预记录</div></div></div>';
    h += '<div class="wb-tip">台账由「辅导记录」自动汇总，不需要老师填写：同一学生（姓名 + 班级）第一次记录计 人数 1、人次 1，第二次及以后计 人数 0、人次 1；「情况」选了“危险情况”的记录同时计入危机干预，危机干预情况写入「辅导情况」列。导出 Excel 后可在 WPS / Excel 里继续统计。</div>';
    if (!rows.length) {
      return h + '<div class="card"><div class="empty"><b>还没有可汇总的辅导记录</b><p>先在「记录列表」里写辅导记录，这里会自动生成台账。</p><button class="btn pri" data-act="rec-view" data-v="list">去写记录</button></div></div>';
    }
    h += '<div class="card ledger-card"><div class="ledger-wrap"><table class="apt-table ledger-table"><thead><tr>' +
      cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr' + (r.crisis ? ' class="crisis"' : '') + '>' +
        '<td class="nw">' + esc(r.date || '') + '</td>' +
        '<td class="nw">' + esc(r.time || '') + '</td>' +
        '<td class="nw">' + esc(r.grade || '') + '</td>' +
        '<td class="nw">' + esc(r.cls || '') + '</td>' +
        '<td class="nm nw">' + esc(r.name || '') + '</td>' +
        '<td class="num">' + esc(r.persons) + '</td>' +
        '<td class="num">' + esc(r.visits) + '</td>' +
        '<td class="nw">' + esc(r.gender || '') + '</td>' +
        '<td>' + esc(r.problems || '') + '</td>' +
        '<td>' + esc(r.help || '') + '</td>' +
        '<td class="nw">' + esc(r.severity || '') + '</td>' +
        '<td class="nw">' + (r.crisis ? '<span class="badge r">' + esc(r.situation || '危险情况') + '</span>' : esc(r.situation || '')) + '</td>' +
        '<td class="nw">' + esc(r.advice || '') + '</td>' +
        '<td class="nw">' + esc(r.level || '') + '</td>' +
        '<td class="nw">' + esc(r.counselor || '') + '</td>' +
        '<td class="note">' + esc(r.note || '') + '</td></tr>';
    });
    h += '</tbody></table></div></div>';
    return h;
  }

  /* ---------------- 每月统计汇报（7 章骨架，正文全部由本机数据实时汇总） ---------------- */
  function ensureReport() {
    if (!api.monthlyReport || UI.reportBusy) return;
    UI.reportBusy = true;
    var month = UI.reportMonth || ymd(new Date()).slice(0, 7), snap = S;
    api.monthlyReport(month).then(function (r) {
      UI.reportBusy = false; UI.report = r; UI.reportS = snap;
      if (cur === 'rec' && UI.recView === 'report') renderMain();
    }).catch(function () { UI.reportBusy = false; UI.report = { ok: false, msg: '生成失败' }; UI.reportS = snap; if (cur === 'rec' && UI.recView === 'report') renderMain(); });
  }
  function monthOptions() {
    var set = {}, now = new Date();
    for (var i = 0; i < 12; i++) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set[d.getFullYear() + '-' + pad(d.getMonth() + 1)] = 1;
    }
    records().forEach(function (r) { if (r && /^\d{4}-\d{2}/.test(r.date || '')) set[String(r.date).slice(0, 7)] = 1; });
    return Object.keys(set).sort().reverse();
  }
  function renderReport() {
    if (!UI.reportMonth) UI.reportMonth = ymd(new Date()).slice(0, 7);
    if (!UI.report || UI.reportS !== S) ensureReport();
    var h = '<div class="toolbar report-bar"><div class="search" style="max-width:220px">' + ic('cal', 15) +
      '<select id="wbReportMonth" data-filter="report-month" style="border:0;background:transparent;outline:none;font-size:13px;color:var(--ink);height:32px;flex:1">' +
      monthOptions().map(function (m) { return '<option value="' + m + '"' + (m === UI.reportMonth ? ' selected' : '') + '>' + m.replace('-', ' 年 ') + ' 月</option>'; }).join('') +
      '</select></div><span class="wb-tip" style="margin:0;flex:1">按月汇总本机已录入数据；不内嵌参考报告内容，也不保存报告空白模板。</span></div>';
    if (!UI.report || !UI.report.ok) {
      return h + '<div class="card"><div class="empty"><b>正在汇总本月数据…</b><p>统计口径：仅统计本机已录入记录。</p></div></div>';
    }
    var rep = UI.report;
    h += '<div class="stats">' +
      '<div class="stat"><div class="sv">' + rep.counts.visits + '</div><div class="sl">本月辅导记录</div></div>' +
      '<div class="stat"><div class="sv">' + rep.counts.persons + '</div><div class="sl">来访学生</div></div>' +
      '<div class="stat"><div class="sv">' + rep.counts.danger + '</div><div class="sl">危险情况</div></div>' +
      '<div class="stat"><div class="sv">' + rep.counts.homes + ' / ' + rep.counts.feedback + '</div><div class="sl">家校共育 / 教师反馈</div></div></div>';
    h += '<div class="card report-paper"><h2 class="rp-title">' + esc(rep.month) + ' 心理辅导工作汇报</h2>' +
      '<div class="rp-sub">统计范围：' + esc(rep.range) + '　｜　数据来源：本机已录入记录</div>';
    rep.chapters.forEach(function (ch) {
      h += '<h3 class="rp-h3">' + esc(ch.title) + '</h3>';
      (ch.paragraphs || []).forEach(function (t) { if (t) h += '<p class="rp-p">' + esc(t) + '</p>'; });
      if (ch.table && ch.table.rows && ch.table.rows.length) {
        h += '<div class="rp-tblwrap"><table class="apt-table"><thead><tr>' + ch.table.headers.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          ch.table.rows.map(function (row) { return '<tr>' + row.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      }
      (ch.bullets || []).forEach(function (t) { h += '<p class="rp-p rp-bullet">· ' + esc(t) + '</p>'; });
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 学生信息（导入 / 筛选 / 学号入口） ---------------- */
  function filteredStudents() {
    var f = UI.stu, kw = (f.search || '').trim().toLowerCase();
    return students().filter(function (s) {
      if (!s) return false;
      if (f.grade && String(s.grade || '') !== f.grade) return false;
      if (f.cls && String(s.clsShort || '') !== f.cls) return false;
      if (f.account && String(s.studentNo || '').toLowerCase().indexOf(f.account.toLowerCase()) < 0) return false;
      if (f.name && String(s.name || '').toLowerCase().indexOf(f.name.toLowerCase()) < 0) return false;
      if (f.gender && String(s.gender || '') !== f.gender) return false;
      if (f.tag && !(Array.isArray(s.tags) && s.tags.indexOf(f.tag) >= 0)) return false;
      if (f.status && String(s.status || '') !== f.status) return false;
      if (f.committee && String(s.psychologicalCommittee || '') !== f.committee) return false;
      if (f.phone && String(s.phone || '').toLowerCase().indexOf(f.phone.toLowerCase()) < 0) return false;
      if (kw) {
        var blob = [s.studentNo, s.name, s.grade, s.cls, s.clsShort, s.gradeName, s.gender, s.health, (s.tags || []).join(' ')].join(' ').toLowerCase();
        if (blob.indexOf(kw) < 0) return false;
      }
      return true;
    });
  }
  function selectOpts(vals, cur, allLabel) {
    return '<option value="">' + esc(allLabel) + '</option>' + vals.map(function (v) {
      return '<option value="' + esc(v) + '"' + (String(cur || '') === String(v) ? ' selected' : '') + '>' + esc(v) + '</option>';
    }).join('');
  }
  function renderStudents() {
    var all = students(), list = filteredStudents(), f = UI.stu;
    var withRec = {}, nRec = 0, nWarn = 0;
    records().forEach(function (r) {
      if (!r) return;
      var k = String(r.studentNo || '') || (String(r.studentName || '') + '|' + String(r.cls || ''));
      withRec[k] = 1;
      if (r.level && r.level !== 'none') nWarn++;
    });
    Object.keys(withRec).forEach(function () { nRec++; });
    var h = headHtml(
      '<button class="btn gho" data-act="stu-tpl">导出空白模板</button>' +
      '<button class="btn gho" data-act="roster-tpl">班主任名单模板</button>' +
      '<button class="btn gho" data-act="roster-import">导入年级/班级/班主任名单</button>' +
      '<button class="btn pri" data-act="stu-import">' + ic('plus', 14) + ' 导入学生名单</button>'
    );
    h += '<div class="stats">' +
      '<div class="stat"><div class="sv">' + all.length + '</div><div class="sl">在册学生（按名单）</div></div>' +
      '<div class="stat"><div class="sv">' + nRec + '</div><div class="sl">有辅导记录的学生</div></div>' +
      '<div class="stat"><div class="sv">' + nWarn + '</div><div class="sl">预警级别记录</div></div>' +
      '<div class="stat"><div class="sv">' + roster().length + '</div><div class="sl">年级班级班主任对照</div></div></div>';
    /* 9 项筛选栏，布局与效果图一致；未提供字段保留位置但不编造选项 */
    var grades = [], classes = [], tags = [], statuses = [], committees = [];
    all.forEach(function (s) {
      if (s && s.grade && grades.indexOf(s.grade) < 0) grades.push(s.grade);
      if (s && (!f.grade || s.grade === f.grade) && s.clsShort && classes.indexOf(s.clsShort) < 0) classes.push(s.clsShort);
      if (s && Array.isArray(s.tags)) s.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); });
      if (s && s.status && statuses.indexOf(s.status) < 0) statuses.push(s.status);
      if (s && s.psychologicalCommittee && committees.indexOf(s.psychologicalCommittee) < 0) committees.push(s.psychologicalCommittee);
    });
    grades.sort(); classes.sort(function (a, b) { return (+String(a).replace(/\D/g, '') || 0) - (+String(b).replace(/\D/g, '') || 0); });
    h += '<div class="stu-filters">' +
      '<label>年级<select data-filter="stu-grade">' + selectOpts(grades, f.grade, '全部年级') + '</select></label>' +
      '<label>班级<select data-filter="stu-class">' + selectOpts(classes, f.cls, '选择班级') + '</select></label>' +
      '<label>账号<input data-filter="stu-account" placeholder="学号" value="' + esc(f.account) + '"></label>' +
      '<label>姓名<input data-filter="stu-name" placeholder="姓名" value="' + esc(f.name) + '"></label>' +
      '<label>性别<select data-filter="stu-gender">' + selectOpts(['男', '女'], f.gender, '全部') + '</select></label>' +
      '<label>标记<select data-filter="stu-tag"' + (tags.length ? '' : ' title="导入模板未提供标记字段"') + '>' + selectOpts(tags, f.tag, tags.length ? '全部' : '数据中未提供') + '</select></label>' +
      '<label>状态<select data-filter="stu-status"' + (statuses.length ? '' : ' title="导入模板未提供状态字段"') + '>' + selectOpts(statuses, f.status, statuses.length ? '全部' : '数据中未提供') + '</select></label>' +
      '<label>心理委员<select data-filter="stu-committee"' + (committees.length ? '' : ' title="导入模板未提供心理委员字段"') + '>' + selectOpts(committees, f.committee, committees.length ? '全部' : '数据中未提供') + '</select></label>' +
      '<label>手机号<input data-filter="stu-phone" placeholder="数据中未提供" value="' + esc(f.phone) + '"></label>' +
      '</div>';
    h += '<div class="toolbar"><div class="search">' + ic('search', 15) + '<input data-search="stu" placeholder="搜索学号、姓名、班级…" value="' + esc(f.search) + '"></div>' +
      '<div class="chips"><button class="chip' + (!f.account && !f.name && !f.grade && !f.cls && !f.gender && !f.tag && !f.status && !f.committee && !f.phone && !f.search ? ' on' : '') + '" data-act="stu-reset">清空筛选</button></div></div>';
    if (!list.length) {
      return h + '<div class="card"><div class="empty"><b>' + (all.length ? '没有符合条件的学生' : '还没有学生名单') + '</b><p>' +
        (all.length ? '换个筛选条件试试。' : '点右上角「导入学生名单」选择按模板填写的 Excel；也可先「导出空白模板」发给班主任填写。<br>账号即学号，点击学号即可查看该生完整档案。') + '</p>' +
        (all.length ? '' : '<button class="btn pri" data-act="stu-import">' + ic('plus', 14) + ' 导入学生名单</button>') + '</div></div>';
    }
    h += '<div class="card" style="padding:6px 10px"><div class="ledger-wrap"><table class="apt-table stu-table"><thead><tr>' +
      '<th style="width:110px">账号（学号）</th><th style="width:90px">姓名</th><th style="width:120px">年级班级</th><th style="width:60px">性别</th>' +
      '<th style="width:120px">标记</th><th style="width:110px">预警级别</th><th style="width:80px">辅导记录</th><th>健康状况</th></tr></thead><tbody>';
    list.slice(0, 300).forEach(function (s) {
      var recs = recsOfStudent(s.studentNo);
      var lv = highestLevelOf(recs);
      var tags = Array.isArray(s.tags) ? s.tags : [];
      h += '<tr><td class="nm nw"><button class="stu-no" data-act="stu-open" data-no="' + esc(s.studentNo) + '">' + esc(s.studentNo || '（无学号）') + '</button></td>' +
        '<td class="nm nw">' + esc(s.name || '') + '</td><td class="nw">' + esc(s.cls || [s.grade, s.clsShort].filter(Boolean).join('')) + '</td>' +
        '<td class="nw">' + esc(s.gender || '') + '</td><td>' + (tags.length ? tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') : '<span style="color:var(--ink3)">—</span>') + '</td>' +
        '<td class="nw">' + (lv ? '<span class="lv-it" style="padding:2px 9px;font-size:11.5px"><span class="lv-dot" style="background:' + esc(lv.color || '#999') + '"></span>' + esc(lv.name) + '</span>' : '<span style="color:var(--ink3)">—</span>') + '</td>' +
        '<td class="num">' + recs.length + '</td><td>' + esc(s.health || '') + '</td></tr>';
    });
    h += '</tbody></table></div>' + (list.length > 300 ? '<div class="wb-tip">仅显示前 300 名，请用筛选缩小范围。</div>' : '') + '</div>';
    h += '<div class="wb-tip">说明：账号即学号，软件内统一以学号关联辅导记录、危机干预记录、教师反馈、家校共育与普查信息。标记 / 状态 / 心理委员 / 手机号在提供的导入模板中未提供，如需使用可在学生档案的「综合信息」里补充。</div>';
    return h;
  }

  /* ---------------- 学生个人档案（顶部板块点击 + 滚动自动切换 + 本地AI简单分析） ---------------- */
  function profileSecBody(sec, no) {
    var stu = studentOf(no), recs = recsOfStudent(no), danger = recs.filter(function (r) { return r.situation === 'danger'; });
    var base = 'sec-' + sec.replace(/\s/g, '');
    if (sec === '个人信息') {
      var F = [
        ['姓名', stu && stu.name], ['账号（学号）', no], ['性别', stu && stu.gender], ['出生日期', stu && stu.birth],
        ['班级', (stu && stu.cls) || (recs[0] && recs[0].cls)], ['年级', stu && (stu.gradeName || stu.grade)],
        ['独生子女', stu && stu.onlyChild], ['单亲家庭', stu && stu.singleParent], ['健康状况', stu && stu.health],
        ['国籍', stu && stu.nationality], ['民族', stu && stu.ethnicity], ['籍贯', stu && stu.nativePlace],
        ['家庭地址', stu && stu.address], ['家庭联系人①', stu && stu.contact1], ['家庭联系人②', stu && stu.contact2],
        ['身份证号', stu && stu.idNo]
      ];
      return '<div class="prof-grid">' + F.map(function (x) {
        return '<div class="prof-it"><span>' + esc(x[0]) + '</span><b>' + esc(x[1] ? x[1] : '数据中未提供，无法确认') + '</b></div>';
      }).join('') + '</div>';
    }
    if (sec === '综合信息') {
      var tags = (stu && Array.isArray(stu.tags)) ? stu.tags.join('、') : '';
      return '<div class="prof-grid">' +
        '<div class="prof-it"><span>标记</span><b>' + esc(tags || '数据中未提供，无法确认') + '</b></div>' +
        '<div class="prof-it"><span>状态</span><b>' + esc((stu && stu.status) || '数据中未提供，无法确认') + '</b></div>' +
        '<div class="prof-it"><span>心理委员</span><b>' + esc((stu && stu.psychologicalCommittee) || '数据中未提供，无法确认') + '</b></div>' +
        '<div class="prof-it"><span>手机号</span><b>' + esc((stu && stu.phone) || '数据中未提供，无法确认') + '</b></div>' +
        '<div class="prof-it"><span>最高预警级别</span><b>' + esc((highestLevelOf(recs) || {}).name || '数据中未提供，无法确认') + '</b></div>' +
        '</div><div class="prof-inline"><input id="wbStuTagInput" placeholder="输入新标记后添加…" maxlength="20"><button class="btn pri sm" data-act="stu-add-tag" data-no="' + esc(no) + '">添加标记</button>' +
        (tags ? '<button class="btn gho sm" data-act="stu-clear-tags" data-no="' + esc(no) + '">清空标记</button>' : '') + '</div>';
    }
    if (sec === '辅导记录' || sec === '干预记录') {
      var rs = sec === '干预记录' ? danger : recs;
      if (!rs.length) return '<div class="prof-empty">数据中未提供，无法确认（该生暂无' + esc(sec) + '）</div>';
      return '<div class="rec-list">' + byDateDesc(rs).map(function (r) {
        return '<div class="rec' + (r.type === 'follow' ? ' follow' : '') + '"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top">' +
          '<span class="rec-name">' + esc(r.date || '') + '</span>' +
          '<span class="badge' + (r.situation === 'danger' ? ' r' : '') + '">' + esc(OPT.situation[r.situation] || (r.type === 'follow' ? '追踪跟进' : '首次')) + '</span>' +
          (r.level && levelOf(r.level) ? '<span class="lv-it" style="padding:2px 9px;font-size:11.5px"><span class="lv-dot" style="background:' + esc(levelOf(r.level).color || '#999') + '"></span>' + esc(levelOf(r.level).name) + '</span>' : '') +
          '</div><div class="rec-line">' + esc(summaryOf(r) || String(r.process || r.effect || '').slice(0, 100)) + '</div></div>' +
          '<div class="rec-acts"><button class="btn gho sm" data-act="rec-export" data-id="' + esc(r.id) + '">导出 Word</button></div></div>';
      }).join('') + '</div>';
    }
    if (sec === '跟进记录') {
      var tr = listOfStudent(follows(), no), cr = listOfStudent(followCards(), no);
      if (!tr.length && !cr.length) return '<div class="prof-empty">数据中未提供，无法确认（该生暂无危机学生跟进记录）</div>';
      return '<div class="rec-list">' + tr.map(function (r) {
        var sc = [];
        TRACK_DIMS.forEach(function (d) { var v = r.scores && r.scores[d.k]; if (v !== '' && v != null) sc.push(d.label + ' ' + v); });
        return '<div class="rec rec-track"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.date || '') + '</span><span class="badge g">预警学生心理健康跟踪表</span></div>' +
          '<div class="rec-line">' + esc(sc.join(' · ') || r.helpNeeded || '') + '</div></div><div class="rec-acts"><button class="btn gho sm" data-act="follow-export-track" data-id="' + esc(r.id) + '">导出 Word</button></div></div>';
      }).join('') + cr.map(function (r) {
        return '<div class="rec follow"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.date || '') + '</span><span class="badge g">心理辅导追踪记录卡（跟进）</span></div>' +
          '<div class="rec-line">' + esc(summaryOf(r) || '') + '</div></div><div class="rec-acts"><button class="btn gho sm" data-act="rec-export" data-id="' + esc(r.id) + '">导出 Word</button></div></div>';
      }).join('') + '</div>';
    }
    if (sec === '家校联动') {
      var hs = listOfStudent(homes(), no);
      if (!hs.length) return '<div class="prof-empty">数据中未提供，无法确认（该生暂无家校共育记录）</div>';
      return '<div class="rec-list">' + hs.map(function (r) {
        return '<div class="rec rec-home"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.date || '') + '</span><span class="badge' + (r.type === 'joint' ? ' b' : '') + '">' + (r.type === 'joint' ? '联席会议记录表' : '家校共育记录卡') + '</span></div>' +
          '<div class="rec-line">' + esc(String(r.content || r.narrative || r.process || '').slice(0, 160)) + '</div></div><div class="rec-acts"><button class="btn gho sm" data-act="home-export" data-id="' + esc(r.id) + '">导出 Word</button></div></div>';
      }).join('') + '</div>';
    }
    if (sec === '教师反馈') {
      var fs = listOfStudent(feedbacks(), no);
      if (!fs.length) return '<div class="prof-empty">数据中未提供，无法确认（该生暂无班主任/科任老师反馈）</div>';
      return '<div class="rec-list">' + fs.map(function (r) {
        return '<div class="rec rec-home"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.date || '') + '</span><span class="badge b">' + esc(r.teacher || '未填反馈老师') + '</span></div>' +
          '<div class="rec-line">' + esc(String(r.content || '').slice(0, 160)) + '</div></div><div class="rec-acts"><button class="btn gho sm" data-act="fb-export" data-id="' + esc(r.id) + '">导出 Word</button></div></div>';
      }).join('') + '</div>';
    }
    return '<div class="prof-empty">' + esc(sec) + '：数据中未提供，无法确认（该板块接口已预留）</div>';
  }
  function renderProfileAnalysis(no) {
    var a = UI.stuAnalysis;
    if (!a || UI.stuAnalysisNo !== no) {
      if (api.studentAnalysis) {
        api.studentAnalysis(no).then(function (r) { UI.stuAnalysis = r; UI.stuAnalysisNo = no; if (cur === 'students' && UI.stuProfile === no) renderMain(); }).catch(function () {});
      }
      return '<div class="card"><div class="empty"><b>正在整理该生的本机记录…</b><p>基于本地AI的简单分析，不联网、不上传学生数据。</p></div></div>';
    }
    if (!a.ok) return '<div class="card"><div class="empty"><b>暂时无法分析</b><p>' + esc(a.msg || '请稍后再试') + '</p></div></div>';
    var h = '<div class="card ai-card"><div class="ai-head"><span class="ai-tag">本地AI简单分析</span><b>' + esc(a.student ? a.student.name : a.studentNo) + '（' + esc(a.studentNo) + '）现状概览</b></div>' +
      '<div class="ai-disclaimer">' + esc(a.disclaimer) + '</div>';
    a.sections.forEach(function (s) {
      h += '<div class="ai-sec"><h4>' + esc(s.title) + '</h4>' + s.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>';
    });
    return h + '</div>';
  }
  function renderStudentProfile(no) {
    var stu = studentOf(no) || { studentNo: no, name: '', cls: '' };
    var recs = recsOfStudent(no);
    var h = '<div class="prof-top"><button class="btn gho sm" data-act="stu-back">' + ic('back', 14) + ' 返回学生信息</button>' +
      '<span>账号：<b>' + esc(no) + '</b></span><span>姓名：<b>' + esc(stu.name || (recs[0] && recs[0].studentName) || '数据中未提供，无法确认') + '</b></span>' +
      '<span>班级：<b>' + esc(stu.cls || (recs[0] && recs[0].cls) || '数据中未提供，无法确认') + '</b></span></div>';
    h += '<div class="prof-nav" id="wbProfNav">' + PROFILE_SECS.map(function (s, i) {
      return '<button class="prof-nav-it' + (i === 0 ? ' on' : '') + '" data-act="prof-jump" data-sec="' + esc(s.k) + '">' + ic(s.icon, 13) + '<span>' + esc(s.k) + '</span></button>';
    }).join('') + '</div>';
    /* 其它操作（按用户截图）：真实可用的绑定动作，其余提示接口预留 */
    var OPS = [
      ['修改个人信息 / 标记', 'stu-edit-tags'], ['分发个人测评量表', 'prof-soon'], ['添加访谈记录', 'prof-soon'],
      ['添加辅导记录', 'stu-add-rec'], ['添加干预记录', 'stu-add-danger'], ['添加跟进记录', 'stu-add-track'],
      ['添加家校联动信息', 'stu-add-home'], ['上传附件', 'prof-soon']
    ];
    h += '<div class="prof-ops"><div class="prof-ops-h">⚙ 其它操作</div><div class="prof-ops-btns">' +
      OPS.map(function (o) { return '<button class="btn pri sm" data-act="' + o[1] + '" data-no="' + esc(no) + '">' + esc(o[0]) + '</button>'; }).join('') + '</div></div>';
    /* 需求 5：其它操作下方第一块就是本地AI简单分析 */
    h += '<div class="prof-ai-wrap" id="sec-本地AI简单分析">' + renderProfileAnalysis(no) + '</div>';
    PROFILE_SECS.forEach(function (s) {
      h += '<div class="prof-sec" id="sec-' + s.k.replace(/\s/g, '') + '" data-sec="' + esc(s.k) + '"><h3 class="prof-sec-h">' + esc(s.k) + '</h3>' +
        '<div class="card prof-sec-body">' + profileSecBody(s.k, no) + '</div></div>';
    });
    h += '<div class="wb-tip">点顶部板块可直接定位；向下滚动页面，顶部板块会自动切换高亮。学生档案以「账号＝学号」关联本机全部记录。</div>';
    return h;
  }
  function bindProfileScroll() {
    var main = $('#wbMain'), nav = $('#wbProfNav');
    if (!main || !nav) return;
    var secs = Array.prototype.slice.call(document.querySelectorAll('#wbMain .prof-sec') || []);
    if (!secs.length) return;
    var navH = nav.offsetHeight || 44;
    var timer = null;
    function sync() {
      var top = main.scrollTop + navH + 24, active = secs[0].getAttribute('data-sec');
      secs.forEach(function (el) { if (el.offsetTop - 12 <= top) active = el.getAttribute('data-sec'); });
      Array.prototype.slice.call(nav.querySelectorAll('.prof-nav-it')).forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-sec') === active);
      });
    }
    main.addEventListener('scroll', function () {
      if (timer) return;
      timer = setTimeout(function () { timer = null; sync(); }, 60);
    });
  }

  /* ---------------- 班主任/科任老师反馈（按模板 7 项 + 年级班级带出班主任） ---------------- */
  function renderFbForm() {
    var d = UI.fbForm || { date: ymd(new Date()), time: '', gradeNo: '', grade: '', cls: '', clsFull: '', studentNo: '', studentName: '', teacher: '', content: '' };
    var gs = [], cs = [];
    roster().forEach(function (r) {
      if (r && r.gradeName && gs.indexOf(r.gradeName) < 0) gs.push(r.gradeName);
    });
    gs.sort();
    roster().forEach(function (r) {
      if (r && (!d.grade || r.gradeName === d.grade) && r.cls && cs.indexOf(r.cls) < 0) cs.push(r.cls);
    });
    cs.sort(function (a, b) { return (+String(a).replace(/\D/g, '') || 0) - (+String(b).replace(/\D/g, '') || 0); });
    var matchedStu = students().filter(function (s) { return s && (!d.clsFull || s.cls === d.clsFull); });
    var h = '<div class="card fb-form"><h3>' + (UI.fbForm && UI.fbForm.editId ? '编辑反馈记录' : '写班主任/科任老师反馈') + '</h3><div class="stu-filters">' +
      '<label>反馈日期<input type="date" data-fb="date" value="' + esc(d.date || '') + '"></label>' +
      '<label>反馈时间<input type="time" data-fb="time" value="' + esc(d.time || '') + '"></label>' +
      '<label>年级<select data-fb="grade">' + selectOpts(gs, d.grade, '选择年级') + '</select></label>' +
      '<label>班级<select data-fb="cls">' + selectOpts(cs, d.cls, '选择班级') + '</select></label>' +
      '<label>学生名字<input list="wbFbStuList" data-fb="studentName" placeholder="输入或从名单中选择" value="' + esc(d.studentName || '') + '">' +
      '<datalist id="wbFbStuList">' + matchedStu.map(function (s) { return '<option value="' + esc(s.name || '') + '">' + esc(s.studentNo || '') + '</option>'; }).join('') + '</datalist></label>' +
      '<label>班主任/科任老师<div style="display:flex;gap:6px"><input data-fb="teacher" placeholder="选年级班级后自动带出班主任，可删除改填" value="' + esc(d.teacher || '') + '"><button class="btn gho sm" data-act="fb-head-teacher">带出班主任</button></div></label>' +
      '</div><div class="fb-content"><label>反馈内容<textarea data-fb="content" placeholder="填写班主任/科任老师反馈的具体内容">' + esc(d.content || '') + '</textarea></label></div>' +
      '<div class="fb-acts"><button class="btn gho" data-act="fb-cancel">取消</button><button class="btn pri" data-act="fb-save">保存反馈</button></div>' +
      (roster().length ? '' : '<div class="wb-tip">尚未导入「年级+班级+班主任名单」，导入后选年级班级即可自动带出班主任姓名。</div>') + '</div>';
    return h;
  }
  function renderFeedback() {
    var all = feedbacks(), kw = (UI.fbSearch || '').trim().toLowerCase();
    var list = byDateDesc(all).filter(function (r) {
      if (!kw) return true;
      return [r.date, r.grade, r.cls, r.clsFull, r.studentName, r.teacher, r.content, r.studentNo].join(' ').toLowerCase().indexOf(kw) >= 0;
    });
    var h = headHtml('<button class="btn gho" data-act="roster-import">导入年级班级班主任名单</button><button class="btn pri" data-act="fb-new">' + ic('plus', 14) + ' 写反馈</button>');
    h += '<div class="stats">' +
      '<div class="stat"><div class="sv">' + all.length + '</div><div class="sl">反馈总数</div></div>' +
      '<div class="stat"><div class="sv">' + all.filter(function (r) { return r && String(r.date || '').slice(0, 7) === ymd(new Date()).slice(0, 7); }).length + '</div><div class="sl">本月反馈</div></div>' +
      '<div class="stat"><div class="sv">' + distinctStu(all) + '</div><div class="sl">涉及学生</div></div>' +
      '<div class="stat"><div class="sv">' + roster().length + '</div><div class="sl">在册年级班级班主任</div></div></div>';
    if (UI.fbForm) h += renderFbForm();
    h += '<div class="toolbar"><div class="search">' + ic('search', 15) + '<input data-search="fb" placeholder="搜索日期、年级、班级、学生、反馈老师、内容…" value="' + esc(UI.fbSearch) + '"></div></div>';
    if (!list.length) {
      return h + '<div class="card"><div class="empty"><b>' + (all.length ? '没有符合条件的反馈' : '还没有班主任/科任老师反馈') + '</b><p>' +
        (all.length ? '换个关键词试试。' : '按《班主任/科任老师反馈记录》7 项填写；先导入年级+班级+班主任名单，选择年级班级后会自动带出班主任姓名，可删除改填科任老师。') + '</p>' +
        (all.length ? '' : '<button class="btn pri" data-act="fb-new">' + ic('plus', 14) + ' 写第一条反馈</button>' + tplBtns(['teacher-feedback'])) + '</div></div>';
    }
    h += '<div class="rec-list">';
    list.forEach(function (r) {
      h += '<div class="rec rec-home"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.studentName || '（未填姓名）') + '</span>' +
        '<span class="badge b">' + esc([r.grade, r.cls].filter(Boolean).join(' ') || '未填班级') + '</span>' +
        '<span class="rec-meta">' + esc([r.date, r.time, r.teacher].filter(Boolean).join(' · ')) + '</span></div>' +
        (r.content ? '<div class="rec-line">' + esc(String(r.content).replace(/\s+/g, ' ')) + '</div>' : '') +
        '</div><div class="rec-acts"><button class="btn gho sm" data-act="fb-export" data-id="' + esc(r.id) + '">导出 Word</button><button class="btn gho sm" data-act="fb-edit" data-id="' + esc(r.id) + '">编辑</button><button class="btn gho sm" data-act="fb-del" data-id="' + esc(r.id) + '">删除</button></div></div>';
    });
    h += '</div>';
    return h;
  }

  /* ---------------- 其他入口（占位 + 空白模板导出） ---------------- */
  function tplBtns(ids) {
    var ts = templates().filter(function (t) { return ids.indexOf(t.id) >= 0; });
    if (!ts.length) return '';
    return '<div class="tpl-acts">' + ts.map(function (t) { return '<button class="btn gho sm" data-act="tpl-blank" data-id="' + esc(t.id) + '">导出空白 Word · ' + esc(t.name) + '</button>'; }).join('') + '</div>';
  }
  function phCard(icon, title, desc, extra) {
    return '<div class="ph-card"><div class="pi">' + ic(icon, 19) + '</div><h3>' + title + '</h3><p>' + desc + '</p>' + (extra || '') + '</div>';
  }
  /* ---------------- 家校共育记录（家校共育记录卡 / 联席会议记录表） ---------------- */
  function homeFiltered() {
    var kw = UI.homeSearch.trim().toLowerCase();
    return byDateDesc(homes()).filter(function (r) {
      if (!r) return false;
      if (UI.homeFilter !== 'all' && (r.type === 'joint' ? 'joint' : 'family') !== UI.homeFilter) return false;
      if (!kw) return true;
      var probs = (Array.isArray(r.problemTypes) ? r.problemTypes : []).map(function (p) { return OPT.problems[p] || p; }).join(' ');
      var blob = [r.studentName, r.cls, r.headTeacher, r.counselor, r.narrative, r.analysis, r.process, r.effect, r.content, r.location, r.recorder, probs].join(' ').toLowerCase();
      return blob.indexOf(kw) >= 0;
    });
  }
  function homeCard(r) {
    var joint = r.type === 'joint';
    var typeName = joint ? '联席会议记录表' : '家校共育记录卡';
    var meta = [r.cls, r.counselor, r.date || ''].filter(function (x) { return x; }).map(esc).join(' · ');
    var line = joint ? (r.content || '') : (r.narrative || r.process || r.effect || '');
    var tags = [];
    if (!joint) {
      (Array.isArray(r.problemTypes) ? r.problemTypes : []).forEach(function (p) { tags.push(OPT.problems[p] || p); });
      if (r.advice) tags.push(OPT.advice[r.advice] || r.advice);
      if (r.headPresent) tags.push('班主任' + (HOME_TXT.headPresent[r.headPresent] || ''));
    } else {
      var pa = (Array.isArray(r.parentAttend) ? r.parentAttend : []).map(function (x) { return HOME_TXT.parentAttend[x] || x; });
      if (pa.length) tags.push('家长出席：' + pa.join('、'));
      else tags.push('家长未出席');
      if (r.parentChild) tags.push(HOME_TXT.parentChild[r.parentChild] || r.parentChild);
      if (r.marriage) tags.push('父母婚姻：' + (HOME_TXT.marriage[r.marriage] || r.marriage));
      if (r.location) tags.push('地点：' + r.location);
    }
    return '<div class="rec ' + (joint ? 'rec-joint' : 'rec-home') + '"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top">' +
      '<span class="rec-name">' + esc(r.studentName || '（未填姓名）') + '</span>' +
      '<span class="badge' + (joint ? ' b' : '') + '">' + typeName + (joint ? '' : (r.sessionNo ? ' · 第 ' + esc(r.sessionNo) + ' 次' : '')) + '</span>' +
      '<span class="rec-meta">' + meta + '</span></div>' +
      (line ? '<div class="rec-line">' + esc(String(line).replace(/\s+/g, ' ')) + '</div>' : '') +
      (tags.length ? '<div class="rec-tags">' + tags.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
      '</div><div class="rec-acts"><button class="btn gho sm" data-act="home-export" data-id="' + esc(r.id) + '">导出 Word</button><button class="btn gho sm" data-act="home-edit" data-id="' + esc(r.id) + '">编辑</button><button class="btn gho sm" data-act="home-del" data-id="' + esc(r.id) + '">删除</button></div></div>';
  }
  function renderHome() {
    var all = homes(), list = homeFiltered();
    var nFam = all.filter(function (r) { return r && r.type !== 'joint'; }).length;
    var nJoint = all.filter(function (r) { return r && r.type === 'joint'; }).length;
    var h = headHtml(
      '<button class="btn gho" data-act="home-new" data-v="joint">写联席会议记录表</button>' +
      '<button class="btn pri" data-act="home-new" data-v="family">' + ic('plus', 14) + ' 写家校共育记录卡</button>'
    );
    h += '<div class="stats">' +
      '<div class="stat"><div class="sv">' + all.length + '</div><div class="sl">家校共育记录总数</div></div>' +
      '<div class="stat"><div class="sv">' + nFam + '</div><div class="sl">家校共育记录卡</div></div>' +
      '<div class="stat"><div class="sv">' + nJoint + '</div><div class="sl">联席会议记录表</div></div>' +
      '<div class="stat"><div class="sv">' + distinctStu(all) + '</div><div class="sl">涉及学生</div></div></div>';
    h += '<div class="toolbar"><div class="search">' + ic('search', 15) + '<input id="wbHomeSearch" data-search="home" placeholder="搜索姓名、班级、情况叙述、会议内容…" value="' + esc(UI.homeSearch) + '"></div><div class="chips">' +
      [['all', '全部'], ['family', '家校共育记录卡'], ['joint', '联席会议记录表']].map(function (x) { return '<button class="chip' + (UI.homeFilter === x[0] ? ' on' : '') + '" data-act="home-filter" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    if (!list.length) {
      if (all.length) {
        h += '<div class="card"><div class="empty"><b>没有符合条件的记录</b><p>换个关键词或筛选条件试试。</p></div></div>';
        return h;
      }
      h += '<div class="card"><div class="empty"><b>还没有家校共育记录</b><p>家校共育记录卡用于家长面谈、家访等；联席会议记录表用于学校、家长、班主任、心理老师等联合会议。<br>保存后可直接导出对应 Word，导出内容随所选类型变化。</p>' +
        '<div class="empty-btns"><button class="btn pri" data-act="home-new" data-v="family">' + ic('plus', 14) + ' 写家校共育记录卡</button><button class="btn gho" data-act="home-new" data-v="joint">' + ic('plus', 14) + ' 写联席会议记录表</button></div>' + tplBtns(['family-school', 'joint-meeting']) + '</div></div>';
      return h;
    }
    h += '<div class="rec-list">';
    list.forEach(function (r) { h += homeCard(r); });
    h += '</div>';
    return h;
  }
  function renderCrisis() {
    return headHtml() + '<div class="ph">' +
      phCard('shield', '危机干预记录', '心理老师与学生进行危机评估访谈时用《心理评估访谈记录表》；较完整的情况汇报用《学生心理危机预警登记表》（需结合家校共育情况）。录入界面将在后续阶段接入，本版先提供空白模板导出。' + tplBtns(['crisis-interview', 'crisis-register'])) +
      phCard('book', '相关模板', '危机评估访谈用《心理评估访谈记录表》；较完整的情况汇报用《学生心理危机预警登记表》，汇报时结合该生的家校共育与联席会议记录。导出文件名同样不带编号前缀。') + '</div>';
  }

  /* ---------------- 危机学生跟进（预警学生心理健康跟踪表 + 心理辅导追踪记录卡（跟进）） ---------------- */
  function followFiltered() {
    var kw = UI.followSearch.trim().toLowerCase();
    var list = [];
    follows().forEach(function (r) { if (r) list.push({ kind: 'track', rec: r }); });
    followCards().forEach(function (r) { if (r) list.push({ kind: 'card', rec: r }); });
    list = list.filter(function (it) {
      if (UI.followFilter !== 'all' && it.kind !== UI.followFilter) return false;
      if (!kw) return true;
      var r = it.rec, blob;
      if (it.kind === 'track') {
        var notes = [];
        TRACK_DIMS.forEach(function (d) { if (r.notes && r.notes[d.k]) notes.push(r.notes[d.k]); });
        var sh = r.selfHarm || {}, su = r.suicide || {};
        blob = [r.studentName, r.cls, r.helpNeeded, r.medical, sh.reason, sh.wound, sh.nssiNote, su.trigger, su.planWay, notes.join(' ')].join(' ');
      } else {
        blob = [r.studentName, r.cls, r.chiefComplaint, r.assessment, r.selfNarrative, r.process, r.effect, r.homework, r.nextPlan, r.counselor].join(' ');
      }
      return blob.toLowerCase().indexOf(kw) >= 0;
    });
    list.sort(function (a, b) {
      var ka = String(a.rec.date || '') + '|' + String(a.rec.updatedAt || a.rec.createdAt || '');
      var kb = String(b.rec.date || '') + '|' + String(b.rec.updatedAt || b.rec.createdAt || '');
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
    return list;
  }
  function trackCard(r) {
    var sc = [];
    TRACK_DIMS.forEach(function (d) { var v = r.scores && r.scores[d.k]; if (v !== '' && v != null) sc.push(d.label + ' ' + v); });
    var sh = r.selfHarm || {}, su = r.suicide || {};
    var meta = [r.cls, r.date || ''].filter(function (x) { return x; }).map(esc).join(' · ');
    var line = sc.length ? ('7 维度评分：' + sc.join(' · ')) : (r.helpNeeded || '');
    var tags = '';
    if (sh.status === 'yes') tags += '<span class="badge r">有自伤行为</span>';
    else if (sh.status === 'none') tags += '<span class="tag">无自伤行为</span>';
    if (su.status === 'yes') tags += '<span class="badge r">有轻生念头' + ((su.score !== '' && su.score != null) ? ' · 强度 ' + esc(su.score) : '') + '</span>';
    else if (su.status === 'none') tags += '<span class="tag">无轻生念头</span>';
    if (su.risk && su.status === 'yes') tags += '<span class="tag">风险：' + esc(TRACK_TXT.suiRisk[su.risk] || su.risk) + '</span>';
    return '<div class="rec rec-track"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top">' +
      '<span class="rec-name">' + esc(r.studentName || '（未填姓名）') + '</span>' +
      '<span class="badge g">预警学生心理健康跟踪表</span>' +
      '<span class="rec-meta">' + meta + '</span></div>' +
      (line ? '<div class="rec-line">' + esc(String(line).replace(/\s+/g, ' ')) + '</div>' : '') +
      (tags ? '<div class="rec-tags">' + tags + '</div>' : '') +
      '</div><div class="rec-acts"><button class="btn gho sm" data-act="follow-export-track" data-id="' + esc(r.id) + '">导出 Word</button><button class="btn gho sm" data-act="follow-edit-track" data-id="' + esc(r.id) + '">编辑</button><button class="btn gho sm" data-act="follow-del-track" data-id="' + esc(r.id) + '">删除</button></div></div>';
  }
  function renderFollow() {
    var trks = follows(), cards = followCards();
    var total = trks.length + cards.length;
    var h = headHtml(
      '<button class="btn gho" data-act="follow-new-card">用追踪记录卡跟进</button>' +
      '<button class="btn pri" data-act="follow-new-track">' + ic('plus', 14) + ' 写心理健康跟踪表</button>'
    );
    h += '<div class="stats">' +
      '<div class="stat"><div class="sv">' + total + '</div><div class="sl">危机学生跟进总数</div></div>' +
      '<div class="stat"><div class="sv">' + trks.length + '</div><div class="sl">预警学生心理健康跟踪表</div></div>' +
      '<div class="stat"><div class="sv">' + cards.length + '</div><div class="sl">心理辅导追踪记录卡（跟进）</div></div>' +
      '<div class="stat"><div class="sv">' + distinctStu(trks.concat(cards)) + '</div><div class="sl">涉及学生</div></div></div>';
    h += '<div class="toolbar"><div class="search">' + ic('search', 15) + '<input id="wbFollowSearch" data-search="follow" placeholder="搜索姓名、班级、自述、评估…" value="' + esc(UI.followSearch) + '"></div><div class="chips">' +
      [['all', '全部'], ['track', '心理健康跟踪表'], ['card', '追踪记录卡（跟进）']].map(function (x) { return '<button class="chip' + (UI.followFilter === x[0] ? ' on' : '') + '" data-act="follow-filter" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    var list = followFiltered();
    if (!list.length) {
      if (total) {
        h += '<div class="card"><div class="empty"><b>没有符合条件的记录</b><p>换个关键词或筛选条件试试。</p></div></div>';
        return h;
      }
      h += '<div class="card"><div class="empty"><b>还没有危机学生跟进记录</b><p>确认学生存在危机后的定期跟进：默认用《预警学生心理健康跟踪表》（睡眠、饮食、情绪、学习、运动、人际、家庭 7 个维度评分 + 自伤行为与轻生念头评估）；<br>也可以改用《心理辅导追踪记录卡（跟进）》来跟进。</p>' +
        '<div class="empty-btns"><button class="btn pri" data-act="follow-new-track">' + ic('plus', 14) + ' 写心理健康跟踪表</button><button class="btn gho" data-act="follow-new-card">' + ic('plus', 14) + ' 用追踪记录卡跟进</button></div>' + tplBtns(['crisis-follow']) + '</div></div>';
      return h;
    }
    h += '<div class="rec-list">';
    list.forEach(function (it) {
      if (it.kind === 'track') { h += trackCard(it.rec); return; }
      /* 追踪记录卡（跟进）：沿用辅导记录的卡片样式与操作 */
      var r = it.rec, follow = r.type === 'follow';
      var probs = (Array.isArray(r.problemTypes) ? r.problemTypes : []).map(function (p) { return OPT.problems[p] || p; });
      var meta = [r.cls, r.counselor, (r.date || '')].filter(function (x) { return x; }).map(esc).join(' · ');
      var line = follow ? (r.effect || r.process || r.selfNarrative || '') : (r.chiefComplaint || r.assessment || r.effect || '');
      h += '<div class="rec follow"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.studentName || '（未填姓名）') + '</span>' +
        '<span class="badge g">' + (follow ? '追踪跟进' : '首次') + (r.sessionNo ? ' · 第 ' + esc(r.sessionNo) + ' 次' : '') + '</span>' +
        '<span class="badge r">危机跟进</span>' +
        (r.severity ? '<span class="badge b">' + esc(OPT.severity[r.severity] || r.severity) + '</span>' : '') +
        '<span class="rec-meta">' + meta + '</span></div>' +
        (line ? '<div class="rec-line">' + esc(String(line).replace(/\s+/g, ' ')) + '</div>' : '') +
        (probs.length ? '<div class="rec-tags">' + probs.map(function (p) { return '<span class="tag">' + esc(p) + '</span>'; }).join('') + (r.advice ? '<span class="tag">' + esc(OPT.advice[r.advice] || r.advice) + '</span>' : '') + '</div>' : '') +
        '</div><div class="rec-acts"><button class="btn gho sm" data-act="rec-export" data-id="' + esc(r.id) + '">导出 Word</button><button class="btn gho sm" data-act="rec-edit" data-id="' + esc(r.id) + '">编辑</button><button class="btn gho sm" data-act="rec-del" data-id="' + esc(r.id) + '">删除</button></div></div>';
    });
    h += '</div>';
    h += '<div class="wb-tip" style="margin:14px 0 0">跟进表说明：《预警学生心理健康跟踪表》用于确认危机后的定期跟进（7 个维度评分 + 自伤行为 / 轻生念头评估，细项摘要会写进表格对应格）；也可点「用追踪记录卡跟进」改用《心理辅导追踪记录卡（跟进）》，它同时会计入辅导记录与自动台账。</div>';
    return h;
  }
  function renderWarn() {
    var lv = levels();
    var legend = '<div class="lv-legend">' + lv.map(function (l) { return '<span class="lv-it"><span class="lv-dot" style="background:' + esc(l.color || '#999') + '"></span>' + esc(l.name) + '</span>'; }).join('') + '</div>';
    return headHtml() + '<div class="ph">' +
      phCard('list', '预警学生名单', '按预警级别汇总在册学生：一般预警、重点预警、特别预警（最高级）。名单将由危机评估、危机学生跟进记录自动汇总，并可在学生档案里手动调整预警级别；该页面将在后续阶段接入。', legend) + '</div>';
  }
  function renderSurvey() {
    return headHtml() + '<div class="ph">' +
      phCard('chart', '心理普查数据', '此处为心理普查数据预留接口：后续将支持导入普查结果（Excel / CSV）、字段映射与按年级/班级/性别统计，并与预警名单联动；模板和格式确定后再接入。') + '</div>';
  }
  function renderTT() {
    return headHtml() + '<div class="ph">' +
      phCard('grid', '心育课课程表', '用于编排每周心育课（周一至周五、上午/下午/晚修节次，与预约共用作息节次），按年级给班级配色，并可导出课表。该板块将在后续阶段接入。') + '</div>';
  }
  function renderCustom() {
    return headHtml() + '<div class="ph">' +
      phCard('more', '自定义模块', '该模块由老师自行添加（可复制已有模块的字段后改名、增删字段），字段、模板和数据文件夹接口已预留，编辑界面将在后续阶段开放。') + '</div>';
  }

  function renderMain() {
    var mods = allModules(), m = null;
    mods.forEach(function (x) { if (x.id === cur) m = x; });
    var h;
    if (m && m.custom) h = renderCustom();
    else if (cur === 'apt') h = renderApt();
    else if (cur === 'rec') h = renderRec();
    else if (cur === 'students') h = UI.stuProfile ? renderStudentProfile(UI.stuProfile) : renderStudents();
    else if (cur === 'feedback') h = renderFeedback();
    else if (cur === 'home') h = renderHome();
    else if (cur === 'crisis') h = renderCrisis();
    else if (cur === 'follow') h = renderFollow();
    else if (cur === 'warn') h = renderWarn();
    else if (cur === 'survey') h = renderSurvey();
    else if (cur === 'tt') h = renderTT();
    else h = renderApt();
    $('#wbMain').innerHTML = h;
    /* 搜索框在重绘后会重建：按记录的位置把焦点和光标放回去，避免输入时失焦 */
    if (focusSearch) {
      var el = $('#wbMain [data-search="' + focusSearch.key + '"]');
      if (el) { try { el.focus(); el.setSelectionRange(focusSearch.pos, focusSearch.pos); } catch (err) {} }
      focusSearch = null;
    }
    if (cur === 'students' && UI.stuProfile) bindProfileScroll();
  }
  function renderAll() {
    renderNav();
    renderMain();
  }

  /* ---------------- 事件 ---------------- */
  /* 搜索框：输入时更新对应状态并重绘（重绘后恢复焦点，见 renderMain 末尾） */
  document.addEventListener('input', function (e) {
    var el = e.target;
    var key = el && el.getAttribute ? el.getAttribute('data-search') : null;
    if (!key) return;
    if (key === 'rec') recSearch = el.value;
    else if (key === 'home') UI.homeSearch = el.value;
    else if (key === 'follow') UI.followSearch = el.value;
    else if (key === 'stu') UI.stu.search = el.value;
    else if (key === 'fb') UI.fbSearch = el.value;
    focusSearch = { key: key, pos: el.selectionStart == null ? el.value.length : el.selectionStart };
    renderMain();
  });
  /* 学生筛选栏 / 月报月份选择 / 反馈表单字段 */
  document.addEventListener('change', function (e) {
    var el = e.target, f = el && el.getAttribute ? el.getAttribute('data-filter') : null;
    if (f) {
      if (f === 'report-month') { UI.reportMonth = el.value; UI.report = null; UI.reportS = null; renderMain(); return; }
      var map = { 'stu-grade': 'grade', 'stu-class': 'cls', 'stu-account': 'account', 'stu-name': 'name', 'stu-gender': 'gender', 'stu-tag': 'tag', 'stu-status': 'status', 'stu-committee': 'committee', 'stu-phone': 'phone' };
      if (map[f]) { UI.stu[map[f]] = el.value; if (f === 'stu-grade') UI.stu.cls = ''; renderMain(); }
      return;
    }
    var fb = el && el.getAttribute ? el.getAttribute('data-fb') : null;
    if (fb && UI.fbForm) {
      UI.fbForm[fb] = el.value;
      if (fb === 'grade') { UI.fbForm.cls = ''; UI.fbForm.clsFull = ''; UI.fbForm.studentName = ''; UI.fbForm.studentNo = ''; UI.fbForm.teacher = ''; renderMain(); }
      else if (fb === 'cls') {
        var hit = null;
        roster().forEach(function (r) { if (r && r.gradeName === UI.fbForm.grade && r.cls === el.value) hit = r; });
        UI.fbForm.clsFull = hit ? hit.clsFull : '';
        UI.fbForm.teacher = hit ? (hit.headTeacher || '') : '';
        UI.fbForm.studentName = ''; UI.fbForm.studentNo = '';
        renderMain();
      }
      return;
    }
  });
  document.addEventListener('input', function (e) {
    var el = e.target, fb = el && el.getAttribute ? el.getAttribute('data-fb') : null;
    if (fb && UI.fbForm) {
      UI.fbForm[fb] = el.value;
      if (fb === 'studentName') {
        var nm = el.value.trim(), hit = null;
        students().forEach(function (s) { if (s && s.name === nm && (!UI.fbForm.clsFull || s.cls === UI.fbForm.clsFull)) hit = s; });
        UI.fbForm.studentNo = hit ? hit.studentNo : '';
      }
    }
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-nav],[data-act]') : null;
    if (!t) return;
    var nav = t.getAttribute('data-nav');
    if (nav) {
      cur = nav; recSearch = ''; recFilter = 'all';
      UI.homeSearch = ''; UI.homeFilter = 'all'; UI.followSearch = ''; UI.followFilter = 'all';
      UI.stuProfile = ''; UI.fbForm = null;
      try { location.hash = cur; } catch (err) {}
      renderAll();
      $('#wbMain').scrollTop = 0;
      return;
    }
    var act = t.getAttribute('data-act'), id = t.getAttribute('data-id'), v = t.getAttribute('data-v'), no = t.getAttribute('data-no') || id;
    if (act === 'to-note') { api.showMain(); return; }

    /* ---- 辅导记录 ---- */
    if (act === 'rec-filter') { recFilter = v || 'all'; renderMain(); return; }
    if (act === 'rec-view') {
      UI.recView = v === 'ledger' ? 'ledger' : (v === 'report' ? 'report' : 'list');
      renderMain();
      $('#wbMain').scrollTop = 0;
      return;
    }
    if (act === 'report-export') {
      toast('正在生成 Word 月报…');
      api.monthlyExportDocx(UI.reportMonth).then(function (r) {
        if (r && r.ok) toast('已导出：' + r.fileName); else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'rec-new') { openEditor({ kind: 'record', mode: 'new' }); return; }
    if (act === 'rec-edit') { openEditor({ kind: 'record', mode: 'edit', id: id }); return; }
    if (act === 'rec-export') {
      toast('正在生成 Word 记录卡…');
      api.exportRecordDocx(id).then(function (r) {
        if (r && r.ok) toast('已导出：' + r.fileName); else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'rec-del') {
      var rec = null;
      records().forEach(function (r) { if (r && r.id === id) rec = r; });
      if (!rec) { toast('这条记录不存在'); return; }
      if (!window.confirm('删除「' + (rec.studentName || '未填姓名') + '」' + (rec.date || '') + ' 这条' + (rec.type === 'follow' ? '追踪跟进' : '首次') + '记录？\n删除后无法恢复。')) return;
      var next = records().filter(function (r) { return r && r.id !== id; });
      api.save({ records: next }).then(function (r) {
        if (r && r.ok) { toast('已删除'); S.records = next; renderMain(); } else toast('删除失败');
      });
      return;
    }
    if (act === 'ledger-export') {
      toast('正在生成 Excel 台账…');
      api.exportLedger().then(function (r) {
        if (r && r.ok) toast('已导出：' + r.fileName + '（' + (r.count || 0) + ' 条记录）');
        else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'ledger-retry') { UI.ledger = null; UI.ledgerS = null; renderMain(); return; }

    /* ---- 家校共育记录 ---- */
    if (act === 'home-filter') { UI.homeFilter = v || 'all'; renderMain(); return; }
    if (act === 'home-new') { openEditor({ kind: 'home', mode: 'new', data: { type: v === 'joint' ? 'joint' : 'family' } }); return; }
    if (act === 'home-edit') { openEditor({ kind: 'home', mode: 'edit', id: id }); return; }
    if (act === 'home-export') {
      toast('正在生成 Word…');
      api.exportHomeDocx(id).then(function (r) {
        if (r && r.ok) toast('已导出：' + r.fileName); else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'home-del') {
      var hrec = null;
      homes().forEach(function (r) { if (r && r.id === id) hrec = r; });
      if (!hrec) { toast('这条记录不存在'); return; }
      if (!window.confirm('删除「' + (hrec.studentName || '未填姓名') + '」' + (hrec.date || '') + ' 的' + (hrec.type === 'joint' ? '联席会议记录表' : '家校共育记录卡') + '？\n删除后无法恢复。')) return;
      var nextHome = homes().filter(function (r) { return r && r.id !== id; });
      api.save({ homeRecords: nextHome }).then(function (r) {
        if (r && r.ok) { toast('已删除'); S.homeRecords = nextHome; renderMain(); } else toast('删除失败');
      });
      return;
    }

    /* ---- 危机学生跟进 ---- */
    if (act === 'follow-filter') { UI.followFilter = v || 'all'; renderMain(); return; }
    if (act === 'follow-new-track') { openEditor({ kind: 'track', mode: 'new' }); return; }
    if (act === 'follow-new-card') { openEditor({ kind: 'record', mode: 'new', data: { type: 'follow', crisisFollow: true } }); return; }
    if (act === 'follow-edit-track') { openEditor({ kind: 'track', mode: 'edit', id: id }); return; }
    if (act === 'follow-export-track') {
      toast('正在生成 Word…');
      api.exportTrackDocx(id).then(function (r) {
        if (r && r.ok) toast('已导出：' + r.fileName); else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'follow-del-track') {
      var trec = null;
      follows().forEach(function (r) { if (r && r.id === id) trec = r; });
      if (!trec) { toast('这条跟进记录不存在'); return; }
      if (!window.confirm('删除「' + (trec.studentName || '未填姓名') + '」' + (trec.date || '') + ' 的预警学生心理健康跟踪表？\n删除后无法恢复。')) return;
      var nextFollow = follows().filter(function (r) { return r && r.id !== id; });
      api.save({ followRecords: nextFollow }).then(function (r) {
        if (r && r.ok) { toast('已删除'); S.followRecords = nextFollow; renderMain(); } else toast('删除失败');
      });
      return;
    }

    /* ---- 学生名单 / 班主任名单 / 学生档案 ---- */
    function refreshState() {
      return api.getState().then(function (s) { if (s && s.data) { S = s.data; META = s.meta || META; renderAll(); } });
    }
    if (act === 'stu-tpl') {
      api.studentTplExport().then(function (r) {
        if (r && r.ok) toast('已导出学生信息空白模板：' + r.fileName);
        else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'roster-tpl') {
      api.rosterTplExport().then(function (r) {
        if (r && r.ok) toast('已导出班主任名单空白模板：' + r.fileName);
        else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }
    if (act === 'stu-import') {
      toast('正在读取学生名单…');
      api.studentImportPick().then(function (r) {
        if (!r || !r.ok) { if (r && !r.canceled) toast(r.msg || '导入失败'); return; }
        var msg = '从「' + r.fileName + '」读到 ' + r.count + ' 名学生';
        if (r.skipped) msg += '（跳过 ' + r.skipped + ' 行空学号或重复学号）';
        msg += '\n第一栏填写说明：' + (r.noteFound ? ('「' + r.note + '」') : '数据中未提供，无法确认');
        msg += '\n导入后按学号合并同名学生，确定继续吗？';
        if (!window.confirm(msg)) { api.studentImportCancel(); return; }
        return api.studentImportApply().then(function (a) {
          if (a && a.ok) { toast('已导入 ' + a.count + ' 名学生，当前在册 ' + a.total + ' 名'); return refreshState(); }
          toast((a && a.msg) || '导入失败');
        });
      }).catch(function () { toast('读取学生名单失败'); });
      return;
    }
    if (act === 'roster-import') {
      toast('正在读取年级班级班主任名单…');
      api.rosterImportPick().then(function (r) {
        if (!r || !r.ok) { if (r && !r.canceled) toast(r.msg || '导入失败'); return; }
        var msg = '从「' + r.fileName + '」读到 ' + r.count + ' 条年级+班级+班主任对照';
        if (r.skipped) msg += '（跳过 ' + r.skipped + ' 行）';
        msg += '，确定导入吗？';
        if (!window.confirm(msg)) { api.rosterImportCancel(); return; }
        return api.rosterImportApply().then(function (a) {
          if (a && a.ok) { toast('已导入 ' + a.count + ' 条班主任对照'); return refreshState(); }
          toast((a && a.msg) || '导入失败');
        });
      }).catch(function () { toast('读取名单失败'); });
      return;
    }
    if (act === 'stu-reset') {
      UI.stu = { search: '', grade: '', cls: '', account: '', name: '', gender: '', tag: '', status: '', committee: '', phone: '' };
      renderMain(); return;
    }
    if (act === 'stu-open') { UI.stuProfile = no; UI.stuAnalysis = null; UI.stuAnalysisNo = ''; renderMain(); $('#wbMain').scrollTop = 0; return; }
    if (act === 'stu-back') { UI.stuProfile = ''; UI.stuAnalysis = null; renderMain(); $('#wbMain').scrollTop = 0; return; }
    if (act === 'prof-jump') {
      var el = $('#sec-' + String(v || '').replace(/\s/g, ''));
      if (el) { $('#wbMain').scrollTop = Math.max(0, el.offsetTop - ($('#wbProfNav') ? $('#wbProfNav').offsetHeight : 44) - 8); }
      return;
    }
    if (act === 'prof-soon') { toast('该操作接口已预留，将在后续阶段接入'); return; }
    if (act === 'stu-add-tag') {
      var inp = $('#wbStuTagInput'), tag = inp ? inp.value.trim() : '';
      if (!tag) { toast('请先输入标记'); return; }
      var stu = studentOf(no);
      if (!stu) { toast('该学生不在名单中'); return; }
      var tags = Array.isArray(stu.tags) ? stu.tags.slice() : [];
      if (tags.indexOf(tag) < 0) tags.push(tag);
      api.studentTags({ studentNo: no, tags: tags }).then(function (r) {
        if (r && r.ok) { toast('已添加标记'); refreshState(); } else toast((r && r.msg) || '保存失败');
      });
      return;
    }
    if (act === 'stu-clear-tags') {
      api.studentTags({ studentNo: no, tags: [] }).then(function (r) { if (r && r.ok) { toast('已清空标记'); refreshState(); } });
      return;
    }
    if (act === 'stu-edit-tags') {
      var el0 = $('#sec-综合信息');
      if (el0) { $('#wbMain').scrollTop = Math.max(0, el0.offsetTop - ($('#wbProfNav') ? $('#wbProfNav').offsetHeight : 44) - 8); var ix = $('#wbStuTagInput'); if (ix) ix.focus(); }
      return;
    }
    if (act === 'stu-add-rec' || act === 'stu-add-danger' || act === 'stu-add-track' || act === 'stu-add-home') {
      var stu0 = studentOf(no) || {}, payload = { kind: 'record', mode: 'new', data: { studentNo: no, studentName: stu0.name || '', cls: stu0.cls || '', gender: stu0.gender || '', health: stu0.health || '' } };
      if (act === 'stu-add-home') payload = { kind: 'home', mode: 'new', data: { type: 'family', studentNo: id, studentName: stu0.name || '', cls: stu0.cls || '', gender: stu0.gender || '' } };
      else if (act === 'stu-add-track') payload = { kind: 'track', mode: 'new', data: { studentNo: no, studentName: stu0.name || '', cls: stu0.cls || '' } };
      else if (act === 'stu-add-danger') payload.data.situation = 'danger';
      openEditor(payload);
      return;
    }

    /* ---- 班主任/科任老师反馈 ---- */
    if (act === 'fb-new') { UI.fbForm = { editId: '', date: ymd(new Date()), time: '', gradeNo: '', grade: '', cls: '', clsFull: '', studentNo: '', studentName: '', teacher: '', content: '' }; renderMain(); return; }
    if (act === 'fb-cancel') { UI.fbForm = null; renderMain(); return; }
    if (act === 'fb-head-teacher') {
      if (!UI.fbForm) return;
      var hitH = null;
      roster().forEach(function (r) { if (r && r.gradeName === UI.fbForm.grade && r.cls === UI.fbForm.cls) hitH = r; });
      if (hitH && hitH.headTeacher) { UI.fbForm.teacher = hitH.headTeacher; renderMain(); toast('已带出班主任：' + hitH.headTeacher); }
      else toast('该年级班级在名单中未提供班主任，数据中未提供，无法确认');
      return;
    }
    if (act === 'fb-save') {
      var d = UI.fbForm;
      if (!d) return;
      if (!d.date) { toast('请选择反馈日期'); return; }
      var hitR = null;
      roster().forEach(function (r) { if (r && r.gradeName === d.grade && r.cls === d.cls) hitR = r; });
      var hitS = null;
      students().forEach(function (s) { if (s && s.name === String(d.studentName || '').trim() && (!d.clsFull || s.cls === d.clsFull)) hitS = s; });
      var savePayload = {
        editId: d.editId || '', date: d.date, time: d.time || '',
        gradeNo: hitR ? hitR.gradeNo : '', grade: d.grade || '', cls: d.cls || '', clsFull: d.clsFull || (hitR ? hitR.clsFull : ''),
        studentNo: hitS ? hitS.studentNo : (d.studentNo || ''), studentName: d.studentName || '',
        teacher: d.teacher || '', content: d.content || ''
      };
      api.feedbackSave(savePayload).then(function (r) {
        if (r && r.ok) { UI.fbForm = null; toast('已保存反馈'); refreshState(); } else toast((r && r.msg) || '保存失败');
      }).catch(function () { toast('保存失败'); });
      return;
    }
    if (act === 'fb-edit') {
      var frec = null;
      feedbacks().forEach(function (r) { if (r && r.id === id) frec = r; });
      if (!frec) { toast('这条反馈不存在'); return; }
      UI.fbForm = Object.assign({ editId: frec.id }, frec);
      renderMain(); $('#wbMain').scrollTop = 0; return;
    }
    if (act === 'fb-del') {
      var fd = null;
      feedbacks().forEach(function (r) { if (r && r.id === id) fd = r; });
      if (!fd) { toast('这条反馈不存在'); return; }
      if (!window.confirm('删除「' + (fd.studentName || '未填姓名') + '」' + (fd.date || '') + ' 的反馈记录？\n删除后无法恢复。')) return;
      api.feedbackDelete(id).then(function (r) { if (r && r.ok) { toast('已删除'); refreshState(); } else toast((r && r.msg) || '删除失败'); });
      return;
    }
    if (act === 'fb-export') {
      toast('正在生成 Word…');
      api.feedbackExportDocx(id).then(function (r) {
        if (r && r.ok) toast('已导出：' + r.fileName); else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
      return;
    }

    if (act === 'tpl-blank') {
      api.exportBlankTemplate(id).then(function (r) {
        if (r && r.ok) toast('已导出空白模板：' + r.fileName); else if (r && !r.canceled) toast(r.msg || '导出失败');
      }).catch(function () { toast('导出失败'); });
    }
  });
  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (h && h !== cur) { cur = h; renderAll(); }
  });

  /* ---------------- 启动 ---------------- */
  function start() {
    var h = (location.hash || '').replace('#', '');
    if (h) cur = h;
    api.getState().then(function (s) {
      if (!s || !s.data) return;
      S = s.data; META = s.meta || {};
      renderAll();
    });
  }
  if (window.api) {
    api.onState(function (s) {
      if (!s || !s.data) return;
      S = s.data; META = s.meta || META;
      renderAll();
    });
    api.onRecordSaved(function (p) {
      if (p) {
        var nm = p.kind === 'home' ? '家校共育记录' : p.kind === 'track' ? '跟进记录' : '辅导记录';
        if (p.action === 'delete') toast('已删除' + nm);
        else toast(p.mode === 'edit' ? '已保存修改' : '已保存' + nm);
      }
      api.getState().then(function (s) { if (s && s.data) { S = s.data; META = s.meta || META; renderAll(); } });
    });
  }
  start();
})();
