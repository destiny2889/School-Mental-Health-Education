'use strict';
/* 心理辅导预约便签 · 主进程
 * 负责：窗口、数据存储、提醒调度、系统通知、节假日联网、主题、锁定、开机自启
 */
const { app, BrowserWindow, ipcMain, dialog, Notification, nativeImage, screen, net, powerMonitor, Tray, Menu, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');

const APP_ID = 'cn.psych.consultnote';
const WIN_W = 392;
app.setAppUserModelId(APP_ID);

/* 模板库：assets/templates 下随程序打包的学校模板与空白导出名（界面和文件名均不带“附表X”前缀） */
var TEMPLATES = [
  { id: 'record-first', file: 'record-first.docx', name: '心理辅导个案记录卡（首次）', group: '辅导记录' },
  { id: 'record-follow', file: 'record-follow.docx', name: '心理辅导追踪记录卡（跟进）', group: '辅导记录' },
  { id: 'family-school', file: 'family-school.docx', name: '家校共育记录卡', group: '家校共育' },
  { id: 'joint-meeting', file: 'joint-meeting.docx', name: '联席会议记录表', group: '家校共育' },
  { id: 'crisis-interview', file: 'crisis-interview.docx', name: '学生心理危机评估访谈记录表', group: '危机干预' },
  { id: 'crisis-register', file: 'crisis-register.docx', name: '学生心理危机预警登记表', group: '危机干预' },
  { id: 'crisis-follow', file: 'crisis-follow.docx', name: '预警学生心理健康跟踪表', group: '危机学生跟进' },
  { id: 'teacher-feedback', file: 'teacher-feedback.docx', name: '班主任/科任老师反馈记录', group: '教师反馈' }
];

let win = null;
let tray = null;
let store = null;
let dataFile = null;
let themeCache = null;
let notifyRefs = new Set();
let holidayFetching = {};
let holidayLastAttempt = 0;
/* 检查更新：运行时状态（不写入数据文件） */
var updateState = { checking: false, downloading: false, progress: null, result: null, downloaded: null };
var lastAutoUpdateTry = 0;
/* 更新清单：默认走 Gitee（国内可访问；latest 永远指向最新发行版的同名附件），GitHub 仅作备用下载源 */
const GITEE_FEED_URL = 'https://gitee.com/freedom2889/School-Mental-Health-Education/releases/download/latest/update.json';
/* 旧版默认的 GitHub 更新源（仅用于老数据迁移，迁移后不再使用） */
const LEGACY_FEED_URLS = [
  'https://api.github.com/repos/destiny2889/School-Mental-Health-Education/releases/latest',
  'https://github.com/destiny2889/School-Mental-Health-Education/releases/latest'
];

/* ------------------------------------------------------------------ 默认数据 */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function defaultStore() {
  return {
    version: 1,
    appointments: [],
    pending: [],
    /* 辅导记录：首次记录卡（first）/ 追踪跟进记录卡（follow），由老师在便签里直接撰写 */
    records: [],
    /* 家校共育记录：家校共育记录卡（family）/ 联席会议记录表（joint） */
    homeRecords: [],
    /* 危机学生跟进：预警学生心理健康跟踪表（track）；若改用心理辅导追踪记录卡，则存进 records（type=follow, crisisFollow=true） */
    followRecords: [],
    /* 学生信息名单：学号即账号，作为软件内统一身份标识；导入自《学生信息导入.xlsx》 */
    students: [],
    /* 学生名单导入模板第一栏的填写说明（若导入文件中有则保存，导出空白模板时原样带回） */
    studentImportNote: '',
    /* 年级+班级+班主任对应名单：导入自《年级+班级+班主任名单模板.xlsx》 */
    classRoster: [],
    /* 班主任/科任老师反馈：按《班主任+科任老师反馈.docx》填写 */
    teacherFeedback: [],
    /* 第四期：学生心理危机评估访谈记录表（每生一份，首次预警生成）、学生心理危机预警登记表（每生一份，汇总追加） */
    crisisInterviews: [],
    crisisRegisters: [],
    settings: {
      onboarded: false,
      /* 窗口是否始终置顶（默认开启）；与是否显示在任务栏分开控制 */
      pinTop: true,
      /* 是否在任务栏显示按钮（默认关闭，只留托盘图标；收起时始终不显示） */
      showInTaskbar: false,
      /* 署名：显示在便签与系统通知里，仅本机保存 */
      signature: { name: '', show: true },
      /* 反馈邮箱：用于一键打开邮件客户端，可随时在设置里改 */
      feedbackEmail: 'trans-am-ex@foxmail.com',
      /* 工作台入口：顺序、名称覆盖（只存改过的）与各入口的本地数据文件夹（未设置则用默认数据目录） */
      navOrder: ['apt', 'tt', 'rec', 'students', 'feedback', 'home', 'crisis', 'follow', 'warn', 'survey'],
      navNames: {},
      moduleDirs: {},
      /* 老师自建模块（接口预留）：每项为模块注册表中的一个模块定义，结构同内置模块 */
      customModules: [],
      /* 年级升级与毕业状态（按数字年级，如 2026级 → 七年级 / 在校） */
      gradeMap: {},
      lastUpgradeSchoolYear: '',
      /* 表单 / 表格板块自由组合与删除（保留新增板块接口，见 SECTION_REGISTRY） */
      sectionLayouts: {},
      /* 检查更新：更新清单地址（update.json / latest.yml / Releases 接口）、每天自动检查、忽略的版本 */
      update: { feedUrl: GITEE_FEED_URL, autoCheck: true, skippedVersion: '', lastCheckAt: 0 },
      dutyDays: [1, 3, 4],
      dutyOverrides: {},
      slots: [
        { id: 's1', name: '第1节', start: '08:00', end: '08:40' },
        { id: 's2', name: '第2节', start: '08:55', end: '09:35' },
        { id: 's3', name: '第3节', start: '10:00', end: '10:40' },
        { id: 's4', name: '第4节', start: '10:55', end: '11:35' },
        { id: 's5', name: '第5节', start: '14:00', end: '14:40' },
        { id: 's6', name: '第6节', start: '14:55', end: '15:35' },
        { id: 's7', name: '第7节', start: '15:50', end: '16:30' },
        { id: 's8', name: '第8节', start: '16:45', end: '17:25' },
        { id: 'e1', name: '晚修1', start: '19:00', end: '19:50', evening: true },
        { id: 'e2', name: '晚修2', start: '20:00', end: '20:50', evening: true },
        { id: 'e3', name: '晚修3', start: '20:55', end: '21:40', evening: true }
      ],
      eveningCount: 2,
      reminders: {
        prevDay: true, prevDayTime: '18:00',
        dayMorning: true, dayMorningTime: '07:20',
        before1h: true, before10m: false,
        repeatMin: 15, onlyFirstOfDay: true,
        /* 未定时预约：记录当天下午一次；之后每天 早上 / 下午 / 晚上 各提醒一次，直到安排时间 */
        unsched: { sameDay: '15:30', morning: '07:20', afternoon: '15:30', evening: '19:30' }
      },
      repeatDefault: 'weekly',
      /* 外部接入：本机 HTTP 接口 + 收件箱文件夹（供微信转发 / 小程序 / 快捷指令调用） */
      api: { enabled: true, port: 47821, token: '' },
      options: {
        grades: ['七年级', '八年级', '九年级', '高一', '高二', '高三'],
        classes: ['1班', '2班', '3班', '4班', '5班', '6班', '7班', '8班', '9班', '10班', '11班', '12班']
      },
      levels: [
        /* 并非每个学生都是预警对象：无预警（绿点）为默认；后三级名称可在设置里改，导出 Word 随之变化 */
        { id: 'none', name: '无预警', color: '#5B9A79' },
        { id: 'low', name: '一般预警', color: '#E2AC33' },
        { id: 'mid', name: '重点预警', color: '#DF7735' },
        { id: 'high', name: '特别预警', color: '#D2463A' }
      ],
      theme: { id: 'dusk', mode: 'auto', customPath: null },
      lock: { enabled: true, autoLockMin: 5, passwordHash: '', lockOnStart: false, recoveryHash: '', recoveryAt: 0, recoveryFails: 0, recoveryBlockUntil: 0 },
      city: { province: '广东省', city: '清远市' },
      holidays: { allow: null, updatedAt: '', years: {}, sources: {} },
      calendar: {
        winterStart: '', springStart: '', summerStart: '',
        springBreak: { start: '', end: '' },
        autumnBreak: { start: '', end: '' },
        localBreaks: []
      },
      bounds: null
    }
  };
}

/* ------------------------------------------------------------------ 内置法定节假日（来自国务院办公厅通知，联网失败也能用） */
var BUILTIN_HOLIDAYS = (function () {
  var out = {};
  function add(year, name, ranges) {
    out[year] = out[year] || {};
    ranges.forEach(function (r) {
      var d = parseYmd(r[0]), end = parseYmd(r[1] || r[0]);
      while (d && end && d <= end) { out[year][ymd(d)] = name; d = addDays(d, 1); }
    });
  }
  /* 2026 年：国办发明电〔2025〕7 号 */
  add(2026, '元旦', [['2026-01-01', '2026-01-03']]);
  add(2026, '春节', [['2026-02-15', '2026-02-23']]);
  add(2026, '清明节', [['2026-04-04', '2026-04-06']]);
  add(2026, '劳动节', [['2026-05-01', '2026-05-05']]);
  add(2026, '端午节', [['2026-06-19', '2026-06-21']]);
  add(2026, '中秋节', [['2026-09-25', '2026-09-27']]);
  add(2026, '国庆节', [['2026-10-01', '2026-10-07']]);
  /* 2027 年：国务院办公厅 2026-11-05 通知 */
  add(2027, '元旦', [['2027-01-01', '2027-01-03']]);
  add(2027, '春节', [['2027-02-05', '2027-02-13']]);
  add(2027, '清明节', [['2027-04-03', '2027-04-05']]);
  add(2027, '劳动节', [['2027-05-01', '2027-05-05']]);
  add(2027, '端午节', [['2027-06-09']]);
  add(2027, '中秋节', [['2027-09-15']]);
  add(2027, '国庆节', [['2027-10-01', '2027-10-07']]);
  return out;
})();
/* 把内置节假日补进当前数据（不覆盖已有联网数据，只补缺失日期）；返回是否有改动 */
function seedBuiltinHolidays(target) {
  var st = target && target.settings ? target.settings : (store && store.settings);
  if (!st) return false;
  var h = st.holidays || (st.holidays = { allow: null, updatedAt: '', years: {}, sources: {} });
  if (!h.years || typeof h.years !== 'object') h.years = {};
  if (!h.sources || typeof h.sources !== 'object') h.sources = {};
  var changed = false;
  Object.keys(BUILTIN_HOLIDAYS).forEach(function (y) {
    var cur = h.years[y] && typeof h.years[y] === 'object' ? h.years[y] : {};
    var add = BUILTIN_HOLIDAYS[y];
    var added = 0;
    Object.keys(add).forEach(function (d) { if (!cur[d]) { cur[d] = add[d]; added++; } });
    if (added) {
      h.years[y] = cur;
      if (!h.sources[y]) h.sources[y] = '内置';
      else if (h.sources[y].indexOf('内置') < 0) h.sources[y] += '+内置';
      changed = true;
    }
  });
  return changed;
}

/* ------------------------------------------------------------------ 读写 */
function deepMerge(base, patch) {
  if (patch === null || patch === undefined) return patch;
  if (Array.isArray(patch)) return patch;
  if (typeof patch !== 'object') return patch;
  const out = (base && typeof base === 'object' && !Array.isArray(base)) ? Object.assign({}, base) : {};
  Object.keys(patch).forEach(function (k) {
    out[k] = deepMerge(out[k], patch[k]);
  });
  return out;
}
function loadStore() {
  dataFile = path.join(app.getPath('userData'), 'data.json');
  var def = defaultStore();
  try {
    if (fs.existsSync(dataFile)) {
      var raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
      var merged = deepMerge(def, raw || {});
      if (raw && raw.settings && Array.isArray(raw.settings.slots)) merged.settings.slots = raw.settings.slots;
      if (raw && Array.isArray(raw.appointments)) merged.appointments = raw.appointments;
      if (raw && Array.isArray(raw.pending)) merged.pending = raw.pending;
      if (raw && Array.isArray(raw.records)) merged.records = raw.records;
      if (raw && Array.isArray(raw.homeRecords)) merged.homeRecords = raw.homeRecords;
      if (raw && Array.isArray(raw.followRecords)) merged.followRecords = raw.followRecords;
      if (raw && Array.isArray(raw.students)) merged.students = raw.students;
      if (raw && typeof raw.studentImportNote === 'string') merged.studentImportNote = raw.studentImportNote;
      if (raw && Array.isArray(raw.classRoster)) merged.classRoster = raw.classRoster;
      if (raw && Array.isArray(raw.teacherFeedback)) merged.teacherFeedback = raw.teacherFeedback;
      if (raw && Array.isArray(raw.crisisInterviews)) merged.crisisInterviews = raw.crisisInterviews;
      if (raw && Array.isArray(raw.crisisRegisters)) merged.crisisRegisters = raw.crisisRegisters;
      /* 旧数据里反馈邮箱是空字符串的，补上默认反馈邮箱（只补一次；之后老师手动清空不会再被填回） */
      if (raw && raw.settings && raw.settings.feedbackEmail === '' && !raw.settings.fbSeeded) {
        merged.settings.feedbackEmail = def.settings.feedbackEmail;
        merged.settings.fbSeeded = true;
        try { fs.writeFileSync(dataFile, JSON.stringify(merged, null, 2), 'utf8'); } catch (e0) {}
      }
      /* 旧版默认更新源是 GitHub API，连不上 GitHub 时检查更新会失败；统一迁到 Gitee（老师自己填过的不动） */
      if (ensureGiteeFeed(merged, raw)) { try { fs.writeFileSync(dataFile, JSON.stringify(merged, null, 2), 'utf8'); } catch (e6) {} }
      store = merged;
    } else {
      store = def;
    }
  } catch (e) {
    try { fs.copyFileSync(dataFile, dataFile + '.broken-' + Date.now()); } catch (e2) {}
    store = def;
  }
  if (ensureNoneLevel(store)) { try { saveStore(); } catch (e4) {} }
  if (ensureWarnLevelNames(store)) { try { saveStore(); } catch (e5) {} }
  if (ensureFourthStore(store)) { try { saveStore(); } catch (e7) {} }
  if (seedBuiltinHolidays(store)) { try { saveStore(); } catch (e3) {} }
}
/* 第四期旧数据升级：补导航顺序（保留老师自建模块）、年级映射、板块布局，不覆盖已有设置 */
function ensureFourthStore(target) {
  var st = target && target.settings;
  if (!st) return false;
  var changed = false;
  var defOrder = defaultStore().settings.navOrder;
  if (!Array.isArray(st.navOrder) || !st.navOrder.length) {
    st.navOrder = defOrder.slice(); changed = true;
  } else {
    var out = st.navOrder.filter(function (id) { return defOrder.indexOf(id) >= 0; });
    defOrder.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    if (out.length !== st.navOrder.length || out.join('|') !== st.navOrder.join('|')) { st.navOrder = out; changed = true; }
  }
  if (!st.gradeMap || typeof st.gradeMap !== 'object') { st.gradeMap = {}; changed = true; }
  if (!st.sectionLayouts || typeof st.sectionLayouts !== 'object') { st.sectionLayouts = {}; changed = true; }
  if (!Array.isArray(target.crisisInterviews)) { target.crisisInterviews = []; changed = true; }
  if (!Array.isArray(target.crisisRegisters)) { target.crisisRegisters = []; changed = true; }
  return changed;
}
function saveStore() {
  try {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    var tmp = dataFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, dataFile);
  } catch (e) { console.error('saveStore failed', e); }
}
/* 旧数据升级：把默认更新源从 GitHub 迁到 Gitee（只迁仍等于旧默认地址的；老师自己改过或清空过的不动） */
function ensureGiteeFeed(target, raw) {
  var st = target && target.settings;
  if (!st) return false;
  var u = st.update || (st.update = {});
  if (u.feedMigrated) return false;
  u.feedMigrated = true;
  var rawU = raw && raw.settings && raw.settings.update;
  var old = rawU ? String(rawU.feedUrl || '').trim().replace(/\/+$/, '') : '';
  if (rawU && LEGACY_FEED_URLS.indexOf(old) >= 0) u.feedUrl = GITEE_FEED_URL;
  return true;
}
/* 旧数据升级：把默认预警级别名称“一般/重点/特别”补成“一般预警/重点预警/特别预警”（只改仍是默认名的，老师改过的不动） */
function ensureWarnLevelNames(target) {
  var st = target && target.settings;
  if (!st || !Array.isArray(st.levels)) return false;
  var oldMap = { low: '一般', mid: '重点', high: '特别' };
  var newMap = { low: '一般预警', mid: '重点预警', high: '特别预警' };
  var changed = false;
  st.levels.forEach(function (l) {
    if (l && oldMap[l.id] && l.name === oldMap[l.id]) { l.name = newMap[l.id]; changed = true; }
  });
  return changed;
}
/* 旧数据/旧备份升级：补上“无预警”级别（放在最前，作为新预约默认值） */
function ensureNoneLevel(target) {
  var st = target && target.settings;
  if (!st) return false;
  if (!Array.isArray(st.levels) || !st.levels.length) { st.levels = defaultStore().settings.levels; return true; }
  if (st.levels.some(function (l) { return l && l.id === 'none'; })) return false;
  st.levels.unshift({ id: 'none', name: '无预警', color: '#5B9A79' });
  return true;
}

/* ------------------------------------------------------------------ 数据备份 / 迁移（导出·导入） */
var BACKUP_APP = 'psych-consult-note';
var importCache = null; // { data, themeImage, summary }

function backupPack() {
  var data = JSON.parse(JSON.stringify(store));
  var img = null;
  try {
    var tp = data.settings && data.settings.theme && data.settings.theme.customPath;
    if (tp && fs.existsSync(tp)) {
      var buf = fs.readFileSync(tp);
      if (buf.length > 0 && buf.length <= 15 * 1024 * 1024) {
        var ext = path.extname(tp).toLowerCase();
        var mime = (ext === '.jpg' || ext === '.jpeg') ? 'image/jpeg' : (ext === '.webp' ? 'image/webp' : (ext === '.bmp' ? 'image/bmp' : 'image/png'));
        img = { name: path.basename(tp), mime: mime, data: buf.toString('base64') };
      }
    }
  } catch (e) {}
  return {
    app: BACKUP_APP, kind: 'backup', format: 1, exportedAt: new Date().toISOString(),
    version: app.getVersion(), data: data, themeImage: img
  };
}

function parseBackup(file) {
  var raw;
  try {
    var st = fs.statSync(file);
    if (st.size > 60 * 1024 * 1024) return { ok: false, msg: '文件太大，不像是本程序的备份文件' };
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { return { ok: false, msg: '文件读不出来，或者不是有效的 JSON 备份文件' }; }
  if (!raw || raw.app !== BACKUP_APP || raw.kind !== 'backup' || !raw.data || typeof raw.data !== 'object' || Array.isArray(raw.data)) {
    return { ok: false, msg: '这不是「心理辅导预约便签」导出的备份文件' };
  }
  var d = raw.data;
  if (!Array.isArray(d.appointments) && !Array.isArray(d.pending) && !Array.isArray(d.records)) return { ok: false, msg: '备份文件里没有预约记录，可能已损坏' };
  var clean = deepMerge(defaultStore(), d);
  clean.appointments = Array.isArray(d.appointments) ? d.appointments.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.pending = Array.isArray(d.pending) ? d.pending.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.records = Array.isArray(d.records) ? d.records.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.homeRecords = Array.isArray(d.homeRecords) ? d.homeRecords.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.followRecords = Array.isArray(d.followRecords) ? d.followRecords.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.students = Array.isArray(d.students) ? d.students.filter(function (x) { return x && typeof x === 'object' && (x.id || x.studentNo); }) : [];
  clean.classRoster = Array.isArray(d.classRoster) ? d.classRoster.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.teacherFeedback = Array.isArray(d.teacherFeedback) ? d.teacherFeedback.filter(function (x) { return x && typeof x === 'object' && x.id; }) : [];
  clean.studentImportNote = typeof d.studentImportNote === 'string' ? d.studentImportNote : '';
  if (d.settings && Array.isArray(d.settings.slots)) {
    clean.settings.slots = d.settings.slots.filter(function (x) { return x && typeof x === 'object' && x.id; });
  }
  clean.settings.bounds = null; // 换电脑后按新机器重新定位
  var ti = raw.themeImage;
  var themeImage = null;
  if (ti && typeof ti.data === 'string' && /^image\/(png|jpeg|webp|bmp)$/.test(ti.mime || '') && ti.data.length <= 22 * 1024 * 1024) {
    themeImage = { mime: ti.mime, data: ti.data };
  }
  var summary = {
    version: raw.version || '', exportedAt: raw.exportedAt || '',
    appointments: clean.appointments.length, pending: clean.pending.length, records: clean.records.length,
    homeRecords: clean.homeRecords.length, followRecords: clean.followRecords.length,
    students: clean.students.length, classRoster: clean.classRoster.length, teacherFeedback: clean.teacherFeedback.length,
    hasTheme: !!themeImage, signature: (clean.settings.signature && clean.settings.signature.name) || ''
  };
  return { ok: true, data: clean, themeImage: themeImage, summary: summary };
}

/* ------------------------------------------------------------------ 日期工具 */
function pad(n) { return String(n).padStart(2, '0'); }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseYmd(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return null;
  var d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return isNaN(d.getTime()) ? null : d;
}
function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function toMin(t) {
  if (!/^\d{1,2}:\d{2}$/.test(t || '')) return 0;
  var p = t.split(':');
  return (+p[0]) * 60 + (+p[1]);
}
var WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/* 某天是否为法定节假日 / 春秋假 / 本地特色假期；返回名称或空 */
function offName(dateStr) {
  var h = store.settings.holidays;
  if (h && h.years) {
    var y = dateStr.slice(0, 4);
    var map = h.years[y];
    if (map && map[dateStr]) return { type: 'legal', name: map[dateStr] };
  }
  var cal = store.settings.calendar || {};
  function inRange(r) { return r && r.start && r.end && dateStr >= r.start && dateStr <= r.end; }
  if (inRange(cal.springBreak)) return { type: 'break', name: '春假' };
  if (inRange(cal.autumnBreak)) return { type: 'break', name: '秋假' };
  var locals = cal.localBreaks || [];
  for (var i = 0; i < locals.length; i++) {
    if (inRange(locals[i])) return { type: 'local', name: locals[i].name || '本地假期' };
  }
  return null;
}
function dutyOn(dateStr) {
  var ov = store.settings.dutyOverrides || {};
  if (typeof ov[dateStr] === 'boolean') return ov[dateStr];
  var d = parseYmd(dateStr);
  return !!d && store.settings.dutyDays.indexOf(d.getDay()) >= 0;
}
function effectiveDuty(dateStr) { return dutyOn(dateStr) && !offName(dateStr); }

/* ------------------------------------------------------------------ 主题 */
function builtinTheme(id) {
  var map = { paper: '浅纸感.png', dusk: '暮色山景.png', forest: '深林暮霭.png' };
  if (!map[id]) return null;
  return path.join(__dirname, 'assets', map[id]);
}
function computeDark(file) {
  try {
    var img = nativeImage.createFromPath(file);
    if (img.isEmpty()) return false;
    var bmp = img.resize({ width: 24, height: 24 }).toBitmap();
    var sum = 0, cnt = 0;
    for (var i = 0; i + 3 < bmp.length; i += 4) {
      var b = bmp[i], g = bmp[i + 1], r = bmp[i + 2];
      sum += 0.299 * r + 0.587 * g + 0.114 * b; cnt++;
    }
    var avg = cnt ? sum / cnt : 255;
    return avg < 118;
  } catch (e) { return false; }
}
function getThemeInfo() {
  var t = store.settings.theme || { id: 'dusk', mode: 'auto' };
  var file = t.id === 'custom' ? t.customPath : builtinTheme(t.id);
  if (!file || !fs.existsSync(file)) { file = builtinTheme('dusk'); }
  var dark;
  if (t.mode === 'dark') dark = true;
  else if (t.mode === 'light') dark = false;
  else dark = computeDark(file);
  var dataUrl = '';
  try {
    var ext = path.extname(file).slice(1).toLowerCase();
    var mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
    dataUrl = 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
  } catch (e) {}
  return { id: t.id, mode: t.mode || 'auto', dark: dark, dataUrl: dataUrl, hasCustom: !!(t.customPath && fs.existsSync(t.customPath)) };
}

/* ------------------------------------------------------------------ 元信息 */
var cachedFp = '';
function appFingerprint() {
  if (cachedFp) return cachedFp;
  try {
    var buf;
    if (app.isPackaged) {
      var rawFs = null;
      try { rawFs = require('original-fs'); } catch (e2) {}
      buf = (rawFs || fs).readFileSync(path.join(process.resourcesPath, 'app.asar'));
    } else {
      var parts = [];
      ['main.js', 'preload.js', 'renderer/app.js', 'renderer/style.css', 'renderer/index.html', 'renderer/editor.html', 'renderer/editor.css', 'renderer/editor.js', 'package.json'].forEach(function (f) {
        try { parts.push(fs.readFileSync(path.join(__dirname, f))); } catch (e) {}
      });
      buf = Buffer.concat(parts);
    }
    cachedFp = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16).toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
  } catch (e) { cachedFp = '未知'; }
  return cachedFp;
}
function uninstallerPath() {
  try {
    var dir = path.dirname(app.getPath('exe'));
    var files = fs.readdirSync(dir);
    for (var i = 0; i < files.length; i++) if (/^Uninstall.*\.exe$/i.test(files[i])) return path.join(dir, files[i]);
  } catch (e) {}
  return '';
}
function metaInfo() {
  var autoLaunch = false;
  try {
    if (app.isPackaged) autoLaunch = app.getLoginItemSettings().openAtLogin;
    else autoLaunch = app.getLoginItemSettings({ path: process.execPath, args: [app.getAppPath()] }).openAtLogin;
  } catch (e) {}
  var lk = store.settings.lock || {};
  return { version: app.getVersion(), autoLaunch: autoLaunch, dataPath: dataFile, isPackaged: app.isPackaged, hasPassword: !!lk.passwordHash, hasRecovery: !!lk.recoveryHash, lockOnStart: !!lk.lockOnStart, autoLockEnabled: lk.enabled !== false, autoLockMin: lk.autoLockMin || 5, api: apiMeta(), inboxPath: inboxDir(), fingerprint: appFingerprint(), uninstaller: uninstallerPath(), update: updateSnapshot(), templates: TEMPLATES };
}
function publicState(withTheme) {
  var out = { data: store, meta: metaInfo() };
  if (withTheme) out.theme = getThemeInfo();
  return out;
}
function broadcast(extra) {
  var payload = Object.assign(publicState(false), extra || {});
  if (win && !win.isDestroyed()) win.webContents.send('state:update', payload);
  if (workbenchWin && !workbenchWin.isDestroyed()) {
    try { workbenchWin.webContents.send('state:update', payload); } catch (e) {}
  }
}
function broadcastLock(channel) {
  if (win && !win.isDestroyed()) { try { win.webContents.send(channel); } catch (e) {} }
  if (workbenchWin && !workbenchWin.isDestroyed()) { try { workbenchWin.webContents.send(channel); } catch (e) {} }
}

/* ------------------------------------------------------------------ 窗口 */
function workAreaFor(bounds) {
  var display = screen.getDisplayMatching(bounds || { x: 0, y: 0, width: 1, height: 1 });
  return display.workArea;
}
function defaultBounds() {
  var wa = screen.getPrimaryDisplay().workArea;
  return { x: wa.x + wa.width - WIN_W - 6, y: wa.y + 46, width: WIN_W, height: 760 };
}
function boundsVisible(b) {
  if (!b || typeof b.x !== 'number' || typeof b.y !== 'number') return false;
  var display = screen.getDisplayMatching(b);
  var wa = display.workArea;
  var ix = Math.min(b.x + WIN_W, wa.x + wa.width) - Math.max(b.x, wa.x);
  var iy = Math.min(b.y + 80, wa.y + wa.height) - Math.max(b.y, wa.y);
  return ix >= 80 && iy >= 40;
}
function clampToWorkArea(b) {
  var wa = workAreaFor(b);
  var w = WIN_W;
  var h = Math.max(72, Math.min(b.height || 760, wa.height - 8));
  var x = Math.max(wa.x - 20, Math.min(b.x, wa.x + wa.width - w + 20));
  var y = Math.max(wa.y, Math.min(b.y, wa.y + wa.height - Math.min(h, 90)));
  return { x: Math.round(x), y: Math.round(y), width: w, height: Math.round(h) };
}
function pinTopEnabled() { return !(store && store.settings && store.settings.pinTop === false); }
function showInTaskbarEnabled() { return !!(store && store.settings && store.settings.showInTaskbar === true); }
var winCollapsed = false;   /* 渲染端同步：便签处于收起小条状态时，始终不进任务栏 */
var recordWindowOpen = false; /* 辅导记录独立编辑窗口打开时，便签暂不置顶，避免盖住大编辑窗口 */
function applyTaskbar() {
  if (!win || win.isDestroyed()) return;
  var show = showInTaskbarEnabled() && !winCollapsed;
  try { win.setSkipTaskbar(!show); } catch (e) {}
}
/* 按设置应用「始终置顶」与「任务栏显示」两项：两者互不影响 */
function applyPinTop() {
  if (!win || win.isDestroyed()) return;
  var on = pinTopEnabled() && !recordWindowOpen && !(workbenchWin && !workbenchWin.isDestroyed());
  try { win.setAlwaysOnTop(on, on ? 'floating' : 'normal'); } catch (e) {}
  applyTaskbar();
}
function createWindow() {
  var b = store.settings.bounds;
  if (!boundsVisible(b)) b = defaultBounds();
  var pin = pinTopEnabled();
  b.width = WIN_W;
  win = new BrowserWindow({
    x: Math.round(b.x), y: Math.round(b.y), width: WIN_W, height: Math.min(900, Math.max(120, b.height || 760)),
    frame: false, transparent: true, resizable: false, movable: true, minimizable: false, maximizable: false,
    fullscreenable: false, alwaysOnTop: pin, skipTaskbar: !(showInTaskbarEnabled() && !winCollapsed), hasShadow: false,
    backgroundColor: '#00000000', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, backgroundThrottling: false
    }
  });
  applyPinTop();
  try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch (e) {}
  win.webContents.on('did-finish-load', function () {
    var lk = store.settings.lock || {};
    if (lk.lockOnStart && lk.passwordHash) broadcastLock('system:lock-start');
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', function () { if (pinTopEnabled()) win.showInactive(); else win.show(); });
  var saveTimer = null;
  win.on('moved', function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!win || win.isDestroyed()) return;
      var nb = win.getBounds();
      store.settings.bounds = { x: nb.x, y: nb.y, width: WIN_W, height: nb.height };
      saveStore();
    }, 400);
  });
  win.on('closed', function () { win = null; });
}
function showWindow() {
  if (!win) return;
  if (!win.isVisible()) win.show();
  applyPinTop();
  try { win.moveTop(); } catch (e) {}
  win.focus();
}
function resizeWindowHeight(h) {
  if (!win || win.isDestroyed()) return;
  h = Math.round(Number(h) || 0);
  if (h <= 0) return;
  var cur = win.getBounds();
  var wa = workAreaFor(cur);
  var nh = Math.max(64, Math.min(h, wa.height - 10));
  var ny = cur.y;
  if (ny + nh > wa.y + wa.height) ny = wa.y + wa.height - nh;
  if (ny < wa.y) ny = wa.y;
  if (cur.height === nh && cur.y === ny) return;
  win.setBounds({ x: cur.x, y: Math.round(ny), width: WIN_W, height: nh }, false);
}

