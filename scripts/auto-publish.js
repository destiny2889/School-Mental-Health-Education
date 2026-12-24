'use strict';
/* 一键发版：改好 package.json 的 version 与 releaseNotes 后，双击「一键发版.bat」即可。
 * 自动完成：git 提交/打 tag/推 Gitee → 等 GitHub Actions 出 Release → 生成 Gitee 清单与说明
 *          → 用 Gitee API 创建发行版并上传 3 个小文件 → 生成小红书发货文案。
 * 仍需手动的两件事：123 云盘替换 exe（链接不变）；小红书自动发货文案粘贴新内容。
 */
const fs = require('fs');
const path = require('path');
const https = require('https');
const cp = require('child_process');
const { publishGiteeRelease, getToken } = require('./publish-gitee-release');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const tag = 'v' + version;
const notes = pkg.releaseNotes || '';
const repo = 'destiny2889/School-Mental-Health-Education';
const args = process.argv.slice(2);
const skipGit = args.includes('--skip-git');
const maxWaitMin = Number((args.find(a => a.startsWith('--wait=')) || '').split('=')[1] || 60);

function log(s) { console.log(s); }
function run(cmd, cmdArgs, allowFail) {
  try {
    return cp.execFileSync(cmd, cmdArgs, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    if (allowFail) return '';
    throw new Error(cmd + ' ' + cmdArgs.join(' ') + ' 失败：' + (e.stderr || e.message).slice(0, 400));
  }
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'psych-consult-note-release-tool', 'Accept': 'application/vnd.github+json' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return getJson(res.headers.location).then(resolve, reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode === 404) return resolve(null);
        if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode + ' ' + text.slice(0, 200)));
        try { resolve(JSON.parse(text)); } catch (e) { reject(new Error('响应不是 JSON：' + text.slice(0, 200))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(25000, () => req.destroy(new Error('请求超时')));
  });
}

async function waitForGitHubRelease() {
  const url = 'https://api.github.com/repos/' + repo + '/releases/tags/' + encodeURIComponent(tag);
  const deadline = Date.now() + maxWaitMin * 60 * 1000;
  log('等待 GitHub Actions 自动打包出 ' + tag + '（最长 ' + maxWaitMin + ' 分钟，每 60 秒查一次）...');
  while (true) {
    try {
      const rel = await getJson(url);
      if (rel && Array.isArray(rel.assets) && rel.assets.some(a => /\.exe$/i.test(a.name))) {
        log('GitHub Release 已就绪：' + rel.html_url);
        return rel;
      }
    } catch (e) {
      log('  查询暂时失败（' + e.message + '），继续等待...');
    }
    if (Date.now() >= deadline) break;
    await sleep(60000);
  }
  throw new Error('等待超时：GitHub 还没有 ' + tag + ' 的 exe 附件。请先到 GitHub Actions 手动运行一次 "Sync from Gitee"，再重新运行本脚本。');
}

