// 升级 Fluxer 后跑一次：node after-upgrade.mjs https://app.beidi.games
// 只发公开的 GET，不登录。
import dns from 'node:dns'
import { packs } from './easy/looks/looks.js'
import { webPage } from './sound.check.mjs'
const site = (process.argv[2] || '').replace(/\/$/, '')
if (!site) { console.error('用法：node after-upgrade.mjs https://网址'); process.exit(2) }
if (new URL(site).hostname.endsWith('.localhost')) {
  // 本机证书是自签的；Windows 上 Node 又不认识 *.localhost，所以只在这里放宽证书并指到本机。
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  dns.lookup = (host, opt, cb) => (opt.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4))
}

let bad = 0
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BAD '} ${text}`) }
const get = async path => {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(new URL(path, site), { redirect: 'manual', signal: AbortSignal.timeout(20000) })
      return { status: r.status, type: r.headers.get('content-type') || '', body: Buffer.from(await r.arrayBuffer()) }
    } catch (e) { if (attempt === 3) return { status: 0, type: String(e.cause?.code || e.message), body: Buffer.alloc(0) } }
  }
}

// 1. 我们的页面。Fluxer 对不认识的路径也回 200 和它自己的首页，所以要认内容，不能只看状态码。
const shell = (await get('/')).body.toString()
say(shell.includes('/assets/'), 'Fluxer 首页')
const page = (await get('/app')).body
for (const f of ['p2p.js', 'looks/icon.js', 'apps/loader.js', 'login.js']) say(page.includes(`<script src="/easy/${f}"`), `网页里加了 ${f}`)
for (const p of ['/easy/', '/easy/looks/', '/easy/sounds/', '/easy/looks/looks.js', '/easy/looks/names.js', '/easy/looks/rings.js', '/easy/looks/icon.js', ...packs.map(k => `/easy/looks/sets/${k}.js`), '/easy/looks/icons/night.png', '/easy/looks/app.webmanifest', '/easy/looks/all.css', '/easy/p2p.js', '/easy/login.js', '/easy/apps/', '/easy/apps/list.json', '/easy/apps/shell.js', '/easy/apps/room.js', '/easy/apps/solo.js', '/easy/apps/frame.html']) {
  const r = await get(p)
  say(r.status === 200 && r.body.length > 0 && r.body.toString() !== shell, `${p} ${r.status} ${r.type}`)
}
const relay = await get('/easy/play/')
say(relay.status === 200 && relay.body.includes('"ok":true'), `小程序的中继 ${relay.status} ${relay.body.toString().slice(0, 80)}`)

// Discord 登录：没开就不查。开着时 Fluxer 和登录服务要都在，网址要对得上。
const json = async path => { try { return JSON.parse((await get(path)).body.toString()) } catch { return {} } }
const sso = await json('/api/v1/auth/sso/status')
say(typeof sso.enabled === 'boolean', `Discord 登录${sso.enabled ? '开着' : '没开'}`)
if (sso.enabled) {
  const { issuer } = await json('/oidc/.well-known/openid-configuration')
  say(issuer === `${site}/oidc`, `登录服务 ${issuer || '没有回答'}`)
}