/* ------------------------------------------------------------------ 辅导记录独立编辑窗口（大窗口，便于老师撰写） */
var recordWin = null;          /* 当前打开的编辑窗口（单例） */
var workbenchWin = null;       /* 心理辅导工作台大窗口（单例，左侧 8 个入口） */
var recordCtx = null;          /* { mode: 'new'|'edit', id, data } 编辑上下文 */
var recordCloseAllow = false;  /* 允许关闭（保存/删除完成或用户确认放弃后置 true） */
var RECORD_OPT_IDS = {
  identity: ['student', 'teacher', 'parent', 'other'],
  method: ['face', 'phone', 'online', 'other'],
  help: ['active', 'teacher', 'classmate', 'parent', 'other'],
  problems: ['academic', 'adolescent', 'emotion', 'interpersonal', 'adaptation', 'family', 'behavior', 'crisis', 'sleep', 'career', 'personality', 'teacherStudent', 'anxiety', 'depression', 'other'],
  severity: ['general', 'serious', 'neurosis', 'mental'],
  situation: ['normal', 'urgent', 'danger'],
  advice: ['end', 'continue', 'observe', 'refer']
};
/* 家校共育记录（家校共育记录卡 / 联席会议记录表）选项白名单 */
var HOME_OPT_IDS = {
  headPresent: ['yes', 'no'],
  accommodation: ['full', 'half', 'day'],
  study: ['excellent', 'good', 'pass', 'fail'],
  healthState: ['normal', 'ill'],
  parentAttend: ['parents', 'father', 'mother', 'guardian'],
  marriage: ['married', 'divorced', 'remarried', 'separated', 'longDistance'],
  parentChild: ['close', 'conflict', 'distant']
};
/* 预警学生心理健康跟踪表（危机学生跟进）选项白名单 */
var TRACK_OPT_IDS = {
  harmStatus: ['none', 'yes'],
  harmPresent: ['yes', 'no', 'none'],
  nssi: ['yes', 'no', 'pending'],
  suiStatus: ['none', 'yes'],
  suiPattern: ['flash', 'linger'],
  suiPlan: ['no', 'yes', 'unknown'],
  suiRisk: ['low', 'mid', 'high', 'unknown']
};
var TRACK_DIMS = [
  { k: 'sleep', label: '睡眠状况' },
  { k: 'diet', label: '饮食状况' },
  { k: 'mood', label: '情绪状况' },
  { k: 'study', label: '学习状况' },
  { k: 'sport', label: '运动状况' },
  { k: 'social', label: '人际状况' },
  { k: 'family', label: '家庭状况' }
];
/* 选项中文名：只用于汇总文字（台账、自伤/轻生摘要）与导出，不参与存储 */
var OPT_TEXT = {
  problems: { academic: '学业困惑', adolescent: '青春期烦恼', emotion: '情绪困惑', interpersonal: '人际交往', adaptation: '适应问题', family: '家庭关系', behavior: '行为习惯', crisis: '危机干预', sleep: '睡眠问题', career: '升学择业', personality: '个性发展', teacherStudent: '师生关系', anxiety: '焦虑倾向', depression: '抑郁倾向', other: '其他' },
  help: { active: '主动求助', teacher: '老师转介', classmate: '同学转介', parent: '家长转介', other: '其他' },
  severity: { general: '一般心理问题', serious: '严重心理问题', neurosis: '神经症', mental: '精神类障碍' },
  situation: { normal: '一般情况', disorder: '符合心理障碍', urgent: '紧急情况', danger: '危险情况' },
  advice: { end: '结束辅导', continue: '继续辅导', observe: '追踪观察', refer: '转介' },
  harmPresent: { yes: '旁边有人，能制止', no: '旁边有人，未能制止', none: '旁边无人' },
  nssi: { yes: '是（非自杀式自伤）', no: '否', pending: '待评估' },
  suiPattern: { flash: '一闪而过', linger: '反复出现 / 徘徊很久' },
  suiPlan: { no: '无具体计划', yes: '有具体计划', unknown: '不清楚' },
  suiRisk: { low: '低', mid: '中', high: '高', unknown: '待专科评估' }
};
function pickRecOpt(group, v) { return RECORD_OPT_IDS[group].indexOf(v) >= 0 ? v : ''; }
function pickRecOpts(group, arr) {
  var out = [];
  (Array.isArray(arr) ? arr : []).forEach(function (x) { if (RECORD_OPT_IDS[group].indexOf(x) >= 0 && out.indexOf(x) < 0) out.push(x); });
  return out;
}
function pickIn(list, v) { return list.indexOf(v) >= 0 ? v : ''; }
function pickInArr(list, arr) {
  var out = [];
  (Array.isArray(arr) ? arr : []).forEach(function (x) { if (list.indexOf(x) >= 0 && out.indexOf(x) < 0) out.push(x); });
  return out;
}
function normStr(src, k, max) {
  return String(src[k] == null ? '' : src[k]).replace(/\r\n?/g, '\n').trim().slice(0, max || 120);
}
function normTx(src, k, max) {
  return String(src[k] == null ? '' : src[k]).replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '').slice(0, max || 5000);
}
function isYmd(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || ''); }
function isHm(v) { return /^\d{1,2}:\d{2}$/.test(v || ''); }
function levelIdOk(v) {
  var lv = (store && store.settings && store.settings.levels) || [];
  for (var i = 0; i < lv.length; i++) if (lv[i] && lv[i].id === v) return v;
  return '';
}
/* 校验并整理编辑窗口提交的辅导记录（类型、次数、时长、选项白名单、日期等） */
function normalizeRecordData(src) {
  src = src || {};
  function s(k, max) { return normStr(src, k, max); }
  function tx(k, max) { return normTx(src, k, max); }
  function ymdOk(v) { return isYmd(v); }
  function hmOk(v) { return isHm(v); }
  var out = {
    type: (src.type === 'follow' || (parseInt(src.sessionNo, 10) || 1) > 1) ? 'follow' : 'first',
    studentName: s('studentName', 30),
    studentNo: s('studentNo', 40),
    gender: src.gender === '男' ? '男' : '女',
    age: s('age', 10),
    gradeNo: s('gradeNo', 20),
    gradeName: s('gradeName', 20),
    cls: s('cls', 30),
    headTeacher: s('headTeacher', 30),
    health: s('health', 40),
    counselor: s('counselor', 30),
    date: ymdOk(src.date) ? src.date : '',
    slotId: s('slotId', 20),
    slotName: s('slotName', 20),
    start: hmOk(src.start) ? src.start : '',
    end: hmOk(src.end) ? src.end : '',
    duration: s('duration', 20),
    durationMin: src.durationMin === '' || src.durationMin == null ? '' : Math.max(1, Math.min(600, parseInt(src.durationMin, 10) || '')),
    sessionNo: Math.max(1, Math.min(999, parseInt(src.sessionNo, 10) || 1)),
    identity: pickRecOpt('identity', src.identity || 'student') || 'student',
    identityOther: s('identityOther', 60),
    method: pickRecOpt('method', src.method || 'face') || 'face',
    methodOther: s('methodOther', 60),
    phone: s('phone', 40),
    memo: s('memo', 120),
    chiefComplaint: tx('chiefComplaint'),
    priorAssessment: tx('priorAssessment'),
    assessment: tx('assessment'),
    selfNarrative: tx('selfNarrative'),
    analysis: tx('analysis'),
    process: tx('process', 8000),
    effect: tx('effect'),
    helpSource: pickRecOpts('help', src.helpSource),
    helpOther: s('helpOther', 60),
    problemTypes: pickRecOpts('problems', src.problemTypes),
    problemOther: s('problemOther', 80),
    severity: pickRecOpt('severity', src.severity || ''),
    situation: pickRecOpt('situation', src.situation || ''),
    advice: pickRecOpt('advice', src.advice || ''),
    /* 预警级别：取设置里的预警级别（无预警/一般预警/重点预警/特别预警，可改名）；空串表示未填（台账按无预警显示） */
    level: levelIdOk(src.level || ''),
    /* 情况选“危险情况”时填写的危机干预情况：进台账「辅导情况」列 */
    crisisNote: tx('crisisNote', 3000),
    /* 是否由「危机学生跟进」以心理辅导追踪记录卡方式登记（仍保存在辅导记录里，同时列在危机学生跟进页） */
    crisisFollow: !!src.crisisFollow,
    homework: tx('homework'),
    nextPlan: tx('nextPlan'),
    signature: s('signature', 30),
    signDate: ymdOk(src.signDate) ? src.signDate : '',
    sourceApptId: s('sourceApptId', 60)
  };
  if (!out.signDate) out.signDate = out.date;
  if (out.type === 'follow' && !out.duration && hmOk(out.start) && hmOk(out.end)) {
    var sm = out.start.split(':'), em = out.end.split(':');
    var mins = ((+em[0]) * 60 + (+em[1])) - ((+sm[0]) * 60 + (+sm[1]));
    if (mins > 0) out.duration = mins + '分钟';
  }
  return out;
}
/* 校验并整理「家校共育记录」：type=family 用《家校共育记录卡》，type=joint 用《联席会议记录表》 */
function normalizeHomeData(src) {
  src = src || {};
  function s(k, max) { return normStr(src, k, max); }
  function tx(k, max) { return normTx(src, k, max); }
  var out = {
    type: src.type === 'joint' ? 'joint' : 'family',
    studentName: s('studentName', 30),
    studentNo: s('studentNo', 40),
    gender: src.gender === '男' ? '男' : '女',
    age: s('age', 10),
    gradeNo: s('gradeNo', 20),
    gradeName: s('gradeName', 20),
    cls: s('cls', 30),
    headTeacher: s('headTeacher', 30),
    health: s('health', 40),
    counselor: s('counselor', 30),
    date: isYmd(src.date) ? src.date : '',
    start: isHm(src.start) ? src.start : '',
    end: isHm(src.end) ? src.end : '',
    duration: s('duration', 20),
    signDate: isYmd(src.signDate) ? src.signDate : '',
    sessionNo: Math.max(1, Math.min(999, parseInt(src.sessionNo, 10) || 1)),
    identity: pickRecOpt('identity', src.identity || 'student') || 'student',
    identityOther: s('identityOther', 60),
    method: pickRecOpt('method', src.method || 'face') || 'face',
    methodOther: s('methodOther', 60),
    phone: s('phone', 40),
    /* 家校共育记录卡 */
    familyCount: s('familyCount', 6),
    headPresent: pickIn(HOME_OPT_IDS.headPresent, src.headPresent || ''),
    narrative: tx('narrative'),
    analysis: tx('analysis'),
    process: tx('process', 8000),
    effect: tx('effect'),
    helpSource: pickRecOpts('help', src.helpSource),
    helpOther: s('helpOther', 60),
    problemTypes: pickRecOpts('problems', src.problemTypes),
    problemOther: s('problemOther', 80),
    advice: pickRecOpt('advice', src.advice || ''),
    /* 联席会议记录表 */
    accommodation: pickIn(HOME_OPT_IDS.accommodation, src.accommodation || ''),
    study: pickIn(HOME_OPT_IDS.study, src.study || ''),
    healthState: pickIn(HOME_OPT_IDS.healthState, src.healthState || ''),
    illness: s('illness', 80),
    parentAttend: pickInArr(HOME_OPT_IDS.parentAttend, src.parentAttend),
    parentOther: s('parentOther', 60),
    attHeadTeacher: s('attHeadTeacher', 30),
    attPsy: s('attPsy', 30),
    attSubject: s('attSubject', 30),
    attGrade: s('attGrade', 30),
    attMoral: s('attMoral', 30),
    attVice: s('attVice', 30),
    marriage: pickIn(HOME_OPT_IDS.marriage, src.marriage || ''),
    parentChild: pickIn(HOME_OPT_IDS.parentChild, src.parentChild || ''),
    content: tx('content', 6000),
    location: s('location', 60),
    recorder: s('recorder', 30),
    recordDate: isYmd(src.recordDate) ? src.recordDate : ''
  };
  if (!out.signDate) out.signDate = out.date;
  if (!out.recordDate) out.recordDate = out.date;
  if (out.type === 'family' && !out.duration && isHm(out.start) && isHm(out.end)) {
    var sm = out.start.split(':'), em = out.end.split(':');
    var mins = ((+em[0]) * 60 + (+em[1])) - ((+sm[0]) * 60 + (+sm[1]));
    if (mins > 0) out.duration = mins + '分钟';
  }
  return out;
}
/* 校验并整理「预警学生心理健康跟踪表」（7 维度 1–10 分 + 自伤/轻生细化评估） */
function normalizeTrackData(src) {
  src = src || {};
  var sh = (src.selfHarm && typeof src.selfHarm === 'object') ? src.selfHarm : {};
  var su = (src.suicide && typeof src.suicide === 'object') ? src.suicide : {};
  function sc(v) { v = parseInt(v, 10); return (v >= 1 && v <= 10) ? v : ''; }
  var out = {
    type: 'track',
    studentName: normStr(src, 'studentName', 30),
    studentNo: normStr(src, 'studentNo', 40),
    cls: normStr(src, 'cls', 30),
    date: isYmd(src.date) ? src.date : '',
    signDate: isYmd(src.signDate) ? src.signDate : '',
    scores: {}, notes: {},
    selfHarm: {
      status: pickIn(TRACK_OPT_IDS.harmStatus, sh.status || ''),
      intensity: String(sh.intensity == null ? '' : sh.intensity).trim().slice(0, 40),
      time: String(sh.time == null ? '' : sh.time).trim().slice(0, 80),
      place: String(sh.place == null ? '' : sh.place).trim().slice(0, 60),
      tool: String(sh.tool == null ? '' : sh.tool).trim().slice(0, 60),
      wound: String(sh.wound == null ? '' : sh.wound).trim().slice(0, 200),
      reason: String(sh.reason == null ? '' : sh.reason).trim().slice(0, 200),
      present: pickIn(TRACK_OPT_IDS.harmPresent, sh.present || ''),
      nssi: pickIn(TRACK_OPT_IDS.nssi, sh.nssi || ''),
      nssiNote: String(sh.nssiNote == null ? '' : sh.nssiNote).trim().slice(0, 200)
    },
    suicide: {
      status: pickIn(TRACK_OPT_IDS.suiStatus, su.status || ''),
      score: sc(su.score),
      time: String(su.time == null ? '' : su.time).trim().slice(0, 80),
      trigger: String(su.trigger == null ? '' : su.trigger).trim().slice(0, 200),
      pattern: pickIn(TRACK_OPT_IDS.suiPattern, su.pattern || ''),
      plan: pickIn(TRACK_OPT_IDS.suiPlan, su.plan || ''),
      planTime: String(su.planTime == null ? '' : su.planTime).trim().slice(0, 80),
      planWay: String(su.planWay == null ? '' : su.planWay).trim().slice(0, 120),
      planPlace: String(su.planPlace == null ? '' : su.planPlace).trim().slice(0, 80),
      prep: String(su.prep == null ? '' : su.prep).trim().slice(0, 200),
      attempt: String(su.attempt == null ? '' : su.attempt).trim().slice(0, 200),
      risk: pickIn(TRACK_OPT_IDS.suiRisk, su.risk || '')
    },
    medical: normTx(src, 'medical', 2000),
    helpNeeded: normTx(src, 'helpNeeded', 2000)
  };
  TRACK_DIMS.forEach(function (d) {
    out.scores[d.k] = sc(src.scores && src.scores[d.k]);
    out.notes[d.k] = String((src.notes && src.notes[d.k]) == null ? '' : src.notes[d.k]).replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '').slice(0, 800);
  });
  if (!out.signDate) out.signDate = out.date;
  return out;
}
function openRecordEditorWindow(ctx) {
  if (recordWin && !recordWin.isDestroyed()) {
    recordCtx = ctx;
    recordCloseAllow = false;
    try { recordWin.webContents.send('record:editorReload'); } catch (e) {}
    if (recordWin.isMinimized()) recordWin.restore();
    recordWin.show();
    recordWin.focus();
    return { ok: true, reused: true };
  }
  recordCtx = ctx;
  recordCloseAllow = false;
  recordWindowOpen = true;
  var ref = (win && !win.isDestroyed()) ? win.getBounds() : null;
  var wa = (ref && screen.getDisplayMatching(ref) || screen.getPrimaryDisplay()).workArea;
  var w = Math.max(880, Math.min(1080, wa.width - 40));
  var h = Math.max(640, Math.min(940, wa.height - 40));
  var x = Math.round(wa.x + (wa.width - w) / 2);
  var y = Math.round(wa.y + Math.max(0, (wa.height - h) / 2 - 10));
  recordWin = new BrowserWindow({
    x: x, y: y, width: w, height: h, minWidth: 840, minHeight: 600,
    title: ((ctx && ctx.kind === 'home') ? '家校共育记录' : (ctx && ctx.kind === 'track') ? '危机学生跟进' : '辅导记录') + ' · 心理辅导预约便签', show: false, resizable: true, maximizable: true, minimizable: true,
    backgroundColor: '#F4EDE2', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false
    }
  });
  try { recordWin.setMenu(null); } catch (e) {}
  recordWin.loadFile(path.join(__dirname, 'renderer', 'editor.html'));
  recordWin.once('ready-to-show', function () { if (!recordWin) return; try { recordWin.show(); recordWin.focus(); } catch (e) {} });
  recordWin.on('close', function (e) {
    if (recordCloseAllow || app.isQuitting) return;
    e.preventDefault();
    try { recordWin.webContents.send('record:editorAskClose'); } catch (err) {}
  });
  recordWin.on('closed', function () {
    recordWin = null; recordCtx = null; recordCloseAllow = false; recordWindowOpen = false;
    applyPinTop();
  });
  applyPinTop(); /* 编辑窗口打开期间便签暂不置顶 */
  return { ok: true };
}

/* 心理辅导工作台：独立大窗口，左侧 8 个入口（后期在此接入自建模块） */
function openWorkbenchWindow() {
  if (workbenchWin && !workbenchWin.isDestroyed()) {
    if (workbenchWin.isMinimized()) workbenchWin.restore();
    workbenchWin.show();
    workbenchWin.focus();
    try { workbenchWin.webContents.send('state:update', publicState(false)); } catch (e) {}
    return { ok: true, reused: true };
  }
  var wa = screen.getPrimaryDisplay().workArea;
  var w = Math.max(1000, Math.min(1240, wa.width - 80));
  var h = Math.max(640, Math.min(840, wa.height - 80));
  var x = Math.round(wa.x + (wa.width - w) / 2);
  var y = Math.round(wa.y + Math.max(0, (wa.height - h) / 2 - 10));
  workbenchWin = new BrowserWindow({
    x: x, y: y, width: w, height: h, minWidth: 960, minHeight: 600,
    title: '心理辅导工作台', show: false, resizable: true, maximizable: true, minimizable: true,
    backgroundColor: '#F6F0E6', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false
    }
  });
  try { workbenchWin.setMenu(null); } catch (e) {}
  workbenchWin.loadFile(path.join(__dirname, 'renderer', 'workbench.html'));
  workbenchWin.once('ready-to-show', function () { if (!workbenchWin) return; try { workbenchWin.show(); workbenchWin.focus(); } catch (e) {} });
  workbenchWin.on('closed', function () { workbenchWin = null; applyPinTop(); });
  applyPinTop(); /* 工作台打开期间便签暂不置顶，避免盖住大窗口 */
  return { ok: true };
}

/* ------------------------------------------------------------------ 托盘 */
function createTray() {
  try {
    var iconFile = path.join(__dirname, 'build', 'icon.png');
    if (!fs.existsSync(iconFile)) return;
    var img = nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('心理辅导预约便签');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '显示便签', click: showWindow },
      { label: '打开工作台', click: function () { openWorkbenchWindow(); } },
      { label: '打开设置', click: function () { showWindow(); if (win) win.webContents.send('ui:open-settings'); } },
      { type: 'separator' },
      { label: '退出', click: function () { app.isQuitting = true; app.quit(); } }
    ]));
    tray.on('click', showWindow);
    tray.on('double-click', showWindow);
  } catch (e) { console.error('tray failed', e); }
}

/* ------------------------------------------------------------------ 通知 */
function sendNotification(title, body) {
  if (!Notification.isSupported()) return;
  try {
    var sg = store.settings.signature;
    if (sg && sg.name) title = title + ' · ' + sg.name;
    var n = new Notification({ title: title, body: body, silent: false });
    notifyRefs.add(n);
    n.on('click', function () { showWindow(); });
    n.on('close', function () { notifyRefs.delete(n); });
    n.show();
    setTimeout(function () { notifyRefs.delete(n); }, 120000);
  } catch (e) { console.error('notify failed', e); }
}

/* ------------------------------------------------------------------ 提醒调度 */
var sentMain = new Set();      // "aptId|kind" 当天主提醒已发
var lastRepeat = new Map();    // aptId -> timestamp
var lastDayKey = '';

function slotOf(apt) {
  var slots = store.settings.slots || [];
  for (var i = 0; i < slots.length; i++) if (slots[i].id === apt.slotId) return slots[i];
  return null;
}
function studentLabel(apt) {
  var extra = [apt.grade, apt.cls].filter(Boolean).join('');
  return (apt.name || '未命名') + (extra ? '（' + extra + '）' : '');
}
function tick() {
  var now = new Date();
  var today = ymd(now);
  if (today !== lastDayKey) { lastDayKey = today; sentMain.clear(); lastRepeat.clear(); }
  var nowMin = now.getHours() * 60 + now.getMinutes();
  var r = store.settings.reminders || {};
  var appts = store.appointments || [];
  var tomorrow = ymd(addDays(now, 1));
  var quiet = nowMin < 7 * 60 || nowMin >= 22 * 60;

  // 当天最早一条（按节次开始时间）
  var todayAppts = appts.filter(function (a) { return a.date === today; });
  todayAppts.sort(function (a, b) { return toMin((slotOf(a) || {}).start || '00:00') - toMin((slotOf(b) || {}).start || '00:00'); });
  var firstTodayId = todayAppts.length ? todayAppts[0].id : null;
  // 明天最早一条（前一天提醒只提醒第一个）
  var tomorrowAppts = appts.filter(function (a) { return a.date === tomorrow; });
  tomorrowAppts.sort(function (a, b) { return toMin((slotOf(a) || {}).start || '00:00') - toMin((slotOf(b) || {}).start || '00:00'); });
  var firstTomorrowId = tomorrowAppts.length ? tomorrowAppts[0].id : null;

  appts.forEach(function (apt) {
    if (apt.done) { lastRepeat.delete(apt.id); return; }
    var slot = slotOf(apt);
    var startMin = toMin(slot ? slot.start : '08:00');
    var label = (slot ? slot.name + ' ' + slot.start : '节次已删除') + ' · ' + studentLabel(apt);
    var dueKinds = [];
    var repeatText = '';

    // 前一天提醒（明天有预约）
    if (apt.date === tomorrow && r.prevDay) {
      var okPrev = r.onlyFirstOfDay ? apt.id === firstTomorrowId : true;
      if (okPrev && nowMin >= toMin(r.prevDayTime || '18:00')) dueKinds.push('prev');
    }
    // 当天提醒
    if (apt.date === today) {
      var okFirst = r.onlyFirstOfDay ? apt.id === firstTodayId : true;
      if (okFirst) {
        if (r.dayMorning && nowMin >= toMin(r.dayMorningTime || '07:20')) dueKinds.push('morning');
        if (r.before1h && nowMin >= startMin - 60) dueKinds.push('h1');
        if (r.before10m && nowMin >= startMin - 10) dueKinds.push('m10');
      }
    }
    // 过滤已发
    var fresh = dueKinds.filter(function (k) { return !sentMain.has(apt.id + '|' + k); });
    if (fresh.length) {
      fresh.forEach(function (k) { sentMain.add(apt.id + '|' + k); });
      // 一条通知只发一次；把同一时刻同时到期的其它 kind 也标记
      dueKinds.forEach(function (k) { sentMain.add(apt.id + '|' + k); });
      var extra = fresh.indexOf('prev') >= 0 && apt.date === tomorrow ? '明天有预约：' : '';
      sendNotification('心理辅导提醒', extra + label + ' 还没标记完成');
      return;
    }

    // 重复提醒：已开始但未完成 或 已过期未完成
    var started = (apt.date === today && nowMin >= startMin) || (apt.date < today);
    if (started && (r.repeatMin || 0) > 0 && !quiet) {
      var skip = false;
      if (apt.date === today && r.onlyFirstOfDay && apt.id !== firstTodayId) skip = true;
      if (!skip) {
        var last = lastRepeat.get(apt.id) || 0;
        if (now.getTime() - last >= r.repeatMin * 60000) {
          lastRepeat.set(apt.id, now.getTime());
          var overdue = apt.date < today;
          sendNotification('心理辅导提醒', (overdue ? '已过期还未完成：' : '还没标记完成：') + label);
          if (win && !win.isDestroyed()) win.webContents.send('ui:alert', { id: apt.id });
        }
      }
    }
  });

  tickUnscheduled(now, today, nowMin);
}

/* 未定时预约的高亮提醒：
 * - 记录当天：到「当天下午」时刻提醒一次（若记录时已过该时刻则跳过）
 * - 第二天起：每天 早上 / 下午 / 晚上 各提醒一次；错过多个时段只补最近一个
 * - 直到老师为 TA 安排时间（或删除/改为已定时间）为止 */
function tickUnscheduled(now, today, nowMin) {
  var list = (store.pending || []).slice();
  if (!list.length) return;
  var u = Object.assign({ sameDay: '15:30', morning: '07:20', afternoon: '15:30', evening: '19:30' }, (store.settings.reminders || {}).unsched || {});
  var fired = [];
  list.forEach(function (p) {
    if (!p || !p.id) return;
    var cd = '';
    if (p.createdAt) { var cdt = new Date(p.createdAt); if (!isNaN(cdt.getTime())) cd = ymd(cdt); }
    if (!cd) cd = today;
    if (today < cd) return;
    var key = null;
    if (today === cd) {
      // 当天下午一次
      if (nowMin >= toMin(u.sameDay || '15:30')) key = 'sameday';
    } else {
      var slots = [['evening', toMin(u.evening || '19:30')], ['afternoon', toMin(u.afternoon || '15:30')], ['morning', toMin(u.morning || '07:20')]];
      for (var i = 0; i < slots.length; i++) {
        if (nowMin >= slots[i][1]) { key = slots[i][0]; break; }
      }
    }
    if (!key) return;
    var stamp = today + '|' + key;
    if (p.lastRemind === stamp) return;
    p.lastRemind = stamp;
    fired.push(p);
  });
  if (!fired.length) return;
  try { saveStore(); } catch (e) {}
  var names = fired.slice(0, 3).map(function (p) {
    var g = [p.grade, p.cls].filter(Boolean).join('');
    return (p.name || '未命名') + (g ? '（' + g + '）' : '');
  }).join('、') + (fired.length > 3 ? ' 等 ' + fired.length + ' 条' : '');
  sendNotification('未定时间的预约提醒', '还有 ' + fired.length + ' 条预约没安排时间：' + names + '。点开便签安排时间');
  if (win && !win.isDestroyed()) {
    if (!win.isVisible()) { try { win.showInactive(); } catch (e) {} }
    win.webContents.send('ui:alert', { kind: 'pending', count: fired.length });
  }
}

/* ------------------------------------------------------------------ 节假日联网 */
function parseTimorYear(year) {
  return function (j) {
    if (!j || j.code !== 0 || !j.holiday) throw new Error('timor 返回异常');
    var out = {};
    Object.keys(j.holiday).forEach(function (k) {
      var h = j.holiday[k];
      if (h && h.holiday && h.date) out[h.date] = h.name || '法定节假日';
    });
    if (!Object.keys(out).length) throw new Error('timor 无数据');
    return out;
  };
}
function parseJiejiariapiYear(year) {
  return function (j) {
    if (!Array.isArray(j)) throw new Error('jiejiariapi 返回异常');
    var out = {};
    j.forEach(function (h) { if (h && h.isOffDay && h.day) out[h.day] = h.name || '法定节假日'; });
    if (!Object.keys(out).length) throw new Error('jiejiariapi 无数据');
    return out;
  };
}
function parseHolidayCnYear(year) {
  return function (j) {
    if (!j || !Array.isArray(j.days)) throw new Error('holiday-cn 返回异常');
    var out = {};
    j.days.forEach(function (d) { if (d && d.isOffDay && d.date) out[d.date] = d.name || '法定节假日'; });
    if (!Object.keys(out).length) throw new Error('holiday-cn 无数据');
    return out;
  };
}
/* 国内可直连的兜底源：tool.bitefu.net，一次请求返回全年每日类型（0 上班 / 1 周末 / 2 法定假日） */
function parseBitefuYear(year) {
  return function (j) {
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('bitefu 返回异常');
    var out = {};
    Object.keys(j).forEach(function (k) {
      if (j[k] === 2 || j[k] === '2') {
        var s = String(k);
        if (/^\d{8}$/.test(s)) out[s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8)] = '法定节假日';
      }
    });
    if (!Object.keys(out).length) throw new Error('bitefu 无数据');
    return out;
  };
}
function allDateNums(year) {
  var arr = [];
  for (var m = 1; m <= 12; m++) {
    var dn = new Date(year, m, 0).getDate();
    for (var d = 1; d <= dn; d++) arr.push('' + year + pad(m) + pad(d));
  }
  return arr;
}
function holidaySources(year) {
  return [
    { name: 'timor.tech', url: 'https://timor.tech/api/holiday/year/' + year, parse: parseTimorYear(year), timeout: 4000 },
    { name: 'jiejiariapi', url: 'https://api.jiejiariapi.com/v1/holidays/' + year, parse: parseJiejiariapiYear(year), timeout: 4000 },
    { name: 'holiday-cn', url: 'https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/' + year + '.json', parse: parseHolidayCnYear(year), timeout: 4000 },
    { name: 'bitefu', url: 'https://tool.bitefu.net/jiari/?d=' + allDateNums(year).join(','), parse: parseBitefuYear(year), timeout: 8000 }
  ];
}
async function fetchHolidays(force) {
  var h = store.settings.holidays;
  if (!force && h.allow !== true) return { ok: false, msg: '未允许联网获取节假日数据' };
  var now = new Date();
  var years = Array.from(new Set([now.getFullYear(), now.getFullYear() + 1]));
  var okYears = [], errs = [];
  // 同一年份的多个数据源并行请求，全部等完（最长 7 秒）后合并：详细来源优先，内置数据补齐
  async function oneYear(year) {
    if (holidayFetching[year]) return null;
    holidayFetching[year] = true;
    try {
      var srcs = holidaySources(year);
      var got = [];
      await Promise.all(srcs.map(function (src) {
        return (async function () {
          try {
            var resp = await net.fetch(src.url, { signal: AbortSignal.timeout(src.timeout || 6000), cache: 'no-store' });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            got.push({ name: src.name, map: src.parse(await resp.json()) });
          } catch (e) {
            errs.push(year + ' ' + src.name + ': ' + ((e && e.message) || String(e)));
          }
        })();
      }));
      if (!got.length) return null;
      // 天数少的先合入，天数多的覆盖（避免只有 13 天法定假日的源把完整放假区间盖掉）
      got.sort(function (a, b) { return Object.keys(a.map).length - Object.keys(b.map).length; });
      var merged = {};
      got.forEach(function (g) {
        Object.keys(g.map).forEach(function (d) {
          if (!merged[d]) merged[d] = g.map[d];
          else if ((merged[d] === '法定节假日' || merged[d] === '节假日') && g.map[d] !== '法定节假日') merged[d] = g.map[d];
        });
      });
      return { year: year, map: merged, names: got.map(function (g) { return g.name; }) };
    } finally { delete holidayFetching[year]; }
  }
  var results = await Promise.all(years.map(oneYear));
  results.forEach(function (r) {
    if (!r) return;
    var builtin = BUILTIN_HOLIDAYS[r.year] || {};
    var prev = h.years[r.year] && typeof h.years[r.year] === 'object' ? h.years[r.year] : {};
    var out = Object.assign({}, r.map);
    Object.keys(prev).forEach(function (d) { if (!out[d] || out[d] === '法定节假日' || prev[d] !== '法定节假日') out[d] = prev[d]; });
    Object.keys(builtin).forEach(function (d) { out[d] = builtin[d]; });
    h.years[r.year] = out;
    h.sources[r.year] = r.names.join('/') + (Object.keys(builtin).length ? '+内置' : '');
    okYears.push(r.year);
  });
  if (okYears.length) {
    h.updatedAt = new Date().toISOString();
    saveStore();
    broadcast();
    var srcLabels = Array.from(new Set(okYears.map(function (y) { return h.sources[y]; })));
    return { ok: true, msg: '已更新 ' + okYears.join('、') + ' 年节假日（来源：' + srcLabels.join('；') + '）' };
  }
  var avail = Object.keys(BUILTIN_HOLIDAYS);
  return {
    ok: false,
    msg: '联网获取失败' + (avail.length ? '，已保留内置的 ' + avail.join('、') + ' 年放假安排及本机缓存' : '，已保留本机缓存') + '，不影响使用；网络恢复后可再点“重新获取”。' + (errs.length ? '（' + errs[0] + '）' : '')
  };
}

