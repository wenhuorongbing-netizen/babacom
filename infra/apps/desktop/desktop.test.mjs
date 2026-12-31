// 桌面版补丁的测试：node --test infra/apps/desktop/*.test.mjs
// 只查补丁打不打得上固定的官方版本，不编译。要有 build.sh 取过的源码副本，没有就跳过。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const commit = readFileSync(join(here, 'build.sh'), 'utf8').match(/^COMMIT=([0-9a-f]{40})$/m)?.[1]
const patches = readdirSync(join(here, 'patches')).filter(f => f.endsWith('.patch')).sort()
const names = { 1: 'name', 2: 'server', 3: 'easy', 4: 'update', 5: 'slim' }

const source = process.env.BABACOM_SRC || join(here, '.local', 'src')
const has = () => { try { execFileSync('git', ['-C', source, 'cat-file', '-e', `${commit}^{commit}`], { stdio: 'ignore' }); return true } catch { return false } }
const skip = !(existsSync(source) && has()) && `没有源码副本（${source}），先跑一次 build.sh`

// 用临时的索引从固定提交打补丁，不动源码副本里的文件
function apply(files, inspect) {
  const dir = mkdtempSync(join(tmpdir(), 'babacom-patch-'))
  const git = (...args) => execFileSync('git', ['-C', source, ...args], { env: { ...process.env, GIT_INDEX_FILE: join(dir, 'index') }, stdio: 'pipe' })
  try {
    git('read-tree', commit)
    for (const f of files) git('apply', '--cached', join(here, 'patches', f))
    inspect?.(git)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('固定了官方提交', () => assert.ok(commit))
test('补丁的编号和名字对得上', () => {
  assert.ok(patches.length > 0)
  for (const f of patches) assert.equal(f, `${f[0]}-${names[f[0]]}.patch`)
})
test('每个补丁能单独打上', { skip }, () => { for (const f of patches) assert.doesNotThrow(() => apply([f]), f) })
test('按编号一起打得上', { skip }, () => assert.doesNotThrow(() => apply(patches)))

test('打完补丁后的名字、自启和下载页', { skip }, () => apply(patches, git => {
  const file = path => git('show', `:${path}`).toString()
  const builder = file('fluxer_desktop/electron-builder.config.cjs')
  assert.match(builder, /appId: 'games\.beidi\.babacom\.desktop'/)
  assert.match(builder, /executableName: 'BabaComDesktop'/)
  assert.match(builder, /author: \{name: 'BabaCom'\}/)
  assert.match(builder, /from: '\.\.\/LICENSE'/)
  assert.match(file('fluxer_desktop/src/common/DesktopIdentity.ts'), /'games\.beidi\.babacom\.desktop'/)
  assert.match(file('fluxer_desktop/src/common/UserDataPath.ts'), /stable: 'BabaComDesktop',/)
  assert.match(file('fluxer_desktop/src/common/Constants.ts'), /stable: 'babacom',/)

  const firstRun = file('fluxer_app/src/features/platform/utils/Autostart.ts').split('function ensureAutostartDefault')[1]
  assert.ok(firstRun)
  assert.doesNotMatch(firstRun, /autostartEnable\(/)
  const names = file('fluxer_desktop/src/main/Autostart.ts').match(/function getWindowsLoginItemNames\(\)[\s\S]*?\n\}/)?.[0]
  assert.ok(names)
  assert.doesNotMatch(names.replace(/\/\/.*/g, ''), /APP_NAME|BabaCom/)

  // 找不到时 git grep 以 1 退出
  assert.throws(() => git('grep', '--cached', '-l', 'fluxer\\.com/download', '--', 'fluxer_app/src', 'fluxer_desktop/src', ':!*.test.*', ':!*/locales/*'), { status: 1 })
}))

test('默认服务器只在编译时定，运行时的环境变量改不了', () => {
  const patch = readFileSync(join(here, 'patches', '2-server.patch'), 'utf8')
  const added = patch.split('\n').filter(line => line.startsWith('+')).join('\n')
  assert.match(added, /__BABACOM_SERVER__: JSON\.stringify\(process\.env\.BABACOM_SERVER \|\| ''\)/)
  assert.match(added, /typeof __BABACOM_SERVER__ === 'string' && __BABACOM_SERVER__\) \|\| 'https:\/\/app\.beidi\.games'/)
  assert.doesNotMatch(added.replaceAll("process.env.BABACOM_SERVER || ''", ''), /process\.env/)
})
