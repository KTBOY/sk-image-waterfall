// scripts/release.mjs
// CI 自动发版脚本：按提交信息判定版本级别 → 升 package.json 版本
// → 把改动写进 CHANGELOG.md（归档「未发布」段落）→ 提交 + 打 tag 推回仓库。
// 用法: node scripts/release.mjs [auto|patch|minor|major]
// 输出: 向 $GITHUB_OUTPUT 写 released / version，供后续 npm publish 步骤判断。

import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'

const PKG_NAME = 'sk-image-waterfall'
const run = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim()
const setOutput = (kv) => {
  if (!process.env.GITHUB_OUTPUT) return
  appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(kv).map(([k, v]) => `${k}=${v}\n`).join(''))
}

// ---------- 1. 收集上次发版以来的提交 ----------
let range = ''
try {
  const lastTag = run('git describe --tags --abbrev=0 --match "v*"')
  range = `${lastTag}..HEAD`
} catch {
  range = '' // 还没有任何 tag：取全部历史
}
const commits = run(`git log ${range} --no-merges --pretty=format:%s`)
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean)
  .filter((s) => !s.startsWith('chore(release)')) // 排除发版提交自身

if (!commits.length) {
  console.log('[release] 没有新的提交，跳过发版。')
  setOutput({ released: 'false' })
  process.exit(0)
}

// ---------- 2. 判定升级级别 ----------
// 规则（Conventional Commits）：
//   feat!: / BREAKING CHANGE → major；feat: → minor；其余(fix/chore/docs...) → patch
let level = process.argv[2] || 'auto'
if (level === 'auto') {
  const hasMajor = commits.some((s) => /^\w+(\([^)]*\))?!:/.test(s) || /BREAKING CHANGE/i.test(s))
  const hasMinor = commits.some((s) => /^feat(\([^)]*\))?:/i.test(s))
  level = hasMajor ? 'major' : hasMinor ? 'minor' : 'patch'
}
console.log(`[release] 升级级别: ${level}（基于 ${commits.length} 条提交）`)

// ---------- 3. 计算新版本号（并跳过 npm 上已存在的版本） ----------
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
let [ma, mi, pa] = pkg.version.split('.').map(Number)
if (level === 'major') { ma++; mi = 0; pa = 0 }
else if (level === 'minor') { mi++; pa = 0 }
else { pa++ }

let published = []
try {
  published = JSON.parse(run(`npm view ${PKG_NAME} versions --json`) || '[]')
  if (!Array.isArray(published)) published = [published]
} catch { /* 包还没发过或网络异常，忽略 */ }
while (published.includes(`${ma}.${mi}.${pa}`)) pa++ // 保险：绝不与线上版本冲突
const version = `${ma}.${mi}.${pa}`
console.log(`[release] ${pkg.version} -> ${version}`)

pkg.version = version
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')

// ---------- 4. 更新 CHANGELOG.md ----------
// 归档规则与 .qoder/rules/auto-changelog.md 一致：
// 「未发布」里已有的人工条目 + 本次提交信息生成的条目 → 合并为新版本段落，最新在上。
const CATE_ORDER = ['新增', '变更', '修复', '移除']
const buckets = { 新增: [], 变更: [], 修复: [], 移除: [] }

const file = 'CHANGELOG.md'
let md = readFileSync(file, 'utf8')
const marker = '## [未发布]'
if (!md.includes(marker)) {
  // 没有该段落则在首个空行后补建
  const nl = md.indexOf('\n\n')
  md = nl === -1 ? md + '\n' + marker + '\n' : md.slice(0, nl + 2) + marker + '\n' + md.slice(nl + 2)
}
const head = md.slice(0, md.indexOf(marker) + marker.length)
const rest = md.slice(md.indexOf(marker) + marker.length)
const nextIdx = rest.search(/\n## \[/)
const unreleasedBody = nextIdx === -1 ? rest : rest.slice(0, nextIdx)
const tail = nextIdx === -1 ? '\n' : rest.slice(nextIdx)

// 4.1 收编「未发布」里已有的人工条目
let cur = null
for (const line of unreleasedBody.split('\n')) {
  const m = line.match(/^### (新增|变更|修复|移除)/)
  if (m) { cur = m[1]; continue }
  if (cur && line.trim().startsWith('- ')) buckets[cur].push(line.trim())
}

// 4.2 按提交信息生成条目（去掉 feat:/fix: 等前缀，保留人话描述）
for (const s of commits) {
  const clean = s.replace(/^\w+(\([^)]*\))?!?:\s*/, '')
  if (/^feat/i.test(s)) buckets['新增'].push(`- ${clean}`)
  else if (/^fix/i.test(s)) buckets['修复'].push(`- ${clean}`)
  else if (/^(revert|remove)/i.test(s)) buckets['移除'].push(`- ${clean}`)
  else buckets['变更'].push(`- ${clean}`)
}

// 4.3 组装新版本段落（北京时间日期；空分类不输出）
const date = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
let section = `## [${version}] - ${date}\n`
for (const k of CATE_ORDER) {
  const items = [...new Set(buckets[k])]
  if (items.length) section += `\n### ${k}\n\n${items.join('\n')}\n`
}
writeFileSync(file, `${head}\n\n${section}${tail.startsWith('\n') ? tail : '\n' + tail}`)
console.log(`[release] CHANGELOG.md 已写入 ${version} 段落`)

// ---------- 5. 提交 + 打 tag + 推回仓库（仅在 CI 中执行） ----------
if (process.env.GITHUB_ACTIONS === 'true') {
  run('git config user.name "github-actions[bot]"')
  run('git config user.email "41898282+github-actions[bot]@users.noreply.github.com"')
  run('git add package.json CHANGELOG.md')
  run(`git commit -m "chore(release): v${version} [skip ci]"`)
  run(`git tag v${version}`)
  run('git push origin HEAD:main --follow-tags')
  console.log(`[release] 已提交并推送 v${version}（含 [skip ci] 防循环触发）`)
} else {
  console.log('[release] 本地模式：已改 package.json 与 CHANGELOG.md，未执行 git 提交。')
}

setOutput({ released: 'true', version })