function generateDocs(meta, pageUrl, panCode) {
  const code = panCode || '见分享页';
  const dir = path.join(root, 'gitee-release');
  const pubDate = meta.pubDate || new Date().toISOString().slice(0, 10);
  const exeName = 'PsychConsultNote-Setup-' + version + '.exe';
  const ghPage = 'https://github.com/' + repo + '/releases/tag/' + tag;
  const giteePage = 'https://gitee.com/freedom2889/School-Mental-Health-Education/releases/tag/' + tag;
  const feed = 'https://gitee.com/freedom2889/School-Mental-Health-Education/releases/download/latest/update.json';

  const install = [
    '心理辅导预约便签 v' + version + ' 安装说明',
    '====================================',
    '',
    '适用：Windows x64（建议 Windows 10/11 64 位）',
    '安装包：' + exeName + '（约 ' + (meta.size / 1024 / 1024).toFixed(1) + ' MB）',
    '',
    '一、下载',
    '1. 国内（123 云盘）：' + (pageUrl || '[待填 123 云盘链接]') + ' 提取码：' + code,
    '2. GitHub 备用：' + ghPage,
    '3. 如果 123 云盘提示登录或限速，可改用 GitHub；两个地址是同一个安装包。',
    '',
    '二、安装',
    '1. 下载后双击，按安装向导完成，可自选安装目录。',
    '2. 如果出现“Windows 已保护你的电脑”：先核对下面的 SHA256，一致再点「更多信息」→「仍要运行」。',
    '3. 如果 360 / 火绒等杀软拦截：先核对 SHA256；一致再选择信任 / 放行；不确定就截图反馈，不要直接关杀软。',
    '',
    '三、校验',
    'SHA256：' + meta.sha256,
    'CMD：certutil -hashfile ' + exeName + ' SHA256',
    'PowerShell：Get-FileHash .\\' + exeName + ' -Algorithm SHA256',
    '不一致就不要安装，重新下载。',
    '',
    '四、首次打开',
    '1. 选择所在省市、是否允许联网获取法定节假日（不允许也能用内置的 2026、2027 年安排）。',
    '2. 校历在「设置 → 本学期校历」里填写寒暑假、春秋假和本地特色假期。',
    '3. 点右上角 » 收起成小条；点 × 收进系统托盘，继续提醒；右键托盘图标可显示便签、打开设置或退出。',
    '4. 旧版本覆盖安装会沿用原有预约、设置和辅导记录。',
    '',
    '五、数据与备份',
    '1. 数据只保存在本机：%APPDATA%\\心理辅导预约便签\\data.json，不上传服务器，不含账号体系。',
    '2. 换电脑：设置 → 启动与数据 → 导出备份 / 导入备份（.json）。',
    '3. 导出的 Word、Excel 含学生姓名、班级及心理评估信息，请勿发到公开群或公开链接。',
    '',
    '六、检查更新',
    '设置 → 检查更新 → 更新清单地址填：',
    feed,
    '（该地址固定指向本仓库最新发行版的 update.json，以后发新版无需修改。）',
    '',
    '七、说明',
    '本工具为个人自发开发的教学辅助工具，与任何教育主管部门、学校官方系统无关；提醒依赖程序与 Windows 通知，请勿作为唯一定期依据。',
    ''
  ].join('\n');

  const releaseBody = [
    '# 心理辅导预约便签 v' + version,
    '',
    '给学校心理老师用的桌面预约便签：贴在屏幕右侧、默认始终置顶、可折叠；排预约、按时提醒、记录完成与后续跟进。Windows x64，Electron 开发，MIT 开源，公益免费。',
    '',
    '## 本版更新',
    '',
    notes,
    '',
    '## 下载',
    '',
    '- **国内（123 云盘）**：' + (pageUrl || '[待填 123 云盘链接]') + ' 提取码：' + code,
    '- **GitHub 备用**：' + ghPage,
    '- 文件名：`' + exeName + '`（约 ' + (meta.size / 1024 / 1024).toFixed(1) + ' MB，Windows x64）',
    '- 说明：Gitee 发行版单附件上限 100 MB，安装包本体不在 Gitee 附件里，请用上面的 123 云盘或 GitHub 地址。',
    '',
    '## 校验',
    '',
    '```text',
    'SHA256: ' + meta.sha256,
    '```',
    '',
    '```cmd',
    'certutil -hashfile ' + exeName + ' SHA256',
    '```',
    '',
    '不一致就不要安装，重新下载。',
    '',
    '## 安装',
    '',
    '1. 下载后双击，按安装向导完成，可自选安装目录。',
    '2. 如果出现“Windows 已保护你的电脑”：先核对上面的 SHA256，一致再点「更多信息」→「仍要运行」。',
    '3. 如果 360 / 火绒拦截：先核对 SHA256，再选择信任 / 放行；不要直接关杀软。',
    '4. 首次打开选择省市、是否允许联网获取法定节假日；校历在「设置 → 本学期校历」。',
    '5. 旧版本覆盖安装会沿用原有预约、设置和辅导记录。',
    '',
    '## 数据与隐私',
    '',
    '- 数据只保存在本机 `%APPDATA%\\心理辅导预约便签\\data.json`，不上传服务器，不含账号体系。',
    '- 导出的备份、Word 记录卡与 Excel 台账含学生姓名、班级及心理评估信息，请勿发到公开群或公开链接。',
    '- 本工具为个人自发开发的教学辅助工具，与任何教育主管部门、学校官方系统无关；提醒依赖程序与 Windows 通知，请勿作为唯一定期依据。',
    '',
    '## 检查更新',
    '',
    '设置 → 检查更新 → 更新清单地址填：',
    '',
    '```text',
    feed,
    '```',
    '',
    '发行版页面：' + giteePage,
    ''
  ].join('\n');

  const xhs = [
    '【心理辅导预约便签 v' + version + ' 安装包】',
    '',
    '适用：Windows x64（建议 Win10/11 64 位）',
    '国内下载（123 云盘）：' + (pageUrl || '[待填 123 云盘链接]') + ' 提取码：' + code,
    'GitHub 备用：' + 'https://github.com/' + repo + '/releases/tag/' + tag,
    '',
    '文件：' + exeName + '（约 ' + (meta.size / 1024 / 1024).toFixed(1) + ' MB）',
    'SHA256：' + meta.sha256,
    '校验（CMD）：certutil -hashfile ' + exeName + ' SHA256',
    '',
    '安装：下载后双击按向导安装。若出现“Windows 已保护你的电脑”，先核对上面的 SHA256，一致再点“更多信息 → 仍要运行”。',
    '首次打开：选择省市、是否允许联网获取法定节假日；校历在 设置 → 本学期校历。',
    '数据：只存本机 %APPDATA%\\心理辅导预约便签\\data.json；换电脑用 设置 → 启动与数据 → 导出/导入备份。',
    '',
    '虚拟商品自动发货，发货后不支持无理由退款；安装问题请在本笔记评论区留言。',
    ''
  ].join('\n');

  fs.writeFileSync(path.join(dir, '安装说明.txt'), install, 'utf8');
  fs.writeFileSync(path.join(dir, 'Release说明.md'), releaseBody, 'utf8');
  fs.writeFileSync(path.join(dir, '小红书发货文案.txt'), xhs, 'utf8');
  log('已生成 安装说明.txt、Release说明.md、小红书发货文案.txt');
  return { install: path.join(dir, '安装说明.txt'), releaseBody, xhs };
}