/* ------------------------------------------------------------------ 外部预约接入（仅本机）
 * 1) 本机 HTTP 接口：POST http://127.0.0.1:47821/api/appointment
 *    - JSON：{ name, grade, cls, gender, level, memo, date?, slot?, text?, token? }
 *    - 纯文本 / { text: "七年级3班张三预约心理辅导" } 会自动识别年级、班级、姓名
 *    - 带合法 date + slot 记为已定时间预约；否则记为「未定时预约」进入待排期并高亮提醒
 * 2) 收件箱文件夹：userData/inbox，放入 .json / .txt 自动导入，处理后移到 processed/
 * 两种方式最终都走 addFromPayload()，供微信转发 / 小程序 / 快捷指令等后续对接。
 */
var apiState = { server: null, running: false, port: 0, error: '', enabled: false };
var inboxScanning = false;

function inboxDir() { return path.join(app.getPath('userData'), 'inbox'); }
function inboxDoneDir() { return path.join(inboxDir(), 'processed'); }
function ensureInbox() { try { fs.mkdirSync(inboxDoneDir(), { recursive: true }); } catch (e) {} }
function apiMeta() {
  var a = (store && store.settings && store.settings.api) || {};
  return {
    enabled: a.enabled !== false, port: +a.port || 47821, tokenSet: !!(a.token && String(a.token).length),
    running: !!apiState.running, activePort: apiState.port || 0, error: apiState.error || '',
    base: apiState.running ? ('http://127.0.0.1:' + apiState.port) : ''
  };
}

/* 从一段转发的文字里粗略识别 年级 / 班级 / 姓名 / 性别；识别结果会填进表单让老师确认 */
function parseTextInfo(text) {
  var raw = String(text || '').replace(/\s+/g, ' ').trim();
  var out = { name: '', grade: '', cls: '', gender: '', memo: raw ? raw.slice(0, 80) : '' };
  if (!raw) return out;
  var opts = (store.settings && store.settings.options) || {};
  var grades = Array.isArray(opts.grades) ? opts.grades.slice() : [];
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
    var cand = segs[s];
    if (!cand) continue;
    for (var k = 0; k < stop.length; k++) cand = cand.split(stop[k]).join('');
    var mm = cand.match(/^[\u4e00-\u9fa5]{2,4}$/);
    if (mm) out.name = mm[0];
  }
  return out;
}

function pickLevelId(v) {
  var ls = (store.settings && store.settings.levels) || [];
  var key = String(v == null ? '' : v).trim();
  for (var i = 0; i < ls.length; i++) if (ls[i].id === key || ls[i].name === key) return ls[i].id;
  return (ls[0] && ls[0].id) || 'low';
}
function resolveSlot(v) {
  if (v === undefined || v === null || v === '') return null;
  var slots = (store.settings && store.settings.slots) || [];
  var key = String(v).trim();
  for (var i = 0; i < slots.length; i++) if (slots[i].id === key || slots[i].name === key) return slots[i];
  return null;
}
function normSource(s) { s = String(s || '').trim(); return ['manual', 'import', 'api', 'inbox', 'wechat', 'miniapp'].indexOf(s) >= 0 ? s : 'api'; }

function addFromPayload(payload, sourceDefault) {
  if (typeof payload === 'string') payload = { text: payload };
  if (Array.isArray(payload)) payload = payload[0] && typeof payload[0] === 'object' ? payload[0] : {};
  if (!payload || typeof payload !== 'object') return { ok: false, error: '请求内容需要是 JSON 对象或文本' };
  var info = {
    name: payload.name || payload.student || payload.studentName || '',
    grade: payload.grade || '', cls: payload.cls || payload.class || payload.className || '',
    gender: payload.gender || payload.sex || '', level: payload.level || '',
    memo: payload.memo || payload.note || payload.remark || '',
    fields: []
  };
  if (Array.isArray(payload.fields)) {
    info.fields = payload.fields.filter(function (f) { return f && typeof f === 'object'; }).slice(0, 8).map(function (f) { return { label: String(f.label || '').slice(0, 20), value: String(f.value || '').slice(0, 120) }; });
  }
  var text = payload.text || payload.message || payload.content || '';
  if (text) {
    var parsed = parseTextInfo(text);
    if (!info.name) info.name = parsed.name;
    if (!info.grade) info.grade = parsed.grade;
    if (!info.cls) info.cls = parsed.cls;
    if (!info.gender) info.gender = parsed.gender;
    if (!info.memo) info.memo = parsed.memo;
  }
  info.name = String(info.name || '').trim().slice(0, 20);
  info.grade = String(info.grade || '').trim().slice(0, 20);
  info.cls = String(info.cls || '').trim().slice(0, 20);
  if (!info.name) return { ok: false, error: '没有识别到学生姓名，请在 name 字段填写，或把文字改成“七年级3班张三预约心理辅导”这样的格式' };
  info.gender = /男/.test(String(info.gender)) ? '男' : (/女/.test(String(info.gender)) ? '女' : '');
  info.level = pickLevelId(info.level);
  info.memo = String(info.memo || '').trim().slice(0, 120);
  var source = normSource(payload.source || sourceDefault);
  var date = String(payload.date || '').trim();
  var slot = resolveSlot(payload.slot || payload.slotId);
  var hasTiming = !!(date || payload.slot || payload.slotId);
  if (hasTiming && !(/^\d{4}-\d{2}-\d{2}$/.test(date) && parseYmd(date) && slot)) {
    return { ok: false, error: '已提供 date / slot 但无法排期：date 需为 YYYY-MM-DD，slot 可为节次 id 或名称（如 第2节）；两者都不带则自动记为未定时。' };
  }
  var nowIso = new Date().toISOString();
  var item, kind;
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && parseYmd(date) && slot) {
    var rule = ['once', 'weekly', 'biweekly'].indexOf(payload.repeatRule) >= 0 ? payload.repeatRule : 'once';
    item = {
      id: uid(), done: false, doneAt: null, createdAt: nowIso, nextId: null, prevId: null,
      name: info.name, grade: info.grade, cls: info.cls, gender: info.gender, level: info.level,
      date: date, slotId: slot.id, repeatRule: rule, memo: info.memo, fields: info.fields, source: source
    };
    store.appointments = store.appointments || [];
    store.appointments.push(item);
    kind = 'appointment';
  } else {
    item = {
      id: uid(), name: info.name, grade: info.grade, cls: info.cls, gender: info.gender, level: info.level,
      memo: info.memo, fields: info.fields, createdAt: nowIso, source: source
    };
    store.pending = store.pending || [];
    store.pending.push(item);
    kind = 'pending';
  }
  saveStore();
  broadcast();
  if (kind === 'pending') {
    try { sendNotification('收到新的预约信息（未定时）', studentLabel(item) + ' 还没安排时间，点开便签安排'); } catch (e) {}
    if (win && !win.isDestroyed()) win.webContents.send('ui:alert', { kind: 'pending', count: 1 });
  } else {
    try { sendNotification('收到新的预约信息', studentLabel(item) + ' · ' + date + ' ' + slot.name); } catch (e) {}
  }
  setTimeout(tick, 300);
  return { ok: true, kind: kind, item: item };
}

function startApiServer() {
  stopApiServer();
  var a = (store.settings && store.settings.api) || {};
  if (a.enabled === false) return;
  var port = Math.max(1024, Math.min(65535, +a.port || 47821));
  apiState.enabled = true; apiState.error = '';
  var srv = http.createServer(function (req, res) {
    function send(code, obj) {
      var body = code === 204 ? '' : JSON.stringify(obj);
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Api-Token', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
      res.end(body);
    }
    if (req.method === 'OPTIONS') { send(204, {}); return; }
    var u = String(req.url || '').split('?')[0].replace(/\/+$/, '') || '/';
    if (req.method === 'GET' && (u === '/api/ping' || u === '/ping' || u === '/')) { send(200, { ok: true, app: '心理辅导预约便签', version: app.getVersion(), endpoints: ['POST /api/appointment'] }); return; }
    if (req.method === 'POST' && (u === '/api/appointment' || u === '/api/pending' || u === '/api/import')) {
      var chunks = [], size = 0, tooBig = false;
      req.on('data', function (c) { size += c.length; if (size > 64 * 1024) { tooBig = true; return; } chunks.push(c); });
      req.on('end', function () {
        if (tooBig) { send(413, { ok: false, error: '内容过大（上限 64KB）' }); return; }
        var raw = Buffer.concat(chunks).toString('utf8').trim();
        var payload = {};
        if (raw) { try { payload = JSON.parse(raw); if (typeof payload === 'string') payload = { text: payload }; } catch (e) { payload = { text: raw }; } }
        if (!payload || typeof payload !== 'object') payload = { text: String(payload) };
        var tok = a.token && String(a.token);
        if (tok && String(payload.token || '') !== tok && String(req.headers['x-api-token'] || '') !== tok) { send(401, { ok: false, error: 'token 不正确' }); return; }
        try {
          var r = addFromPayload(payload, payload.source || 'api');
          send(r.ok ? 200 : 400, r);
        } catch (err) { send(500, { ok: false, error: String(err && err.message || err) }); }
      });
      return;
    }
    send(404, { ok: false, error: '接口不存在：GET /api/ping 或 POST /api/appointment' });
  });
  srv.on('error', function (e) {
    apiState.running = false; apiState.port = 0;
    apiState.error = (e && e.code === 'EADDRINUSE') ? ('端口 ' + port + ' 已被占用，请在设置里换一个端口') : String((e && e.message) || e);
    broadcast();
  });
  srv.listen(port, '127.0.0.1', function () { apiState.running = true; apiState.port = port; apiState.error = ''; broadcast(); });
  apiState.server = srv;
}
function stopApiServer() {
  if (apiState.server) { try { apiState.server.close(); } catch (e) {} apiState.server = null; }
  apiState.running = false; apiState.port = 0;
}

/* 收件箱：把 .json / .txt 丢进 userData/inbox，自动导入后移到 processed/ */
function scanInbox() {
  if (inboxScanning) return;
  var dir = inboxDir();
  var names;
  try { ensureInbox(); names = fs.readdirSync(dir); } catch (e) { return; }
  var files = names.filter(function (n) {
    if (n === 'processed' || n.charAt(0) === '.') return false;
    var full = path.join(dir, n);
    try { return fs.statSync(full).isFile() && /\.(json|txt)$/i.test(n); } catch (e) { return false; }
  });
  if (!files.length) return;
  inboxScanning = true;
  files.forEach(function (n) {
    var full = path.join(dir, n);
    var content = '';
    try { content = fs.readFileSync(full, 'utf8'); } catch (e) { return; }
    var payload;
    if (/\.json$/i.test(n)) { try { payload = JSON.parse(content); } catch (e) { payload = { text: content }; } }
    else payload = { text: content };
    var res;
    try { res = addFromPayload(payload, 'inbox'); } catch (e) { res = { ok: false, error: String(e && e.message || e) }; }
    var stamp = Date.now();
    var dest = path.join(inboxDoneDir(), (res && res.ok ? 'ok-' : 'failed-') + stamp + '-' + n);
    try {
      fs.writeFileSync(dest + '.result.json', JSON.stringify(res, null, 2), 'utf8');
      fs.unlinkSync(full);
    } catch (e) { console.error('inbox move failed', e); }
  });
  inboxScanning = false;
}
var inboxWatcher = null, inboxTimer = null;
function startInboxWatcher() {
  ensureInbox();
  scanInbox();
  try {
    if (inboxWatcher) inboxWatcher.close();
    inboxWatcher = fs.watch(inboxDir(), function () { clearTimeout(inboxTimer); inboxTimer = setTimeout(scanInbox, 700); });
  } catch (e) { console.error('inbox watch failed', e); }
}

/* ------------------------------------------------------------------ 锁定密码 */
function hashPw(pw, salt) {
  salt = salt || crypto.randomBytes(12).toString('hex');
  var hash = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return salt + '$' + hash;
}
function checkPw(pw, stored) {
  if (!stored) return true;
  var p = stored.split('$');
  if (p.length !== 2) return false;
  try {
    var h = crypto.scryptSync(String(pw), p[0], 32).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(p[1], 'hex'));
  } catch (e) { return false; }
}
/* 一次性应急恢复码：12 位易读字符，分组 XXXX-XXXX-XXXX，仅哈希存本机 */
function genRecoveryCode() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '', bytes = crypto.randomBytes(12);
  for (var i = 0; i < 12; i++) out += chars[bytes[i] % chars.length];
  return out.slice(0, 4) + '-' + out.slice(4, 8) + '-' + out.slice(8, 12);
}
function newRecoveryHash() {
  var code = genRecoveryCode();
  store.settings.lock.recoveryHash = hashPw(code);
  store.settings.lock.recoveryAt = Date.now();
  store.settings.lock.recoveryFails = 0;
  store.settings.lock.recoveryBlockUntil = 0;
  return code;
}

/* ------------------------------------------------------------------ IPC */
/* ------------------------------------------------------------------ 预约记录统计导出 Excel（.xlsx，自包含无第三方依赖） */
function xlsxXmlEsc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}
function xlsxCol(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function xlsxSheet(rows, widths, filterRef, freeze) {
  var xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  if (freeze) xml += '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
  else xml += '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  if (widths && widths.length) {
    xml += '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>';
  }
  xml += '<sheetData>';
  rows.forEach(function (row, ri) {
    if (!row || !row.length) return;
    var r = ri + 1;
    xml += '<row r="' + r + '">';
    row.forEach(function (cell, ci) {
      if (cell === null || cell === undefined) return;
      var ref = xlsxCol(ci + 1) + r;
      var style = cell.s ? ' s="' + cell.s + '"' : '';
      var v = cell.v;
      if (v === '' || v === null || v === undefined) { if (style) xml += '<c r="' + ref + '"' + style + '/>'; return; }
      if (typeof v === 'number' && isFinite(v)) xml += '<c r="' + ref + '"' + style + '><v>' + v + '</v></c>';
      else xml += '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + xlsxXmlEsc(v) + '</t></is></c>';
    });
    xml += '</row>';
  });
  xml += '</sheetData>';
  if (filterRef) xml += '<autoFilter ref="' + filterRef + '"/>';
  return xml + '</worksheet>';
}
var XLSX_CRC_TABLE = (function () {
  var t = [], n, k, c;
  for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function xlsxCrc32(buf) {
  var c = 0xFFFFFFFF;
  for (var i = 0; i < buf.length; i++) c = XLSX_CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
/* 生成标准 ZIP：本地文件头 + 中央目录 + 结束记录（数据用 deflate） */
function xlsxZip(files) {
  var zlib = require('zlib');
  var now = new Date();
  var dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  var dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  var parts = [], central = [], offset = 0;
  files.forEach(function (f) {
    var name = Buffer.from(f.name, 'utf8');
    var raw = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8');
    var comp = zlib.deflateRawSync(raw);
    var crc = xlsxCrc32(raw);
    var lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, name, comp);
    var ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10); ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(0x20, 38); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += lh.length + name.length + comp.length;
  });
  var cdSize = central.reduce(function (n, b) { return n + b.length; }, 0);
  var end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat(parts.concat(central, [end]));
}
/* ------------------------------------------------------------------ 辅导记录卡（Word .docx，按学校模板回填） */
/* 读取 zip（docx/xlsx 本质是 zip）：返回 [{name, data}]，保持原顺序 */
function xlsxUnzip(buf) {
  var zlib = require('zlib');
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('不是有效的 docx 文件');
  var eo = -1;
  for (var i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eo = i; break; }
  }
  if (eo < 0) throw new Error('不是有效的 zip / docx 文件');
  var cnt = buf.readUInt16LE(eo + 10);
  var off = buf.readUInt32LE(eo + 16);
  var out = [];
  for (var n = 0; n < cnt; n++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) throw new Error('压缩包目录损坏');
    var method = buf.readUInt16LE(off + 10);
    var csize = buf.readUInt32LE(off + 20);
    var nlen = buf.readUInt16LE(off + 28), elen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    var lo = buf.readUInt32LE(off + 42);
    var name = buf.slice(off + 46, off + 46 + nlen).toString('utf8');
    off += 46 + nlen + elen + clen;
    if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) throw new Error('压缩包文件头损坏');
    var ln = buf.readUInt16LE(lo + 26), le = buf.readUInt16LE(lo + 28);
    var ds = lo + 30 + ln + le;
    var raw = buf.slice(ds, ds + csize);
    var data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = zlib.inflateRawSync(raw);
    else throw new Error('不支持的压缩方式：' + method);
    out.push({ name: name, data: data });
  }
  return out;
}
function docxEsc(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function docxDecode(s) {
  return String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function docxCellText(cellXml) {
  var s = '', re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, m;
  while ((m = re.exec(cellXml))) s += m[1];
  return docxDecode(s);
}
/* 把单元格内容替换为 text（支持 \n 换行），保留原单元格边框/合并/对齐与字体格式 */
function docxSetCell(cellXml, text, sz) {
  text = text == null ? '' : String(text);
  var szv = String(sz || 21);
  var openM = cellXml.match(/^<w:tc(?:\s[^>]*)?>/);
  if (!openM) return cellXml;
  var inner = cellXml.slice(openM[0].length, cellXml.length - '</w:tc>'.length);
  var tcPr = '';
  var tm = inner.match(/^\s*<w:tcPr>[\s\S]*?<\/w:tcPr>/);
  if (tm) { tcPr = tm[0]; inner = inner.slice(tm[0].length); }
  var pPr = '', rPr = '';
  var pm = inner.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/);
  if (pm) {
    var pp = pm[0].match(/<w:pPr>[\s\S]*?<\/w:pPr>/); if (pp) pPr = pp[0];
    var rm = pm[0].match(/<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/);
    if (rm) { var rp = rm[0].match(/<w:rPr>[\s\S]*?<\/w:rPr>/); if (rp) rPr = rp[0]; }
  }
  /* 模板的行距是 2 倍（留手写空间），电脑打字回填时收紧为 1.15 倍、字号小四→五号，避免一两段话就挤到第二页 */
  if (pPr) {
    if (/<w:spacing\s[^>]*\/>/.test(pPr)) pPr = pPr.replace(/<w:spacing\s[^>]*\/>/, '<w:spacing w:line="280" w:lineRule="auto"/>');
    else pPr = pPr.replace('</w:pPr>', '<w:spacing w:line="280" w:lineRule="auto"/></w:pPr>');
  } else pPr = '<w:pPr><w:spacing w:line="280" w:lineRule="auto"/></w:pPr>';
  if (!rPr) rPr = '<w:rPr><w:rFonts w:ascii="宋体" w:hAnsi="宋体" w:eastAsia="宋体"/><w:sz w:val="' + szv + '"/><w:szCs w:val="' + szv + '"/></w:rPr>';
  else {
    if (/<w:sz\s+w:val="\d+"\s*\/>/.test(rPr)) rPr = rPr.replace(/<w:sz\s+w:val="\d+"\s*\/>/g, '<w:sz w:val="' + szv + '"/>');
    else rPr = rPr.replace('</w:rPr>', '<w:sz w:val="' + szv + '"/></w:rPr>');
    if (/<w:szCs\s+w:val="\d+"\s*\/>/.test(rPr)) rPr = rPr.replace(/<w:szCs\s+w:val="\d+"\s*\/>/g, '<w:szCs w:val="' + szv + '"/>');
    else rPr = rPr.replace('</w:rPr>', '<w:szCs w:val="' + szv + '"/></w:rPr>');
  }
  var run = '';
  if (text !== '') {
    text.replace(/\r\n?/g, '\n').split('\n').forEach(function (line, i) {
      if (i) run += '<w:br/>';
      run += '<w:t xml:space="preserve">' + docxEsc(line) + '</w:t>';
    });
    run = '<w:r>' + rPr + run + '</w:r>';
  }
  return openM[0] + tcPr + '<w:p>' + pPr + run + '</w:p></w:tc>';
}
function docxMarkSelected(old) { return '√' + String(old || ''); }
function docxMarkOther(old, other) {
  old = String(old || '');
  var base = old.replace(/[:：]?\s*[_＿]+/g, '').replace(/[:：]\s*$/, '');
  if (other === undefined || other === null || other === '') return '√' + base;
  return '√' + base + '：' + String(other);
}
function recordOptionRows(rows, rowIdx, cells, opts, selectedIds, otherText, otherId) {
  rows[rowIdx] = rows[rowIdx] || {};
  opts.forEach(function (o, i) {
    var on = selectedIds.indexOf(o.id) >= 0;
    var ci = cells[i];
    if (!on) return;
    if (o.id === otherId) rows[rowIdx][ci] = function (old) { return docxMarkOther(old, otherText); };
    else rows[rowIdx][ci] = function (old) { return docxMarkSelected(old); };
  });
}
/* 通用回填：读模板 docx → 按「行/单元格」替换表格内容 → 写回 zip。
 * rows: { 行号: { 单元格序号: 文本 | function(oldText){return 新文本;} } }；单元格的值是函数时按原文字做勾选等加工。
 * compMin: 行高（twips）达到该值的行按 0.85 压缩，以免打字回填后挤到第二页（0 表示不压缩）。 */
function docxFillBody(tplFile, rows, minRows, compMin) {
  var tplPath = path.join(__dirname, 'assets', 'templates', tplFile);
  var files = xlsxUnzip(fs.readFileSync(tplPath));
  var docEntry = null;
  files.forEach(function (f) { if (f.name === 'word/document.xml') docEntry = f; });
  if (!docEntry) throw new Error('模板缺少 word/document.xml');
  var xml = docEntry.data.toString('utf8');
  var tblM = xml.match(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/);
  if (!tblM) throw new Error('模板里找不到记录表格');
  var ri = -1;
  var newTbl = tblM[0].replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g, function (rowXml) {
    ri++;
    var rm = rows[ri]; if (!rm) return rowXml;
    var ci = -1;
    return rowXml.replace(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g, function (cellXml) {
      ci++;
      if (!Object.prototype.hasOwnProperty.call(rm, ci)) return cellXml;
      var val = rm[ci];
      if (typeof val === 'function') { var fv = val; val = fv(docxCellText(cellXml)); return docxSetCell(cellXml, val, fv.small ? 18 : 21); }
      return docxSetCell(cellXml, val);
    });
  });
  if (ri < minRows) throw new Error('模板结构与预期不一致（' + tplFile + '）');
  if (compMin) {
    newTbl = newTbl.replace(/<w:trHeight\s+w:val="(\d+)"\s*\/>/g, function (all, v) {
      v = +v;
      return v >= compMin ? '<w:trHeight w:val="' + Math.round(v * 0.85) + '"/>' : all;
    });
  }
  xml = xml.replace(tblM[0], function () { return newTbl; });
  // 表格后的尾随空段落压到最小高度（原模板空段落会因网格行高把整页挤出空白第 2 页）
  xml = xml.replace(/(<\/w:tbl>\s*)<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/, function (all, head) {
    return head + '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:snapToGrid w:val="0"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>';
  });
  docEntry.data = Buffer.from(xml, 'utf8');
  return xlsxZip(files);
}
/* 多表格 docx 回填 + 动态增行（用于《学生心理危机预警登记表》表0 + 续表，以及超 4 行自动追加） */
function docxFillTables(tplFile, specs, compMin) {
  var tplPath = path.join(__dirname, 'assets', 'templates', tplFile);
  var files = xlsxUnzip(fs.readFileSync(tplPath));
  var docEntry = null;
  files.forEach(function (f) { if (f.name === 'word/document.xml') docEntry = f; });
  if (!docEntry) throw new Error('模板缺少 word/document.xml');
  var xml = docEntry.data.toString('utf8');
  var ti = -1;
  var trRe = /<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g;
  function expandAt(tblXml, at, count) {
    if (!(count > 0)) return tblXml;
    var target = null, k = 0;
    tblXml = tblXml.replace(trRe, function (rowXml) { if (k++ === at) target = rowXml; return rowXml; });
    if (!target) return tblXml;
    var extra = '', n = 0;
    while (n++ < count) extra += target;
    k = 0;
    return tblXml.replace(trRe, function (rowXml) { return rowXml + (k++ === at ? extra : ''); });
  }
  function compress(tblXml) {
    return tblXml.replace(/<w:trHeight\s+w:val="(\d+)"\s*\/>/g, function (all, v) {
      v = +v; return v >= compMin ? '<w:trHeight w:val="' + Math.round(v * 0.85) + '"/>' : all;
    });
  }
  xml = xml.replace(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g, function (tblXml) {
    ti++;
    var spec = specs[ti];
    if (!spec) return tblXml;
    (spec.expand || []).slice().sort(function (a, b) { return b.at - a.at; }).forEach(function (ex) {
      tblXml = expandAt(tblXml, ex.at, ex.count);
    });
    var rows = spec.rows || {}, ri = -1;
    var newTbl = tblXml.replace(trRe, function (rowXml) {
      ri++;
      var rm = rows[ri]; if (!rm) return rowXml;
      var ci = -1;
      return rowXml.replace(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g, function (cellXml) {
        ci++;
        if (!Object.prototype.hasOwnProperty.call(rm, ci)) return cellXml;
        var val = rm[ci];
        if (typeof val === 'function') { var fv = val; val = fv(docxCellText(cellXml)); return docxSetCell(cellXml, val, fv.small ? 18 : 21); }
        return docxSetCell(cellXml, val);
      });
    });
    if (spec.minRows && ri < spec.minRows) throw new Error('模板结构与预期不一致（' + tplFile + ' 表' + ti + '）');
    return compMin ? compress(newTbl) : newTbl;
  });
  xml = xml.replace(/(<\/w:tbl>\s*)<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/, function (all, head) {
    return head + '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:snapToGrid w:val="0"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>';
  });
  docEntry.data = Buffer.from(xml, 'utf8');
  return xlsxZip(files);
}
/* 把单元格里的 □ 勾成 √（用于联席会议记录表这类自带方框的模板） */
function docxTick(old) { return String(old || '').replace(/[□☐]/g, '√'); }
function docxTickOther(old, other) {
  old = String(old || '');
  var base = old.replace(/[□☐]/g, '√').replace(/[:：]?\s*[_＿]+(\s*[_＿]+)*/g, '').replace(/[:：]\s*$/, '').replace(/\s+$/, '');
  if (other === undefined || other === null || other === '') return base;
  return base + '：' + String(other);
}
/* 按学校模板（assets/templates/record-first.docx / record-follow.docx）生成回填好的 Word */
function fillRecordDocx(rec) {
  /* 合并卡后按咨询次数决定模板：第 1 次用首次记录卡模板，第 2 次及以后用追踪跟进卡模板；旧数据仍按 type 兼容 */
  var isFollow = rec.type === 'follow' || (parseInt(rec.sessionNo, 10) || 1) > 1;
  var tpl = isFollow ? 'record-follow.docx' : 'record-first.docx';
  var dp = String(rec.date || '').split('-');
  var Y = dp[0] || '', M = dp[1] ? String(+dp[1]) : '', D = dp[2] ? String(+dp[2]) : '';
  var sdp = String(rec.signDate || '').split('-');
  var SY = sdp[0] || '', SM = sdp[1] ? String(+sdp[1]) : '', SD = sdp[2] ? String(+sdp[2]) : '';
  function tpart(t, i) { var p = String(t || '').split(':'); return p[i] || ''; }
  var rows = {};
  var name = rec.studentName || '', gender = rec.gender || '', age = rec.age || '', cls = rec.cls || '';
  var headTeacher = rec.headTeacher || '', health = rec.health || '', counselor = rec.counselor || '';
  var duration = rec.duration || (rec.durationMin ? rec.durationMin + '分钟' : '');
  var sessionNo = rec.sessionNo || 1;
  var identity = (function () { var a = [rec.identity || 'student']; return a; })();
  var method = [rec.method || 'face'];
  var help = Array.isArray(rec.helpSource) ? rec.helpSource.slice() : [];
  var problems = Array.isArray(rec.problemTypes) ? rec.problemTypes.slice() : [];
  var identityOpts = [{ id: 'student' }, { id: 'teacher' }, { id: 'parent' }, { id: 'other' }];
  var methodOpts = [{ id: 'face' }, { id: 'phone' }, { id: 'online' }, { id: 'other' }];
  var helpOpts = [{ id: 'active' }, { id: 'teacher' }, { id: 'classmate' }, { id: 'parent' }, { id: 'other' }];
  var problemOpts = [{ id: 'academic' }, { id: 'adolescent' }, { id: 'emotion' }, { id: 'interpersonal' }, { id: 'adaptation' }, { id: 'family' }, { id: 'behavior' }, { id: 'crisis' }, { id: 'sleep' }, { id: 'career' }, { id: 'personality' }, { id: 'teacherStudent' }, { id: 'anxiety' }, { id: 'depression' }, { id: 'other' }];
  var severityOpts = [{ id: 'general' }, { id: 'serious' }, { id: 'neurosis' }, { id: 'mental' }];
  var situationOpts = [{ id: 'normal' }, { id: 'disorder' }, { id: 'urgent' }, { id: 'danger' }];
  var adviceOpts = [{ id: 'end' }, { id: 'continue' }, { id: 'observe' }, { id: 'refer' }];

  rows[1] = { 1: name, 3: gender, 5: age, 7: cls };
  rows[2] = { 1: headTeacher, 3: health, 5: counselor, 7: duration };
  rows[3] = { 1: '第 ' + sessionNo + ' 次' };
  recordOptionRows(rows, 3, [3, 4, 5, 6], identityOpts, identity, rec.identityOther, 'other');
  recordOptionRows(rows, 4, [1, 2, 3, 4], methodOpts, method, rec.methodOther, 'other');

  if (!isFollow) {
    rows[0] = { 0: Y, 2: M, 4: D };
    var slotName = String(rec.slotName || '').trim();
    if (/^第\s*[0-9一二三四五六七八九十]+\s*节$/.test(slotName)) slotName = slotName.replace(/^第\s*|\s*节$/g, '');
    rows[0][6] = slotName;
    rows[4][6] = rec.phone || '';
    rows[5] = { 1: rec.chiefComplaint || '' };
    rows[6] = { 1: rec.priorAssessment || '' };
    rows[7] = { 1: rec.assessment || '' };
    rows[8] = { 1: rec.selfNarrative || '' };
    rows[9] = { 1: rec.analysis || '' };
    rows[10] = { 1: rec.process || '' };
    rows[11] = { 1: rec.effect || '' };
    recordOptionRows(rows, 12, [1, 2, 3, 4, 5], helpOpts, help, rec.helpOther, 'other');
    recordOptionRows(rows, 13, [1, 2, 3, 4, 5], problemOpts.slice(0, 5), problems, rec.problemOther, 'other');
    recordOptionRows(rows, 14, [1, 2, 3, 4, 5], problemOpts.slice(5, 10), problems, rec.problemOther, 'other');
    recordOptionRows(rows, 15, [1, 2, 3, 4], problemOpts.slice(10, 14), problems, rec.problemOther, 'other');
    rows[15][5] = function (old) {
      if (problems.indexOf('other') < 0) return old;
      var base = String(old || '').replace(/^\s*\d+\s*[.、:：]\s*/, '').replace(/[:：]?\s*[_＿]+/g, '').replace(/[:：]\s*$/, '');
      return '√' + base + (rec.problemOther ? '：' + rec.problemOther : '');
    };
    rows[15][5].small = true;
    recordOptionRows(rows, 16, [1, 2, 3, 4], severityOpts, [rec.severity || ''], '', '');
    recordOptionRows(rows, 17, [1, 2, 3, 4], situationOpts, [rec.situation || ''], '', '');
    recordOptionRows(rows, 18, [1, 2, 3, 4], adviceOpts, [rec.advice || ''], '', '');
    /* 签名栏保留空白：不在 Word 里填任何名字，打印后由心理老师亲笔签名 */
    rows[19] = {};
    rows[20] = { 3: SY, 5: SM, 7: SD };
  } else {
    rows[0] = { 0: Y, 2: M, 4: D, 6: tpart(rec.start, 0), 8: tpart(rec.start, 1), 10: tpart(rec.end, 0), 12: tpart(rec.end, 1) };
    rows[4][6] = rec.memo || '';
    rows[5] = { 1: rec.selfNarrative || '' };
    rows[6] = { 1: rec.analysis || '' };
    rows[7] = { 1: rec.process || '' };
    rows[8] = { 1: rec.effect || '' };
    rows[9] = { 1: rec.homework || '' };
    rows[10] = { 1: rec.nextPlan || '' };
    recordOptionRows(rows, 11, [1, 2, 3, 4], adviceOpts, [rec.advice || ''], '', '');
    rows[12] = {};
    rows[13] = { 3: SY, 5: SM, 7: SD };
  }

  return docxFillBody(tpl, rows, isFollow ? 13 : 20, 650);
}
/* 按《家校共育记录卡》（family-school.docx）或《联席会议记录表》（joint-meeting.docx）生成回填好的 Word */
function fillHomeDocx(rec) {
  var isJoint = rec.type === 'joint';
  var dp = String(rec.date || '').split('-');
  var Y = dp[0] || '', M = dp[1] ? String(+dp[1]) : '', D = dp[2] ? String(+dp[2]) : '';
  var sdp = String(rec.signDate || '').split('-');
  var SY = sdp[0] || '', SM = sdp[1] ? String(+sdp[1]) : '', SD = sdp[2] ? String(+sdp[2]) : '';
  var rows = {};
  var identityOpts = [{ id: 'student' }, { id: 'teacher' }, { id: 'parent' }, { id: 'other' }];
  var methodOpts = [{ id: 'face' }, { id: 'phone' }, { id: 'online' }, { id: 'other' }];
  var helpOpts = [{ id: 'active' }, { id: 'teacher' }, { id: 'classmate' }, { id: 'parent' }, { id: 'other' }];
  var problemOpts = [{ id: 'academic' }, { id: 'adolescent' }, { id: 'emotion' }, { id: 'interpersonal' }, { id: 'adaptation' }, { id: 'family' }, { id: 'behavior' }, { id: 'crisis' }, { id: 'sleep' }, { id: 'career' }, { id: 'personality' }, { id: 'teacherStudent' }, { id: 'anxiety' }, { id: 'depression' }, { id: 'other' }];
  var adviceOpts = [{ id: 'end' }, { id: 'continue' }, { id: 'observe' }, { id: 'refer' }];
  var problems = Array.isArray(rec.problemTypes) ? rec.problemTypes.slice() : [];

  if (!isJoint) {
    rows[0] = { 0: Y, 2: M, 4: D, 6: hmPart(rec.start, 0), 8: hmPart(rec.start, 1), 10: hmPart(rec.end, 0), 12: hmPart(rec.end, 1) };
    rows[1] = { 1: rec.studentName || '', 3: rec.gender || '', 5: rec.age || '', 7: rec.cls || '' };
    rows[2] = { 1: rec.headTeacher || '', 3: rec.health || '', 5: rec.counselor || '', 7: rec.duration || '' };
    rows[3] = { 3: rec.familyCount || '', 5: rec.headPresent === 'yes' ? '在场' : (rec.headPresent === 'no' ? '不在场' : '') };
    rows[4] = { 1: '第 ' + (rec.sessionNo || 1) + ' 次' };
    recordOptionRows(rows, 4, [3, 4, 5, 6], identityOpts, [rec.identity || 'student'], rec.identityOther, 'other');
    recordOptionRows(rows, 5, [1, 2, 3, 4], methodOpts, [rec.method || 'face'], rec.methodOther, 'other');
    rows[5] = rows[5] || {}; rows[5][6] = rec.phone || '';
    rows[6] = { 1: rec.narrative || '' };
    rows[7] = { 1: rec.analysis || '' };
    rows[8] = { 1: rec.process || '' };
    rows[9] = { 1: rec.effect || '' };
    recordOptionRows(rows, 10, [1, 2, 3, 4, 5], helpOpts, rec.helpSource || [], rec.helpOther, 'other');
    recordOptionRows(rows, 11, [1, 2, 3, 4, 5], problemOpts.slice(0, 5), problems, rec.problemOther, 'other');
    recordOptionRows(rows, 12, [1, 2, 3, 4, 5], problemOpts.slice(5, 10), problems, rec.problemOther, 'other');
    recordOptionRows(rows, 13, [1, 2, 3, 4], problemOpts.slice(10, 14), problems, rec.problemOther, 'other');
    rows[13][5] = function (old) {
      if (problems.indexOf('other') < 0) return old;
      var base = String(old || '').replace(/^\s*\d+\s*[.、:：]\s*/, '').replace(/[:：]?\s*[_＿]+/g, '').replace(/[:：]\s*$/, '');
      return '√' + base + (rec.problemOther ? '：' + rec.problemOther : '');
    };
    rows[13][5].small = true;
    recordOptionRows(rows, 14, [1, 2, 3, 4], adviceOpts, [rec.advice || ''], '', '');
    rows[15] = {}; // 辅导老师签名栏留空，打印后亲笔签名
    rows[16] = { 3: SY, 5: SM, 7: SD };
    return docxFillBody('family-school.docx', rows, 16, 600);
  }

  /* 联席会议记录表：班级拆成“年级 + 级”和“班号 + 班”两格 */
  var sc = splitClsText(rec.cls);
  rows[0] = { 3: rec.studentName || '', 5: rec.gender || '', 7: rec.age || '' };
  rows[1] = { 2: sc.grade.replace(/年级$/, '').replace(/级$/, ''), 4: sc.cls.replace(/班$/, '') };
  rows[2] = {};
  if (rec.accommodation === 'full') rows[2][2] = docxTick;
  else if (rec.accommodation === 'half') rows[2][3] = docxTick;
  else if (rec.accommodation === 'day') rows[2][4] = docxTick;
  rows[3] = {};
  var studyMap = { excellent: 2, good: 3, pass: 4, fail: 5 };
  if (studyMap[rec.study]) rows[3][studyMap[rec.study]] = docxTick;
  rows[4] = {};
  if (rec.healthState === 'normal') rows[4][2] = docxTick;
  if (rec.healthState === 'ill' || rec.illness) rows[4][3] = '疾病：' + (rec.illness || '');
  /* 出席人员：没出席则写“无” */
  rows[5] = {};
  var pa = Array.isArray(rec.parentAttend) ? rec.parentAttend : [];
  if (pa.indexOf('parents') >= 0) rows[5][2] = docxTick;
  if (pa.indexOf('father') >= 0) rows[5][3] = docxTick;
  if (pa.indexOf('mother') >= 0) rows[5][4] = docxTick;
  if (pa.indexOf('guardian') >= 0) rows[5][5] = function (old) { return docxTickOther(old, rec.parentOther); };
  if (!pa.length) rows[5][2] = function () { return '无'; };
  rows[6] = { 2: rec.attHeadTeacher || '', 4: rec.attPsy || '', 6: rec.attSubject || '' };
  rows[7] = { 2: rec.attGrade || '', 4: rec.attMoral || '', 6: rec.attVice || '' };
  rows[9] = {}; var mm = { married: 1, divorced: 2, remarried: 3, separated: 4, longDistance: 5 }; if (mm[rec.marriage]) rows[9][mm[rec.marriage]] = docxTick;
  rows[10] = {}; var cm = { close: 1, conflict: 2, distant: 3 }; if (cm[rec.parentChild]) rows[10][cm[rec.parentChild]] = docxTick;
  rows[15] = { 0: rec.content || '' };
  var wd = '';
  if (isYmd(rec.date)) { var dt = new Date(+rec.date.slice(0, 4), +rec.date.slice(5, 7) - 1, +rec.date.slice(8, 10)); if (!isNaN(dt.getTime())) wd = WEEK_CN[dt.getDay()]; }
  rows[12] = { 2: Y, 4: M, 6: D, 9: wd };
  rows[13] = { 2: hmPart(rec.start, 0), 4: hmPart(rec.start, 1), 7: hmPart(rec.end, 0), 9: hmPart(rec.end, 1) };
  rows[14] = { 2: rec.location || '' };
  rows[16] = { 1: rec.recorder || '' };
  var rd = String(rec.recordDate || '').split('-');
  rows[17] = { 1: rd[0] || '', 3: rd[1] ? String(+rd[1]) : '', 5: rd[2] ? String(+rd[2]) : '' };
  return docxFillBody('joint-meeting.docx', rows, 17, 0);
}
/* 班级拆年级 / 班名：'七年级3班' → { grade:'七年级', cls:'3班' } */
function splitClsText(cls) {
  cls = String(cls || '').trim();
  var m = cls.match(/^(.+?(?:年级|级))(.+)$/);
  if (m) return { grade: m[1], cls: m[2] };
  return { grade: '', cls: cls };
}
function hmPart(t, i) { var p = String(t || '').split(':'); return p[i] || ''; }