// 2. 字体文件名带哈希，升级后可能换名。看文件头 wOF2，不看状态码，理由同上。
const fontCss = (await get('/easy/style/fonts.css')).body.toString()
const fonts = [...new Set([...fontCss.matchAll(/url\(["']?([^"')]+)/g)].map(m => m[1]))]
const gone = []
for (const f of fonts) {
  const r = await get(new URL(f, `${site}/easy/style/fonts.css`).href)
  if (r.status !== 200 || r.body.subarray(0, 4).toString() !== 'wOF2') gone.push(f)
}
say(fonts.length > 0 && !gone.length, `字体 ${fonts.length - gone.length}/${fonts.length} ${gone.join(' ')}`)

// 3. 我们用到的 data-flx 名字：外观脚本、它的样式、后台里的自定义 CSS（公开在 /.well-known/fluxer）。
const branding = (await json('/.well-known/fluxer')).app_public?.branding || {}
say(!!branding.custom_css, '后台自定义 CSS 已填')
const ours = { 'looks.js': (await get('/easy/looks/looks.js')).body.toString(), 'looks.css': (await get('/easy/looks/looks.css')).body.toString(), 'custom.css': branding.custom_css || '' }
const used = new Map()
for (const [file, text] of Object.entries(ours))
  for (const m of text.matchAll(/data-flx\s*[\^$*]?=\s*\\?["']([^"'\\]+)/g)) used.set(m[1], [...(used.get(m[1]) || []), file])
// p2p.js 按前半或后半找，所以这里写全名。
for (const name of ['voice.voice-p2p-consent-modal.modal-root', 'voice.voice-p2p-consent-modal.button.p2p', 'voice.voice-p2p-consent-modal.button.standard', 'voice.voice-p2p-peer-failed-modal.modal-root',
  'voice.voice-p2p-peer-failed-modal.button.switch', 'voice.incoming-call-ui.card', 'ui.form.switch.container', 'ui.form.switch.label', 'ui.form.switch.description', 'ui.form.switch.switch-thumb']) used.set(name, ['p2p.js'])
for (const name of ['auth.sso-callback-page.login-notice', 'auth.sso-callback-page.sso-back-button.back-to-login', 'auth.login-page.container-carousel']) used.set(name, ['login.js'])
say(used.size > 0, `找到 ${used.size} 个 data-flx 名字`)

// 4. 网站的 JS：先取首页列出的，再取它们提到的按需加载的分块。
const seen = new Set()
let js = ''
const entrance = [] // 有入场音效那段代码的文件
let queue = [...new Set([...shell.matchAll(/\/assets\/([\w.-]+)\.js/g)].map(m => m[1]))]
while (queue.length) {
  const batch = queue.splice(0, 12).filter(n => !seen.has(n) && seen.add(n))
  for (const r of await Promise.all(batch.map(n => get(`/assets/${n}.js`)))) {
    if (r.status !== 200 || !r.type.includes('javascript')) continue
    const text = r.body.toString()
    js += text + '\n'
    if (text.includes('joinToken')) entrance.push(text)
    // 分块表里两种写法都有：1007:"哈希" 和 return"assets/哈希.js"，所以取所有 16 位哈希；取到样式的会被上面跳过。
    if (text.includes('assets/${')) queue.push(...[...text.matchAll(/\b[0-9a-f]{16}\b/g)].map(m => m[0]))
  }
}
say(js.length > 1e6, `网站 JS ${seen.size} 个文件，${(js.length / 1e6).toFixed(1)} MB`)
// 有些名字是运行时拼的，如 `${前缀}.closed-notice`、`….button.${id}`：前半和后半都在才算在，这比整名匹配弱。
const built = name => [...name.matchAll(/\./g)].some(({ index: i }) => js.includes(name.slice(0, i) + '.${') ||
  (js.includes(name.slice(0, i) + '"') && js.includes('}' + name.slice(i) + '`')))
const partial = [...used.keys()].filter(name => !js.includes(name) && built(name))
if (partial.length) console.log(`     其中 ${partial.length} 个是运行时拼的：${partial.join(' ')}`)
const lost = [...used].filter(([name]) => !js.includes(name) && !built(name))
for (const [name, files] of lost) say(false, `data-flx 没了：${name}（${[...new Set(files)].join('、')}）`)
say(js.includes('in-call-behavior'), '设置里还有“通话中的行为”，P2P 开关加在那里')
say(js.includes('ENTRANCE_SOUND_PLAY'), '音效板用的入场音效事件还叫 ENTRANCE_SOUND_PLAY，老人版靠它放')
const fix = await get('/easy/sounds/web.js')
say(page.includes('<script src="/easy/sounds/web.js"') && fix.status === 200 && fix.body.includes('ENTRANCE_SOUND_PLAY'), '网页里加了 sounds/web.js，文件也在')
const official = webPage(entrance)
official.hear()
say(official.used.length > 0, `网页版随时听得到音效板：官方登记进场的代码${official.used.length > 0 ? '认得出' : `认不出了，现在的指纹是 ${official.marks.join('、') || '没有'}。进语音约 30 秒后又听不到，见 easy/sounds/web.js`}`)
for (const [name, ok] of [['_mediaEngineFacade', js.includes('window._mediaEngineFacade=')], ['getAllVoiceStatesInChannel', js.includes('getAllVoiceStatesInChannel(')], ['在网页里用 JSON.parse 读消息', /JSON\.parse\(\w+\);[^;]{0,200}Gateway payload missing/.test(js)]]) say(ok, `sounds/web.js 用到的 ${name}`)
// 小程序用消息上的这两个记号定房间，从这个库里读登录
for (const name of ['data-message-id', 'data-channel-id', 'FluxerAccounts']) say(js.includes(name), `小程序用到的 ${name}`)
say(used.size > 0 && !lost.length, `data-flx ${used.size - lost.length}/${used.size}`)

console.log(bad ? `${bad} 处有问题` : '全部正常')
process.exitCode = bad ? 1 : 0