(async () => {
  log('=== 心理辅导预约便签 一键发版 ' + tag + ' ===');
  if (!fs.existsSync(path.join(root, 'scripts/make-gitee-meta.js'))) throw new Error('缺少 scripts/make-gitee-meta.js');

  if (!skipGit) {
    log('[1/6] 提交代码、打 tag、推送到 Gitee...');
    run('git', ['add', '-u'], true);
    run('git', ['add', 'package.json', 'main.js', 'scripts'], true);
    const staged = run('git', ['diff', '--cached', '--name-only'], true);
    if (staged) {
      log('  git commit：' + staged.split('\n').length + ' 个文件');
      run('git', ['commit', '-m', tag + ': 发布更新']);
    } else {
      log('  没有待提交的改动');
    }
    const hasTag = run('git', ['rev-parse', '-q', '--verify', 'refs/tags/' + tag], true);
    if (!hasTag) run('git', ['tag', tag]);
    run('git', ['push', 'origin', 'master', '--tags']);
    log('  已推送到 Gitee（origin）');
    const ghPush = run('git', ['push', 'github', 'master', '--tags'], true);
    log(ghPush ? '  已推送到 GitHub' : '  GitHub 直推不通没关系，自动同步会在 30 分钟内接管');
  } else {
    log('[1/6] 跳过 git 提交与推送（--skip-git）');
  }

  log('[2/6] 等待 GitHub Release...');
  await waitForGitHubRelease();

  log('[3/6] 生成 Gitee 版 update.json 与 SHA256SUMS.txt...');
  run('node', ['scripts/make-gitee-meta.js', tag]);
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'gitee-release/update.json'), 'utf8'));
  const pageLines = fs.readFileSync(path.join(__dirname, 'gitee-page.txt'), 'utf8').trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const pageUrl = pageLines[0] || '';
  const panCode = process.env.PAN_CODE || pageLines[1] || '';

  log('[4/6] 生成安装说明、发行版说明和小红书发货文案...');
  const docs = generateDocs(meta, pageUrl, panCode);

  log('[5/6] 用 Gitee API 创建/更新发行版并上传 3 个小文件...');
  const token = getToken();
  if (token) {
    const files = [
      path.join(root, 'gitee-release/update.json'),
      path.join(root, 'gitee-release/SHA256SUMS.txt'),
      docs.install
    ];
    await publishGiteeRelease({ tag, name: '心理辅导预约便签 ' + tag, body: docs.releaseBody, files, force: true });
  } else {
    log('  未配置 Gitee 私人令牌，跳过自动上传。');
    log('  一次性配置：打开 https://gitee.com/profile/personal_access_tokens 生成令牌（勾选 projects），');
    log('  把令牌单独一行存到 scripts/gitee-token.txt（已加入 .gitignore，不会上传）。');
  }

  log('[6/6] 完成！');
  log('  版本：' + version + '   SHA256：' + meta.sha256);
  log('  更新清单：https://gitee.com/freedom2889/School-Mental-Health-Education/releases/download/latest/update.json');
  log('');
  log('  还需手动两件事：');
  log('  1) 123 云盘固定文件夹里替换成新 exe（链接和提取码不变），下载核对 SHA256；');
  log('  2) 小红书自动发货粘贴 gitee-release/小红书发货文案.txt 的内容。');
})().catch(e => {
  console.error('\n[失败] ' + e.message);
  process.exit(1);
});
