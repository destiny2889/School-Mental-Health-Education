'use strict';
/* 打包后生成更新清单：dist/update.json 与 dist/latest.yml
 * 用法：node scripts/make-update-meta.js ["更新说明（可多行）"]
 * 说明：update.json 里的 url 使用相对文件名，和安装包放在同一个可公开访问的目录即可直接下载；
 *       也可以把 url 改成完整的 https 直链，把 pageUrl 改成发布页地址。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const dist = path.join(root, 'dist');
const exeName = 'PsychConsultNote-Setup-' + pkg.version + '.exe';
const exePath = path.join(dist, exeName);
if (!fs.existsSync(exePath)) {
  console.error('未找到安装包：' + exePath + '\n请先运行 electron-builder 打包。');
  process.exit(1);
}
const data = fs.readFileSync(exePath);
const sha256 = crypto.createHash('sha256').update(data).digest('hex');
const sha512b64 = crypto.createHash('sha512').update(data).digest('base64');
const size = data.length;
const now = new Date();
const pad = n => String(n).padStart(2, '0');
const pubDate = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
const notes = process.argv[2] || pkg.releaseNotes || '更新说明：请把本次版本的主要变化写在这里（可分成多行）。';

const updateJson = {
  version: pkg.version,
  pubDate: pubDate,
  notes: notes,
  url: exeName,
  pageUrl: '',
  sha256: sha256,
  size: size
};
fs.writeFileSync(path.join(dist, 'update.json'), JSON.stringify(updateJson, null, 2) + '\n', 'utf8');

const encUrl = encodeURIComponent(exeName);
const yml = [
  'version: ' + pkg.version,
  'files:',
  '  - url: ' + encUrl,
  '    sha512: ' + sha512b64,
  '    size: ' + size,
  'path: ' + encUrl,
  'sha512: ' + sha512b64,
  "releaseDate: '" + pubDate + "'",
  'releaseNotes: |',
  notes.split(/\r?\n/).map(function (l) { return '  ' + l; }).join('\n'),
  ''
].join('\n');
fs.writeFileSync(path.join(dist, 'latest.yml'), yml, 'utf8');
fs.writeFileSync(path.join(dist, 'SHA256SUMS.txt'), sha256 + '  ' + exeName + '\n', 'utf8');

console.log('已生成 dist/update.json、dist/latest.yml 与 dist/SHA256SUMS.txt（v' + pkg.version + '，' + size + ' 字节）');
console.log('SHA256=' + sha256);
