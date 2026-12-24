'use strict';
/* 用 Gitee API 创建发行版并上传附件，免去在网页上点选。
 * 令牌读取顺序：环境变量 GITEE_TOKEN → scripts/gitee-token.txt（该文件已在 .gitignore 中忽略）
 * 令牌获取：https://gitee.com/profile/personal_access_tokens（勾选 projects 权限即可）
 *
 * 单独使用：
 *   node scripts/publish-gitee-release.js v1.9.1 --body-file gitee-release/Release说明.md gitee-release/update.json gitee-release/SHA256SUMS.txt gitee-release/安装说明.txt
 * 追加 --force 可覆盖同名附件（用于修正已上传文件）。
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const OWNER = 'freedom2889';
const REPO = 'School-Mental-Health-Education';
const API = 'https://gitee.com/api/v5/repos/' + OWNER + '/' + REPO;
const UA = { 'User-Agent': 'psych-consult-note-release-tool' };

function getToken() {
  let tok = (process.env.GITEE_TOKEN || '').trim();
  if (!tok) {
    const f = path.resolve(__dirname, 'gitee-token.txt');
    if (fs.existsSync(f)) tok = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/)[0].trim();
  }
  return tok;
}

function request(method, url, body, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request({
      hostname: u.hostname, path: u.pathname + u.search, method,
      headers: Object.assign({}, UA, headers || {})
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return request(method, res.headers.location, body, headers).then(resolve, reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (e) {}
        if (res.statusCode >= 400) {
          return reject(new Error('HTTP ' + res.statusCode + ' ' + text.slice(0, 400)));
        }
        resolve(json === null ? text : json);
      });
    });
    req.on('error', reject);
    req.setTimeout(90000, () => req.destroy(new Error('请求超时：' + url)));
    if (body) req.write(body);
    req.end();
  });
}

function postJson(urlPath, obj) {
  return request('POST', API + urlPath, JSON.stringify(obj), { 'Content-Type': 'application/json' });
}

function buildMultipart(token, filePath) {
  const boundary = '----GiteeRelease' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const name = path.basename(filePath);
  const head = Buffer.from(
    '--' + boundary + '\r\n' +
    'Content-Disposition: form-data; name="access_token"\r\n\r\n' + token + '\r\n' +
    '--' + boundary + '\r\n' +
    'Content-Disposition: form-data; name="file"; filename="' + name + '"\r\n' +
    'Content-Type: application/octet-stream\r\n\r\n', 'utf8'
  );
  const tail = Buffer.from('\r\n--' + boundary + '--\r\n', 'utf8');
  return {
    body: Buffer.concat([head, fs.readFileSync(filePath), tail]),
    contentType: 'multipart/form-data; boundary=' + boundary
  };
}

async function findRelease(tag, token) {
  const r = await request('GET', API + '/releases/tags/' + encodeURIComponent(tag) + '?access_token=' + encodeURIComponent(token));
  if (Array.isArray(r)) return r[0] || null;
  return (r && r.id) ? r : null;
}

async function createRelease(tag, name, body, token) {
  const r = await postJson('/releases', {
    access_token: token,
    tag_name: tag,
    name: name || ('心理辅导预约便签 ' + tag),
    body: body || '',
    target_commitish: 'master',
    prerelease: false
  });
  if (!r || !r.id) {
    const found = await findRelease(tag, token);
    if (found) return found;
    throw new Error('创建发行版未返回 id：' + JSON.stringify(r).slice(0, 300));
  }
  return r;
}

async function updateReleaseBody(rel, body, token) {
  // Gitee v5 要求 PATCH 同时带 name 和 tag_name，否则返回 400
  const r = await request('PATCH', API + '/releases/' + rel.id + '?access_token=' + encodeURIComponent(token),
    JSON.stringify({ name: rel.name || ('心理辅导预约便签 ' + rel.tag_name), tag_name: rel.tag_name, body: body || '' }),
    { 'Content-Type': 'application/json' });
  console.log('  已更新发行版描述');
  return r;
}

async function listAssets(releaseId, token) {
  const r = await request('GET', API + '/releases/' + releaseId + '/attach_files?access_token=' + encodeURIComponent(token));
  return Array.isArray(r) ? r : [];
}

async function uploadAsset(releaseId, filePath, token, force) {
  const assets = await listAssets(releaseId, token);
  const name = path.basename(filePath);
  const old = assets.find(a => a.name === name);
  if (old && !force) {
    console.log('  跳过已存在附件：' + name + '（如需覆盖加 --force）');
    return 'skip';
  }
  if (old && force) {
    try {
      await request('DELETE', API + '/releases/' + releaseId + '/attach_files/' + old.id + '?access_token=' + encodeURIComponent(token));
      console.log('  已删除旧附件：' + name);
    } catch (e) {
      console.warn('  删除旧附件失败（继续尝试上传）：' + e.message);
    }
  }
  const mp = buildMultipart(token, filePath);
  const r = await request('POST', API + '/releases/' + releaseId + '/attach_files', mp.body, { 'Content-Type': mp.contentType });
  console.log('  已上传附件：' + name + ' (' + (fs.statSync(filePath).size / 1024).toFixed(1) + ' KB)');
  return r;
}

async function publishGiteeRelease(opts) {
  const token = opts.token || getToken();
  if (!token) throw new Error('缺少 Gitee 私人令牌：设置环境变量 GITEE_TOKEN，或把令牌写入 scripts/gitee-token.txt');
  let rel = await findRelease(opts.tag, token);
  if (!rel) {
    rel = await createRelease(opts.tag, opts.name, opts.body, token);
    console.log('Gitee 发行版已创建：' + opts.tag + ' (id=' + rel.id + ')');
  } else {
    console.log('Gitee 发行版已存在：' + opts.tag + ' (id=' + rel.id + ')');
    if (opts.body) await updateReleaseBody(rel, opts.body, token);
  }
  for (const f of (opts.files || [])) {
    if (!fs.existsSync(f)) throw new Error('附件不存在：' + f);
    await uploadAsset(rel.id, f, token, !!opts.force);
  }
  return rel;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const tag = args.find(a => !a.startsWith('--') && !a.endsWith('.json') && !a.endsWith('.txt') && !a.endsWith('.md'));
  const force = args.includes('--force');
  const bi = args.indexOf('--body-file');
  const bodyFile = bi >= 0 ? args[bi + 1] : '';
  const files = args.filter(a => /\.(json|txt|md)$/i.test(a) && a !== bodyFile);
  if (!tag) { console.error('用法：node scripts/publish-gitee-release.js <tag> [--body-file <文件>] [--force] <附件...>'); process.exit(1); }
  const body = bodyFile && fs.existsSync(bodyFile) ? fs.readFileSync(bodyFile, 'utf8') : '';
  publishGiteeRelease({ tag, body, files, force })
    .then(r => console.log('完成：https://gitee.com/' + OWNER + '/' + REPO + '/releases/tag/' + r.tag_name))
    .catch(e => { console.error('失败：' + e.message); process.exit(1); });
}

module.exports = { getToken, findRelease, createRelease, uploadAsset, publishGiteeRelease };