/* ============================================================== 第四期：年级 / 班主任 / 家长 / 板块接口 公共函数 */
function gradeDisplay(gradeNo, gradeName) {
  gradeNo = String(gradeNo || '').trim();
  gradeName = String(gradeName || '').trim();
  if (gradeNo && gradeName) return gradeName + '（' + gradeNo + '）';
  return gradeNo || gradeName || '';
}
function parseGradeText(txt) {
  var s = String(txt || '').trim();
  var m = s.match(/^(.+?)（(\d{4}级)）$/);
  if (m) return { gradeName: m[1].trim(), gradeNo: m[2].trim() };
  var n = s.match(/(\d{4}级)/);
  return { gradeName: n ? s.replace(n[1], '').replace(/[（）()]/g, '').trim() : s, gradeNo: n ? n[1] : '' };
}
function gradeInfoOf(gradeNo) {
  gradeNo = String(gradeNo || '').trim();
  if (!gradeNo) return { gradeNo: '', gradeName: '', status: '在校' };
  var gm = (store && store.settings && store.settings.gradeMap) || {};
  if (gm[gradeNo]) return { gradeNo: gradeNo, gradeName: String(gm[gradeNo].gradeName || ''), status: String(gm[gradeNo].status || '在校') };
  var rosterList = (store && store.classRoster) || [];
  for (var i = 0; i < rosterList.length; i++) {
    if (rosterList[i] && String(rosterList[i].gradeNo || '') === gradeNo) {
      var gname = String(rosterList[i].gradeName || '');
      if (!gname) gname = expectedGradeOf(gradeNo, '').to || '';
      return { gradeNo: gradeNo, gradeName: gname, status: '在校' };
    }
  }
  return { gradeNo: gradeNo, gradeName: expectedGradeOf(gradeNo, '').to || '', status: '在校' };
}
function gradeNoOfClass(clsFull) {
  clsFull = String(clsFull || '').trim();
  var list = (store && store.classRoster) || [];
  for (var i = 0; i < list.length; i++) if (list[i] && String(list[i].clsFull || '') === clsFull && list[i].gradeNo) return String(list[i].gradeNo);
  var m = clsFull.match(/(\d{4}级)/);
  if (m) return m[1];
  var s = (store && store.students) || [];
  for (var j = 0; j < s.length; j++) if (s[j] && String(s[j].cls || '') === clsFull && s[j].grade) return String(s[j].grade);
  return '';
}
function rosterItemOf(gradeNo, cls) {
  var list = (store && store.classRoster) || [];
  var clsFull = String(gradeNo || '') + String(cls || '');
  for (var i = 0; i < list.length; i++) if (list[i] && String(list[i].clsFull || '') === clsFull) return list[i];
  for (var k = 0; k < list.length; k++) {
    if (list[k] && String(list[k].gradeNo || '') === String(gradeNo || '') && String(list[k].cls || '') === String(cls || '')) return list[k];
  }
  return null;
}
/* 班主任取值优先级：名单里的「目前代班主任」→「班主任」 */
function headTeacherOf(gradeNo, cls) {
  var it = rosterItemOf(gradeNo, cls);
  if (!it) return '';
  return String(it.substituteHeadTeacher || '').trim() || String(it.headTeacher || '').trim();
}
/* 花名册只有「家庭联系人①/②」，没有“父/母”标签：按 ①→父、②→母 先带入，允许手动改 */
function splitContact(raw) {
  var s = String(raw || '').trim();
  if (!s) return { name: '', phone: '' };
  var pm = s.match(/^(.+?)\s*[:：]\s*(\d[\d\s\-+]{6,})$/);
  if (pm) return { name: pm[1].trim(), phone: pm[2].trim() };
  var m = s.match(/^(.+?)\s+(\d[\d\s\-+]{6,})$/);
  if (m) return { name: m[1].trim(), phone: m[2].trim() };
  if (/^\d[\d\s\-+]{6,}$/.test(s)) return { name: '', phone: s };
  return { name: s, phone: '' };
}
function parentContactOf(studentNo) {
  var stu = studentOf(studentNo);
  var c1 = splitContact(stu && stu.contact1), c2 = splitContact(stu && stu.contact2);
  return {
    father: [c1.name, c1.phone].filter(Boolean).join(' '),
    mother: [c2.name, c2.phone].filter(Boolean).join(' '),
    contact1: String((stu && stu.contact1) || ''),
    contact2: String((stu && stu.contact2) || '')
  };
}
function warnLevelIds() {
  var lv = (store && store.settings && store.settings.levels) || [];
  return lv.filter(function (x) { return x && x.id && x.id !== 'none'; }).map(function (x) { return x.id; });
}
function isWarnLevelId(id) { return !!id && warnLevelIds().indexOf(id) >= 0; }
function studentKeyOfRec(r) {
  r = r || {};
  var no = String(r.studentNo || '').trim();
  if (no) return no;
  return String(r.studentName || '').trim() + '|' + String(r.cls || '').trim();
}
/* 汇总该生基础信息，只取软件里已有数据，没有就留空 */
function studentBaseOf(rec) {
  rec = rec || {};
  var no = studentKeyOfRec(rec);
  var stu = studentOf(no) || studentOf(rec.studentName);
  var gradeNo = (stu && stu.grade) || gradeNoOfClass(rec.cls || (stu && stu.cls));
  var gi = gradeInfoOf(gradeNo);
  var clsShort = String((stu && stu.clsShort) || splitClsText(rec.cls || (stu && stu.cls) || '').cls || '').trim();
  var name = (stu && stu.name) || String(rec.studentName || '').trim();
  var pc = parentContactOf(no);
  return {
    studentNo: no,
    name: name,
    gender: String(rec.gender || (stu && stu.gender) || '').trim(),
    age: String(rec.age || '').trim(),
    birth: String((stu && stu.birth) || '').trim(),
    gradeNo: gradeNo,
    gradeName: gi.gradeName,
    gradeText: gradeDisplay(gradeNo, gi.gradeName),
    clsShort: clsShort,
    clsFull: gradeNo + clsShort,
    headTeacher: String(rec.headTeacher || '').trim() || headTeacherOf(gradeNo, clsShort),
    father: pc.father,
    mother: pc.mother,
    contact1: pc.contact1,
    contact2: pc.contact2
  };
}
/* 板块组合与删除：统一注册表 + 本机布局（settings.sectionLayouts[key] 只存顺序与显隐，新增板块接入注册表即可） */
var SECTION_REGISTRY = {
  record: [
    { id: 'base', name: '基本信息' }, { id: 'identity', name: '身份与方式' },
    { id: 'talk', name: '谈话内容' }, { id: 'assess', name: '分类与评估' }, { id: 'sign', name: '签名' }
  ],
  'crisis-interview': [
    { id: 'base', name: '学生基本信息' }, { id: 'marriage', name: '父母婚姻与亲子关系' },
    { id: 'scale', name: 'A. 访谈前心理测量筛查得分' }, { id: 'content', name: 'C. 访谈内容记录' },
    { id: 'result', name: 'D. 访谈结果描述' }, { id: 'teacher', name: 'B. 班主任观察与核对' },
    { id: 'level', name: '心理危机等级评估' }, { id: 'sign', name: '记录时间与访谈老师' }
  ],
  'crisis-register': [
    { id: 'base', name: '基本信息与家长电话' }, { id: 'study', name: '学习情况 / 身体状况' },
    { id: 'scale', name: '心理测评情况' }, { id: 'behavior', name: '异常心理与行为表现' },
    { id: 'events', name: '重大生活事件' }, { id: 'interview', name: '心理评估访谈记录' },
    { id: 'meeting', name: '评估工作会议情况' }, { id: 'joint', name: '联合干预会议情况' },
    { id: 'progress', name: '干预进程' }, { id: 'family', name: '家校联动进程' }
  ]
};
function sectionLayoutOf(key) {
  var reg = SECTION_REGISTRY[key] || [];
  var saved = (store && store.settings && store.settings.sectionLayouts && store.settings.sectionLayouts[key]) || null;
  var ids = (saved && Array.isArray(saved.order)) ? saved.order.slice() : reg.map(function (x) { return x.id; });
  var hidden = (saved && Array.isArray(saved.hidden)) ? saved.hidden : [];
  var map = {}; reg.forEach(function (x) { map[x.id] = x; });
  var out = [];
  ids.forEach(function (id) { if (map[id] && hidden.indexOf(id) < 0) out.push(map[id]); });
  reg.forEach(function (x) { if (ids.indexOf(x.id) < 0 && hidden.indexOf(x.id) < 0) out.push(x); });
  return out;
}
function sectionVisible(key, id) {
  return sectionLayoutOf(key).some(function (x) { return x.id === id; });
}
/* 预警学生心理健康跟踪表：自伤行为摘要（写进模板对应格） */
function trackSelfHarmText(sh) {
  var p = [];
  if (sh.intensity) p.push('自伤强度/次数：' + sh.intensity);
  if (sh.time) p.push('时间：' + sh.time);
  if (sh.place) p.push('地点：' + sh.place);
  if (sh.tool) p.push('工具：' + sh.tool);
  if (sh.wound) p.push('伤口情况：' + sh.wound);
  if (sh.reason) p.push('原因：' + sh.reason);
  if (sh.present) p.push('旁边是否有人：' + (OPT_TEXT.harmPresent[sh.present] || sh.present));
  if (sh.nssi) p.push('非自杀式自伤评估：' + (OPT_TEXT.nssi[sh.nssi] || sh.nssi) + (sh.nssiNote ? '（' + sh.nssiNote + '）' : ''));
  return '有自伤行为。' + (p.length ? p.join('；') + '。' : '');
}
/* 预警学生心理健康跟踪表：轻生念头摘要（写进模板对应格） */
function trackSuicideText(su) {
  var p = [];
  var scoreTxt = (su.score !== '' && su.score !== null && su.score !== undefined) ? String(su.score) : '    ';
  if (su.time) p.push('出现时间：' + su.time);
  if (su.trigger) p.push('引发事件：' + su.trigger);
  if (su.pattern) p.push('情形：' + (OPT_TEXT.suiPattern[su.pattern] || su.pattern));
  if (su.plan) {
    var d = [];
    if (su.planTime) d.push('时间：' + su.planTime);
    if (su.planWay) d.push('方式：' + su.planWay);
    if (su.planPlace) d.push('地点：' + su.planPlace);
    if (su.prep) d.push('准备行为：' + su.prep);
    if (su.attempt) d.push('未遂行动：' + su.attempt);
    p.push('具体计划：' + (OPT_TEXT.suiPlan[su.plan] || su.plan) + (d.length ? '（' + d.join('；') + '）' : ''));
  }
  if (su.risk) p.push('风险判断：' + (OPT_TEXT.suiRisk[su.risk] || su.risk));
  return '学生自评轻生念头强度评分：（' + scoreTxt + '）' + (p.length ? '；' + p.join('；') + '。' : '。');
}
function trackPromptOf(old) {
  var m = String(old || '').match(/可以询问：([\s\S]*?)）\s*$/);
  return m ? m[1] : '';
}
/* 按《预警学生心理健康跟踪表》（crisis-follow.docx）生成回填好的 Word */
function fillTrackDocx(rec) {
  var rows = {};
  var dp = String(rec.date || '').split('-');
  var Y = dp[0] || '', M = dp[1] ? String(+dp[1]) : '', D = dp[2] ? String(+dp[2]) : '';
  rows[1] = { 1: rec.cls || '', 3: rec.studentName || '', 5: Y, 7: M, 9: D };
  var dimRows = { sleep: 3, diet: 4, mood: 5, study: 6, sport: 7, social: 8, family: 9 };
  TRACK_DIMS.forEach(function (d) {
    rows[dimRows[d.k]] = { 1: function (old) {
      var s = rec.scores ? rec.scores[d.k] : '';
      var hasScore = (s !== '' && s !== null && s !== undefined && isFinite(+s));
      var note = String((rec.notes && rec.notes[d.k]) || '').trim();
      if (!hasScore && !note) return old;
      var promptTxt = trackPromptOf(old);
      var scoreTxt = hasScore ? String(s) : '    ';
      var noteTxt = note ? note : (promptTxt ? '（可以询问：' + promptTxt + '）' : '');
      return '学生评分：（' + scoreTxt + '）   学生状态自述：' + noteTxt;
    } };
  });
  var sh = rec.selfHarm || {};
  rows[10] = { 1: function (old) {
    if (sh.status === 'none') return '无自伤行为。';
    if (sh.status === 'yes') return trackSelfHarmText(sh);
    return old;
  } };
  var su = rec.suicide || {};
  rows[11] = { 1: function (old) {
    if (su.status === 'none') return '无轻生念头。';
    if (su.status === 'yes') return trackSuicideText(su);
    return old;
  } };
  rows[12] = { 1: function (old) { var t = String(rec.medical || '').trim(); return t ? t : old; } };
  rows[13] = { 1: String(rec.helpNeeded || '').trim() };
  /* 第 14、15 行“学生签名 / 访谈教师签名”保留模板的签字横线，导出后手签 */
  return docxFillBody('crisis-follow.docx', rows, 15, 600);
}
function xlsxTime(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
/* 生成预约记录 Excel：工作表1「预约记录」明细，工作表2「统计汇总」 */
function buildAppointmentXlsx() {
  var st = store.settings || {};
  var levels = (st.levels && st.levels.length) ? st.levels : defaultStore().settings.levels;
  var slots = st.slots || [];
  function slotOf(a) { for (var i = 0; i < slots.length; i++) if (slots[i].id === a.slotId) return slots[i]; return null; }
  function levelName(id) { for (var i = 0; i < levels.length; i++) if (levels[i].id === id) return levels[i].name; return (levels[0] && levels[0].name) || ''; }
  function repeatCn(r) { return r === 'weekly' ? '每周' : r === 'biweekly' ? '每半月' : ''; }
  function sourceCn(s) { return ({ manual: '手动记录', import: '微信导入', api: '外部接口', inbox: '收件箱', wechat: '微信', miniapp: '小程序' })[s] || '手动记录'; }
  function fieldsText(a) {
    return (a.fields || []).map(function (f) {
      var l = String((f && f.label) || '').trim(), v = String((f && f.value) || '').trim();
      return (l || v) ? ((l ? l + '：' : '') + v) : '';
    }).filter(Boolean).join('；');
  }
  var today = ymd(new Date());
  var appts = (store.appointments || []).slice().sort(function (a, b) {
    var da = String(a.date || '9999-99-99'), db = String(b.date || '9999-99-99');
    if (da !== db) return da < db ? -1 : 1;
    var sa = (slotOf(a) || {}).start || '99:99', sb = (slotOf(b) || {}).start || '99:99';
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  });
  var pends = (store.pending || []).slice().sort(function (a, b) { return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1; });

  var H = function (v) { return { v: v, s: 1 }; };
  var T = function (v) { return { v: v == null ? '' : String(v) }; };
  var N = function (v) { return { v: Number(v) || 0 }; };

  var header = ['序号', '类型', '状态', '预约日期', '星期', '节次', '时间段', '年级', '班级', '姓名', '性别', '预警级别', '完成时间', '重复跟进', '备注', '自定义栏目', '来源', '记录时间'];
  var rows = [header.map(H)];
  var seq = 0;
  var total = { appt: 0, done: 0, todo: 0, overdue: 0, pending: 0 };
  var byGrade = {}, byClass = {}, byLevel = {}, byMonth = {}, students = {};
  function bump(map, k, stat) {
    k = k || '未填写';
    if (!map[k]) map[k] = { total: 0, done: 0, todo: 0, overdue: 0, pending: 0 };
    map[k][stat]++; map[k].total++;
  }
  function studentKey(a) { return [a.grade || '', a.cls || '', String(a.name || '').trim()].join('|'); }
  appts.forEach(function (a) {
    var sl = slotOf(a), done = !!a.done;
    var stat = done ? 'done' : (a.date && a.date < today ? 'overdue' : 'todo');
    var statCn = done ? '已完成' : (stat === 'overdue' ? '已逾期未完成' : '待完成');
    total.appt++; total[stat]++;
    bump(byGrade, a.grade, stat);
    bump(byClass, ((a.grade || '') + (a.cls || '')).trim(), stat);
    bump(byLevel, levelName(a.level), stat);
    if (a.date && a.date.length >= 7) bump(byMonth, a.date.slice(0, 7), stat);
    if (String(a.name || '').trim()) students[studentKey(a)] = 1;
    var wd = '';
    if (a.date && /^\d{4}-\d{2}-\d{2}$/.test(a.date)) {
      var dt = new Date(+a.date.slice(0, 4), +a.date.slice(5, 7) - 1, +a.date.slice(8, 10));
      if (!isNaN(dt.getTime())) wd = WEEK_CN[dt.getDay()];
    }
    rows.push([
      N(++seq), T('已定时'), T(statCn), T(a.date || ''), T(wd),
      T(sl ? sl.name : '已删节次'), T(sl ? sl.start + '–' + sl.end : ''),
      T(a.grade || ''), T(a.cls || ''), T(a.name || ''), T(a.gender || ''),
      T(levelName(a.level)), T(done ? xlsxTime(a.doneAt) : ''), T(repeatCn(a.repeatRule)),
      T(a.memo || ''), T(fieldsText(a)), T(sourceCn(a.source)), T(xlsxTime(a.createdAt))
    ]);
  });
  pends.forEach(function (p) {
    total.pending++;
    bump(byGrade, p.grade, 'pending');
    bump(byClass, ((p.grade || '') + (p.cls || '')).trim(), 'pending');
    bump(byLevel, levelName(p.level), 'pending');
    if (String(p.name || '').trim()) students[studentKey(p)] = 1;
    rows.push([
      N(++seq), T('未定时'), T('待排期'), T(''), T(''), T(''), T(''),
      T(p.grade || ''), T(p.cls || ''), T(p.name || ''), T(p.gender || ''),
      T(levelName(p.level)), T(''), T(''), T(p.memo || ''), T(fieldsText(p)), T(sourceCn(p.source)), T(xlsxTime(p.createdAt))
    ]);
  });
  var sheet1 = xlsxSheet(rows, [5, 7, 12, 11, 6, 10, 11, 8, 7, 10, 5, 9, 16, 8, 26, 22, 9, 16], 'A1:R' + rows.length, true);

  function orderKeys(map, pref) {
    var keys = Object.keys(map), out = [];
    (pref || []).forEach(function (k) { if (map[k]) { out.push(k); keys = keys.filter(function (x) { return x !== k; }); } });
    keys.sort().forEach(function (k) { out.push(k); });
    return out;
  }
  var sum = [];
  sum.push([H('心理辅导预约记录统计')]);
  sum.push([T('导出时间：' + xlsxTime(new Date().toISOString()))]);
  sum.push([T('数据范围：这台电脑上保存的全部记录（已定时 ' + total.appt + ' 条，未定时 ' + total.pending + ' 条）。')]);
  sum.push([]);
  sum.push([H('一、总览')]);
  sum.push([H('指标'), H('数量')]);
  sum.push([T('预约总数（已定时）'), N(total.appt)]);
  sum.push([T('已完成'), N(total.done)]);
  sum.push([T('待完成（未到预约日期）'), N(total.todo)]);
  sum.push([T('已逾期未完成'), N(total.overdue)]);
  sum.push([T('未定时（待排期）'), N(total.pending)]);
  sum.push([T('全部记录合计'), N(total.appt + total.pending)]);
  sum.push([T('涉及学生人数（按 年级+班级+姓名 去重）'), N(Object.keys(students).length)]);
  sum.push([]);
  sum.push([H('二、按年级统计')]);
  sum.push([H('年级'), H('预约数'), H('已完成'), H('待完成'), H('逾期未完成'), H('未定时')]);
  orderKeys(byGrade, (st.options && st.options.grades) || []).forEach(function (k) {
    var v = byGrade[k]; sum.push([T(k), N(v.total), N(v.done), N(v.todo), N(v.overdue), N(v.pending)]);
  });
  sum.push([]);
  sum.push([H('三、按班级统计')]);
  sum.push([H('年级班级'), H('预约数'), H('已完成'), H('待完成'), H('逾期未完成'), H('未定时')]);
  orderKeys(byClass, []).forEach(function (k) {
    var v = byClass[k]; sum.push([T(k), N(v.total), N(v.done), N(v.todo), N(v.overdue), N(v.pending)]);
  });
  sum.push([]);
  sum.push([H('四、按预警级别统计')]);
  sum.push([H('预警级别'), H('预约数'), H('已完成'), H('待完成'), H('逾期未完成'), H('未定时')]);
  orderKeys(byLevel, levels.map(function (l) { return l.name; })).forEach(function (k) {
    var v = byLevel[k]; sum.push([T(k), N(v.total), N(v.done), N(v.todo), N(v.overdue), N(v.pending)]);
  });
  sum.push([]);
  sum.push([H('五、按月份统计（已定时的预约）')]);
  sum.push([H('月份'), H('预约数'), H('已完成'), H('待完成'), H('逾期未完成'), H('未定时')]);
  Object.keys(byMonth).sort().forEach(function (k) {
    var v = byMonth[k]; sum.push([T(k), N(v.total), N(v.done), N(v.todo), N(v.overdue), N(v.pending)]);
  });
  var sheet2 = xlsxSheet(sum, [40, 9, 9, 9, 12, 8], null, false);

  var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="预约记录" sheetId="1" r:id="rId1"/><sheet name="统计汇总" sheetId="2" r:id="rId2"/></sheets></workbook>';
  var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';
  var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';
  var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';
  var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="3"><font><sz val="11"/><name val="宋体"/></font><font><b/><sz val="11"/><name val="宋体"/></font>' +
    '<font><i/><sz val="10"/><color rgb="FF7A5A3A"/><name val="宋体"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF3ECE1"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFABF8F"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFB8CCE4"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
  return xlsxZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1 },
    { name: 'xl/worksheets/sheet2.xml', data: sheet2 }
  ]);
}

