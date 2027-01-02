// 真的编译两版壳，让旧的那版自己换成新的，再把安装、开机启动、未读数、卸载走一遍。只在 Windows 上跑，要先构建过一次（下载 WebView2 的包）。发新版前跑：node --test update.test.mjs
// 公钥换成临时的，用的是正式的代码，不碰 Jack 的密钥。窗口都在屏幕外，注册表、桌面和开始菜单用的是另外一套，见 README 的“测试”。
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { listen } from '../../fluxer/apps-test/port.mjs'

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'babacom-update-')), here = import.meta.dirname
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = publicKey.export({ format: 'jwk' }), xy = Buffer.concat([jwk.x, jwk.y].map(s => Buffer.from(s, 'base64url'))).toString('base64')
const bash = 'C:/Program Files/Git/bin/bash.exe'
const build = version => {
  const src = path.join(work, version + '.cs'), out = path.join(work, 'build-' + version)
  fs.writeFileSync(src, fs.readFileSync(path.join(here, 'Program.cs'), 'utf8')
    .replace(/(?<=AssemblyVersion\(").+?(?="\))/, version).replace(/(?<=PublicKey = ").+?(?=")/, xy))
  execFileSync(bash, [path.join(here, 'build.sh').replaceAll('\\', '/'), out.replaceAll('\\', '/'), src.replaceAll('\\', '/')], { stdio: ['ignore', 'ignore', 'inherit'] })
  return { setup: path.join(out, 'BabaCom-Setup.exe'), zip: fs.readFileSync(path.join(out, 'BabaCom.zip')), txt: fs.readFileSync(path.join(out, 'windows.txt'), 'utf8').trimEnd().split('\n') }
}
const signed = ([version, page, sha, bytes]) => [version, page, sha, bytes,
  sign('sha256', `BabaCom Windows\n${version}\n${sha}\n${bytes}`, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64')]
const relabel = (txt, zip) => signed([txt[0], txt[1], createHash('sha256').update(zip).digest('hex'), String(zip.length)])

let old, fresh
const sites = []
// 每个测试一个网站，互不相干，才能同时跑。html 是网页，asked 是被要过的地址，down 是断网
async function site(serve, html = '<title>t</title>') {
  const it = { ...serve, html, asked: [], down: false }
  const s = http.createServer((q, a) => {
    it.asked.push(q.url)
    if (it.down) return q.socket.destroy()
    if (q.url === '/204') return a.writeHead(204).end()
    if (q.url === '/easy/windows.txt') return a.end(it.txt.join('\n') + '\n')
    if (q.url === '/easy/windows/BabaCom.zip') return a.end(it.zip)
    a.setHeader('content-type', 'text/html')
    a.end(it.html)
  })
  sites.push(s)
  it.url = `http://127.0.0.1:${await listen(s)}/`
  return it
}
const now = () => ({ txt: signed(old.txt), zip: old.zip }), newer = () => ({ txt: signed(fresh.txt), zip: fresh.zip }) // 网站上没有新版、有新版
before(async () => {
  old = build('90.1')
  fresh = build('90.2')
  fs.writeFileSync(path.join(work, 'old.zip'), old.zip)
}, { timeout: 120000 })
const running = new Set
after(async () => {
  for (const p of running) p.kill()
  for (const s of sites) s.close()
  await sleep(1500) // 浏览器进程退得慢
  // 只删这一次的，别的测试可能同时在跑
  ps(`$u=[Microsoft.Win32.Registry]::CurrentUser; $k=$u.OpenSubKey('Software\\BabaCom-test',$true); if($k){ foreach($n in $k.GetSubKeyNames()){ if($n.StartsWith('${work.replaceAll('\\', '/')}')){$k.DeleteSubKeyTree($n)} }; $left=$k.SubKeyCount; $k.Close(); if(!$left){$u.DeleteSubKey('Software\\BabaCom-test')} }`)
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
})

const ps = code => execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8;' + code]).toString().trim()
const version = file => ps(`(Get-Item -LiteralPath '${file}').VersionInfo.FileVersion`)
// 一份一个文件夹：安装程序会关掉数据文件夹旁边的 BabaCom，放在一起就会关到别的测试的
let count = 0
const room = () => { const d = path.join(work, String(++count)); fs.mkdirSync(d); return d }
// 装一份旧版，打开，等日志里出现 wait
function install(web, exe = 'BabaCom.exe') {
  const own = room(), dir = path.join(own, '装 上'), data = path.join(own, 'data'), log = path.join(own, 'log')
  fs.mkdirSync(dir)
  fs.mkdirSync(data)
  execFileSync('C:/Windows/System32/tar.exe', ['-xf', path.join(work, 'old.zip'), '-C', dir])
  if (exe !== 'BabaCom.exe') fs.renameSync(path.join(dir, 'BabaCom.exe'), path.join(dir, exe))
  fs.writeFileSync(path.join(data, 'settings.txt'), 'key=F7\n')
  return { web, dir, data, log, exe: path.join(dir, exe), text: () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' }
}
function open(app, ...more) {
  const p = spawn(app.exe, [...more, '--test', '--url', app.web.url, '--data', app.data, '--log', app.log], { env: { ...process.env, TMP: work, TEMP: work }, stdio: ['pipe', 'ignore', 'ignore'] })
  running.add(p)
  p.done = new Promise(done => p.once('exit', code => { running.delete(p); done(code) }))
  p.say = line => p.stdin.write(line + '\n')
  return p
}
async function until(app, what, times = 1, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (app.text().split(what).length > times) return
  assert.fail(`没等到 ${what}：\n${app.text()}`)
}
const files = app => Object.fromEntries(fs.readdirSync(app.dir).filter(f => !f.startsWith('.')).map(f => [f, createHash('sha256').update(fs.readFileSync(path.join(app.dir, f))).digest('hex')]))

// 每个都有自己的文件夹、网站和进程，四个四个一起跑
describe('Windows 壳', { concurrency: 4 }, () => {
test('签过名的新版：换好文件，点提示就重启成新版，设置还在，旧文件删掉', { timeout: 90000 }, async () => {
  const app = install(await site(newer())), mark = app.exe + ':Zone.Identifier'
  fs.writeFileSync(mark, '[ZoneTransfer]\r\nZoneId=3\r\n')
  const p = open(app)
  await until(app, 'updated 90.2')
  assert.equal(version(app.exe), '90.2.0.0')
  assert.ok(!fs.existsSync(mark), '新程序不该带着“从网上下载的”标记')
  assert.ok(fs.existsSync(path.join(app.dir, '.babacom-update', '90.2', 'old', 'BabaCom.exe')))
  await until(app, 'tip BabaCom')
  p.say('click')
  await p.done
  await until(app, 'webview2 ready', 2) // 新版自己打开了
  for (let i = 0; i < 50 && fs.existsSync(path.join(app.dir, '.babacom-update')); i++) await sleep(100)
  assert.ok(!fs.existsSync(path.join(app.dir, '.babacom-update')), '旧文件还在')
  const kept = () => /^key=F7/m.test(fs.readFileSync(path.join(app.data, 'settings.txt'), 'utf8'))
  for (let i = 0; i < 50 && !kept(); i++) await sleep(100) // 新版退出时正好在存，那一下文件是空的
  assert.ok(kept(), '设置丢了')
  assert.equal(app.text().split('updated').length, 2, '新版不该再更新一次')
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-Process BabaCom -ErrorAction 0 | Where-Object Path -eq '${app.exe}' | Stop-Process; exit 0`]) // 测试的输入断了，它多半已经自己退了
})

test('朋友把程序改了名字，照他的名字换', { timeout: 60000 }, async () => {
  const app = install(await site(newer()), '聊天.exe'), p = open(app)
  await until(app, 'updated 90.2')
  assert.equal(version(app.exe), '90.2.0.0')
  assert.ok(!fs.existsSync(path.join(app.dir, 'BabaCom.exe')))
  p.say('quit')
  await p.done
})

const evil = () => { const z = Buffer.from(fresh.zip); z[z.length >> 1] ^= 1; return z }
for (const [name, make, why] of [
  ['没有签名', () => ({ txt: fresh.txt, zip: fresh.zip }), 'no signature'],
  ['别人的签名', () => { const t = signed(fresh.txt), s = Buffer.from(t[4], 'base64'); s[9] ^= 1; t[4] = s.toString('base64'); return { txt: t, zip: fresh.zip } }, 'bad signature'],
  ['拿旧包的签名冒充更新的版本', () => { const t = signed(old.txt); t[0] = '90.3'; return { txt: t, zip: old.zip } }, 'bad signature'],
  ['包被改过', () => ({ txt: signed(fresh.txt), zip: evil() }), 'bad hash'],
  ['包比说好的长', () => ({ txt: signed(fresh.txt), zip: Buffer.concat([fresh.zip, Buffer.from('x')]) }), 'bad length'],
  ['包没下完', () => ({ txt: signed(fresh.txt), zip: fresh.zip.subarray(0, 1000) }), 'bad length'],
  ['签了名但不是 zip', () => { const zip = Buffer.from('not a zip'); return { txt: relabel(fresh.txt, zip), zip } }, 'InvalidDataException'],
]) test(name + '：一个文件都不动，提示去下载页，旧版照常能用', { timeout: 60000 }, async () => {
  const web = await site(make()), app = install(web), was = files(app), p = open(app)
  await until(app, 'update failed: ')
  assert.match(app.text(), new RegExp('update failed: .*' + why))
  await until(app, 'tip BabaCom')
  await until(app, 'navigation True')
  assert.deepEqual(files(app), was)
  if (/signature/.test(why)) assert.ok(!web.asked.includes('/easy/windows/BabaCom.zip'), '签名不对就不该下载')
  p.say('quit')
  await p.done
})

test('没有新版就不下载', { timeout: 60000 }, async () => {
  const web = await site(now()), app = install(web), p = open(app)
  await until(app, 'navigation True')
  await sleep(1000)
  assert.ok(!web.asked.includes('/easy/windows/BabaCom.zip'))
  assert.doesNotMatch(app.text(), /tip|update/)
  p.say('quit')
  await p.done
})

// ---- 安装、开机启动、未读数、卸载 ----

// 测试时壳用的那一套，和 Setup.cs 的 Place 一样
function places(web, name, data = path.join(room(), name)) {
  const root = data + '.places', reg = 'HKCU:\\Software\\BabaCom-test\\' + data.replaceAll('\\', '/')
  const log = data + '.log', dir = path.join(root, 'Programs', 'BabaCom')
  return { web, data, log, dir, exe: path.join(dir, 'BabaCom.exe'), links: ['DesktopDirectory', 'Programs'].map(f => path.join(root, f, 'BabaCom.lnk')),
    text: () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '',
    // 注册表里 '/' 会被 PowerShell 当成分隔，所以直接用 .NET 读
    value: (key, name) => ps(`$k=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('${reg.slice(6)}\\${key}'); if($k){$v=$k.GetValue('${name}'); if($v -is [byte[]]){$v -join ','}else{$v}}`),
    put: (key, name, bytes) => ps(`$k=[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('${reg.slice(6)}\\${key}'); $k.SetValue('${name}',[byte[]](${bytes}))`) }
}
const real = () => ps(`foreach($k in 'Uninstall\\BabaCom','Run','Explorer\\StartupApproved\\Run'){ $r=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\$k"); if($r){ if($k -like 'Un*'){'装过'}else{$r.GetValue('BabaCom')} } }
  foreach($f in 'DesktopDirectory','Programs'){ $l=Join-Path ([Environment]::GetFolderPath($f)) 'BabaCom.lnk'; if(Test-Path $l){(Get-Item $l).LastWriteTime.Ticks} }`)
const close = async app => { // 安装程序打开的那个，输入是断的，多半已经自己退了
  ps(`Get-Process BabaCom -ErrorAction 0 | Where-Object Path -eq '${app.exe}' | Stop-Process -Force; exit 0`)
  await sleep(500)
}

test('双击就装好：文件、两个快捷方式、应用列表都有，再开着装一次也行，卸载后只剩登录', { timeout: 120000 }, async () => {
  const web = await site(now()), was = real(), app = places(web, '装上 é中文')
  assert.equal(await open({ ...app, exe: old.setup }).done, 0)
  await until(app, 'webview2 ready') // 装完自己打开
  await close(app)
  assert.deepEqual(fs.readdirSync(app.dir).filter(f => !f.startsWith('.')).sort(), ['BabaCom.exe', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2-LICENSE.txt', 'WebView2-NOTICE.txt', 'WebView2Loader.dll'])
  for (const link of app.links) assert.equal(ps(`$s=New-Object -ComObject Shell.Application; $f=$s.Namespace('${path.dirname(link)}').ParseName('BabaCom.lnk').GetLink; $f.Path`), app.exe)
  assert.equal(app.value('Uninstall\\BabaCom', 'DisplayVersion'), '90.1')
  assert.equal(app.value('Uninstall\\BabaCom', 'UninstallString'), `"${app.exe}" --uninstall`)
  assert.equal(app.value('Run', 'BabaCom'), '', '开机启动默认是关的')

  // 开着的时候装新的：先关掉再装，登录和设置还在
  fs.appendFileSync(path.join(app.data, 'settings.txt'), 'key=F7\n')
  Object.assign(web, newer())
  fs.rmSync(app.log)
  const p = open(app)
  await until(app, 'webview2 ready')
  assert.equal(await open({ ...app, exe: fresh.setup }).done, 0)
  await p.done
  await until(app, 'webview2 ready', 2)
  await close(app)
  assert.equal(version(app.exe), '90.2.0.0')
  assert.equal(app.value('Uninstall\\BabaCom', 'DisplayVersion'), '90.2')
  assert.match(fs.readFileSync(path.join(app.data, 'settings.txt'), 'utf8'), /^key=F7/m)

  fs.writeFileSync(path.join(app.dir, '我的.txt'), '')
  assert.equal(await open(app, '--uninstall').done, 0)
  assert.deepEqual(fs.readdirSync(app.dir), ['我的.txt'], '只删我们放的')
  assert.ok(fs.readdirSync(path.join(path.dirname(app.data), 'Temp')).some(f => f.endsWith('.old')), '要挪到同一个盘，不能用 TEMP')
  for (const link of app.links) assert.ok(!fs.existsSync(link))
  assert.equal(app.value('Uninstall\\BabaCom', 'DisplayName'), '')
  assert.ok(fs.existsSync(path.join(app.data, 'settings.txt')))
  assert.equal(real(), was, '动到了真的注册表或桌面')
})

test('自己更新以后，应用列表里的版本也跟着变；开着卸载，登录一起删', { timeout: 120000 }, async () => {
  const app = places(await site(newer()), '更新')
  assert.equal(await open({ ...app, exe: old.setup }).done, 0)
  await until(app, 'webview2 ready')
  await close(app)
  if (version(app.exe) !== '90.2.0.0') { const p = open(app); await until(app, 'updated 90.2'); p.say('quit'); await p.done }
  const seen = app.text().split('navigation').length, p = open(app)
  await until(app, 'navigation', seen)
  assert.equal(app.value('Uninstall\\BabaCom', 'DisplayVersion'), '90.2')
  assert.equal(await open(app, '--uninstall', '--wipe').done, 0)
  await p.done
  assert.ok(!fs.existsSync(app.dir), '程序文件夹还在')
  assert.ok(!fs.existsSync(app.data), '登录还在')
})

test('装好的程序被拦下打不开：说没装好，不崩溃', { timeout: 60000 }, async () => {
  const app = places(await site(now()), '拦下')
  fs.mkdirSync(app.dir, { recursive: true })
  execFileSync('C:/Windows/System32/icacls.exe', [app.dir, '/deny', '*S-1-1-0:(OI)(IO)(X)'], { stdio: 'ignore' })
  assert.equal(await open({ ...app, exe: old.setup }).done, 1)
})

test('点了没有换页的链接（比如下载），不刷新原来那一页', { timeout: 60000 }, async () => {
  const app = install(await site(now(), "<script>setTimeout(() => { location.href = '/204' }, 300)</script>")), p = open(app)
  await until(app, 'navigation False')
  await sleep(4000)
  assert.doesNotMatch(app.text(), /retry/)
  p.say('quit')
  await p.done
})

test('不是装的，不给卸载', { timeout: 60000 }, async () => {
  const app = install(await site(now())), was = files(app)
  assert.equal(await open(app, '--uninstall', '--wipe').done, 1)
  assert.deepEqual(files(app), was)
  assert.ok(fs.existsSync(path.join(app.data, 'settings.txt')))
})

test('开机启动：菜单里开关，任务管理器关掉的也认；装的时候改到新地方', { timeout: 120000 }, async () => {
  const web = await site(now()), zip = install(web), app = { ...places(web, '', zip.data), log: zip.log, text: zip.text }, off = 'Explorer\\StartupApproved\\Run'
  const p = open(zip)
  await until(app, 'webview2 ready')
  p.say('boot')
  await until(app, 'boot True')
  assert.equal(app.value('Run', 'BabaCom'), `"${zip.exe}" --hidden`)
  app.put(off, 'BabaCom', '3,0,0,0,0,0,0,0,0,0,0,0') // 任务管理器里点“禁用”，Windows 写的就是这个
  p.say('quit')
  await p.done
  const q = open(zip)
  await until(app, 'webview2 ready', 2)
  q.say('boot')
  await until(app, 'boot True', 2) // 本来是关的，点一下就开
  assert.equal(app.value(off, 'BabaCom'), '')
  assert.equal(await open({ ...zip, exe: old.setup }).done, 0) // 压缩包版还开着，装的时候会关掉它
  await q.done
  await until(app, 'webview2 ready', 3)
  await close(app)
  assert.equal(app.value('Run', 'BabaCom'), `"${app.exe}" --hidden`)
  const r = open(app)
  await until(app, 'webview2 ready', 4)
  r.say('boot')
  await until(app, 'boot False')
  assert.equal(app.value('Run', 'BabaCom'), '')
  r.say('quit')
  await r.done
})

test('开机启动时不露面，没网就自己再试，连上后照常；再打开才出窗口', { timeout: 90000 }, async () => {
  const web = await site(now(), '<script>if (document.hidden) navigator.setAppBadge(7)</script>')
  web.down = true
  const app = install(web), p = open(app, '--hidden')
  await until(app, 'navigation False')
  const visible = () => ps(`Add-Type -Name U -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t); [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int p);'
    $h=[IntPtr]::Zero; $n=0; while(($h=[W.U]::FindWindowEx([IntPtr]::Zero,$h,[NullString]::Value,'BabaCom')) -ne [IntPtr]::Zero){ $o=0; [void][W.U]::GetWindowThreadProcessId($h,[ref]$o); if($o -eq ${p.pid} -and [W.U]::IsWindowVisible($h)){$n++} } $n`)
  assert.equal(visible(), '0')
  await until(app, 'update check failed')
  web.asked.length = 0
  web.down = false
  await until(app, 'retry')
  await until(app, 'navigation True')
  await until(app, 'unread 7') // 网页知道自己没露面
  for (let i = 0; i < 80 && !web.asked.includes('/easy/windows.txt'); i++) await sleep(100)
  assert.ok(web.asked.includes('/easy/windows.txt'), '连上网以后没有再查新版')
  assert.equal(await open(app, '--hidden').done, 0) // 又自动来一次，不该把窗口叫出来
  await sleep(500)
  assert.doesNotMatch(app.text(), /open window/)
  assert.equal(await open(app).done, 0)
  await until(app, 'open window')
  await sleep(300)
  assert.equal(visible(), '1')
  assert.equal(app.text().split('webview2 ready').length, 2, '露面时不该再开始一次')
  p.say('close')
  await until(app, 'hidden')
  p.say('quit')
  await p.done
})

test('未读：有数字、只有点、读完就没，换一页也清掉', { timeout: 60000 }, async () => {
  const html = `<script>const n = navigator; if (location.hash) n.setAppBadge(5); else { n.setAppBadge(3); setTimeout(() => n.setAppBadge(), 300); setTimeout(() => n.clearAppBadge(), 600); setTimeout(() => n.setAppBadge(120), 900)
    setTimeout(() => { location.href = '/two' }, 1200) }; if (location.pathname === '/two') { stop() }</script>`
  const app = install(await site(now(), html)), p = open(app)
  await until(app, 'unread 120')
  await until(app, 'unread 0', 2)
  assert.deepEqual(app.text().match(/unread -?\d+/g).slice(0, 5), ['unread 3', 'unread -1', 'unread 0', 'unread 120', 'unread 0'])
  assert.doesNotMatch(app.text(), /badge failed/)
  p.say('quit')
  await p.done
})
})

// 这个要赶在 2 秒里动手，单独跑
for (const quit of [false, true]) test('换到一半换不动：换过的都退回去' + (quit ? '，这时退出也一样' : ''), { timeout: 60000 }, async t => {
  const app = install(await site(newer()))
  // 让一个正在用的 DLL 和一个文件看起来要换，再把程序锁住，不让挪开：前面的换成了，最后一个失败
  const dll = 'Microsoft.Web.WebView2.Core.dll'
  for (const f of [dll, 'WebView2-NOTICE.txt']) fs.appendFileSync(path.join(app.dir, f), '旧')
  const was = files(app)
  const lock = spawn('powershell.exe', ['-NoProfile', '-Command', `$f=[IO.File]::Open('${app.exe}','Open','Read','Read'); 'ok'; [Console]::In.ReadLine()`], { stdio: ['pipe', 'pipe', 'ignore'] })
  t.after(() => lock.kill())
  await new Promise(done => lock.stdout.once('data', done))
  const p = open(app)
  if (quit) {
    // 旧 DLL 挪走了，接着换程序要试 2 秒，趁这时候退出
    const moved = path.join(app.dir, '.babacom-update', '90.2', 'old', dll)
    for (const end = Date.now() + 30000; !fs.existsSync(moved); await sleep(20)) assert.ok(Date.now() < end, '没等到旧 DLL 挪走')
    p.say('quit')
    await sleep(500)
    await open(app).done // 这时又去打开它，也不能把换到一半的那个弄崩
    await p.done
  } else await until(app, 'update failed: ')
  assert.doesNotMatch(app.text(), /InvalidData/)
  assert.deepEqual(files(app), was)
  lock.kill()
  if (!quit) p.say('quit')
  await p.done
})
