// 真的编译两版壳，让旧的那版自己换成新的。只在 Windows 上跑，要先构建过一次（下载 WebView2 的包）。发新版前跑：node --test update.test.mjs
// 公钥换成临时的，用的是正式的代码，不碰 Jack 的密钥。窗口都在屏幕外，见 README 的“测试”。
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'babacom-update-')), here = import.meta.dirname
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = publicKey.export({ format: 'jwk' }), xy = Buffer.concat([jwk.x, jwk.y].map(s => Buffer.from(s, 'base64url'))).toString('base64')
const bash = 'C:/Program Files/Git/bin/bash.exe'
const build = version => {
  const src = path.join(work, version + '.cs'), out = path.join(work, 'build-' + version)
  fs.writeFileSync(src, fs.readFileSync(path.join(here, 'Program.cs'), 'utf8')
    .replace(/(?<=AssemblyVersion\(").+?(?="\))/, version).replace(/(?<=PublicKey = ").+?(?=")/, xy))
  execFileSync(bash, [path.join(here, 'build.sh').replaceAll('\\', '/'), out.replaceAll('\\', '/'), src.replaceAll('\\', '/')], { stdio: ['ignore', 'ignore', 'inherit'] })
  return { zip: fs.readFileSync(path.join(out, 'BabaCom.zip')), txt: fs.readFileSync(path.join(out, 'windows.txt'), 'utf8').trim().split('\n') }
}
const signed = ([version, page, sha, bytes]) => [version, page, sha, bytes,
  sign('sha256', `BabaCom Windows\n${version}\n${sha}\n${bytes}`, { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64')]
const relabel = (txt, zip) => signed([txt[0], txt[1], createHash('sha256').update(zip).digest('hex'), String(zip.length)])

let old, fresh, site, serve = {}, asked = []
before(async () => {
  old = build('90.1')
  fresh = build('90.2')
  site = http.createServer((q, a) => {
    asked.push(q.url)
    if (q.url === '/easy/windows.txt') return a.end(serve.txt.join('\n') + '\n')
    if (q.url === '/easy/windows/BabaCom.zip') return a.end(serve.zip)
    a.setHeader('content-type', 'text/html')
    a.end('<title>t</title>')
  }).listen(0, '127.0.0.1')
  await new Promise(done => site.once('listening', done))
}, { timeout: 120000 })
const running = new Set
after(async () => {
  for (const p of running) p.kill()
  site?.close()
  await sleep(1500) // 浏览器进程退得慢
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
})

const version = file => execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${file}').VersionInfo.FileVersion`]).toString().trim()
let count = 0
// 装一份旧版，打开，等日志里出现 wait
function install(exe = 'BabaCom.exe') {
  const dir = path.join(work, '装 ' + ++count), data = path.join(work, 'data' + count), log = path.join(work, count + '.log')
  fs.mkdirSync(dir)
  fs.mkdirSync(data)
  const zip = path.join(work, 'old.zip')
  fs.writeFileSync(zip, old.zip)
  execFileSync('C:/Windows/System32/tar.exe', ['-xf', zip, '-C', dir])
  if (exe !== 'BabaCom.exe') fs.renameSync(path.join(dir, 'BabaCom.exe'), path.join(dir, exe))
  fs.writeFileSync(path.join(data, 'settings.txt'), 'key=F7\n')
  return { dir, data, log, exe: path.join(dir, exe), text: () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' }
}
function open(app) {
  const p = spawn(app.exe, ['--test', '--url', `http://127.0.0.1:${site.address().port}/`, '--data', app.data, '--log', app.log], { stdio: ['pipe', 'ignore', 'ignore'] })
  running.add(p)
  p.done = new Promise(done => p.once('exit', () => { running.delete(p); done() }))
  p.say = line => p.stdin.write(line + '\n')
  return p
}
async function until(app, what, times = 1, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (app.text().split(what).length > times) return
  assert.fail(`没等到 ${what}：\n${app.text()}`)
}
const files = app => Object.fromEntries(fs.readdirSync(app.dir).filter(f => !f.startsWith('.')).map(f => [f, createHash('sha256').update(fs.readFileSync(path.join(app.dir, f))).digest('hex')]))

test('签过名的新版：换好文件，点提示就重启成新版，设置还在，旧文件删掉', { timeout: 90000 }, async () => {
  serve = { txt: signed(fresh.txt), zip: fresh.zip }
  const app = install(), mark = app.exe + ':Zone.Identifier'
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
  serve = { txt: signed(fresh.txt), zip: fresh.zip }
  const app = install('聊天.exe'), p = open(app)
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
  serve = make()
  asked = []
  const app = install(), was = files(app), p = open(app)
  await until(app, 'update failed: ')
  assert.match(app.text(), new RegExp('update failed: .*' + why))
  await until(app, 'tip BabaCom')
  await until(app, 'navigation True')
  assert.deepEqual(files(app), was)
  if (/signature/.test(why)) assert.ok(!asked.includes('/easy/windows/BabaCom.zip'), '签名不对就不该下载')
  p.say('quit')
  await p.done
})

for (const quit of [false, true]) test('换到一半换不动：换过的都退回去' + (quit ? '，这时退出也一样' : ''), { timeout: 60000 }, async t => {
  serve = { txt: signed(fresh.txt), zip: fresh.zip }
  const app = install()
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
    while (!fs.existsSync(path.join(app.dir, '.babacom-update', '90.2', 'old', dll))) await sleep(20)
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

test('没有新版就不下载', { timeout: 60000 }, async () => {
  serve = { txt: signed(old.txt), zip: old.zip }
  asked = []
  const app = install(), p = open(app)
  await until(app, 'navigation True')
  await sleep(1000)
  assert.ok(!asked.includes('/easy/windows/BabaCom.zip'))
  assert.doesNotMatch(app.text(), /tip|update/)
  p.say('quit')
  await p.done
})