/* ------------------------------------------------------------------ 自动台账（由辅导记录自动汇总，含危机干预记录）
 * 台账不单独存一份：每次打开台账页或导出 Excel 都从 store.records 实时汇总，避免与记录不一致。
 * 人数/人次口径：同一学生（姓名+班级）按日期先后，第一次记录 人数 1、人次 1；第二次及以后 人数 0、人次 1。
 * 危机干预记录：辅导记录里「情况」选了“危险情况”的一条记录即算一条危机干预记录，写入台账「辅导情况」列（优先取“危机干预情况”，没有则取辅导效果）。 */
var LEDGER_COLS = ['辅导日期', '辅导时间', '年级', '班级', '姓名', '人数', '人次', '性别', '困惑类型', '求助方式', '问题程度', '情况', '跟进意见', '预警级别', '辅导老师', '辅导情况', '班主任'];
function distinctStu(list) {
  var seen = {}, n = 0;
  (list || []).forEach(function (r) { if (!r) return; var k = String(r.studentName || '') + '|' + String(r.cls || ''); if (!seen[k]) { seen[k] = 1; n++; } });
  return n;
}
function ledgerLevelName(id) {
  var levels = (store && store.settings && store.settings.levels && store.settings.levels.length) ? store.settings.levels : defaultStore().settings.levels;
  for (var i = 0; i < levels.length; i++) if (levels[i] && levels[i].id === id) return levels[i].name;
  return (levels[0] && levels[0].name) || '无预警';
}
function buildLedgerRows() {
  var recs = (store.records || []).filter(function (r) { return r && r.id; });
  recs.sort(function (a, b) {
    var ka = String(a.date || '9999-99-99') + '|' + String(a.start || '99:99') + '|' + String(a.createdAt || '');
    var kb = String(b.date || '9999-99-99') + '|' + String(b.start || '99:99') + '|' + String(b.createdAt || '');
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  var seen = {};
  return recs.map(function (r) {
    var name = String(r.studentName || '').trim(), cls = String(r.cls || '').trim();
    var sc = splitClsText(cls);
    var gradeNo = String(r.gradeNo || '').trim() || gradeNoOfClass(cls);
    var gi = gradeInfoOf(gradeNo);
    var gradeTxt = gradeDisplay(gradeNo, gi.gradeName) || sc.grade;
    var headTeacher = String(r.headTeacher || '').trim() || headTeacherOf(gradeNo, sc.cls) || '';
    var key = name + '|' + cls;
    var first = !seen[key]; seen[key] = 1;
    var isDanger = r.situation === 'danger';
    var timeTxt = (r.start && r.end) ? (r.start + '–' + r.end) : [r.slotName, r.duration].filter(function (x) { return x; }).join(' ');
    var probs = (Array.isArray(r.problemTypes) ? r.problemTypes : []).map(function (p) { return OPT_TEXT.problems[p] || p; }).filter(Boolean).join('、');
    var helps = (Array.isArray(r.helpSource) ? r.helpSource : []).map(function (p) { return OPT_TEXT.help[p] || p; }).filter(Boolean).join('、');
    var note = isDanger ? (String(r.crisisNote || '').trim() || String(r.effect || '').trim()) : String(r.effect || '').trim();
    return {
      date: r.date || '', time: timeTxt, grade: gradeTxt, cls: sc.cls, name: name,
      persons: first ? 1 : 0, visits: 1, gender: r.gender || '',
      problems: probs, help: helps,
      severity: OPT_TEXT.severity[r.severity] || '',
      situation: OPT_TEXT.situation[r.situation] || '',
      advice: OPT_TEXT.advice[r.advice] || '',
      level: ledgerLevelName(r.level || ''),
      counselor: r.counselor || '',
      note: note,
      headTeacher: headTeacher,
      crisis: isDanger
    };
  });
}
/* 打包单工作表 xlsx（风格与预约统计导出一致：首行表头有底色，冻结首行、可筛选） */
function xlsxPackOne(sheetName, sheetXml) {
  var nm = xlsxXmlEsc(sheetName);
  var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="' + nm + '" sheetId="1" r:id="rId1"/></sheets></workbook>';
  var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';
  var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';
  var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';
  var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="3"><font><sz val="11"/><name val="宋体"/></font><font><b/><sz val="11"/><name val="宋体"/></font>' +
    '<font><i/><sz val="10"/><color rgb="FF7A5A3A"/><name val="宋体"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF3ECE1"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFABF8F"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFB8CCE4"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
  return xlsxZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/styles.xml', data: styles },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
  ]);
}
function buildLedgerXlsx() {
  var H = function (v) { return { v: v, s: 1 }; };
  var T = function (v) { return { v: v == null ? '' : String(v) }; };
  var N = function (v) { return { v: Number(v) || 0 }; };
  var rows = [LEDGER_COLS.map(H)];
  buildLedgerRows().forEach(function (r) {
    rows.push([
      T(r.date), T(r.time), T(r.grade), T(r.cls), T(r.name), N(r.persons), N(r.visits), T(r.gender),
      T(r.problems), T(r.help), T(r.severity), T(r.situation), T(r.advice), T(r.level), T(r.counselor), T(r.note), T(r.headTeacher)
    ]);
  });
  var sheet = xlsxSheet(rows, [11, 14, 18, 7, 10, 5, 5, 5, 22, 20, 13, 10, 12, 10, 10, 34, 12], 'A1:Q' + Math.max(1, rows.length), true);
  return xlsxPackOne('辅导台账', sheet);
}

/* ------------------------------------------------------------------ 检查更新
 * 只读取更新清单（update.json / latest.yml / GitHub·Gitee Releases 接口）比对版本号，不上传本机数据。
 * 安装包下载到本机临时目录；清单提供 sha256 / sha512 时先校验，通过后才允许启动安装。
 */
function updateSnapshot() {
  return {
    checking: !!updateState.checking,
    downloading: !!updateState.downloading,
    progress: updateState.progress ? { received: updateState.progress.received || 0, total: updateState.progress.total || 0, percent: updateState.progress.percent || 0 } : null,
    result: updateState.result ? Object.assign({}, updateState.result) : null,
    downloaded: updateState.downloaded ? Object.assign({}, updateState.downloaded) : null
  };
}
function sendUpdateState() {
  if (win && !win.isDestroyed()) { try { win.webContents.send('update:state', updateSnapshot()); } catch (e) {} }
}
function validHttpUrl(s) {
  try { var u = new URL(String(s || '')); return u.protocol === 'http:' || u.protocol === 'https:'; } catch (e) { return false; }
}
function resolveUrlSafe(u, base) {
  if (!u) return '';
  try { return new URL(String(u), base).href; } catch (e) { return ''; }
}
function normalizeVer(s) {
  var m = String(s || '').trim().replace(/^v/i, '').match(/^(\d+(?:\.\d+){0,3})/);
  return m ? m[1] : '';
}
/* 版本号比较：a>b 返回 1，a<b 返回 -1，相同返回 0（只比较数字段，忽略 -beta 之类后缀） */
function cmpVer(a, b) {
  var x = normalizeVer(a).split('.'), y = normalizeVer(b).split('.');
  var n = Math.max(x.length, y.length, 1);
  for (var i = 0; i < n; i++) {
    var xi = parseInt(x[i] || '0', 10) || 0, yi = parseInt(y[i] || '0', 10) || 0;
    if (xi > yi) return 1;
    if (xi < yi) return -1;
  }
  return 0;
}
function notesText(v) {
  if (v == null) return '';
  if (Array.isArray(v)) {
    return v.map(function (x) {
      if (x == null) return '';
      return String(typeof x === 'string' ? x : (x.note || x.text || '')).trim();
    }).filter(Boolean).join('\n');
  }
  if (typeof v === 'object') { try { return JSON.stringify(v, null, 2); } catch (e) { return ''; } }
  return String(v).trim();
}
function baseNameFromUrl(u, fallback) {
  try {
    var p = new URL(String(u || ''), 'https://x.invalid/').pathname;
    var last = p.split('/').pop() || '';
    try { last = decodeURIComponent(last); } catch (e) {}
    return last || (fallback || '');
  } catch (e) { return fallback || ''; }
}
/* 解析 electron-builder 生成的 latest.yml（只取顶层字段与第一个文件的 url / 哈希） */
function parseLatestYml(txt, feedUrl) {
  var res = { version: '', notes: '', url: '', sha256: '', sha512: '', size: 0, publishedAt: '', pageUrl: '' };
  var lines = String(txt || '').split(/\r?\n/);
  function clean(v) { return String(v == null ? '' : v).trim().replace(/^['"]|['"]$/g, ''); }
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    var m = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (m) {
      var k = m[1], v = m[2].trim();
      if (k === 'version') { var nv = normalizeVer(clean(v)); if (nv) res.version = nv; }
      else if (k === 'path') { if (!res.url) res.url = clean(v); }
      else if (k === 'url') { if (!res.url) res.url = clean(v); }
      else if (k === 'sha512') { if (!res.sha512) res.sha512 = clean(v); }
      else if (k === 'sha256') { res.sha256 = clean(v); }
      else if (k === 'size') { if (!res.size) res.size = parseInt(clean(v), 10) || 0; }
      else if (k === 'releaseDate' || k === 'release_date' || k === 'pubDate') res.publishedAt = clean(v);
      else if (k === 'releaseNotes' || k === 'release_notes') {
        if (v === '|' || v === '>' || v === '|-' || v === '>-') {
          var buf = [], j = i + 1;
          while (j < lines.length && (/^\s+\S/.test(lines[j]) || !lines[j].trim())) { buf.push(lines[j].replace(/^\s{2}/, '')); j++; }
          res.notes = buf.join('\n').trim(); i = j - 1;
        } else res.notes = clean(v);
      }
      continue;
    }
    var fm = line.match(/^\s*-\s*url\s*:\s*(.+)$/);
    if (fm && !res.url) res.url = clean(fm[1]);
    var sm = line.match(/^\s+(sha512|sha256)\s*:\s*(.+)$/);
    if (sm) {
      if (sm[1] === 'sha512' && !res.sha512) res.sha512 = clean(sm[2]);
      if (sm[1] === 'sha256' && !res.sha256) res.sha256 = clean(sm[2]);
    }
    var pm = line.match(/^\s*-\s*path\s*:\s*(.+)$/);
    if (pm && !res.url) res.url = clean(pm[1]);
    var zm = line.match(/^\s+size\s*:\s*(\d+)\s*$/);
    if (zm && !res.size) res.size = parseInt(zm[1], 10) || 0;
  }
  res.url = res.url ? resolveUrlSafe(res.url, feedUrl) : '';
  return res;
}
/* 把各种格式的更新清单统一成 { version, notes, url, pageUrl, sha256, sha512, size, fileName, publishedAt } */
function parseUpdateFeed(text, feedUrl) {
  var t = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!t) throw new Error('更新清单内容是空的');
  var out = { version: '', notes: '', url: '', pageUrl: '', sha256: '', sha512: '', fileName: '', size: 0, publishedAt: '' };
  var obj = null;
  if (t.charAt(0) === '{' || t.charAt(0) === '[') {
    try { obj = JSON.parse(t); } catch (e) { throw new Error('更新清单不是有效的 JSON'); }
    if (Array.isArray(obj)) obj = obj.length ? obj[0] : null;
  }
  if (obj && typeof obj === 'object') {
    if (obj.version) {
      /* 自定义 update.json，或 electron-builder 的 latest.json（files 数组） */
      out.version = normalizeVer(obj.version);
      out.notes = notesText(obj.releaseNotes !== undefined ? obj.releaseNotes : obj.notes);
      out.publishedAt = String(obj.releaseDate || obj.pubDate || obj.publishedAt || obj.date || '');
      var files = Array.isArray(obj.files) ? obj.files : [];
      var f = files.filter(function (x) { return x && /\.exe(\?|$)/i.test(String(x.url || '')); })[0] || files[0] || null;
      if (f) {
        var fu = String(f.url || obj.path || '');
        out.url = validHttpUrl(fu) ? fu : resolveUrlSafe(fu, feedUrl);
        out.sha512 = String(f.sha512 || obj.sha512 || '').trim();
        out.sha256 = String(f.sha256 || obj.sha256 || '').trim();
        out.size = parseInt(f.size || obj.size || 0, 10) || 0;
        out.fileName = baseNameFromUrl(fu, '');
      } else {
        var su = String(obj.url || obj.downloadUrl || obj.installer || obj.path || '');
        out.url = validHttpUrl(su) ? su : resolveUrlSafe(su, feedUrl);
        out.sha256 = String(obj.sha256 || '').trim();
        out.sha512 = String(obj.sha512 || '').trim();
        out.size = parseInt(obj.size || 0, 10) || 0;
        out.fileName = baseNameFromUrl(su, '');
      }
      var pu = String(obj.pageUrl || obj.page || obj.releasePage || obj.downloadPage || obj.html_url || '');
      out.pageUrl = validHttpUrl(pu) ? pu : resolveUrlSafe(pu, feedUrl);
    } else if (obj.tag_name) {
      /* GitHub / Gitee Releases 接口返回的最新 Release */
      out.version = normalizeVer(obj.tag_name || obj.name);
      out.notes = notesText(obj.body !== undefined ? obj.body : obj.description);
      out.publishedAt = String(obj.published_at || obj.created_at || obj.release_date || '');
      var hp = String(obj.html_url || '');
      out.pageUrl = validHttpUrl(hp) ? hp : '';
      var assets = Array.isArray(obj.assets) ? obj.assets : [];
      var exe = assets.filter(function (a) { return a && /\.exe(\?|$)/i.test(String(a.browser_download_url || a.url || a.name || '')); })[0] || null;
      if (exe) {
        var au = String(exe.browser_download_url || exe.url || '');
        out.url = validHttpUrl(au) ? au : '';
        out.fileName = String(exe.name || baseNameFromUrl(au, ''));
        out.size = parseInt(exe.size || 0, 10) || 0;
      }
      if (!out.url) {
        var rel = String(obj.release_download_url || obj.zipball_url || '');
        out.pageUrl = out.pageUrl || (validHttpUrl(rel) ? rel : '');
      }
    }
  }
  if (!out.version && /(^|\n)\s*version\s*:/.test(t)) {
    var y = parseLatestYml(t, feedUrl);
    out.version = y.version || out.version;
    out.notes = y.notes || out.notes;
    out.url = y.url || out.url;
    out.sha256 = y.sha256 || out.sha256;
    out.sha512 = y.sha512 || out.sha512;
    out.size = y.size || out.size;
    out.publishedAt = y.publishedAt || out.publishedAt;
    out.pageUrl = y.pageUrl || out.pageUrl;
    if (!out.fileName) out.fileName = baseNameFromUrl(out.url, '');
  }
  if (!out.version) throw new Error('更新清单里没有版本号（version）');
  out.fileName = out.fileName || baseNameFromUrl(out.url, '');
  try { out.fileName = decodeURIComponent(out.fileName || ''); } catch (e) {}
  return out;
}
function notifyUpdate(result) {
  if (!Notification.isSupported()) return;
  try {
    var n = new Notification({ title: '发现新版本 v' + result.latest, body: '当前 v' + result.current + '，点这里查看更新内容并下载', silent: false });
    notifyRefs.add(n);
    n.on('click', function () { showWindow(); if (win && !win.isDestroyed()) win.webContents.send('ui:open-settings'); });
    n.on('close', function () { notifyRefs.delete(n); });
    n.show();
    setTimeout(function () { notifyRefs.delete(n); }, 120000);
  } catch (e) { console.error('notify update failed', e); }
}
async function checkForUpdate(opts) {
  opts = opts || {};
  var u = store.settings.update || (store.settings.update = { feedUrl: '', autoCheck: true, skippedVersion: '', lastCheckAt: 0 });
  var feedUrl = String(opts.feedUrl || u.feedUrl || '').trim();
  var now = Date.now();
  var cur = app.getVersion();
  if (!validHttpUrl(feedUrl)) {
    var bad = { ok: false, status: 'error', current: cur, feedUrl: feedUrl, checkedAt: now, msg: feedUrl ? '更新清单地址需以 http:// 或 https:// 开头' : '还没有填写更新清单地址' };
    if (!opts.silent) { updateState.result = bad; sendUpdateState(); }
    return bad;
  }
  if (updateState.checking) return { ok: false, status: 'busy', current: cur, feedUrl: feedUrl, checkedAt: now, msg: '正在检查更新，请稍候' };
  updateState.checking = true;
  sendUpdateState();
  try {
    var resp = await net.fetch(feedUrl, {
      signal: AbortSignal.timeout(12000), cache: 'no-store',
      headers: { 'Accept': 'application/json, application/x-yaml, text/yaml, text/plain, */*', 'Cache-Control': 'no-cache' }
    });
    if (!resp.ok) throw new Error('更新服务器返回 ' + resp.status + '（' + (resp.statusText || '请求失败') + '）');
    var text = await resp.text();
    if (text.length > 400 * 1024) throw new Error('更新清单内容过大，无法识别');
    var feed = parseUpdateFeed(text, resp.url || feedUrl);
    var cmp = cmpVer(feed.version, cur);
    var result = {
      ok: true, current: cur, latest: feed.version,
      status: cmp > 0 ? 'newer' : (cmp === 0 ? 'latest' : 'ahead'),
      notes: feed.notes || '', url: feed.url || '', pageUrl: feed.pageUrl || '',
      sha256: feed.sha256 || '', sha512: feed.sha512 || '',
      fileName: feed.fileName || '', size: feed.size || 0, publishedAt: feed.publishedAt || '',
      feedUrl: feedUrl, checkedAt: now,
      msg: cmp > 0 ? ('发现新版本 v' + feed.version) : (cmp === 0 ? ('当前已是最新版本 v' + cur) : ('当前版本 v' + cur + ' 比清单里的 v' + feed.version + ' 新，无需更新'))
    };
    result.skipped = !!(u.skippedVersion && cmpVer(u.skippedVersion, feed.version) === 0);
    /* 已下载的安装包只对“同版本 + 同下载地址”有效；换了清单或换了新版本就清掉，避免装到旧文件 */
    if (updateState.downloaded) {
      var prevRes = updateState.result;
      var sameVer = cmpVer(updateState.downloaded.version, feed.version) === 0;
      var sameUrl = !!(prevRes && prevRes.ok && prevRes.url && result.url && prevRes.url === result.url);
      if (!sameVer || !sameUrl) updateState.downloaded = null;
    }
    updateState.result = result;
    u.lastCheckAt = now;
    saveStore();
    updateState.checking = false;
    sendUpdateState();
    if (cmp > 0 && !result.skipped && opts.silent) notifyUpdate(result);
    return result;
  } catch (e) {
    var m = String(e && e.message || e || '');
    if (/timeout|aborted|ETIMEDOUT/i.test(m)) m = '连接超时，请检查网络或更新清单地址';
    else if (/fetch failed|net::|ERR_|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN/i.test(m)) m = '连不上更新服务器，请检查网络后重试';
    var er = { ok: false, status: 'error', current: cur, feedUrl: feedUrl, checkedAt: now, msg: m || '检查更新失败' };
    if (!opts.silent || !updateState.result) updateState.result = er;
    updateState.checking = false;
    sendUpdateState();
    return er;
  }
}
function maybeAutoCheckUpdate() {
  try {
    var u = store.settings.update || {};
    if (u.autoCheck === false) return;
    if (!validHttpUrl(u.feedUrl)) return;
    if (Date.now() - (+u.lastCheckAt || 0) < 24 * 3600 * 1000) return;
    if (Date.now() - lastAutoUpdateTry < 30 * 60 * 1000) return;
    if (updateState.checking || updateState.downloading) return;
    lastAutoUpdateTry = Date.now();
    checkForUpdate({ silent: true });
  } catch (e) {}
}
function safeExeName(name, version) {
  var b = String(name || '').split(/[\\/]/).pop().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  if (!/\.exe$/i.test(b)) b = 'PsychConsultNote-Setup-' + (version || 'new') + '.exe';
  return b;
}
function downloadUpdateFile(url, dest, onProgress, depth) {
  depth = depth || 0;
  return new Promise(function (resolve, reject) {
    if (depth > 5) return reject(new Error('下载地址跳转次数过多'));
    if (!validHttpUrl(url)) return reject(new Error('下载地址无效'));
    var mod = url.indexOf('https:') === 0 ? https : http;
    var req = mod.get(url, { headers: { 'User-Agent': 'psych-consult-note/' + app.getVersion(), 'Accept': '*/*' } }, function (resp) {
      var sc = resp.statusCode || 0;
      if (sc >= 300 && sc < 400 && resp.headers.location) {
        resp.resume();
        var next = resolveUrlSafe(resp.headers.location, url);
        if (!next) return reject(new Error('下载地址跳转无效'));
        return downloadUpdateFile(next, dest, onProgress, depth + 1).then(resolve, reject);
      }
      if (sc !== 200) { resp.resume(); return reject(new Error('下载服务器返回 ' + sc)); }
      var total = parseInt(resp.headers['content-length'] || '0', 10) || 0;
      var received = 0, lastEmit = 0, ended = false;
      var tmp = dest + '.part';
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e) {}
      var out = fs.createWriteStream(tmp);
      function fail(err) {
        if (ended) return; ended = true;
        try { out.destroy(); } catch (e) {}
        try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e) {}
        reject(err);
      }
      resp.on('data', function (chunk) {
        if (ended) return;
        received += chunk.length;
        if (received > 600 * 1024 * 1024) { req.destroy(); return fail(new Error('安装包超过 600MB，已中止下载')); }
        var tn = Date.now();
        if (tn - lastEmit > 150) { lastEmit = tn; if (onProgress) onProgress({ received: received, total: total, percent: total ? Math.min(100, Math.round(received / total * 100)) : 0 }); }
      });
      resp.on('error', function (e) { fail(e); });
      resp.on('aborted', function () { fail(new Error('下载连接被中断')); });
      out.on('error', function (e) { fail(e); });
      out.on('finish', function () {
        if (ended) return; ended = true;
        try {
          if (fs.existsSync(dest)) fs.unlinkSync(dest);
          fs.renameSync(tmp, dest);
        } catch (e) { return reject(new Error('保存安装包失败：' + (e && e.message || e))); }
        if (onProgress) onProgress({ received: received, total: total || received, percent: 100 });
        resolve({ path: dest, bytes: received });
      });
      resp.pipe(out);
    });
    req.on('error', function (e) { reject(e); });
    req.setTimeout(30000, function () { req.destroy(new Error('下载超时')); });
  });
}
function hashFileHex(file, algo) {
  return new Promise(function (resolve, reject) {
    var h = crypto.createHash(algo);
    var s = fs.createReadStream(file);
    s.on('error', reject);
    s.on('data', function (c) { h.update(c); });
    s.on('end', function () { resolve(h.digest('hex')); });
  });
}
function hashMatches(hex, expected, algo) {
  var exp = String(expected || '').trim();
  if (!exp) return true;
  var hexLen = algo === 'sha512' ? 128 : 64;
  var low = exp.toLowerCase();
  if (low.length === hexLen && /^[0-9a-f]+$/.test(low)) return low === hex;
  try {
    var fromB64 = Buffer.from(exp, 'base64').toString('hex').toLowerCase();
    if (fromB64.length === hexLen) return fromB64 === hex;
  } catch (e) {}
  return false;
}

