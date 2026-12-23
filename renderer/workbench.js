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
    plus: '<path d="M12 5v14M5 12h14"/>'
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
  /* 界面状态：搜索/筛选、辅导记录页的「记录列表 / 自动台账」视图，以及台账缓存 */
  var UI = { homeSearch: '', homeFilter: 'all', followSearch: '', followFilter: 'all', recView: 'list', ledger: null, ledgerS: null, ledgerBusy: false };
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
      var blob = [r.studentName, r.cls, r.chiefComplaint, r.assessment, r.selfNarrative, r.process, r.effect, r.homework, r.nextPlan, r.counselor].join(' ').toLowerCase();
      return blob.indexOf(kw) >= 0;
    }).sort(function (a, b) {
      var ka = String(a.date || '') + '|' + String(a.updatedAt || a.createdAt || '');
      var kb = String(b.date || '') + '|' + String(b.updatedAt || b.createdAt || '');
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
  }
  function renderRec() {
    var ledgerOn = UI.recView === 'ledger';
    var h = headHtml(
      '<div class="seg">' +
        '<button class="seg-btn' + (ledgerOn ? '' : ' on') + '" data-act="rec-view" data-v="list">记录列表</button>' +
        '<button class="seg-btn' + (ledgerOn ? ' on' : '') + '" data-act="rec-view" data-v="ledger">自动台账</button>' +
      '</div>' +
      (ledgerOn
        ? '<button class="btn pri" data-act="ledger-export">导出 Excel 台账</button>'
        : '<button class="btn pri" data-act="rec-new">' + ic('plus', 14) + ' 写记录</button>')
    );
    if (ledgerOn) return h + renderLedger();
    var list = recFiltered();
    h += '<div class="toolbar"><div class="search">' + ic('search', 15) + '<input id="wbSearch" data-search="rec" placeholder="搜索姓名、班级、主诉、过程、作业…" value="' + esc(recSearch) + '"></div><div class="chips">' +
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
      var line = follow ? (r.effect || r.process || r.selfNarrative || '') : (r.chiefComplaint || r.assessment || r.effect || '');
      h += '<div class="rec' + (follow ? ' follow' : '') + '"><div class="rec-dot"></div><div class="rec-body"><div class="rec-top"><span class="rec-name">' + esc(r.studentName || '（未填姓名）') + '</span>' +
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
    focusSearch = { key: key, pos: el.selectionStart == null ? el.value.length : el.selectionStart };
    renderMain();
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-nav],[data-act]') : null;
    if (!t) return;
    var nav = t.getAttribute('data-nav');
    if (nav) {
      cur = nav; recSearch = ''; recFilter = 'all';
      UI.homeSearch = ''; UI.homeFilter = 'all'; UI.followSearch = ''; UI.followFilter = 'all';
      try { location.hash = cur; } catch (err) {}
      renderAll();
      $('#wbMain').scrollTop = 0;
      return;
    }
    var act = t.getAttribute('data-act'), id = t.getAttribute('data-id'), v = t.getAttribute('data-v');
    if (act === 'to-note') { api.showMain(); return; }

    /* ---- 辅导记录 ---- */
    if (act === 'rec-filter') { recFilter = v || 'all'; renderMain(); return; }
    if (act === 'rec-view') {
      UI.recView = v === 'ledger' ? 'ledger' : 'list';
      renderMain();
      $('#wbMain').scrollTop = 0;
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
