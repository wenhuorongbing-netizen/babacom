// 桌面版加上我们功能的那一块（patches/3-easy.patch）的安全规矩。不用官方源码：
// 直接从补丁里取出新文件 LocalAppEasy.ts 来跑。用法：node --test infra/apps/desktop/easy.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const patch = read('patches/3-easy.patch')
const files = patch.split(/^diff --git /m).slice(1)
const added = files.find(f => f.startsWith('a/fluxer_desktop/src/main/LocalAppEasy.ts '))
const source = added.slice(added.indexOf('\n@@')).split('\n').filter(l => l.startsWith('+')).map(l => l.slice(1)).join('\n') + '\n'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-easy-'))
fs.writeFileSync(path.join(dir, 'LocalAppEasy.ts'), source)
fs.writeFileSync(path.join(dir, 'Built.ts'), source)
process.env.BABACOM_SERVER = 'https://run-time.example' // 运行时的环境变量不许改掉内置地址
const { BABACOM_SITE: SITE, easyPath, isEasySandboxPage, addEasyScript, handleEasyRequest, serversInPlay, noteServerLookup, forgetServerLookups, noteScriptsServed, mustReload } =
  await import(pathToFileURL(path.join(dir, 'LocalAppEasy.ts')))
globalThis.__BABACOM_SERVER__ = 'http://test.localhost:1/' // 编译时填进去的值
const { BABACOM_SITE: BUILT } = await import(pathToFileURL(path.join(dir, 'Built.ts')))
delete globalThis.__BABACOM_SERVER__
fs.rmSync(dir, { recursive: true })

const req = (p, init) => new Request(new URL(p, 'fluxer-app://app/'), init)
const signal = new AbortController().signal
// 假的服务器：记下每个发出去的请求
function server(answer = () => new Response('ok'), endpoint = SITE + '/api') {
  const sent = []
  const run = request => handleEasyRequest(request, signal, {
    serversInPlay: () => serversInPlay('test', endpoint, null),
    client: { fetch: async r => { sent.push(r); return answer(r) } },
  })
  return { sent, run }
}

test('内置地址只在编译时定：默认正式站，运行时改不了', () => {
  assert.equal(SITE, 'https://app.beidi.games')
  assert.equal(BUILT, 'http://test.localhost:1')
  assert.doesNotMatch(source, /process\.env/)
})

test('登录页上（还没有账号）：默认服务器是我们的就加载；查过别的服务器就关掉，登录过我们的账号才又打开', async () => {
  const initial = SITE, scope = 'login'
  const status = async (active = null, first = initial) =>
    (await handleEasyRequest(req('/easy/p2p.js'), signal, { serversInPlay: () => serversInPlay(scope, active, first), client: { fetch: async () => new Response('ok') } })).status
  assert.equal(await status(), 200) // 还没定
  noteServerLookup(scope, SITE + '/api')
  assert.equal(await status(), 200)
  noteServerLookup(scope, 'https://other.example/api')
  assert.equal(await status(), 404) // 是别的服务器
  noteServerLookup(scope, SITE + '/api') // 页面记着查过的，不会再问，所以一直关着
  assert.equal(await status(), 404)
  assert.equal(await status(SITE + '/api'), 200) // 登录后只看账号在哪
  assert.equal(await status('https://other.example/api'), 404)
  noteServerLookup('another window', 'https://other.example/api')
  assert.equal(await status(), 404) // 登出后：页面记着查过的结果，主程序也记着
  forgetServerLookups(scope) // 这个窗口关掉了
  assert.equal(await status(), 200)
  assert.equal(await status(null, 'https://other.example'), 404) // 用启动参数打开别的服务器
  assert.equal(await status(null, 'other.example'), 404)
  assert.equal(await status(null, null), 404)
  forgetServerLookups('another window')
})

test('窗口拿过我们的脚本，又登录了别的服务器：重新加载一次，页面里不再有；切回我们的就回来', async () => {
  const scope = 'switch', ours = SITE + '/api', theirs = 'https://other.example/api'
  let active = null
  const status = async () => (await handleEasyRequest(req('/easy/p2p.js'), signal, {
    serversInPlay: () => serversInPlay(scope, active, SITE),
    served: () => noteScriptsServed(scope),
    client: { fetch: async () => new Response('ok') },
  })).status
  const signIn = endpoint => { active = endpoint; noteServerLookup(scope, endpoint); return mustReload(scope, endpoint) }
  assert.equal(await status(), 200) // 登录页拿到了脚本
  assert.equal(signIn(theirs), true)
  assert.equal(await status(), 404) // 新页面拿不到
  assert.equal(signIn(theirs), false) // 不会一直重载
  active = null // 重载之后、账号还没启用的那一下，也拿不到
  assert.equal(await status(), 404)
  assert.equal(signIn(ours), false) // 脚本本来就不在，不用重载
  assert.equal(await status(), 200)
  assert.equal(signIn(theirs), true)
  forgetServerLookups(scope)
})