/* 导出文件名里去掉 Windows 不允许的字符 */
function safeFileName(name) {
  return String(name || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '').slice(0, 20) || '记录';
}
/* 把生成好的文件写出去：正式环境弹系统保存对话框；测试时（PCN_TEST_EXPORT_DIR）直接写到该目录 */
async function exportBufferOut(buf, fileName, dialogTitle) {
  var outPath = '';
  var isXlsx = /\.xlsx$/i.test(fileName);
  if (process.env.PCN_TEST_EXPORT_DIR) {
    fs.mkdirSync(process.env.PCN_TEST_EXPORT_DIR, { recursive: true });
    outPath = path.join(process.env.PCN_TEST_EXPORT_DIR, fileName);
  } else {
    var res = await dialog.showSaveDialog(win, {
      title: dialogTitle,
      defaultPath: path.join(app.getPath('documents'), fileName),
      filters: [{ name: isXlsx ? 'Excel 工作簿' : 'Word 文档', extensions: [isXlsx ? 'xlsx' : 'docx'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    outPath = res.filePath;
  }
  fs.writeFileSync(outPath, buf);
  return { ok: true, path: outPath, bytes: buf.length, fileName: path.basename(outPath) };
}
/* ============================================================== 第三期：学生名单 / 教师反馈 / 本地分析 / 每月汇报 */
var STUDENT_COLS = ['学号', '姓名', '年级', '班级', '性别', '出生日期', '身份证号', '独生子女', '单亲家庭', '健康状况', '国籍', '民族', '籍贯', '家庭地址', '家庭联系人①', '家庭联系人②'];
var ROSTER_COLS = ['数字年级', '年级', '班级', '班主任', '目前代班主任'];

/* 通用 xlsx 读取：支持 sharedStrings / inlineStr / 数字 / 布尔，返回二维数组 */
function xlsxCellPos(ref) {
  var m = String(ref || '').match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  var col = 0;
  for (var i = 0; i < m[1].length; i++) col = col * 26 + (m[1].charCodeAt(i) - 64);
  return { col: col - 1, row: parseInt(m[2], 10) - 1 };
}
function readXlsxRows(buf) {
  var files = xlsxUnzip(buf);
  var map = {};
  files.forEach(function (f) { map[f.name] = f.data; });
  var shared = [];
  if (map['xl/sharedStrings.xml']) {
    var sx = map['xl/sharedStrings.xml'].toString('utf8');
    var siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g, sm;
    while ((sm = siRe.exec(sx))) {
      var sp = [], stRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g, stm;
      while ((stm = stRe.exec(sm[1]))) sp.push(docxDecode(stm[1]));
      shared.push(sp.join(''));
    }
  }
  var sheetPath = null;
  Object.keys(map).forEach(function (k) { if (!sheetPath && /^xl\/worksheets\/sheet\d+\.xml$/.test(k)) sheetPath = k; });
  if (!sheetPath) throw new Error('找不到工作表');
  var xml = map[sheetPath].toString('utf8');
  var rows = [];
  var rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g, rm;
  while ((rm = rowRe.exec(xml))) {
    var riM = /\br="(\d+)"/.exec(rm[1]);
    var rIdx = riM ? parseInt(riM[1], 10) - 1 : rows.length;
    var row = rows[rIdx] || (rows[rIdx] = []);
    var cRe = /<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g, cm;
    while ((cm = cRe.exec(rm[2]))) {
      var attrs = cm[1] || cm[3] || '', body = cm[2] || '';
      var refM = /\br="([A-Z]+\d+)"/.exec(attrs);
      var pos = xlsxCellPos(refM ? refM[1] : '');
      if (!pos) continue;
      var tM = /\bt="([^"]+)"/.exec(attrs), type = tM ? tM[1] : '';
      var vm = /<v>([\s\S]*?)<\/v>/.exec(body), val = '';
      if (type === 'inlineStr') {
        var ip = [], itRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g, itm;
        while ((itm = itRe.exec(body))) ip.push(docxDecode(itm[1]));
        val = ip.join('');
      } else if (vm) {
        var raw = docxDecode(vm[1]);
        if (type === 's') val = shared[+raw] || '';
        else if (type === 'b') val = raw === '1' ? '是' : '否';
        else val = raw;
      }
      row[pos.col] = val;
    }
  }
  return rows;
}
function xlsxSerialDate(v) {
  var n = Number(v);
  if (!isFinite(n) || n < 20000 || n > 80000) return String(v == null ? '' : v).trim();
  var d = new Date(Math.round((n - 25569) * 86400000));
  return isNaN(d.getTime()) ? String(v) : ymd(d);
}
function rosterClassOf(gradeNo, clsShort) {
  return String(gradeNo || '').trim() + String(clsShort || '').trim();
}
function rosterGradeName(gradeNo) {
  var list = (store && Array.isArray(store.classRoster)) ? store.classRoster : [];
  for (var i = 0; i < list.length; i++) if (list[i] && String(list[i].gradeNo || '') === String(gradeNo || '')) return list[i].gradeName || '';
  return '';
}
function normalizeStudentRow(row, idx) {
  var g = String(row[2] == null ? '' : row[2]).trim();
  var c = String(row[3] == null ? '' : row[3]).trim();
  var no = String(row[0] == null ? '' : row[0]).trim();
  var old = null;
  if (no) {
    var cur = (store && Array.isArray(store.students)) ? store.students : [];
    for (var i = 0; i < cur.length; i++) if (cur[i] && String(cur[i].studentNo || '') === no) { old = cur[i]; break; }
  }
  return {
    id: no || uid(), studentNo: no,
    name: String(row[1] == null ? '' : row[1]).trim(),
    grade: g, clsShort: c, cls: rosterClassOf(g, c), gradeName: rosterGradeName(g),
    gender: String(row[4] == null ? '' : row[4]).trim(),
    birth: row[5] == null || String(row[5]).trim() === '' ? '' : xlsxSerialDate(row[5]),
    idNo: String(row[6] == null ? '' : row[6]).trim(),
    onlyChild: String(row[7] == null ? '' : row[7]).trim(),
    singleParent: String(row[8] == null ? '' : row[8]).trim(),
    health: String(row[9] == null ? '' : row[9]).trim(),
    nationality: String(row[10] == null ? '' : row[10]).trim(),
    ethnicity: String(row[11] == null ? '' : row[11]).trim(),
    nativePlace: String(row[12] == null ? '' : row[12]).trim(),
    address: String(row[13] == null ? '' : row[13]).trim(),
    contact1: String(row[14] == null ? '' : row[14]).trim(),
    contact2: String(row[15] == null ? '' : row[15]).trim(),
    /* 以下四项用户提供的导入模板未提供：留空，不编造 */
    tags: (old && Array.isArray(old.tags)) ? old.tags : [],
    status: (old && typeof old.status === 'string') ? old.status : '',
    psychologicalCommittee: (old && typeof old.psychologicalCommittee === 'string') ? old.psychologicalCommittee : '',
    phone: (old && typeof old.phone === 'string') ? old.phone : '',
    updatedAt: new Date().toISOString()
  };
}
function normalizeRosterRow(row) {
  var gNo = String(row[0] == null ? '' : row[0]).trim();
  var gName = String(row[1] == null ? '' : row[1]).trim();
  var cls = String(row[2] == null ? '' : row[2]).trim();
  return {
    id: rosterClassOf(gNo, cls) || uid(),
    gradeNo: gNo, gradeName: gName, cls: cls, clsFull: rosterClassOf(gNo, cls),
    headTeacher: String(row[3] == null ? '' : row[3]).trim(),
    substituteHeadTeacher: String(row[4] == null ? '' : row[4]).trim()
  };
}
function studentImportParseFile(file) {
  var buf;
  try { buf = fs.readFileSync(file); } catch (e) { return { ok: false, msg: '读不了这个 Excel 文件' }; }
  if (buf.length > 30 * 1024 * 1024) return { ok: false, msg: '文件太大，请确认是学生名单模板' };
  var rows;
  try { rows = readXlsxRows(buf); } catch (e) { return { ok: false, msg: 'Excel 解析失败：' + String(e && e.message || e) }; }
  var headerIdx = -1, note = '';
  for (var i = 0; i < Math.min(rows.length, 5); i++) {
    var r = rows[i] || [];
    if (r.some(function (x) { return String(x || '').trim() === '学号'; })) { headerIdx = i; break; }
  }
  if (headerIdx < 0) return { ok: false, msg: '没有找到「学号」列，请使用学生信息导入模板' };
  if (headerIdx > 0) {
    var first = rows[0] || [];
    note = String(first[0] || '').trim();
  }
  var seen = {}, out = [], skipped = 0;
  for (var j = headerIdx + 1; j < rows.length; j++) {
    var row = rows[j] || [];
    if (!row.some(function (x) { return String(x == null ? '' : x).trim(); })) continue;
    var no = String(row[0] == null ? '' : row[0]).trim();
    if (!no) { skipped++; continue; }
    if (seen[no]) { skipped++; continue; }
    seen[no] = 1;
    out.push(normalizeStudentRow(row, j));
  }
  return { ok: true, fileName: path.basename(file), note: note, noteFound: !!note, rows: out, count: out.length, skipped: skipped, cols: STUDENT_COLS };
}
function rosterImportParseFile(file) {
  var buf;
  try { buf = fs.readFileSync(file); } catch (e) { return { ok: false, msg: '读不了这个 Excel 文件' }; }
  var rows;
  try { rows = readXlsxRows(buf); } catch (e) { return { ok: false, msg: 'Excel 解析失败：' + String(e && e.message || e) }; }
  var headerIdx = -1;
  for (var i = 0; i < Math.min(rows.length, 5); i++) {
    var r = rows[i] || [];
    if (r.some(function (x) { return String(x || '').trim() === '班主任'; })) { headerIdx = i; break; }
  }
  if (headerIdx < 0) return { ok: false, msg: '没有找到「班主任」列，请使用年级+班级+班主任名单模板' };
  var seen = {}, out = [], skipped = 0;
  for (var j = headerIdx + 1; j < rows.length; j++) {
    var row = rows[j] || [];
    if (!row.some(function (x) { return String(x == null ? '' : x).trim(); })) continue;
    var item = normalizeRosterRow(row);
    if (!item.clsFull) { skipped++; continue; }
    if (seen[item.clsFull]) { skipped++; continue; }
    seen[item.clsFull] = 1;
    out.push(item);
  }
  return { ok: true, fileName: path.basename(file), rows: out, count: out.length, skipped: skipped, cols: ROSTER_COLS };
}
var DEFAULT_STU_NOTE = '填写说明：账号即学号；第 1 行是本说明，第 2 行是表头，从第 3 行起逐行填写学生信息；导入时按学号合并同名学生。';
function buildStudentTplXlsx() {
  var rows = [];
  rows.push([{ v: (store && store.studentImportNote) ? store.studentImportNote : DEFAULT_STU_NOTE, s: 4 }]);
  rows.push(STUDENT_COLS.map(function (c, i) { return { v: c, s: i < 4 ? 2 : 3 }; }));
  rows.push([]);
  return xlsxPackOne('学生信息导入', xlsxSheet(rows, [12, 10, 10, 9, 6, 12, 20, 10, 10, 10, 8, 8, 12, 28, 16, 16], 'A2:P3', true));
}
function buildRosterTplXlsx(withExample) {
  var rows = [ROSTER_COLS.map(function (c) { return { v: c, s: 1 }; })];
  if (withExample) rows.push(['2026级', '七年级', '1班', '张三', '李四'].map(function (c) { return { v: c }; }));
  else rows.push([]);
  return xlsxPackOne('年级班级班主任名单', xlsxSheet(rows, [12, 12, 10, 14, 16], 'A1:E2', true));
}
function normalizeFeedbackData(src) {
  src = (src && typeof src === 'object') ? src : {};
  return {
    id: src.id || uid(),
    date: isYmd(src.date) ? src.date : '',
    time: isHm(src.time) ? src.time : '',
    gradeNo: normStr(src, 'gradeNo', 20),
    grade: normStr(src, 'grade', 20),
    cls: normStr(src, 'cls', 20),
    clsFull: normStr(src, 'clsFull', 40),
    studentNo: normStr(src, 'studentNo', 40),
    studentName: normStr(src, 'studentName', 40),
    teacher: normStr(src, 'teacher', 60),
    content: normTx(src, 'content', 5000),
    createdAt: src.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}
/* 按《班主任+科任老师反馈.docx》7 行 2 列模板回填 */
function fillFeedbackDocx(rec) {
  var rows = {};
  rows[0] = { 1: rec.date || '' };
  rows[1] = { 1: rec.time || '' };
  rows[2] = { 1: rec.grade || rec.gradeNo || '' };
  rows[3] = { 1: rec.cls || '' };
  rows[4] = { 1: rec.studentName || '' };
  rows[5] = { 1: rec.teacher || '' };
  rows[6] = { 1: rec.content || '' };
  return docxFillBody('teacher-feedback.docx', rows, 6, 0);
}

/* ============================================================== 第四期：学生心理危机评估访谈记录表 / 学生心理危机预警登记表 回填 */
function tickPair(old, hit, label) {
  return String(old || '').replace(label, hit ? label.replace('□', '√') : label);
}
function fillCrisisInterviewDocx(doc) {
  doc = doc || {};
  var rows = {};
  var vis = function (id) { return sectionVisible('crisis-interview', id); };
  rows[0] = { 0: '学生心理危机评估访谈记录表' };
  var gradePart = doc.gradeNo ? String(doc.gradeNo).replace(/级$/, '') + '级 ' : '';
  rows[1] = {
    1: doc.name || '',
    3: function (old) {
      if (doc.gender === '男' || doc.gender === '女') return tickPair(tickPair(old, doc.gender === '男', '□男'), doc.gender === '女', '□女');
      return old;
    },
    5: (gradePart + String(doc.clsShort || '') + '班').trim()
  };
  if (vis('marriage')) {
    rows[2] = {
      1: function (old) { return doc.marriage === 'married' ? tickPair(old, true, '□在婚') : old; },
      2: function (old) { return doc.marriage === 'divorced' ? tickPair(old, true, '□离异') : old; },
      3: function (old) { return doc.marriage === 'remarried' ? tickPair(old, true, '□再婚') : old; },
      5: function (old) { return doc.parentChild === 'close' ? tickPair(old, true, '□亲近亲密') : old; },
      6: function (old) { return doc.parentChild === 'conflict' ? tickPair(old, true, '□冲突争吵') : old; },
      7: function (old) { return doc.parentChild === 'distant' ? tickPair(old, true, '□冷漠疏远') : old; }
    };
  } else rows[2] = { 1: '', 2: '', 3: '', 5: '', 6: '', 7: '' };
  var dp = String(doc.interviewDate || '').split('-');
  rows[3] = {
    1: dp[0] || '', 3: dp[1] ? String(+dp[1]) : '', 5: dp[2] ? String(+dp[2]) : '',
    8: (doc.durationHour || doc.durationMin) ? ((doc.durationHour || '0') + '时 ' + (doc.durationMin || '0') + '分') : ''
  };
  rows[6] = { 0: vis('scale') ? (doc.scaleScore || '') : '' };
  rows[8] = {
    0: function (old) { return vis('content') && doc.content ? (String(old || '') + '\n' + doc.content) : old; }
  };
  rows[10] = { 0: vis('result') ? (doc.result || '') : '' };
  rows[12] = {
    0: function (old) { return vis('teacher') && doc.teacherNote ? (String(old || '') + '\n' + doc.teacherNote) : old; }
  };
  var lv = doc.level || 'none';
  var lvCell = function (old) { return String(old || '').replace('（   ）', '（√）'); };
  rows[14] = {
    0: lv === 'none' ? lvCell : undefined,
    1: lv === 'low' ? lvCell : undefined,
    2: lv === 'mid' ? lvCell : undefined,
    3: lv === 'high' ? lvCell : undefined
  };
  var rd = String(doc.recordDate || '').split('-');
  rows[15] = {
    1: rd.length === 3 ? (rd[0] + ' 年 ' + (+rd[1]) + ' 月 ' + (+rd[2]) + ' 日') : (doc.recordDate || ''),
    3: doc.interviewer || ''
  };
  return docxFillBody('crisis-interview.docx', rows, 15, 0);
}
function fillCrisisRegisterDocx(reg) {
  reg = reg || {};
  var b = reg.base || {};
  var secs = reg.sections || {};
  var vis = function (id) { return sectionVisible('crisis-register', id); };
  var dp = String(b.birth || '').split('-');
  var table0 = {};
  table0[0] = { 2: b.name || '', 4: b.gender || '', 6: dp.length === 3 ? (dp[0] + '年' + (+dp[1]) + '月') : (b.birth || '') };
  table0[1] = { 2: [b.gradeText, b.clsShort ? (String(b.clsShort).replace(/班$/, '') + '班') : ''].filter(Boolean).join(' '), 4: b.headTeacher || '', 6: '父：' + (b.father || '') };
  table0[2] = { 6: '母：' + (b.mother || '') };
  table0[3] = { 1: vis('study') ? (reg.study || '') : '' };
  table0[4] = { 1: vis('study') ? (reg.health || '') : '' };
  table0[6] = { 0: vis('scale') ? (reg.scale || '') : '' };
  var ex0 = [];
  function fillSection(tbl, start, key, cols, label) {
    if (!vis(key)) {
      tbl[start - 2] = { 0: '' };
      for (var q = start; q < start + 4; q++) tbl[q] = { 0: '', 1: '', 2: '' };
      return;
    }
    var list = Array.isArray(secs[key]) ? secs[key] : [];
    if (list.length > 4) ex0.push({ at: label === 't0' ? start + 3 : start + 3, count: list.length - 4 });
    for (var i = 0; i < list.length; i++) {
      var it = list[i] || {}, r = {};
      r[0] = String(i + 1);
      r[cols[1]] = it[cols[1]] || '';
      r[cols[2]] = it[cols[2]] || '';
      tbl[start + i] = r;
    }
  }
  /* 表0 三个分区：异常心理与行为表现 R09-R12、重大生活事件 R15-R18、心理评估访谈记录 R22-R25 */
  fillSection(table0, 9, 'behavior', [0, 1, 2], 't0');
  fillSection(table0, 15, 'events', [0, 1, 2], 't0');
  fillSection(table0, 22, 'interview', [0, 1, 2], 't0');

  var table1 = {}, ex1 = [];
  function fillSub(start, key) {
    if (!vis(key)) { table1[start - 2] = { 0: '' }; for (var q = start; q < start + 4; q++) table1[q] = { 0: '', 1: '', 2: '' }; return; }
    var list = Array.isArray(secs[key]) ? secs[key] : [];
    if (list.length > 4) ex1.push({ at: start + 3, count: list.length - 4 });
    for (var i = 0; i < list.length; i++) {
      var it = list[i] || {};
      table1[start + i] = { 0: String(i + 1), 1: it.date || '', 2: it.desc || '' };
    }
  }
  fillSub(4, 'meeting');
  fillSub(11, 'joint');
  fillSub(17, 'progress');
  fillSub(23, 'family');
  /* 表0 的三次扩行要按行号从大到小执行，才不会影响前面的行号 */
  ex0.sort(function (a, b) { return b.at - a.at; });
  ex1.sort(function (a, b) { return b.at - a.at; });
  return docxFillTables('crisis-register.docx', [
    { rows: table0, minRows: 25, expand: ex0 },
    { rows: table1, minRows: 26, expand: ex1 }
  ], 0);
}
function crisisDocOf(listName, key) {
  var list = (store && Array.isArray(store[listName])) ? store[listName] : [];
  for (var i = 0; i < list.length; i++) if (list[i] && String(list[i].studentKey || '') === String(key || '')) return list[i];
  return null;
}
function recordBriefOf(rec) {
  var parts = [];
  var probs = (Array.isArray(rec.problemTypes) ? rec.problemTypes : []).map(function (p) { return OPT_TEXT.problems[p] || p; }).filter(Boolean);
  if (probs.length) parts.push('问题类型：' + probs.join('、'));
  ['chiefComplaint', 'assessment', 'selfNarrative', 'analysis', 'process', 'effect', 'crisisNote', 'homework', 'nextPlan'].forEach(function (k) {
    var v = String(rec[k] || '').trim();
    if (v && parts.indexOf(v) < 0) parts.push(v);
  });
  if (rec.situation) parts.push('情况：' + (OPT_TEXT.situation[rec.situation] || rec.situation));
  if (rec.advice) parts.push('处理意见：' + (OPT_TEXT.advice[rec.advice] || rec.advice));
  return parts.join('\n');
}
function feedbackTextOf(key) {
  var list = (store && Array.isArray(store.teacherFeedback)) ? store.teacherFeedback : [];
  var out = [];
  list.forEach(function (f) {
    if (!f || !f.content) return;
    if (String(f.studentNo || '') === String(key || '') || (String(f.studentNo || '') === '' && String(f.studentName || '') === String(key || '').split('|')[0])) {
      var t = (f.date ? (f.date + ' ') : '') + (f.teacher ? ('[' + f.teacher + '] ') : '') + String(f.content).trim();
      if (out.indexOf(t) < 0) out.push(t);
    }
  });
  return out.join('\n');
}
function upsertSectionEntry(arr, entry) {
  if (!entry || !entry.sourceKey) { arr.push(entry); return true; }
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] && String(arr[i].sourceKey || '') === entry.sourceKey) {
      arr[i] = Object.assign({}, arr[i], entry);
      return false;
    }
  }
  arr.push(entry);
  return true;
}
/* 辅导记录保存时同步两张危机表：首次预警生成《学生心理危机评估访谈记录表》，每次预警都追加《学生心理危机预警登记表》 */
function syncCrisisDocsForRecord(rec) {
  if (!rec || !isWarnLevelId(rec.level)) return { changed: false };
  var key = studentKeyOfRec(rec);
  if (!key) return { changed: false };
  var base = studentBaseOf(rec);
  var lists = store.crisisInterviews || (store.crisisInterviews = []);
  var regs = store.crisisRegisters || (store.crisisRegisters = []);
  var nowIso = new Date().toISOString();
  var otherWarn = (store.records || []).some(function (r) { return r && r.id !== rec.id && isWarnLevelId(r.level) && studentKeyOfRec(r) === key; });
  var hasInterview = !!crisisDocOf('crisisInterviews', key);
  var hasRegister = !!crisisDocOf('crisisRegisters', key);
  var first = !otherWarn && !hasInterview && !hasRegister;
  var brief = recordBriefOf(rec);
  var fb = feedbackTextOf(key);
  var levelName = ledgerLevelName(rec.level);
  var changed = false;
  var iv = null;
  if (first) {
    iv = {
      id: uid(), studentKey: key, studentNo: base.studentNo,
      name: base.name, gender: base.gender, age: base.age,
      gradeNo: base.gradeNo, gradeName: base.gradeName, clsShort: base.clsShort, clsFull: base.clsFull, headTeacher: base.headTeacher,
      marriage: '', parentChild: '', interviewDate: rec.date || '', durationHour: '', durationMin: '',
      scaleScore: '', content: brief, result: String(rec.effect || rec.assessment || '').trim(), teacherNote: fb,
      level: rec.level, recordDate: rec.date || '', interviewer: String(rec.counselor || '').trim(),
      sourceRecordIds: [rec.id], createdAt: nowIso, updatedAt: nowIso
    };
    lists.push(iv); changed = true;
  } else {
    iv = crisisDocOf('crisisInterviews', key) || null;
    /* 第 2 次及以后不新建访谈表；若老师之前已建则只补空白基本信息，不覆盖手工内容 */
    if (iv) {
      var b0 = false;
      ['name', 'gender', 'age', 'gradeNo', 'gradeName', 'clsShort', 'clsFull', 'headTeacher'].forEach(function (k) {
        if (!iv[k] && base[k]) { iv[k] = base[k]; b0 = true; }
      });
      if (b0) { iv.updatedAt = nowIso; changed = true; }
    }
  }
  var reg = crisisDocOf('crisisRegisters', key);
  if (!reg) {
    reg = {
      id: uid(), studentKey: key, studentNo: base.studentNo,
      base: { name: base.name, gender: base.gender, birth: base.birth, gradeNo: base.gradeNo, gradeName: base.gradeName, gradeText: base.gradeText, clsShort: base.clsShort, clsFull: base.clsFull, headTeacher: base.headTeacher, father: base.father, mother: base.mother },
      study: '', health: '', scale: '',
      sections: { behavior: [], events: [], interview: [], meeting: [], joint: [], progress: [], family: [] },
      createdAt: nowIso, updatedAt: nowIso
    };
    regs.push(reg); changed = true;
  } else {
    /* 自动带入的空白字段补上；老师手动改过的不覆盖 */
    reg.base = reg.base || {};
    ['name', 'gender', 'birth', 'gradeNo', 'gradeName', 'gradeText', 'clsShort', 'clsFull', 'headTeacher', 'father', 'mother'].forEach(function (k) {
      if (!reg.base[k] && base[k]) reg.base[k] = base[k];
    });
    reg.sections = reg.sections || {};
    ['behavior', 'events', 'interview', 'meeting', 'joint', 'progress', 'family'].forEach(function (k) {
      if (!Array.isArray(reg.sections[k])) reg.sections[k] = [];
    });
  }
  var srcKey = 'record:' + rec.id;
  var behDesc = [levelName ? ('预警级别：' + levelName) : '', brief, fb ? ('班主任/科任老师反馈：' + fb) : ''].filter(Boolean).join('\n');
  if (upsertSectionEntry(reg.sections.behavior, { sourceKey: srcKey, date: rec.date || '', who: '心理老师', desc: behDesc })) changed = true;
  var ivDesc = ['辅导记录摘要：' + (brief || '数据中未提供，无法确认'), fb ? ('班主任/科任老师反馈：' + fb) : ''].filter(Boolean).join('\n');
  if (upsertSectionEntry(reg.sections.interview, { sourceKey: srcKey, date: rec.date || '', desc: ivDesc })) changed = true;
  /* 续表四块：联席会议 / 家校共育 / 危机学生跟进 自动追加（同一来源只更新对应行，不重复） */
  (store.homeRecords || []).forEach(function (h) {
    if (!h || !h.date) return;
    if (String(h.studentNo || '') !== key && !(String(h.studentNo || '') === '' && String(h.studentName || '') === base.name)) return;
    var hSrc = 'home:' + h.id, txt = String(h.content || h.narrative || h.analysis || h.process || h.effect || '').trim();
    if (!txt) return;
    if (h.type === 'joint') {
      if (upsertSectionEntry(reg.sections.meeting, { sourceKey: hSrc, date: h.date, desc: txt })) changed = true;
      if (/干预|会议|联合/.test(txt) && upsertSectionEntry(reg.sections.joint, { sourceKey: hSrc, date: h.date, desc: txt })) changed = true;
    } else if (h.type === 'family') {
      if (upsertSectionEntry(reg.sections.family, { sourceKey: hSrc, date: h.date, desc: txt })) changed = true;
    }
  });
  (store.followRecords || []).forEach(function (f) {
    if (!f || !f.date) return;
    if (String(f.studentNo || '') !== key && !(String(f.studentNo || '') === '' && String(f.studentName || '') === base.name)) return;
    var desc = String(f.helpNeeded || f.medical || '').trim();
    if (!desc) return;
    if (upsertSectionEntry(reg.sections.progress, { sourceKey: 'follow:' + f.id, date: f.date, desc: desc })) changed = true;
  });
  if (changed) { reg.updatedAt = nowIso; if (iv) iv.updatedAt = nowIso; }
  return { changed: changed, first: first, interview: iv, register: reg };
}
/* 学生关联键：优先学号，未导入名单时回落「姓名+班级」 */
function stuKeyOf(r) {
  if (!r) return '';
  var no = String(r.studentNo || '').trim();
  if (no) return no;
  return String(r.studentName || '').trim() + '|' + String(r.cls || '').trim();
}
function stuMatches(stu, r) {
  if (!stu || !r) return false;
  if (stu.studentNo && String(r.studentNo || '') === String(stu.studentNo)) return true;
  if (!stu.studentNo && !r.studentNo && String(r.studentName || '') === String(stu.name || '') && String(r.cls || '') === String(stu.cls || '')) return true;
  if (stu.studentNo && !r.studentNo && String(r.studentName || '') === String(stu.name || '') && String(r.cls || '') === String(stu.cls || '')) return true;
  return false;
}
function studentOf(no) {
  var list = (store && Array.isArray(store.students)) ? store.students : [];
  for (var i = 0; i < list.length; i++) if (list[i] && String(list[i].studentNo || '') === String(no || '')) return list[i];
  return null;
}
function recordsOfStudent(no) {
  var stu = studentOf(no);
  return (store.records || []).filter(function (r) { return r && (String(r.studentNo || '') === String(no || '') || (stu ? stuMatches(stu, r) : false)); });
}
/* 本地自动总结评估：只根据这条记录里实际填写的内容归纳，供列表卡片替代原始学生自述 */
function localSummaryOf(rec) {
  if (!rec) return '数据中未提供，无法确认';
  var parts = [];
  var probs = (Array.isArray(rec.problemTypes) ? rec.problemTypes : []).map(function (p) { return OPT_TEXT.problems[p] || p; }).filter(Boolean);
  if (probs.length) parts.push('围绕' + probs.slice(0, 3).join('、'));
  var texts = [rec.chiefComplaint, rec.assessment, rec.process, rec.effect, rec.selfNarrative, rec.analysis, rec.crisisNote].map(function (x) { return String(x || ''); }).join(' ');
  var KW = [
    ['情绪', '情绪状态'], ['睡眠', '睡眠'], ['学业', '学业'], ['人际', '人际交往'], ['家庭', '家庭关系'],
    ['适应', '适应'], ['焦虑', '焦虑'], ['抑郁', '情绪低落'], ['自伤', '自伤风险'], ['轻生', '轻生念头'],
    ['手机', '手机使用'], ['拒学', '到校困难'], ['宿舍', '住宿适应'], ['亲子', '亲子关系']
  ];
  var hits = [];
  KW.forEach(function (k) { if (texts.indexOf(k[0]) >= 0 && hits.indexOf(k[1]) < 0) hits.push(k[1]); });
  if (hits.length) parts.push('涉及' + hits.slice(0, 3).join('、'));
  if (rec.situation === 'danger') parts.push('按危险情况处置');
  if (rec.advice) parts.push('处理意见：' + (OPT_TEXT.advice[rec.advice] || rec.advice));
  if (!parts.length) {
    var fb = String(rec.effect || rec.process || rec.chiefComplaint || rec.selfNarrative || '').replace(/\s+/g, ' ').trim();
    return fb ? ('本地自动总结：' + fb.slice(0, 70)) : '数据中未提供，无法确认';
  }
  return '本地自动总结：' + parts.join('；') + '。';
}
/* 基于该生全部本机记录的简单分析（本地规则，不联网、不上传、非诊断） */
function studentLocalAnalysis(no) {
  var stu = studentOf(no), label = String(no || '');
  var recs = recordsOfStudent(no);
  var danger = recs.filter(function (r) { return r.situation === 'danger'; });
  var stuRecKeys = {};
  recs.forEach(function (r) { stuRecKeys[stuKeyOf(r)] = 1; });
  var tracks = (store.followRecords || []).filter(function (r) { return r && (String(r.studentNo || '') === label || (stu ? stuMatches(stu, r) : false)); });
  var homes = (store.homeRecords || []).filter(function (r) { return r && (String(r.studentNo || '') === label || (stu ? stuMatches(stu, r) : false)); });
  var fbs = (store.teacherFeedback || []).filter(function (r) { return r && (String(r.studentNo || '') === label || (stu ? stuMatches(stu, r) : false)); });
  var probCount = {}, lvCount = {};
  recs.forEach(function (r) {
    (Array.isArray(r.problemTypes) ? r.problemTypes : []).forEach(function (p) { var n = OPT_TEXT.problems[p] || p; if (n) probCount[n] = (probCount[n] || 0) + 1; });
    var ln = ledgerLevelName(r.level || '');
    if (r.level) lvCount[ln] = (lvCount[ln] || 0) + 1;
  });
  var probList = Object.keys(probCount).sort(function (a, b) { return probCount[b] - probCount[a]; });
  var lvList = Object.keys(lvCount);
  var maxLv = '';
  var lvs = (store.settings && store.settings.levels) || [];
  for (var i = lvs.length - 1; i >= 0; i--) if (lvCount[lvs[i].name]) { maxLv = lvs[i].name; break; }
  var harmYes = 0, suiYes = 0;
  tracks.forEach(function (t) { if (t.selfHarm && t.selfHarm.status === 'yes') harmYes++; if (t.suicide && t.suicide.status === 'yes') suiYes++; });
  var sec = [];
  sec.push({ title: '整体概况', text: [
    '姓名：' + ((stu && stu.name) || (recs[0] && recs[0].studentName) || label) + '；账号（学号）：' + label + '；班级：' + ((stu && stu.cls) || (recs[0] && recs[0].cls) || '数据中未提供，无法确认') + '。',
    '本机可关联的记录：辅导记录 ' + recs.length + ' 条（其中危险情况 ' + danger.length + ' 条）、危机学生跟进表 ' + tracks.length + ' 份、家校共育记录 ' + homes.length + ' 条、班主任/科任老师反馈 ' + fbs.length + ' 条。',
    maxLv ? ('辅导记录中出现的最高预警级别：' + maxLv + '。') : '预警级别：数据中未提供，无法确认。'
  ] });
  sec.push({ title: '风险提示', text: [
    danger.length ? ('有 ' + danger.length + ' 条记录标记为「危险情况」，建议按学校危机干预流程持续跟进。') : '本机辅导记录中未标记「危险情况」。',
    harmYes || suiYes ? ('跟进表中记录有自伤行为 ' + harmYes + ' 次、轻生念头 ' + suiYes + ' 次，请结合具体评估内容开展工作。') : '跟进表中未见自伤行为或轻生念头的肯定记录；如未填写跟进表，则数据中未提供，无法确认。',
    '以上仅为基于已录入内容的规则归纳，不构成风险评估结论或心理诊断。'
  ] });
  sec.push({ title: '辅导主题分布', text: [
    probList.length ? ('常见问题类型：' + probList.slice(0, 5).map(function (p) { return p + '（' + probCount[p] + ' 次）'; }).join('、') + '。') : '困惑类型：数据中未提供，无法确认。',
    recs.length ? ('最近一次辅导摘要：' + localSummaryOf(recs.slice().sort(function (a, b) { return String(a.date || '') < String(b.date || '') ? 1 : -1; })[0])) : '辅导记录：数据中未提供，无法确认。'
  ] });
  sec.push({ title: '家校与教师协作', text: [
    homes.length ? ('家校共育记录 ' + homes.length + ' 条（含联席会议 ' + homes.filter(function (h) { return h.type === 'joint'; }).length + ' 条）。') : '家校共育记录：数据中未提供，无法确认。',
    fbs.length ? ('班主任/科任老师反馈 ' + fbs.length + ' 条。') : '班主任/科任老师反馈：数据中未提供，无法确认。'
  ] });
  sec.push({ title: '心理普查信息', text: ['数据中未提供，无法确认（心理普查数据接口已预留，导入后此处将自动纳入分析）。'] });
  sec.push({ title: '后续工作参考', text: [
    danger.length ? '存在危险情况记录，建议联动家长、班主任按学校危机干预流程持续跟进并留存记录。' : (recs.length ? '建议参照既有辅导记录中的跟进意见安排后续工作。' : '数据中未提供，无法确认。')
  ] });
  return {
    ok: true, studentNo: label, student: stu || null,
    counts: { records: recs.length, danger: danger.length, tracks: tracks.length, homes: homes.length, feedback: fbs.length },
    sections: sec,
    disclaimer: '基于本地AI的简单分析：由本机规则与关键词归纳生成，不联网、不上传学生数据，仅供参考，不能替代专业心理诊断。'
  };
}
/* 每月统计汇报：仅取 7 章结构骨架，正文全部由本机数据实时汇总（不内嵌参考报告内容、不保存空白模板） */
function buildMonthlyReport(month) {
  month = /^\d{4}-\d{2}$/.test(String(month || '')) ? String(month) : ymd(new Date()).slice(0, 7);
  var y = +month.slice(0, 4), m = +month.slice(5, 7);
  var inMonth = function (d) { return String(d || '').slice(0, 7) === month; };
  var prev = (function () { var dt = new Date(y, m - 2, 1); return dt.getFullYear() + '-' + pad(dt.getMonth() + 1); })();
  var lastDay = new Date(y, m, 0).getDate();
  var ALL = {
    records: (store.records || []).filter(function (r) { return r && inMonth(r.date); }),
    prevRecords: (store.records || []).filter(function (r) { return r && inMonth(prev + '-' + (r.date || '').slice(8, 10)) && inMonth(r.date); }),
    homes: (store.homeRecords || []).filter(function (r) { return r && inMonth(r.date); }),
    tracks: (store.followRecords || []).filter(function (r) { return r && inMonth(r.date); }),
    feedback: (store.teacherFeedback || []).filter(function (r) { return r && inMonth(r.date); }),
    appointments: (store.appointments || []).filter(function (r) { return r && inMonth(r.date); })
  };
  ALL.prevRecords = (store.records || []).filter(function (r) { return r && String(r.date || '').slice(0, 7) === prev; });
  var recs = ALL.records, danger = recs.filter(function (r) { return r.situation === 'danger'; });
  var visits = recs.length, persons = distinctStu(recs);
  var prevVisits = ALL.prevRecords.length, prevPersons = distinctStu(ALL.prevRecords);
  function delta(a, b) { return (a - b >= 0 ? '+' : '') + (a - b); }
  var probCount = {}, gradeCount = {}, genderCount = {}, levelCount = {}, adviceCount = {};
  recs.forEach(function (r) {
    (Array.isArray(r.problemTypes) ? r.problemTypes : []).forEach(function (p) { var n = OPT_TEXT.problems[p] || p; if (n) probCount[n] = (probCount[n] || 0) + 1; });
    var g = String(r.cls || '').match(/^(.+?(?:年级|级))/) || String(r.cls || '').match(/^(七年级|八年级|九年级|高一|高二|高三)/);
    var gn = g ? g[1] : '未填年级';
    gradeCount[gn] = (gradeCount[gn] || 0) + 1;
    var gd = r.gender || '未填性别'; genderCount[gd] = (genderCount[gd] || 0) + 1;
    if (r.level) { var ln = ledgerLevelName(r.level); levelCount[ln] = (levelCount[ln] || 0) + 1; }
    if (r.advice) { var an = OPT_TEXT.advice[r.advice] || r.advice; adviceCount[an] = (adviceCount[an] || 0) + 1; }
  });
  function toRows(obj, h1, h2) {
    return Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }).map(function (k) { return [k, String(obj[k]), h1 ? (parseFloat(obj[k]) / ((h1 + h2) || 1) * 100).toFixed(1) + '%' : '']; });
  }
  var chapters = [];
  chapters.push({ title: '一、工作概况', paragraphs: [
    '统计范围：' + month + '-01 至 ' + month + '-' + pad(lastDay) + '；数据全部来自本机已录入记录。',
    '本月辅导记录 ' + visits + ' 条，涉及学生 ' + persons + ' 人；上月 ' + prevVisits + ' 条、' + prevPersons + ' 人；条数环比 ' + delta(visits, prevVisits) + '，人数环比 ' + delta(persons, prevPersons) + '。',
    '本月危险情况 ' + danger.length + ' 条，家校共育记录 ' + ALL.homes.length + ' 条，危机学生跟进表 ' + ALL.tracks.length + ' 份，班主任/科任老师反馈 ' + ALL.feedback.length + ' 条，辅导预约 ' + ALL.appointments.length + ' 条。'
  ], table: { headers: ['指标', '本月', '上月', '环比'], rows: [
    ['辅导记录条数', String(visits), String(prevVisits), delta(visits, prevVisits)],
    ['来访学生人数', String(persons), String(prevPersons), delta(persons, prevPersons)],
    ['危险情况', String(danger.length), String(ALL.prevRecords.filter(function (r) { return r.situation === 'danger'; }).length), '—'],
    ['家校共育记录', String(ALL.homes.length), '—', '—'],
    ['危机学生跟进表', String(ALL.tracks.length), '—', '—'],
    ['班主任/科任老师反馈', String(ALL.feedback.length), '—', '—']
  ] } });
  chapters.push({ title: '二、来访学生基本情况', paragraphs: [
    recs.length ? ('按年级：' + Object.keys(gradeCount).map(function (k) { return k + ' ' + gradeCount[k] + ' 条'; }).join('、') + '。') : '年级分布：数据中未提供，无法确认。',
    '按性别：' + Object.keys(genderCount).map(function (k) { return k + ' ' + genderCount[k] + ' 条'; }).join('、') + '。',
    '按预警级别：' + (Object.keys(levelCount).length ? Object.keys(levelCount).map(function (k) { return k + ' ' + levelCount[k] + ' 条'; }).join('、') : '数据中未提供，无法确认') + '。'
  ], table: { headers: ['年级', '记录条数', '占比'], rows: toRows(gradeCount, visits, visits) } });
  chapters.push({ title: '三、困惑类型分布', paragraphs: [
    probCount ? (Object.keys(probCount).length ? '按辅导记录中勾选的问题类型统计（一条记录可含多项）。' : '困惑类型：数据中未提供，无法确认。') : ''
  ], table: { headers: ['困惑类型', '出现次数', '占比（按记录条数）'], rows: toRows(probCount, visits, visits) } });
  chapters.push({ title: '四、辅导记录内容分析', paragraphs: [
    '处理意见分布：' + (Object.keys(adviceCount).length ? Object.keys(adviceCount).map(function (k) { return k + ' ' + adviceCount[k] + ' 条'; }).join('、') : '数据中未提供，无法确认') + '。',
    '本月记录本地自动摘要：'
  ], bullets: recs.slice(0, 20).map(function (r) { return (r.date || '') + ' ' + (r.studentName || '') + ' ' + (r.cls || '') + '：' + localSummaryOf(r); }) });
  chapters.push({ title: '五、危机干预专项分析', paragraphs: [
    '本月「情况」选为危险情况的记录 ' + danger.length + ' 条；预警学生心理健康跟踪表 ' + ALL.tracks.length + ' 份。',
    danger.length ? '危险情况记录（日期 / 学生 / 预警级别 / 处置说明）：' : '本月无危险情况记录。'
  ], bullets: danger.map(function (r) { return (r.date || '') + ' ' + (r.studentName || '') + ' ' + (r.cls || '') + ' [' + ledgerLevelName(r.level || '') + '] ' + String(r.crisisNote || r.effect || '').slice(0, 120); }) });
  chapters.push({ title: '六、教师与家长工作开展情况', paragraphs: [
    '家校共育记录卡 ' + ALL.homes.filter(function (h) { return h.type !== 'joint'; }).length + ' 份，联席会议记录表 ' + ALL.homes.filter(function (h) { return h.type === 'joint'; }).length + ' 份，班主任/科任老师反馈 ' + ALL.feedback.length + ' 条。',
    '在册年级+班级+班主任对照 ' + (store.classRoster || []).length + ' 条；如尚未导入名单，数据中未提供，无法确认。'
  ] });
  chapters.push({ title: '七、工作小结与后续建议', paragraphs: [
    '小结：本月共录入辅导记录 ' + visits + ' 条，涉及学生 ' + persons + ' 人，危险情况 ' + danger.length + ' 条；以上数字均由本机记录实时汇总。',
    '后续建议：' + (danger.length ? '对危险情况学生按学校流程持续跟进并完善家校协同记录。' : '继续按既有跟进意见开展辅导与观察。') + '（依据本机已录入数据生成，仅供参考）'
  ] });
  return { ok: true, month: month, range: month + '-01 至 ' + month + '-' + pad(lastDay), chapters: chapters, counts: { visits: visits, persons: persons, danger: danger.length, homes: ALL.homes.length, tracks: ALL.tracks.length, feedback: ALL.feedback.length } };
}
/* 内存中生成月报 Word（不落地任何模板文件，不内嵌参考报告正文） */
function buildMonthlyDocx(rep) {
  var body = '';
  function p(text, style) {
    return '<w:p><w:pPr>' + (style ? '<w:pStyle w:val="' + style + '"/>' : '') + '</w:pPr><w:r><w:t xml:space="preserve">' + docxEsc(text) + '</w:t></w:r></w:p>';
  }
  body += p(rep.month + ' 心理辅导工作汇报', 'Title');
  body += p('统计范围：' + rep.range + '　｜　数据来源：本机已录入记录');
  rep.chapters.forEach(function (ch) {
    body += p(ch.title, 'Heading1');
    (ch.paragraphs || []).forEach(function (t) { if (t) body += p(t); });
    if (ch.table && ch.table.rows && ch.table.rows.length) {
      var tbl = '<w:tbl><w:tblPr><w:tblBorders>' +
        '<w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:left w:val="single" w:sz="4" w:color="BBBBBB"/>' +
        '<w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:right w:val="single" w:sz="4" w:color="BBBBBB"/>' +
        '<w:insideH w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideV w:val="single" w:sz="4" w:color="BBBBBB"/>' +
        '</w:tblBorders></w:tblPr>';
      var allRows = [ch.table.headers].concat(ch.table.rows);
      allRows.forEach(function (row) {
        tbl += '<w:tr>' + row.map(function (c) {
          return '<w:tc><w:tcPr><w:tcW w:w="2400" w:type="dxa"/></w:tcPr><w:p><w:r><w:t xml:space="preserve">' + docxEsc(c) + '</w:t></w:r></w:p></w:tc>';
        }).join('') + '</w:tr>';
      });
      body += tbl + '</w:tbl>';
    }
    (ch.bullets || []).forEach(function (t) { body += p('· ' + t); });
  });
  var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>' +
    '</w:body></w:document>';
  var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr><w:pPr><w:spacing w:line="320" w:lineRule="auto"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
    '</w:styles>';
  return xlsxZip([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'word/styles.xml', data: stylesXml },
    { name: 'word/document.xml', data: documentXml }
  ]);
}

