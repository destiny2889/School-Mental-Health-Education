'use strict';
/* 从 GitHub Release 生成 Gitee 发行版用的 update.json。
 * 用法：
 *   node scripts/make-gitee-meta.js [tag]
 *     tag 省略时取 GitHub 最新 Release；例如：node scripts/make-gitee-meta.js v1.9.1
 *   123 云盘链接读取 scripts/gitee-page.txt 第一行，也可用环境变量 GITEE_PAGE_URL 覆盖。
 * 输出：gitee-release/update.json、gitee-release/SHA256SUMS.txt
 * 说明：Gitee 发行版不能上传超过 100 MB 的 exe，因此 update.json 的 url 用 GitHub 绝对直链，
 *       pageUrl 指向 123 云盘；main.js 的“检查更新”读 Gitee 的 /releases/download/latest/update.json。
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const root = path.resolve(__dirname, '..');
const repo = 'destiny2889/School-Mental-Health-Education';
const tag = process.argv[2] || '';
const apiUrl = tag
  ? 'https://api.github.com/repos/' + repo + '/releases/tags/' + encodeURIComponent(tag)
  : 'https://api.github.com/repos/' + repo + '/releases/latest';

function readPageUrl() {
  const f = path.join(__dirname, 'gitee-page.txt');
  if (!fs.existsSync(f)) return '';
  return fs.readFileSync(f, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean)[0] || '';
}
const pageUrl = (process.env.GITEE_PAGE_URL || readPageUrl() || '').trim();

function get(url, accept) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': 'psych-consult-note-release-tool',
        'Accept': accept || 'application/vnd.github+json'
      }
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return get(res.headers.location, accept).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode + ' ' + url));
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('请求超时：' + url)));
  });
}

(async () => {
  const rel = JSON.parse(await get(apiUrl));
  const assets = Array.isArray(rel.assets) ? rel.assets : [];
  const exe = assets.find(a => /\.exe$/i.test(a.name));
  const metaAsset = assets.find(a => a.name === 'update.json');
  if (!exe) throw new Error('该 Release 没有 exe 附件：' + rel.tag_name);
  if (!metaAsset) throw new Error('该 Release 没有 update.json 附件：' + rel.tag_name);

  const meta = JSON.parse(await get(
    'https://api.github.com/repos/' + repo + '/releases/assets/' + metaAsset.id,
    'application/octet-stream'
  ));
  if (meta.size && meta.size !== exe.size) {
    console.warn('警告：update.json 的 size(' + meta.size + ') 与 exe 附件(' + exe.size + ')不一致，以 exe 为准。');
  }
  if (!pageUrl) console.warn('警告：未填写 123 云盘链接，请检查 scripts/gitee-page.txt。');

  const out = {
    version: meta.version || String(rel.tag_name).replace(/^v/, ''),
    pubDate: meta.pubDate || String(rel.published_at || '').slice(0, 10),
    notes: meta.notes || rel.body || '',
    url: exe.browser_download_url,
    pageUrl: pageUrl,
    sha256: meta.sha256 || '',
    size: exe.size
  };
  const dir = path.join(root, 'gitee-release');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'update.json'), JSON.stringify(out, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'SHA256SUMS.txt'), out.sha256 + '  ' + exe.name + '\n', 'utf8');
  console.log('已生成 gitee-release/update.json 与 SHA256SUMS.txt');
  console.log('版本：' + out.version + '  文件：' + exe.name + '  大小：' + out.size);
  console.log('SHA256：' + out.sha256);
  console.log('下载直链：' + out.url);
  console.log('发布页：' + out.pageUrl);
})().catch(e => {
  console.error('生成失败：' + e.message);
  process.exit(1);
});