test('请求一发出就记下：回应还没到就换了服务器，照样重载；本来就被拒的不算', async () => {
  const scope = 'in-flight'
  const ask = (servers, fetch) => handleEasyRequest(req('/easy/desktop.js'), signal, {
    serversInPlay: () => servers,
    served: () => noteScriptsServed(scope),
    client: { fetch },
  })
  assert.equal((await ask(['https://other.example/api'], async () => new Response('ok'))).status, 404)
  assert.equal(mustReload(scope, 'https://other.example/api'), false)
  ask([SITE], () => new Promise(() => {}))
  assert.equal(mustReload(scope, 'https://other.example/api'), true)
  assert.match(patch, /finalize\(event, request\);[\s\S]{0,200}mustReload\(runtimeScopeFor\(event\.sender\), finalized\.instanceKey\)[\s\S]{0,120}isDestroyed\(\)[\s\S]{0,40}event\.sender\.reload\(\)/)
})

test('标签页绑在别的服务器上：账号启用之前也不加载', () => {
  assert.deepEqual(serversInPlay('tab', null, SITE, 'https://other.example/api'), [SITE, 'https://other.example/api'])
  assert.deepEqual(serversInPlay('tab', null, null, null), [])
  assert.deepEqual(serversInPlay('tab', SITE + '/api', SITE, 'https://other.example/api'), [SITE + '/api'])
})

test('只转发自己的三类路径，别的网址、..、换协议都不认', () => {
  for (const ok of ['/easy/desktop.js', '/api/v1/users/@me', '/media/a/b.png'])
    assert.equal(easyPath('fluxer-app://app' + ok), ok)
  for (const bad of [
    'https://app.beidi.games/easy/x', 'http://app/easy/x', 'file:///easy/x', 'fluxer-app://evil/easy/x',
    'fluxer-app://app:81/easy/x', 'fluxer-app://u:p@app/easy/x', 'fluxer-app://app/easy/../secret',
    'fluxer-app://app/easy/%2e%2e/secret', 'fluxer-app://app/easy/..%2fsecret', 'fluxer-app://app/easy/..%5csecret',
    'fluxer-app://app/easy//evil.example/x', 'fluxer-app://app//evil.example/easy/', 'fluxer-app://app/easyx/a',
    'fluxer-app://app/api/v2/x', 'fluxer-app://app/index.html', 'not a url',
  ]) assert.equal(easyPath(bad), null, bad)
})

test('登录凭证只发到内置的服务器，转发时不带 cookie 和 host', async () => {
  const s = server()
  const res = await s.run(req('/api/v1/users/@me?x=1', { headers: { Authorization: 'T', Cookie: 'a=1', Referer: 'fluxer-app://app/' } }))
  assert.equal(res.status, 200)
  assert.equal(s.sent[0].targetURL, SITE + '/api/v1/users/@me?x=1')
  assert.equal(s.sent[0].headers.get('authorization'), 'T')
  for (const name of ['cookie', 'host', 'referer', 'origin']) assert.equal(s.sent[0].headers.has(name), false, name)
})

test('连的是别的服务器时什么都不转发，脚本也就加载不了', async () => {
  for (const endpoint of ['https://other.example/api', 'http://app.beidi.games/api', 'https://app.beidi.games.evil.example/api', null, 'junk']) {
    const s = server(undefined, endpoint)
    for (const p of ['/easy/desktop.js', '/api/v1/users/@me', '/media/a.png'])
      assert.equal((await s.run(req(p, { headers: { Authorization: 'T' } }))).status, 404, `${endpoint} ${p}`)
    assert.equal(s.sent.length, 0)
  }
})

test('沙箱里的小程序（Origin 是 null）和别的来源拿不到接口', async () => {
  const s = server()
  for (const origin of ['null', 'https://evil.example'])
    for (const p of ['/api/v1/users/@me', '/easy/play/voice'])
      assert.equal((await s.run(req(p, { method: 'POST', headers: { Origin: origin } }))).status, 404)
  assert.equal(s.sent.length, 0)
})

test('接口和图片不能当网页打开，图片只能读', async () => {
  const s = server()
  assert.equal((await s.run(req('/api/v1/x', { headers: { 'Sec-Fetch-Dest': 'iframe' } }))).status, 404)
  assert.equal((await s.run(req('/media/x', { method: 'DELETE' }))).status, 404)
  assert.equal(s.sent.length, 0)
})