/* ============================================================== 第四期：自动升年级 / 毕业状态 */
var GRADE_UP_SEQ = ['七年级', '八年级', '九年级'];
/* 按「入学数字年级 + 当前学年」推算应处年级：如 2026级在 2026-2027 学年为七年级，2027-2028 学年为八年级，2024级在 2027-2028 学年毕业 */
function expectedGradeOf(gradeNo, curName) {
  var ny = parseInt(String(gradeNo || '').match(/\d{4}/) ? String(gradeNo).match(/\d{4}/)[0] : '', 10);
  var now = new Date(), m = now.getMonth() + 1;
  var syStart = m >= 9 ? now.getFullYear() : now.getFullYear() - 1;
  if (isFinite(ny)) {
    var step = syStart - ny + 1;
    if (step >= 1 && step <= GRADE_UP_SEQ.length) return { to: GRADE_UP_SEQ[step - 1], status: '在校' };
    if (step > GRADE_UP_SEQ.length) return { to: '', status: '毕业' };
  }
  var ix = GRADE_UP_SEQ.indexOf(String(curName || '').trim());
  if (ix >= 0 && ix + 1 < GRADE_UP_SEQ.length) return { to: GRADE_UP_SEQ[ix + 1], status: '在校' };
  if (ix === GRADE_UP_SEQ.length - 1) return { to: '', status: '毕业' };
  return { to: String(curName || '').trim(), status: '在校' };
}
function gradeUpgradeProposal() {
  var now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1;
  var syStart = m >= 9 ? y : y - 1;
  var schoolYear = syStart + '-' + (syStart + 1);
  var st = store.settings || (store.settings = {});
  var grades = {}, needsChange = false, nos = Object.keys(st.gradeMap || {});
  (store.classRoster || []).forEach(function (r) { var no = String((r && r.gradeNo) || '').trim(); if (no && nos.indexOf(no) < 0) nos.push(no); });
  (store.students || []).forEach(function (s) { var no = String((s && s.grade) || '').trim(); if (no && nos.indexOf(no) < 0) nos.push(no); });
  nos.forEach(function (no) {
    var gi = gradeInfoOf(no);
    var cur = String(gi.gradeName || '').trim();
    var want = expectedGradeOf(no, cur);
    var curStatus = String(gi.status || '在校');
    var change = (want.to && want.to !== cur) || (want.status !== curStatus);
    if (change) needsChange = true;
    grades[no] = { gradeNo: no, from: cur, to: want.to, status: want.status, count: 0, needsChange: change };
  });
  (store.students || []).forEach(function (s) { var g = s && s.grade; if (g && grades[g]) grades[g].count++; });
  var incoming = syStart + '级';
  if (!grades[incoming]) grades[incoming] = { gradeNo: incoming, from: '', to: '七年级', status: '在校', count: 0, isNew: true, needsChange: false };
  var due = (m >= 9) && String(st.lastUpgradeSchoolYear || '') !== schoolYear &&
    String(st.upgradePromptDismissedSchoolYear || '') !== schoolYear && needsChange;
  return { due: due, schoolYear: schoolYear, today: ymd(now), grades: grades };
}
function applyGradeUpgrade(plan) {
  plan = plan || {};
  var chosen = plan.grades || {};
  /* 升级前自动备份，确保可回退 */
  var bdir = path.join(app.getPath('userData'), 'backups');
  try {
    fs.mkdirSync(bdir, { recursive: true });
    fs.writeFileSync(path.join(bdir, '升年级前备份_' + ymd(new Date()) + '_' + Date.now() + '.json'), JSON.stringify(backupPack(), null, 2), 'utf8');
  } catch (e) {}
  var st = store.settings || (store.settings = {});
  var gm = st.gradeMap || (st.gradeMap = {});
  Object.keys(chosen).forEach(function (no) {
    var c = chosen[no] || {};
    if (!c.apply) return;
    var status = String(c.status || '在校');
    var name = String(c.to || '');
    gm[no] = { gradeName: name, status: status, upgradedAt: new Date().toISOString() };
    (store.classRoster || []).forEach(function (r) {
      if (r && String(r.gradeNo || '') === no) { if (name) r.gradeName = name; r.status = status; }
    });
    (store.students || []).forEach(function (s) {
      if (s && String(s.grade || '') === no) { if (name) s.gradeName = name; s.status = status; }
    });
  });
  st.lastUpgradeSchoolYear = String(plan.schoolYear || (new Date().getFullYear() + '-' + (new Date().getFullYear() + 1)));
  saveStore();
  broadcast();
  return { ok: true, gradeMap: gm };
}

