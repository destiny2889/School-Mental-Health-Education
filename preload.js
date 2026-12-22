'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: function () { return ipcRenderer.invoke('state:get'); },
  save: function (partial) { return ipcRenderer.invoke('state:save', partial); },
  pickTheme: function () { return ipcRenderer.invoke('theme:pick'); },
  setTheme: function (payload) { return ipcRenderer.invoke('theme:set', payload); },
  fetchHolidays: function (force) { return ipcRenderer.invoke('holidays:fetch', force); },
  setPassword: function (pw) { return ipcRenderer.invoke('lock:setPassword', pw); },
  checkPassword: function (pw) { return ipcRenderer.invoke('lock:check', pw); },
  hasPassword: function () { return ipcRenderer.invoke('lock:hasPassword'); },
  setAutoLaunch: function (enable) { return ipcRenderer.invoke('app:autolaunch', enable); },
  resize: function (h) { ipcRenderer.send('app:resize', h); },
  setCollapsed: function (c) { ipcRenderer.send('app:collapsed', !!c); },
  hide: function () { ipcRenderer.send('app:hide'); },
  quit: function () { ipcRenderer.send('app:quit'); },
  openDataFolder: function () { ipcRenderer.send('app:openDataFolder'); },
  copyText: function (text) { ipcRenderer.send('app:copy', text); },
  uninstall: function () { return ipcRenderer.invoke('app:uninstall'); },
  openMailto: function (url) { return ipcRenderer.invoke('app:openMailto', url); },
  /* 数据备份 / 迁移 */
  exportData: function () { return ipcRenderer.invoke('data:export'); },
  exportExcel: function () { return ipcRenderer.invoke('data:exportExcel'); },
  exportRecordDocx: function (id) { return ipcRenderer.invoke('record:exportDocx', id); },
  /* 辅导记录独立编辑窗口 */
  openRecordEditor: function (payload) { return ipcRenderer.invoke('record:editorOpen', payload); },
  recEditorInit: function () { return ipcRenderer.invoke('record:editorInit'); },
  recEditorSave: function (data) { return ipcRenderer.invoke('record:editorSave', { data: data }); },
  recEditorDelete: function () { return ipcRenderer.invoke('record:editorDelete'); },
  recEditorClose: function () { return ipcRenderer.invoke('record:editorClose'); },
  onRecEditorReload: function (cb) { ipcRenderer.on('record:editorReload', function () { cb(); }); },
  onRecEditorAskClose: function (cb) { ipcRenderer.on('record:editorAskClose', function () { cb(); }); },
  onRecordSaved: function (cb) { ipcRenderer.on('record:saved', function (e, p) { cb(p); }); },
  importPick: function () { return ipcRenderer.invoke('data:importPick'); },
  importApply: function () { return ipcRenderer.invoke('data:importApply'); },
  importCancel: function () { return ipcRenderer.invoke('data:importCancel'); },
  /* 未定时预约与外部接入 */
  readClipboard: function () { return ipcRenderer.invoke('clipboard:read'); },
  apiSet: function (payload) { return ipcRenderer.invoke('api:set', payload); },
  openInbox: function () { return ipcRenderer.invoke('inbox:open'); },
  scanInbox: function () { return ipcRenderer.invoke('inbox:scan'); },
  /* 检查更新 */
  checkUpdate: function (opts) { return ipcRenderer.invoke('update:check', opts || {}); },
  downloadUpdate: function () { return ipcRenderer.invoke('update:download'); },
  runInstaller: function () { return ipcRenderer.invoke('update:runInstaller'); },
  openUpdatePage: function () { return ipcRenderer.invoke('update:openPage'); },
  ignoreUpdate: function () { return ipcRenderer.invoke('update:ignore'); },
  onState: function (cb) { ipcRenderer.on('state:update', function (e, s) { cb(s); }); },
  onUpdate: function (cb) { ipcRenderer.on('update:state', function (e, u) { cb(u); }); },
  onAlert: function (cb) { ipcRenderer.on('ui:alert', function (e, p) { cb(p); }); },
  onLock: function (cb) { ipcRenderer.on('system:lock', function () { cb(); }); },
  onOpenSettings: function (cb) { ipcRenderer.on('ui:open-settings', function () { cb(); }); }
});