test('服务器让跳到别处时不跟，也不收它的 cookie', async () => {
  const moved = server(() => new Response(null, { status: 302, headers: { Location: 'https://evil.example/' } }))
  assert.equal((await moved.run(req('/easy/x'))).status, 404)
  assert.equal(moved.sent.length, 1)
  const cookie = server(() => new Response('ok', { headers: { 'Set-Cookie': 'a=1', 'Access-Control-Allow-Origin': '*' } }))
  const res = await cookie.run(req('/easy/x'))
  assert.equal(res.headers.has('set-cookie'), false)
  assert.equal(res.headers.has('access-control-allow-origin'), false)
})

test('服务器连不上或一直不回话时给 502，不一直挂着', async t => {
  const down = server(() => { throw new Error('ECONNREFUSED') })
  assert.equal((await down.run(req('/easy/desktop.js'))).status, 502)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const silent = server(r => new Promise((_, no) => r.signal.addEventListener('abort', () => no(new Error('aborted')))))
  const wait = silent.run(req('/easy/desktop.js'))
  t.mock.timers.tick(8000)
  assert.equal((await wait).status, 502)
})

test('带正文的请求不掐时间：慢网上传超过 8 秒照样成功', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const method of ['POST', 'PUT', 'PATCH']) {
    let done
    const slow = server(r => new Promise((yes, no) => { done = yes; r.signal.addEventListener('abort', () => no(new Error('aborted'))) }))
    const wait = slow.run(req('/easy/sounds/upload', { method, body: 'x' }))
    t.mock.timers.tick(60_000)
    assert.equal(slow.sent[0].signal.aborted, false, method)
    done(new Response('ok'))
    assert.equal((await wait).status, 200, method)
  }
})

test('不是 /easy/ 的回应打开也跑不了脚本，SVG 和 XHTML 也一样', async () => {
  for (const type of ['image/svg+xml', 'application/xhtml+xml', 'text/html', 'application/xml', 'image/png']) {
    const s = server(() => new Response('<svg/>', { headers: { 'Content-Type': type, 'Content-Security-Policy': 'default-src *' } }))
    for (const p of ['/media/a', '/api/v1/a'])
      assert.equal((await s.run(req(p))).headers.get('content-security-policy'), "sandbox; default-src 'none'", `${type} ${p}`)
    assert.equal((await s.run(req('/easy/a'))).headers.get('content-security-policy'), "frame-ancestors 'self'", type)
  }
})

test('脚本加在 <head> 里，不会认错成 <header>', async () => {
  const page = async html => (await server(() => new Response(html, { headers: { 'Content-Type': 'text/html' } })).run(req('/easy/x/'))).text()
  assert.equal(await page('<header>a</header>'), '<header>a</header>')
  for (const html of ['<header></header><head></head>', '<head lang="zh"></head><header></header>', '<HEAD\n></HEAD>'])
    assert.match(await page(html), /<head(\s[^>]*)?><meta name="bb-site"/i, html)
})

test('首页只加启动脚本，它是本地给的，不联网', async () => {
  const index = new Response('<html><head></head></html>', { headers: { 'Content-Security-Policy': 'x' } })
  assert.match(await (await addEasyScript(req('/'), index)).text(), /src="\/easy\/desktop-boot\.js"/)
  const s = server(undefined, 'https://other.example/api')
  assert.equal((await s.run(req('/easy/desktop-boot.js'))).status, 200)
  assert.equal(s.sent.length, 0)
})

test('不带授权能打开的只有小程序那一页，它里面不加我们的脚本', async () => {
  assert.ok(isEasySandboxPage(req('/easy/apps/frame.html')))
  for (const no of [req('/easy/apps/frame.html', { method: 'POST' }), req('/easy/apps/shell.js'), req('/easy/admin/'), req('/api/v1/x')])
    assert.equal(isEasySandboxPage(no), false, no.url)
  const s = server(() => new Response('<head></head>', { headers: { 'Content-Type': 'text/html' } }))
  assert.equal(await (await s.run(req('/easy/apps/frame.html'))).text(), '<head></head>')
  assert.match(await (await s.run(req('/easy/sounds/'))).text(), /src="\/easy\/desktop\.js"/)
})

test('小程序照旧关在沙箱里，碰不到 window.electron：沙箱没放宽，补丁不碰预加载和窗口设置', () => {
  const shell = read('../../fluxer/easy/apps/shell.js')
  assert.deepEqual([...shell.matchAll(/setAttribute\('sandbox', '([^']*)'\)/g)].map(m => m[1]), ['allow-scripts'])
  assert.deepEqual(files.map(f => f.split(' ')[0].slice('a/fluxer_desktop/src/main/'.length)).sort(),
    ['DesktopRuntimeConfigIpc.ts', 'LocalAppEasy.ts', 'LocalAppProtocol.ts', 'LocalAppRequestHandler.ts'])
  assert.doesNotMatch(patch, /nodeIntegration|contextIsolation|webPreferences|preload|webSecurity|bypassCSP/)
})