function registerIpc() {
  ipcMain.handle('state:get', function () { return publicState(true); });

  ipcMain.handle('state:save', function (e, partial) {
    if (!partial || typeof partial !== 'object') return { ok: false };
    if (partial.appointments && Array.isArray(partial.appointments)) store.appointments = partial.appointments;
    if (partial.pending && Array.isArray(partial.pending)) store.pending = partial.pending;
    if (partial.records && Array.isArray(partial.records)) store.records = partial.records;
    if (partial.homeRecords && Array.isArray(partial.homeRecords)) store.homeRecords = partial.homeRecords;
    if (partial.followRecords && Array.isArray(partial.followRecords)) store.followRecords = partial.followRecords;
    if (partial.students && Array.isArray(partial.students)) store.students = partial.students;
    if (typeof partial.studentImportNote === 'string') store.studentImportNote = partial.studentImportNote;
    if (partial.classRoster && Array.isArray(partial.classRoster)) store.classRoster = partial.classRoster;
    if (partial.teacherFeedback && Array.isArray(partial.teacherFeedback)) store.teacherFeedback = partial.teacherFeedback;
    if (partial.crisisInterviews && Array.isArray(partial.crisisInterviews)) store.crisisInterviews = partial.crisisInterviews;
    if (partial.crisisRegisters && Array.isArray(partial.crisisRegisters)) store.crisisRegisters = partial.crisisRegisters;
    if (partial.settings && typeof partial.settings === 'object') {
      var keepBounds = store.settings.bounds;
      store.settings = deepMerge(store.settings, partial.settings);
      if (partial.settings.bounds === undefined) store.settings.bounds = keepBounds;
      applyPinTop();
    }
    saveStore();
    broadcast();
    setTimeout(tick, 200);
    return { ok: true };
  });

  ipcMain.handle('theme:pick', async function () {
    var res = await dialog.showOpenDialog(win, {
      title: '选择背景图片', properties: ['openFile'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }]
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false };
    try {
      var src = res.filePaths[0];
      var ext = path.extname(src).toLowerCase() || '.png';
      var dir = path.join(app.getPath('userData'), 'themes');
      fs.mkdirSync(dir, { recursive: true });
      var dest = path.join(dir, 'custom-' + Date.now() + ext);
      fs.copyFileSync(src, dest);
      store.settings.theme = { id: 'custom', mode: store.settings.theme.mode || 'auto', customPath: dest };
      saveStore(); broadcast();
      return { ok: true, theme: getThemeInfo(), data: store };
    } catch (e) { return { ok: false, msg: String(e && e.message || e) }; }
  });

  ipcMain.handle('theme:set', function (e, payload) {
    payload = payload || {};
    var t = store.settings.theme || { id: 'dusk', mode: 'auto', customPath: null };
    if (payload.id) t.id = payload.id;
    if (payload.mode) t.mode = payload.mode;
    store.settings.theme = t;
    saveStore(); broadcast();
    return { ok: true, theme: getThemeInfo() };
  });

  ipcMain.handle('holidays:fetch', async function (e, force) { return await fetchHolidays(!!force); });

  /* 外部接入配置：启用/停用、端口、口令（可选） */
  ipcMain.handle('api:set', function (e, payload) {
    payload = payload || {};
    var a = Object.assign({ enabled: true, port: 47821, token: '' }, store.settings.api || {});
    if (payload.enabled !== undefined) a.enabled = !!payload.enabled;
    if (payload.port !== undefined) {
      var p = parseInt(payload.port, 10);
      if (!(p >= 1024 && p <= 65535)) return { ok: false, msg: '端口需在 1024–65535 之间' };
      a.port = p;
    }
    if (payload.token !== undefined) a.token = String(payload.token || '').trim().slice(0, 64);
    store.settings.api = a;
    saveStore();
    startApiServer();
    broadcast();
    return { ok: true, meta: apiMeta() };
  });
  ipcMain.handle('clipboard:read', function () { try { return clipboard.readText() || ''; } catch (e) { return ''; } });
  ipcMain.handle('inbox:open', function () { try { ensureInbox(); require('electron').shell.openPath(inboxDir()); return { ok: true, path: inboxDir() }; } catch (e) { return { ok: false }; } });
  ipcMain.handle('inbox:scan', function () { scanInbox(); return { ok: true }; });

  ipcMain.handle('lock:setPassword', function (e, payload) {
    var lk = store.settings.lock;
    var pw = typeof payload === 'string' ? payload : String((payload && payload.password) || '');
    var wantRecovery = typeof payload === 'string' ? (!pw && false) || (!!pw && !lk.recoveryHash) : (payload && payload.generateRecovery !== false);
    if (!pw) {
      lk.passwordHash = '';
      lk.recoveryHash = '';
      lk.recoveryAt = 0;
      lk.recoveryFails = 0;
      lk.recoveryBlockUntil = 0;
      saveStore(); broadcast();
      return { ok: true };
    }
    lk.passwordHash = hashPw(pw);
    var code = (wantRecovery || !lk.recoveryHash) ? newRecoveryHash() : '';
    lk.recoveryFails = 0;
    lk.recoveryBlockUntil = 0;
    saveStore(); broadcast();
    return { ok: true, recoveryCode: code };
  });
  ipcMain.handle('lock:check', function (e, pw) {
    return checkPw(pw, store.settings.lock.passwordHash);
  });
  ipcMain.handle('lock:hasPassword', function () { return !!store.settings.lock.passwordHash; });
  ipcMain.on('lock:unlocked', function () { broadcastLock('system:unlock'); });
  ipcMain.on('lock:locked', function () {
    if (workbenchWin && !workbenchWin.isDestroyed()) { try { workbenchWin.webContents.send('system:lock'); } catch (e) {} }
  });
  ipcMain.handle('lock:status', function () {
    var lk = store.settings.lock || {};
    return { ok: true, hasPassword: !!lk.passwordHash, hasRecovery: !!lk.recoveryHash, lockOnStart: !!lk.lockOnStart, enabled: lk.enabled !== false, autoLockMin: lk.autoLockMin || 5 };
  });
  /* 重新生成一次性恢复码（设置页操作，需验证当前密码） */
  ipcMain.handle('lock:recoveryGenerate', function (e, payload) {
    var lk = store.settings.lock || (store.settings.lock = {});
    if (lk.passwordHash && !checkPw(String((payload && payload.password) || ''), lk.passwordHash)) {
      return { ok: false, msg: '当前密码不正确，无法重新生成恢复码' };
    }
    var code = newRecoveryHash();
    saveStore(); broadcast();
    return { ok: true, recoveryCode: code };
  });
  /* 忘记密码：用一次性恢复码重置密码，同时作废旧码并生成新码 */
  ipcMain.handle('lock:recoveryReset', function (e, payload) {
    var lk = store.settings.lock || (store.settings.lock = {});
    if (!lk.recoveryHash) return { ok: false, msg: '尚未生成恢复码；请先设置解锁密码，或找管理员重新初始化' };
    if (Date.now() < (lk.recoveryBlockUntil || 0)) {
      return { ok: false, msg: '恢复码输错次数过多，请稍后再试（' + Math.ceil(((lk.recoveryBlockUntil || 0) - Date.now()) / 1000) + ' 秒）' };
    }
    var code = String((payload && payload.code) || '').trim().toUpperCase();
    var np = String((payload && payload.newPassword) || '');
    if (!checkPw(code, lk.recoveryHash)) {
      lk.recoveryFails = (lk.recoveryFails || 0) + 1;
      if (lk.recoveryFails >= 5) { lk.recoveryBlockUntil = Date.now() + 60000; lk.recoveryFails = 0; }
      saveStore();
      return { ok: false, msg: '恢复码不正确' };
    }
    if (!np) return { ok: false, msg: '请输入新的解锁密码' };
    lk.passwordHash = hashPw(np);
    var newCode = newRecoveryHash();
    lk.enabled = lk.enabled !== false;
    saveStore(); broadcast();
    return { ok: true, recoveryCode: newCode };
  });

  /* 数据导出 / 导入（换电脑迁移） */
  ipcMain.handle('data:export', async function () {
    var d = new Date();
    var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes());
    var res = await dialog.showSaveDialog(win, {
      title: '导出数据备份',
      defaultPath: path.join(app.getPath('documents'), '心理辅导预约便签_数据备份_' + stamp + '.json'),
      filters: [{ name: '备份文件', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      var pack = backupPack();
      fs.writeFileSync(res.filePath, JSON.stringify(pack), 'utf8');
      return { ok: true, path: res.filePath, bytes: fs.statSync(res.filePath).size, appointments: store.appointments.length, pending: store.pending.length, records: (store.records || []).length, homeRecords: (store.homeRecords || []).length, followRecords: (store.followRecords || []).length, students: (store.students || []).length, classRoster: (store.classRoster || []).length, teacherFeedback: (store.teacherFeedback || []).length };
    } catch (e) { return { ok: false, msg: String(e && e.message || e || '写入失败') }; }
  });

  /* 导出预约记录统计表（Excel .xlsx） */
  ipcMain.handle('data:exportExcel', async function () {
    var d = new Date();
    var stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes());
    var res = await dialog.showSaveDialog(win, {
      title: '导出预约记录统计表（Excel）',
      defaultPath: path.join(app.getPath('documents'), '心理辅导预约便签_预约记录_' + stamp + '.xlsx'),
      filters: [{ name: 'Excel 工作簿', extensions: ['xlsx'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      fs.writeFileSync(res.filePath, buildAppointmentXlsx());
      return { ok: true, path: res.filePath, appointments: (store.appointments || []).length, pending: (store.pending || []).length };
    } catch (e) { return { ok: false, msg: String(e && e.message || e || '导出失败') }; }
  });

  /* 工作台与模板库 */
  ipcMain.handle('workbench:open', function () { return openWorkbenchWindow(); });
  ipcMain.handle('template:exportBlank', async function (e, id) {
    var tpl = null;
    TEMPLATES.forEach(function (t) { if (t.id === id) tpl = t; });
    if (!tpl) return { ok: false, msg: '模板不存在' };
    try {
      var buf = fs.readFileSync(path.join(__dirname, 'assets', 'templates', tpl.file));
      var fileName = tpl.name + '.docx';
      var outPath = '';
      if (process.env.PCN_TEST_EXPORT_DIR) {
        fs.mkdirSync(process.env.PCN_TEST_EXPORT_DIR, { recursive: true });
        outPath = path.join(process.env.PCN_TEST_EXPORT_DIR, fileName);
      } else {
        var res = await dialog.showSaveDialog(win, {
          title: '导出空白模板（Word）',
          defaultPath: path.join(app.getPath('documents'), fileName),
          filters: [{ name: 'Word 文档', extensions: ['docx'] }]
        });
        if (res.canceled || !res.filePath) return { ok: false, canceled: true };
        outPath = res.filePath;
      }
      fs.writeFileSync(outPath, buf);
      return { ok: true, path: outPath, bytes: buf.length, fileName: path.basename(outPath) };
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出模板失败') }; }
  });
  ipcMain.handle('module:pickDir', async function () {
    var res = await dialog.showOpenDialog(win, { title: '选择这个入口的本地数据文件夹', properties: ['openDirectory', 'createDirectory'] });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: res.filePaths[0] };
  });
  ipcMain.handle('module:openDir', function (e, dir) {
    dir = String(dir || '').trim();
    if (!dir) return { ok: false, msg: '还没有设置文件夹' };
    try {
      if (!fs.existsSync(dir)) return { ok: false, msg: '文件夹不存在，请重新选择' };
      require('electron').shell.openPath(dir);
      return { ok: true };
    } catch (err) { return { ok: false, msg: '打不开文件夹' }; }
  });

  /* 导出单条辅导记录卡（按学校模板回填成 Word .docx） */
  ipcMain.handle('record:exportDocx', async function (e, id) {
    var rec = null;
    (store.records || []).forEach(function (r) { if (r && r.id === id) rec = r; });
    if (!rec) return { ok: false, msg: '这条辅导记录不存在' };
    try {
      var buf = fillRecordDocx(rec);
      var nm = String(rec.studentName || '学生').replace(/[\\/:*?"<>|]/g, '_').slice(0, 20);
      var stamp = String(rec.date || ymd(new Date())).replace(/-/g, '');
      var fileName = '心理辅导' + (rec.type === 'follow' ? '追踪记录卡_跟进_' : '个案记录卡_首次_') + nm + '_' + stamp + '.docx';
      var outPath = '';
      if (process.env.PCN_TEST_EXPORT_DIR) {
        fs.mkdirSync(process.env.PCN_TEST_EXPORT_DIR, { recursive: true });
        outPath = path.join(process.env.PCN_TEST_EXPORT_DIR, fileName);
      } else {
        var res = await dialog.showSaveDialog(win, {
          title: '导出辅导记录卡（Word）',
          defaultPath: path.join(app.getPath('documents'), fileName),
          filters: [{ name: 'Word 文档', extensions: ['docx'] }]
        });
        if (res.canceled || !res.filePath) return { ok: false, canceled: true };
        outPath = res.filePath;
      }
      fs.writeFileSync(outPath, buf);
      return { ok: true, path: outPath, bytes: buf.length, fileName: path.basename(outPath) };
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '生成 Word 失败') }; }
  });

  /* 导出家校共育记录（家校共育记录卡 / 联席会议记录表）Word */
  ipcMain.handle('home:exportDocx', async function (e, id) {
    var rec = null;
    (store.homeRecords || []).forEach(function (r) { if (r && r.id === id) rec = r; });
    if (!rec) return { ok: false, msg: '这条家校共育记录不存在' };
    try {
      var buf = fillHomeDocx(rec);
      var nm = safeFileName(rec.studentName || '学生');
      var stamp = String(rec.date || ymd(new Date())).replace(/-/g, '');
      var fileName = (rec.type === 'joint' ? '联席会议记录表_' : '家校共育记录卡_') + nm + '_' + stamp + '.docx';
      return await exportBufferOut(buf, fileName, '导出家校共育记录（Word）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '生成 Word 失败') }; }
  });
  /* 导出危机学生跟进记录（预警学生心理健康跟踪表）Word */
  ipcMain.handle('track:exportDocx', async function (e, id) {
    var rec = null;
    (store.followRecords || []).forEach(function (r) { if (r && r.id === id) rec = r; });
    if (!rec) return { ok: false, msg: '这条跟进记录不存在' };
    try {
      var buf = fillTrackDocx(rec);
      var nm = safeFileName(rec.studentName || '学生');
      var stamp = String(rec.date || ymd(new Date())).replace(/-/g, '');
      var fileName = '预警学生心理健康跟踪表_' + nm + '_' + stamp + '.docx';
      return await exportBufferOut(buf, fileName, '导出预警学生心理健康跟踪表（Word）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '生成 Word 失败') }; }
  });
  /* 自动台账：预览数据 / 导出 Excel */
  ipcMain.handle('ledger:rows', function () { return { ok: true, cols: LEDGER_COLS, rows: buildLedgerRows() }; });
  ipcMain.handle('ledger:export', async function () {
    try {
      var buf = buildLedgerXlsx();
      var d = new Date();
      var stamp = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes());
      var out = await exportBufferOut(buf, '心理辅导台账_' + stamp + '.xlsx', '导出辅导台账（Excel）');
      if (out.ok) out.count = (store.records || []).length;
      return out;
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出台账失败') }; }
  });

  /* ---------------- 第三期接口：学生名单 / 班主任名单 / 教师反馈 / 本地分析 / 每月汇报 ---------------- */
  function pickImportFile(title, ext) {
    if (process.env.PCN_TEST_IMPORT_FILE && fs.existsSync(process.env.PCN_TEST_IMPORT_FILE)) {
      return Promise.resolve({ ok: true, path: process.env.PCN_TEST_IMPORT_FILE });
    }
    return dialog.showOpenDialog(win, {
      title: title, properties: ['openFile'], filters: [{ name: 'Excel 工作簿', extensions: [ext] }]
    }).then(function (res) {
      if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
      return { ok: true, path: res.filePaths[0] };
    });
  }
  var importStuCache = null, importRosterCache = null;
  ipcMain.handle('student:tplExport', async function () {
    try {
      return await exportBufferOut(buildStudentTplXlsx(), '学生信息导入_空白模板.xlsx', '导出学生信息导入空白模板（Excel）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出失败') }; }
  });
  ipcMain.handle('student:importPick', async function (e, explicitPath) {
    var p = (explicitPath && String(explicitPath).trim()) ? { ok: true, path: String(explicitPath).trim() } : await pickImportFile('选择学生信息导入 Excel', 'xlsx');
    if (!p.ok) return p;
    var parsed = studentImportParseFile(p.path);
    if (parsed.ok) importStuCache = parsed;
    return parsed;
  });
  ipcMain.handle('student:importApply', function () {
    if (!importStuCache) return { ok: false, msg: '请先选择要导入的学生名单' };
    var parsed = importStuCache; importStuCache = null;
    var old = (store.students || []).slice(), byNo = {};
    old.forEach(function (s) { if (s && s.studentNo) byNo[s.studentNo] = s; });
    parsed.rows.forEach(function (s) {
      if (byNo[s.studentNo]) Object.assign(byNo[s.studentNo], s);
      else { store.students.push(s); byNo[s.studentNo] = s; }
    });
    if (parsed.noteFound) store.studentImportNote = parsed.note;
    /* 用名单里的中文年级刷新班级映射 */
    (store.students || []).forEach(function (s) { if (s) s.gradeName = rosterGradeName(s.grade); });
    saveStore();
    broadcast();
    return { ok: true, count: parsed.count, skipped: parsed.skipped, total: (store.students || []).length, noteFound: parsed.noteFound };
  });
  ipcMain.handle('student:importCancel', function () { importStuCache = null; return { ok: true }; });
  ipcMain.handle('student:tags', function (e, payload) {
    var no = String((payload && payload.studentNo) || '');
    var stu = studentOf(no);
    if (!stu) return { ok: false, msg: '该学生不在名单中' };
    if (Array.isArray(payload.tags)) stu.tags = payload.tags.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 20).map(function (x) { return x.trim().slice(0, 20); });
    if (typeof payload.status === 'string') stu.status = payload.status.slice(0, 30);
    if (typeof payload.psychologicalCommittee === 'string') stu.psychologicalCommittee = payload.psychologicalCommittee.slice(0, 10);
    if (typeof payload.phone === 'string') stu.phone = payload.phone.slice(0, 40);
    stu.updatedAt = new Date().toISOString();
    saveStore(); broadcast();
    return { ok: true, student: stu };
  });
  ipcMain.handle('student:analysis', function (e, no) { return studentLocalAnalysis(String(no || '')); });
  ipcMain.handle('roster:tplExport', async function () {
    try {
      return await exportBufferOut(buildRosterTplXlsx(true), '年级班级班主任名单导入模板.xlsx', '导出年级班级班主任名单模板（Excel）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出失败') }; }
  });
  ipcMain.handle('roster:tplExportBlank', async function () {
    try {
      return await exportBufferOut(buildRosterTplXlsx(false), '年级班级班主任名单_空白模板.xlsx', '导出年级班级班主任名单空白模板（Excel）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出失败') }; }
  });
  ipcMain.handle('roster:importPick', async function (e, explicitPath) {
    var p = (explicitPath && String(explicitPath).trim()) ? { ok: true, path: String(explicitPath).trim() } : await pickImportFile('选择年级+班级+班主任名单 Excel', 'xlsx');
    if (!p.ok) return p;
    var parsed = rosterImportParseFile(p.path);
    if (parsed.ok) importRosterCache = parsed;
    return parsed;
  });
  ipcMain.handle('roster:importApply', function () {
    if (!importRosterCache) return { ok: false, msg: '请先选择要导入的年级班级班主任名单' };
    var parsed = importRosterCache; importRosterCache = null;
    var byKey = {};
    (store.classRoster || []).forEach(function (r) { if (r && r.clsFull) byKey[r.clsFull] = r; });
    parsed.rows.forEach(function (r) { byKey[r.clsFull] = r; });
    store.classRoster = Object.keys(byKey).map(function (k) { return byKey[k]; });
    var gm = store.settings.gradeMap || (store.settings.gradeMap = {});
    store.classRoster.forEach(function (r) {
      if (!r || !r.gradeNo) return;
      if (!gm[r.gradeNo]) gm[r.gradeNo] = { gradeName: String(r.gradeName || ''), status: '在校' };
    });
    (store.students || []).forEach(function (s) { if (s) s.gradeName = rosterGradeName(s.grade); });
    saveStore(); broadcast();
    return { ok: true, count: parsed.count, skipped: parsed.skipped, total: (store.classRoster || []).length };
  });
  ipcMain.handle('roster:importCancel', function () { importRosterCache = null; return { ok: true }; });
  ipcMain.handle('feedback:save', function (e, payload) {
    var src = (payload && payload.data) ? payload.data : payload;
    var clean = normalizeFeedbackData(src);
    if (!clean.date) return { ok: false, msg: '请选择反馈日期' };
    if (!clean.studentName && !clean.content) return { ok: false, msg: '请填写学生名字或反馈内容' };
    var editId = (payload && payload.editId) || (src && src.id && clean.id) || '';
    var list = store.teacherFeedback || (store.teacherFeedback = []);
    var hit = null;
    if (editId) list.forEach(function (r) { if (r && r.id === editId) hit = r; });
    if (hit) { clean.id = hit.id; clean.createdAt = hit.createdAt || clean.createdAt; Object.assign(hit, clean); }
    else list.push(clean);
    saveStore(); broadcast();
    return { ok: true, id: clean.id, mode: hit ? 'edit' : 'new' };
  });
  ipcMain.handle('feedback:delete', function (e, id) {
    var before = (store.teacherFeedback || []).length;
    store.teacherFeedback = (store.teacherFeedback || []).filter(function (r) { return !r || r.id !== id; });
    if (store.teacherFeedback.length === before) return { ok: false, msg: '这条反馈不存在' };
    saveStore(); broadcast();
    return { ok: true };
  });
  ipcMain.handle('feedback:exportDocx', async function (e, id) {
    var rec = null;
    (store.teacherFeedback || []).forEach(function (r) { if (r && r.id === id) rec = r; });
    if (!rec) return { ok: false, msg: '这条反馈不存在' };
    try {
      var buf = fillFeedbackDocx(rec);
      var nm = safeFileName(rec.studentName || '学生');
      var stamp = String(rec.date || '').replace(/-/g, '');
      return await exportBufferOut(buf, '班主任科任老师反馈记录_' + nm + '_' + stamp + '.docx', '导出班主任/科任老师反馈记录（Word）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '生成 Word 失败') }; }
  });
  ipcMain.handle('record:summaries', function () {
    var map = {};
    (store.records || []).forEach(function (r) { if (r && r.id) map[r.id] = localSummaryOf(r); });
    return { ok: true, map: map };
  });
  ipcMain.handle('report:monthly', function (e, month) { return buildMonthlyReport(String(month || '')); });
  ipcMain.handle('report:exportDocx', async function (e, month) {
    try {
      var rep = buildMonthlyReport(String(month || ''));
      var buf = buildMonthlyDocx(rep);
      return await exportBufferOut(buf, '心理辅导工作汇报_' + rep.month + '.docx', '导出每月心理辅导工作汇报（Word）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出失败') }; }
  });

  /* ---------------- 第四期：危机两张表 / 板块组合 / 年级升级 ---------------- */
  ipcMain.handle('crisis:list', function () {
    return { ok: true, interviews: store.crisisInterviews || [], registers: store.crisisRegisters || [],
      sectionRegistry: SECTION_REGISTRY, sectionLayouts: (store.settings && store.settings.sectionLayouts) || {},
      gradeMap: (store.settings && store.settings.gradeMap) || {} };
  });
  ipcMain.handle('crisis:interviewSave', function (e, payload) {
    var src = (payload && typeof payload === 'object') ? payload : {};
    var key = String(src.studentKey || '').trim();
    if (!key) return { ok: false, msg: '缺少学生关联键' };
    var list = store.crisisInterviews || (store.crisisInterviews = []);
    var hit = null;
    list.forEach(function (x) { if (x && String(x.studentKey || '') === key) hit = x; });
    var clean = {
      id: hit ? hit.id : uid(), studentKey: key, studentNo: String(src.studentNo || '').trim(),
      name: normStr(src, 'name', 40), gender: normStr(src, 'gender', 6), age: normStr(src, 'age', 10),
      gradeNo: normStr(src, 'gradeNo', 20), gradeName: normStr(src, 'gradeName', 20),
      clsShort: normStr(src, 'clsShort', 20), clsFull: normStr(src, 'clsFull', 40), headTeacher: normStr(src, 'headTeacher', 40),
      marriage: normStr(src, 'marriage', 20), parentChild: normStr(src, 'parentChild', 20),
      interviewDate: isYmd(src.interviewDate) ? src.interviewDate : '',
      durationHour: normStr(src, 'durationHour', 6), durationMin: normStr(src, 'durationMin', 6),
      scaleScore: normTx(src, 'scaleScore', 1000), content: normTx(src, 'content', 8000), result: normTx(src, 'result', 8000),
      teacherNote: normTx(src, 'teacherNote', 8000), level: levelIdOk(src.level || 'none'),
      recordDate: isYmd(src.recordDate) ? src.recordDate : '', interviewer: normStr(src, 'interviewer', 40),
      sourceRecordIds: Array.isArray(src.sourceRecordIds) ? src.sourceRecordIds.slice() : [],
      updatedAt: new Date().toISOString()
    };
    if (hit) Object.assign(hit, clean, { createdAt: hit.createdAt || clean.updatedAt });
    else { clean.createdAt = clean.updatedAt; list.push(clean); }
    saveStore(); broadcast();
    return { ok: true, doc: hit || clean };
  });
  ipcMain.handle('crisis:registerSave', function (e, payload) {
    var src = (payload && typeof payload === 'object') ? payload : {};
    var key = String(src.studentKey || '').trim();
    if (!key) return { ok: false, msg: '缺少学生关联键' };
    var list = store.crisisRegisters || (store.crisisRegisters = []);
    var hit = null;
    list.forEach(function (x) { if (x && String(x.studentKey || '') === key) hit = x; });
    var clean = {
      id: hit ? hit.id : uid(), studentKey: key, studentNo: String(src.studentNo || '').trim(),
      base: (src.base && typeof src.base === 'object') ? src.base : {},
      study: normTx(src, 'study', 500), health: normTx(src, 'health', 500), scale: normTx(src, 'scale', 2000),
      sections: {}, updatedAt: new Date().toISOString()
    };
    var srcSec = (src.sections && typeof src.sections === 'object') ? src.sections : {};
    ['behavior', 'events', 'interview', 'meeting', 'joint', 'progress', 'family'].forEach(function (k) {
      var arr = Array.isArray(srcSec[k]) ? srcSec[k] : ((hit && hit.sections && Array.isArray(hit.sections[k])) ? hit.sections[k] : []);
      clean.sections[k] = arr.map(function (it) {
        return {
          sourceKey: String((it && it.sourceKey) || ''),
          date: String((it && it.date) || ''),
          who: normStr(it || {}, 'who', 40),
          desc: normTx(it || {}, 'desc', 8000)
        };
      });
    });
    if (hit) Object.assign(hit, clean, { createdAt: hit.createdAt || clean.updatedAt });
    else { clean.createdAt = clean.updatedAt; list.push(clean); }
    saveStore(); broadcast();
    return { ok: true, doc: hit || clean };
  });
  ipcMain.handle('crisis:interviewExport', async function (e, key) {
    var doc = crisisDocOf('crisisInterviews', String(key || ''));
    if (!doc) return { ok: false, msg: '该生还没有《学生心理危机评估访谈记录表》' };
    try {
      var buf = fillCrisisInterviewDocx(doc);
      var nm = safeFileName(doc.name || doc.studentKey || '学生');
      var stamp = String(doc.recordDate || doc.interviewDate || ymd(new Date())).replace(/-/g, '');
      return await exportBufferOut(buf, '学生心理危机评估访谈记录表_' + nm + '_' + stamp + '.docx', '导出学生心理危机评估访谈记录表（Word）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出失败') }; }
  });
  ipcMain.handle('crisis:registerExport', async function (e, key) {
    var reg = crisisDocOf('crisisRegisters', String(key || ''));
    if (!reg) return { ok: false, msg: '该生还没有《学生心理危机预警登记表》' };
    try {
      var buf = fillCrisisRegisterDocx(reg);
      var nm = safeFileName((reg.base && reg.base.name) || reg.studentKey || '学生');
      return await exportBufferOut(buf, '学生心理危机预警登记表_' + nm + '.docx', '导出学生心理危机预警登记表（Word）');
    } catch (err) { return { ok: false, msg: String(err && err.message || err || '导出失败') }; }
  });
  ipcMain.handle('sections:save', function (e, payload) {
    var key = String((payload && payload.key) || '');
    if (!SECTION_REGISTRY[key]) return { ok: false, msg: '板块组不存在' };
    var lay = (store.settings.sectionLayouts || (store.settings.sectionLayouts = {}));
    lay[key] = {
      order: Array.isArray(payload.order) ? payload.order.slice() : sectionLayoutOf(key).map(function (x) { return x.id; }),
      hidden: Array.isArray(payload.hidden) ? payload.hidden.slice() : []
    };
    saveStore(); broadcast();
    return { ok: true, layout: lay[key] };
  });
  /* 教职工信息管理（先做班主任管理）：修改班主任 / 目前代班主任；含新增班级对照 */
  ipcMain.handle('staff:save', function (e, payload) {
    payload = payload || {};
    var clsFull = String(payload.clsFull || '').trim();
    var hit = null;
    (store.classRoster || []).forEach(function (r) { if (r && String(r.clsFull || '') === clsFull) hit = r; });
    if (!hit) {
      if (!payload.create) return { ok: false, msg: '该班级不在名单中' };
      var gNo = String(payload.gradeNo || '').trim();
      var gName = String(payload.gradeName || '').trim();
      var cls = String(payload.cls || '').trim();
      if (!gNo || !gName || !cls) return { ok: false, msg: '新增班级需填写数字年级、年级和班级' };
      hit = normalizeRosterRow([gNo, gName, cls, payload.headTeacher || '', payload.substituteHeadTeacher || '']);
      var gi = gradeInfoOf(gNo);
      hit.status = gi.status || '在校';
      store.classRoster.push(hit);
      if (!store.settings.gradeMap[gNo]) store.settings.gradeMap[gNo] = { gradeName: gName, status: hit.status, updatedAt: new Date().toISOString() };
    } else {
      if (typeof payload.headTeacher === 'string') hit.headTeacher = payload.headTeacher.trim().slice(0, 40);
      if (typeof payload.substituteHeadTeacher === 'string') hit.substituteHeadTeacher = payload.substituteHeadTeacher.trim().slice(0, 40);
    }
    saveStore(); broadcast();
    return { ok: true, item: hit };
  });
  /* 学生信息管理：更新状态 / 标记 / 联系电话等（不覆盖导入名单里的其他字段） */
  ipcMain.handle('student:update', function (e, payload) {
    var no = String((payload && payload.studentNo) || '');
    var stu = studentOf(no);
    if (!stu) return { ok: false, msg: '该学生不在名单中' };
    ['status', 'phone', 'psychologicalCommittee', 'health', 'tags'].forEach(function (k) {
      if (payload[k] === undefined) return;
      if (k === 'tags') stu.tags = Array.isArray(payload.tags) ? payload.tags.slice(0, 20).map(function (x) { return String(x || '').trim().slice(0, 20); }).filter(Boolean) : [];
      else stu[k] = String(payload[k] || '').trim().slice(0, 80);
    });
    stu.updatedAt = new Date().toISOString();
    saveStore(); broadcast();
    return { ok: true, student: stu };
  });
  /* 年级班级管理 / 自动升年级 */
  ipcMain.handle('grade:proposal', function () { return Object.assign({ ok: true }, gradeUpgradeProposal()); });
  ipcMain.handle('grade:dismiss', function (e, payload) {
    var st = store.settings || (store.settings = {});
    st.upgradePromptDismissedSchoolYear = String((payload && payload.schoolYear) || '');
    saveStore();
    return { ok: true };
  });
  ipcMain.handle('grade:upgrade', function (e, plan) { return applyGradeUpgrade(plan); });
  ipcMain.handle('grade:status', function (e, payload) {
    var no = String((payload && payload.gradeNo) || ''), status = String((payload && payload.status) || '在校');
    if (!no) return { ok: false, msg: '缺少数字年级' };
    var gm = store.settings.gradeMap || (store.settings.gradeMap = {});
    var cur = gm[no] || gradeInfoOf(no);
    gm[no] = { gradeName: String(cur.gradeName || ''), status: status, updatedAt: new Date().toISOString() };
    (store.classRoster || []).forEach(function (r) { if (r && String(r.gradeNo || '') === no) r.status = status; });
    (store.students || []).forEach(function (s) { if (s && String(s.grade || '') === no) s.status = status; });
    saveStore(); broadcast();
    return { ok: true, gradeMap: gm };
  });

  /* 记录编辑窗口通用：kind = record（辅导记录）/ home（家校共育记录）/ track（危机学生跟进） */
  function editorListOf(kind) {
    if (kind === 'home') { if (!Array.isArray(store.homeRecords)) store.homeRecords = []; return store.homeRecords; }
    if (kind === 'track') { if (!Array.isArray(store.followRecords)) store.followRecords = []; return store.followRecords; }
    if (!Array.isArray(store.records)) store.records = [];
    return store.records;
  }
  ipcMain.handle('record:editorOpen', function (e, payload) {
    payload = payload || {};
    var kind = (payload.kind === 'home' || payload.kind === 'track') ? payload.kind : 'record';
    var mode = payload.mode === 'edit' ? 'edit' : 'new';
    var id = mode === 'edit' ? String(payload.id || '') : null;
    if (mode === 'edit') {
      var found = null;
      editorListOf(kind).forEach(function (r) { if (r && r.id === id) found = r; });
      if (!found) return { ok: false, msg: kind === 'home' ? '这条家校共育记录不存在' : kind === 'track' ? '这条跟进记录不存在' : '这条辅导记录不存在' };
    }
    var data = (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) ? payload.data : {};
    if (mode === 'edit') data = found; /* 编辑：把已保存的记录（按 kind 对应数组）带进编辑窗口回填 */
    return openRecordEditorWindow({ kind: kind, mode: mode, id: id, data: JSON.parse(JSON.stringify(data)) });
  });
  ipcMain.handle('record:editorInit', function () {
    if (!recordCtx) return { ok: false, msg: '编辑内容已失效，请关闭本窗口重新打开' };
    return { ok: true, kind: recordCtx.kind || 'record', mode: recordCtx.mode, id: recordCtx.id, data: recordCtx.data,
      levels: (store.settings.levels || []), students: (store.students || []), classRoster: (store.classRoster || []),
      slots: (store.settings.slots || []), gradeMap: (store.settings.gradeMap || {}),
      records: (store.records || []),
      sectionLayouts: (store.settings.sectionLayouts || {}), sectionRegistry: SECTION_REGISTRY,
      crisisInterviews: (store.crisisInterviews || []), crisisRegisters: (store.crisisRegisters || []) };
  });
  ipcMain.handle('record:editorSave', function (e, payload) {
    if (!recordCtx) return { ok: false, msg: '编辑内容已失效，请关闭本窗口重新打开' };
    var kind = recordCtx.kind || 'record';
    var data = (payload && payload.data && typeof payload.data === 'object') ? payload.data : {};
    var clean, list = editorListOf(kind);
    if (kind === 'home') clean = normalizeHomeData(data);
    else if (kind === 'track') clean = normalizeTrackData(data);
    else clean = normalizeRecordData(data);
    if (!clean.studentName) return { ok: false, msg: '请填写学生姓名' };
    if (!clean.date) return { ok: false, msg: kind === 'track' ? '请选择跟进日期' : (kind === 'home' ? '请选择日期' : '请选择辅导日期') };
    var nowIso = new Date().toISOString();
    var rec = null, editMode = recordCtx.mode === 'edit';
    if (editMode) {
      list.forEach(function (r) { if (r && r.id === recordCtx.id) rec = r; });
      if (!rec) return { ok: false, msg: '这条记录不存在（可能已被删除）' };
      Object.assign(rec, clean, { updatedAt: nowIso });
    } else {
      rec = Object.assign({}, clean, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), createdAt: nowIso, updatedAt: nowIso });
      list.push(rec);
    }
    var crisisSync = (kind === 'record') ? syncCrisisDocsForRecord(rec) : null;
    saveStore();
    broadcast();
    try { if (win && !win.isDestroyed()) win.webContents.send('record:saved', { action: 'save', kind: kind, mode: editMode ? 'edit' : 'new', id: rec.id, type: rec.type, studentName: rec.studentName }); } catch (err) {}
    return { ok: true, kind: kind, id: rec.id, mode: editMode ? 'edit' : 'new', record: rec, crisisSync: crisisSync ? { first: crisisSync.first, changed: crisisSync.changed } : null };
  });
  ipcMain.handle('record:editorDelete', function () {
    if (!recordCtx || recordCtx.mode !== 'edit' || !recordCtx.id) return { ok: false, msg: '没有可删除的记录' };
    var kind = recordCtx.kind || 'record';
    var delId = recordCtx.id, hit = false, list = editorListOf(kind);
    var next = list.filter(function (r) { if (r && r.id === delId) { hit = true; return false; } return true; });
    if (!hit) return { ok: false, msg: '这条记录不存在（可能已被删除）' };
    if (kind === 'home') store.homeRecords = next;
    else if (kind === 'track') store.followRecords = next;
    else store.records = next;
    saveStore();
    broadcast();
    try { if (win && !win.isDestroyed()) win.webContents.send('record:saved', { action: 'delete', kind: kind, mode: 'edit', id: delId }); } catch (err) {}
    return { ok: true, id: delId };
  });
  ipcMain.handle('record:editorClose', function () {
    recordCloseAllow = true;
    if (recordWin && !recordWin.isDestroyed()) recordWin.close();
    return { ok: true };
  });

  ipcMain.handle('data:importPick', async function () {
    var res = await dialog.showOpenDialog(win, {
      title: '选择备份文件',
      properties: ['openFile'],
      filters: [{ name: '备份文件', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
    var parsed = parseBackup(res.filePaths[0]);
    if (!parsed.ok) { importCache = null; return parsed; }
    importCache = { data: parsed.data, themeImage: parsed.themeImage, summary: parsed.summary };
    return { ok: true, summary: parsed.summary, path: res.filePaths[0] };
  });

  ipcMain.handle('data:importApply', function () {
    if (!importCache) return { ok: false, msg: '请先选择要导入的备份文件' };
    var cache = importCache;
    importCache = null;
    try {
      var nxt = cache.data;
      if (cache.themeImage) {
        try {
          var extMap = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/bmp': '.bmp' };
          var dir = path.join(app.getPath('userData'), 'themes');
          fs.mkdirSync(dir, { recursive: true });
          var dest = path.join(dir, 'imported-' + Date.now() + (extMap[cache.themeImage.mime] || '.png'));
          fs.writeFileSync(dest, Buffer.from(cache.themeImage.data, 'base64'));
          if (nxt.settings.theme) nxt.settings.theme.customPath = dest;
        } catch (e) { console.error('restore theme image failed', e); }
      }
      store = deepMerge(defaultStore(), nxt);
      ensureFourthStore(store);
      seedBuiltinHolidays(store);
      ensureNoneLevel(store);
      // 运行时字段一律重置
      store.settings.bounds = null;
      if (!Array.isArray(store.appointments)) store.appointments = [];
      if (!Array.isArray(store.pending)) store.pending = [];
      if (!Array.isArray(store.records)) store.records = [];
      if (!Array.isArray(store.homeRecords)) store.homeRecords = [];
      if (!Array.isArray(store.followRecords)) store.followRecords = [];
      if (!Array.isArray(store.students)) store.students = [];
      if (!Array.isArray(store.classRoster)) store.classRoster = [];
      if (!Array.isArray(store.teacherFeedback)) store.teacherFeedback = [];
      if (typeof store.studentImportNote !== 'string') store.studentImportNote = '';
      store.settings.onboarded = true;
      saveStore();
      applyPinTop();
      try { if (typeof startApiServer === 'function') startApiServer(); } catch (e) {}
      broadcast();
      setTimeout(tick, 200);
      return { ok: true };
    } catch (e) { return { ok: false, msg: String(e && e.message || e || '导入失败') }; }
  });

  ipcMain.handle('data:importCancel', function () { importCache = null; return { ok: true }; });

  ipcMain.handle('app:uninstall', function () {
    var un = uninstallerPath();
    if (!un) return { ok: false, msg: '当前是免安装版，没有卸载程序；直接删除程序文件夹即可（数据可另行删除）' };
    try {
      var child = spawn(un, [], { detached: true, stdio: 'ignore' });
      child.unref();
      setTimeout(function () { app.isQuitting = true; app.quit(); }, 600);
      return { ok: true };
    } catch (err) { return { ok: false, msg: String(err && err.message || err) }; }
  });
  ipcMain.handle('app:openMailto', function (e, url) {
    url = String(url || '');
    if (url.slice(0, 7).toLowerCase() !== 'mailto:') return { ok: false };
    try { require('electron').shell.openExternal(url); return { ok: true }; } catch (err) { return { ok: false }; }
  });
  ipcMain.handle('app:autolaunch', function (e, enable) {
    try {
      if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!enable });
      else app.setLoginItemSettings({ openAtLogin: !!enable, path: process.execPath, args: [app.getAppPath()] });
    } catch (err) { return { ok: false, msg: String(err && err.message || err) }; }
    broadcast();
    return { ok: true, autoLaunch: metaInfo().autoLaunch };
  });

  /* 检查更新：手动检查 / 下载并校验 / 启动安装包 / 打开下载页 / 忽略版本 */
  ipcMain.handle('update:check', async function (e, opts) {
    return await checkForUpdate({ feedUrl: opts && opts.feedUrl, silent: false });
  });
  ipcMain.handle('update:download', async function () {
    var r = updateState.result;
    if (!r || !r.ok || r.status !== 'newer') return { ok: false, msg: '当前没有可下载的新版本，请先检查更新' };
    if (updateState.downloading) return { ok: false, msg: '正在下载中，请稍候' };
    if (!validHttpUrl(r.url)) return { ok: false, msg: '更新清单里没有安装包下载直链，请改用浏览器打开发布页下载', usePage: true };
    var urlPath = '';
    try { urlPath = new URL(r.url).pathname; } catch (e) {}
    if (!/\.exe$/i.test(urlPath) && !/\.exe$/i.test(r.fileName || '')) return { ok: false, msg: '清单里的地址不是 .exe 安装包直链，请改用浏览器下载', usePage: true };
    var fileName = safeExeName(r.fileName || baseNameFromUrl(r.url, ''), r.latest);
    var dir = path.join(app.getPath('temp'), 'psych-consult-note-update');
    var dest = path.join(dir, fileName);
    updateState.downloading = true;
    updateState.progress = { received: 0, total: r.size || 0, percent: 0 };
    updateState.downloaded = null;
    sendUpdateState();
    try {
      fs.mkdirSync(dir, { recursive: true });
      var lastSent = 0;
      var got = await downloadUpdateFile(r.url, dest, function (p) {
        updateState.progress = { received: p.received, total: p.total || r.size || 0, percent: p.percent };
        var tn = Date.now();
        if (tn - lastSent > 160 || p.percent >= 100) { lastSent = tn; sendUpdateState(); }
      }, 0);
      var verified = null;
      if (r.sha256) {
        var h256 = await hashFileHex(dest, 'sha256');
        if (!hashMatches(h256, r.sha256, 'sha256')) {
          try { fs.unlinkSync(dest); } catch (e) {}
          throw new Error('安装包 SHA256 校验不通过：文件可能被篡改或下载不完整，已自动删除');
        }
        verified = 'sha256';
      } else if (r.sha512) {
        var h512 = await hashFileHex(dest, 'sha512');
        if (!hashMatches(h512, r.sha512, 'sha512')) {
          try { fs.unlinkSync(dest); } catch (e) {}
          throw new Error('安装包 SHA512 校验不通过：文件可能被篡改或下载不完整，已自动删除');
        }
        verified = 'sha512';
      }
      updateState.downloading = false;
      updateState.progress = null;
      updateState.downloaded = { path: dest, fileName: path.basename(dest), bytes: got.bytes, verified: verified, version: r.latest, at: Date.now() };
      sendUpdateState();
      return { ok: true, path: dest, bytes: got.bytes, verified: verified };
    } catch (err) {
      updateState.downloading = false;
      updateState.progress = null;
      sendUpdateState();
      var dm = String(err && err.message || err || '下载失败');
      if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up/i.test(dm)) dm = '下载失败：网络连接中断，请稍后重试';
      return { ok: false, msg: dm };
    }
  });
  ipcMain.handle('update:runInstaller', function () {
    var d = updateState.downloaded;
    if (!d || !d.path || !fs.existsSync(d.path)) return { ok: false, msg: '安装包不存在，请重新下载' };
    if (path.extname(d.path).toLowerCase() !== '.exe') return { ok: false, msg: '下载的文件不是安装程序，无法启动' };
    try {
      var child = spawn(d.path, [], { detached: true, stdio: 'ignore' });
      child.unref();
      setTimeout(function () { app.isQuitting = true; app.quit(); }, 1200);
      return { ok: true };
    } catch (err) { return { ok: false, msg: String(err && err.message || err) }; }
  });
  ipcMain.handle('update:openPage', function () {
    var r = updateState.result || {};
    var url = r.pageUrl || r.url || '';
    if (!validHttpUrl(url)) return { ok: false, msg: '没有可打开的发布页地址' };
    try { require('electron').shell.openExternal(url); return { ok: true }; } catch (err) { return { ok: false, msg: String(err && err.message || err) }; }
  });
  ipcMain.handle('update:ignore', function () {
    var r = updateState.result;
    if (!r || !r.ok) return { ok: false, msg: '还没有检查结果' };
    store.settings.update = Object.assign({ feedUrl: '', autoCheck: true, skippedVersion: '', lastCheckAt: 0 }, store.settings.update || {}, { skippedVersion: r.latest });
    updateState.result.skipped = true;
    saveStore();
    sendUpdateState();
    broadcast();
    return { ok: true, latest: r.latest };
  });

  ipcMain.on('app:resize', function (e, h) { resizeWindowHeight(h); });
  ipcMain.on('app:collapsed', function (e, c) { c = !!c; if (winCollapsed === c) return; winCollapsed = c; applyTaskbar(); });
  ipcMain.on('app:hide', function () { if (win) win.hide(); });
  ipcMain.on('app:quit', function () { app.isQuitting = true; app.quit(); });
  ipcMain.on('app:openDataFolder', function () { try { require('electron').shell.openPath(app.getPath('userData')); } catch (e) {} });
  ipcMain.on('app:copy', function (e, text) { try { clipboard.writeText(String(text || '')); } catch (err) {} });
  ipcMain.handle('app:show', function () { showWindow(); });
}

/* ------------------------------------------------------------------ 启动 */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', function () { showWindow(); });
  app.whenReady().then(function () {
    loadStore();
    createWindow();
    createTray();
    registerIpc();
    startApiServer();
    startInboxWatcher();
    try {
      powerMonitor.on('lock-screen', function () { broadcastLock('system:lock'); });
      powerMonitor.on('suspend', function () { broadcastLock('system:lock'); });
    } catch (e) {}
    // 启动时：允许联网且还没有今年数据 → 自动获取一次
    (async function () {
      await new Promise(function (r) { setTimeout(r, 1500); });
      var y = new Date().getFullYear();
      var okAllow = store.settings.onboarded && store.settings.holidays.allow === true;
      if (!win || win.isDestroyed()) return;
      win.webContents.send('state:update', publicState(false));
      if (okAllow) {
        var need = !store.settings.holidays.years[y] || !store.settings.holidays.years[y + 1];
        var lastAuto = store.settings.holidays.lastAutoTry || 0;
        if (need && Date.now() - lastAuto > 6 * 3600000 && Date.now() - holidayLastAttempt > 3600000) {
          holidayLastAttempt = Date.now();
          store.settings.holidays.lastAutoTry = Date.now();
          saveStore();
          fetchHolidays(false);
        }
      }
    })();
    // 启动后自动检查更新（每天一次，仅当填写了更新清单地址且开启自动检查）；之后每 30 分钟再判断一次
    (async function () {
      await new Promise(function (r) { setTimeout(r, 7000); });
      maybeAutoCheckUpdate();
    })();
    setInterval(maybeAutoCheckUpdate, 30 * 60 * 1000);
    setInterval(tick, 20000);
    setTimeout(tick, 4000);
  });

  app.on('before-quit', function () { app.isQuitting = true; stopApiServer(); try { if (inboxWatcher) inboxWatcher.close(); } catch (e) {} });
  app.on('window-all-closed', function () { if (app.isQuitting) app.quit(); });
}
