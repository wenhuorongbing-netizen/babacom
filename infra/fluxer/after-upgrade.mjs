// 升级 Fluxer 后跑一次：node after-upgrade.mjs https://app.beidi.games
// 只发公开的 GET，不登录。
// 例外：Discord 登录开着时，trySso() 会发几个 POST，拿假的登录码试密钥，不改东西。
import { createHash } from 'node:crypto'
import dns from 'node:dns'
import fs from 'node:fs'
import { base } from './easy/letters.js'
import { packs } from './easy/looks/looks.js'
import { packs as faces } from './fonts.mjs'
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
      return { status: r.status, type: r.headers.get('content-type') || '', keep: /max-age=\d{7}/.test(r.headers.get('cache-control')), body: Buffer.from(await r.arrayBuffer()) }
    } catch (e) { if (attempt === 3) return { status: 0, type: String(e.cause?.code || e.message), body: Buffer.alloc(0) } }
  }
}

// 1. 我们的页面。Fluxer 对不认识的路径也回 200 和它自己的首页，所以要认内容，不能只看状态码。
const shell = (await get('/')).body.toString()
say(shell.includes('/assets/'), 'Fluxer 首页')
const page = (await get('/app')).body
for (const f of ['p2p.js', 'looks/icon.js', 'apps/loader.js', 'login.js']) say(page.includes(`<script src="/easy/${f}"`), `网页里加了 ${f}`)
const login = (await get('/login')).body
say(['id="fluxer-boot-shell"', '#fluxer-boot-shell.fluxer-boot-auth{', `data-auth="'+`].every(s => login.includes(s)), '打开登录页时先显示的占位框还在（custom.css 往里写“正在打开”）')
for (const p of ['/easy/', '/easy/admin/', '/easy/admin/app.js', '/easy/download/', '/easy/windows/', '/easy/android/', '/easy/android.txt', '/easy/looks/', '/easy/sounds/', '/easy/apps/', '/easy/settings.js', '/easy/settings.css', '/easy/call.js', '/easy/region.js', '/easy/sounds/line.js', '/easy/guide.js', '/easy/awake.js', '/easy/crop.js', '/easy/shrink.js', '/easy/noise.js', '/easy/noise/swap.js', '/easy/noise/worker.js', '/easy/noise/worklet.js', '/easy/noise/stream.js', '/easy/token.js', '/easy/desktop.js', '/easy/font.js', '/easy/letters.js', '/easy/looks/looks.js', '/easy/looks/names.js', '/easy/looks/rings.js', '/easy/looks/icon.js', ...packs.map(k => `/easy/looks/sets/${k}.js`), '/easy/looks/icons/night.png', '/easy/looks/app.webmanifest', '/easy/looks/all.css', '/easy/p2p.js', '/easy/login.js', '/easy/apps/list.json', '/easy/apps/shell.js', '/easy/apps/room.js', '/easy/apps/solo.js', '/easy/apps/frame.html', '/easy/apps/card.js']) {
  const r = await get(p)
  say(r.status === 200 && r.body.length > 0 && r.body.toString() !== shell, `${p} ${r.status} ${r.type}`)
}
const release = fs.readFileSync(new URL('easy/windows.txt', import.meta.url), 'utf8')
say((await get('/easy/windows.txt')).body.toString() === release, '/easy/windows.txt 和仓库里的一样')
for (const [file, line] of [['BabaCom.zip', 2], ['BabaCom-Setup.exe', 5]]) say(createHash('sha256').update((await get('/easy/windows/' + file)).body).digest('hex') === release.split('\n')[line], `Windows 壳的 ${file} 就是本机构建的那一份`)
const phone = fs.readFileSync(new URL('easy/android.txt', import.meta.url), 'utf8')
say((await get('/easy/android.txt')).body.toString() === phone, '/easy/android.txt 和仓库里的一样')
if (phone.split('\n')[1]) {
  const apk = await get('/easy/android/BabaCom.apk')
  say(createHash('sha256').update(apk.body).digest('hex') === phone.split('\n')[2], '安卓壳的 APK 就是签好名的那一份')
  say(apk.type === 'application/vnd.android.package-archive', `安卓壳的 APK 的文件类型 ${apk.type}`)
}
// 小程序的文件和 manifest.json 里的哈希对不上就打不开。A Dark Room 的 game/ 不入仓，最容易漏传。
for (const app of Object.keys(JSON.parse(fs.readFileSync(new URL('easy/apps/list.json', import.meta.url), 'utf8')))) {
  const manifest = fs.readFileSync(new URL(`easy/apps/${app}/manifest.json`, import.meta.url), 'utf8'), files = Object.entries(JSON.parse(manifest).files), wrong = []
  if ((await get(`/easy/apps/${app}/manifest.json`)).body.toString() !== manifest) wrong.push('manifest.json')
  for (const [f, v] of files) if (createHash('sha256').update((await get(`/easy/${f.startsWith('vendor/') ? '' : `apps/${app}/`}${f}`)).body).digest('hex') !== v.split(' ')[0]) wrong.push(f)
  say(!wrong.length, `小程序 ${app} 的 ${files.length} 个文件${wrong.length ? `，不对的 ${wrong.length} 个：${wrong.slice(0, 5).join(' ')}` : ''}`)
}
const relay = await get('/easy/play/')
say(relay.status === 200 && relay.body.includes('"ok":true'), `小程序的中继 ${relay.status} ${relay.body.toString().slice(0, 80)}`)
// 普通成员换语音服务器走的路，没登录要说 401。旧的中继没有这条路，会说 404
const move = await fetch(new URL(`/easy/play/voice/${'1'.repeat(18)}/${'1'.repeat(18)}`, site), { method: 'PUT', body: '{}', signal: AbortSignal.timeout(20000) }).then(r => r.status, e => e.message)
say(move === 401, `换语音服务器的中继 ${move}`)

// Discord 登录：没开就不查，填了一半算没设好。开着时拿假的登录码走一遍，看每一段认不认，只报哪里不对，不打印值。
const json = async path => { try { return JSON.parse((await get(path)).body.toString()) } catch { return {} } }
const sso = await json('/api/v1/auth/sso/status')
const found = await get('/oidc/.well-known/openid-configuration')
let oidc = {}
try { oidc = JSON.parse(found.body.toString()) } catch {}
const down = await get('/easy/login-down.html')
say(down.status === 200 && down.body.includes('Discord 登录暂时用不了'), `登录服务停掉时给人看的那一页 ${down.status}`)
if (typeof sso.enabled !== 'boolean') say(false, 'Discord 登录：Fluxer 没有回答')
else if (!sso.enabled && (oidc.off || found.status === 404 && !oidc.wrong)) say(true, 'Discord 登录没开') // 后一种是 nginx 里还没有 /oidc/
else if (oidc.off) say(false, 'Discord 登录：login.env 关了或不见了，Fluxer 还开着。再执行一次 up -d；还这样就是管理后台存过单点登录设置')
else if (oidc.wrong) say(false, `Discord 登录：login.env 里这几项没填或填错了：${oidc.wrong.join('、')}`)
else if (!oidc.issuer) say(false, `Discord 登录：登录服务没有回答（${found.status}），看 login 容器和 nginx 的 /oidc/`)
else if (oidc.issuer !== `${site}/oidc`) say(false, 'Discord 登录：FLUXER_SSO_ISSUER 不是这个网站的网址加 /oidc')
else if (!sso.enabled) say(false, 'Discord 登录：登录服务好了，Fluxer 没接上。等一分钟再查；还这样就看 compose.override.yaml 的 extra_hosts，和管理后台有没有存过单点登录设置')
else await trySso()

async function trySso() {
  say(!sso.enforced, `密码登录${sso.enforced ? '被关了，FLUXER_SSO_ENFORCED 要是 false' : '还能用'}`)
  const send = (path, init) => fetch(new URL(path, site), { redirect: 'manual', signal: AbortSignal.timeout(30000), ...init })
  const post = async (path, body) => (await send(`/api/v1/auth/sso/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()
  try {
    const start = await post('start', {})
    if (!start.authorization_url?.startsWith(`${site}/oidc/authorize?`)) return say(false, 'Discord 登录：Fluxer 没把人送到我们的登录服务，看管理后台有没有存过单点登录设置')
    const sent = await send(start.authorization_url)
    const to = new URL(sent.headers.get('location') || site)
    if (sent.status !== 302) return say(false, `Discord 登录：登录服务不收 Fluxer 送来的人（${sent.status}），看管理后台有没有存过单点登录设置`)
    const back = await send(`/oidc/discord?code=check&state=${to.searchParams.get('state')}`, { headers: { cookie: sent.headers.get('set-cookie').split(';')[0] } })
    const title = (await back.text()).match(/<h1>(.*?)<\/h1>/)?.[1]
    say(title === '登录码过期了', title === '登录码过期了' ? 'Discord 认得我们的应用和密钥'
      : title === 'Discord 登录没有设好' ? 'Discord 登录：Discord 不认 DISCORD_CLIENT_ID 或 DISCORD_CLIENT_SECRET，去 Discord 后台核对，密钥可以重新生成' : `Discord 登录：问不到 Discord（${back.status} ${title || ''}）`)
    const end = JSON.stringify(await post('complete', { code: 'check', state: start.state, client_binding: start.client_binding }))
    say(end.includes('INVALID_SSO_AUTHORIZATION_CODE'), end.includes('INVALID_SSO_AUTHORIZATION_CODE') ? 'Fluxer 和登录服务的密钥对得上' : `Discord 登录：Fluxer 换不到身份，多半是管理后台存过别的密钥：${end.slice(0, 160)}`)
    console.log(`     回调地址查不了，要人在登录页点一次“使用 Discord 继续”。Discord 后台的 Redirects 里应该有：${site}/oidc/discord`)
    console.log('     自动建号是不是关着也查不了，照 docs/login.md“自动建号是不是真的关着”在服务器上查一次')
  } catch (e) { say(false, `Discord 登录：走到一半断了，${e.cause?.code || e.message}`) }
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
// 大家自己挑的字体，界面的和名字的。每款的样式要在，里面写的文件都要是字体，而且让浏览器存着，不然每次打开都要重新问几十次。
for (const k in faces) {
  const at = `${base}${k}/`, css = await get(at + 'font.css')
  const files = [...css.body.toString().matchAll(/url\(([^)]+)\)/g)].map(m => m[1])
  let bad = 0
  for (let i = 0; i < files.length; i += 10) for (const r of await Promise.all(files.slice(i, i + 10).map(f => get(at + f)))) if (r.body.subarray(0, 4).toString() !== 'wOF2') bad++
  say(files.length > 0 && !bad && css.keep, `自己挑的字体 ${k} ${files.length - bad}/${files.length}${css.keep ? '' : '，没让浏览器存着（nginx 里少了 /easy/fonts/ 那一段）'}`)
}
// 降噪的模型和运行库不入仓，容易漏传。本机没取过就只看在不在。
for (const f of ['model.onnx', 'ort.js', 'ort-wasm.js', 'ort.wasm.gz']) {
  const r = await get('/easy/noise/model/' + f), local = new URL('easy/noise/model/' + f, import.meta.url)
  say(r.status === 200 && r.body.toString() !== shell && (!fs.existsSync(local) || r.body.equals(fs.readFileSync(local))), `降噪的 ${f} ${r.status} ${(r.body.length / 1e6).toFixed(1)} MB`)
}
// 四套风格的插画，一套四张；素色里六款各一张。同样看文件头。
const art = [...packs.flatMap(k => ['frame', 'plate', 'scene', 'front'].map(part => `${part}-${k}`)), 'plate-contour', 'plate-beam', 'effect-window', 'effect-rain', 'effect-ripple', 'effect-stars'], lostArt = []
for (const k of art) if ((await get(`/easy/looks/art/${k}.webp`)).body.subarray(8, 12).toString() !== 'WEBP') lostArt.push(k)
say(!lostArt.length, `插画 ${art.length - lostArt.length}/${art.length} ${lostArt.join(' ')}`)

// 3. 我们用到的 data-flx 名字：外观脚本、它的样式、后台里的自定义 CSS（公开在 /.well-known/fluxer）、Windows 壳、安卓壳。
const branding = (await json('/.well-known/fluxer')).app_public?.branding || {}
say(!!branding.custom_css, '后台自定义 CSS 已填')
const ours = { 'looks.js': (await get('/easy/looks/looks.js')).body.toString(), 'looks.css': (await get('/easy/looks/looks.css')).body.toString(), 'custom.css': branding.custom_css || '',
  'Windows 壳': fs.readFileSync(new URL('../apps/windows/Program.cs', import.meta.url), 'utf8'),
  '安卓壳': fs.readFileSync(new URL('../apps/android/res/raw/page.js', import.meta.url), 'utf8') }
const used = new Map()
for (const [file, text] of Object.entries(ours))
  for (const m of text.matchAll(/data-flx\s*[\^$*]?=\s*\\?["']([^"'\\]+)/g)) used.set(m[1], [...(used.get(m[1]) || []), file])
// p2p.js 按前半或后半找，所以这里写全名。
for (const name of ['voice.voice-p2p-consent-modal.modal-root', 'voice.voice-p2p-consent-modal.button.p2p', 'voice.voice-p2p-consent-modal.button.standard', 'voice.voice-p2p-peer-failed-modal.modal-root',
  'voice.voice-p2p-peer-failed-modal.button.switch', 'voice.incoming-call-ui.card', 'ui.form.switch.container', 'ui.form.switch.label', 'ui.form.switch.description', 'ui.form.switch.switch-thumb']) used.set(name, ['p2p.js'])
for (const name of ['messaging.image-crop-modal.cropper-container', 'messaging.image-crop-modal.image.mouse-down']) used.set(name, ['crop.js'])
for (const name of ['auth.sso-callback-page.error', 'auth.sso-callback-page.sso-back-button', 'auth.sso-callback-page.sso-back-button.back-to-login', 'auth.login-page.container-carousel', 'invite.invite-login-page.container-carousel',
  'auth.flow.auth-register-form-core.closed-notice', 'app.confirm-modal.modal-root',
  'app.mobile-bottom-nav.container', 'app.sidebar-nav.guild-list-item-presentation.guild-list-item.click', 'auth.flow.auth-route-load-error.container']) used.set(name, ['login.js'])
// settings.js 把名字拆开拼，所以这里也写全名。
for (const name of ['settings-modal-container.container', 'settings-modal-desktop-sidebar.desktop-sidebar', 'settings-modal-sidebar-sub-items.sidebar-sub-items', ...['content', 'content-pad', 'content-card'].map(part => `settings-modal-desktop-content-component.desktop-${part}`)]) used.set(`app.settings-modal-layout.${name}`, ['settings.js'])
for (const name of ['scroller-container', 'category-section', 'div']) used.set(`app.mobile-settings-view.mobile-settings-list.${name}`, ['settings.js'])
for (const name of ['settings-item-icon', 'settings-item-label', 'attention-dot']) used.set(`app.mobile-settings-view.pressable-settings-item.${name}`, ['settings.js'])
for (const name of ['app.user-area.user-area-inner.control-button.settings-click', 'app.native-drag-region.native-drag-region-inner.native-drag-region', 'app.settings-modal-header.title', 'app.settings-modal-header.button.close', 'app.settings-heading-link-button.button.copy', 'app.desktop-settings-view.span', 'app.mobile-settings-components.mobile-header.back-button', 'user.my-profile-tab.my-profile-tab-component.div--2']) used.set(name, ['settings.js'])
for (const name of ['app.channel-list-content.channel-group', 'app.channel-list-content.voice-group', 'app.channel-item.channel-item-icon', 'app.mobile-bottom-nav.nav-button.home-navigation', 'app.mobile-bottom-nav.nav-button.navigation--2', 'app.user-area.user-area-inner.control-button.mute']) used.set(name, ['guide.js'])
for (const name of ['voice-connection-status.voice-connection-status-inner.voice-connection-container', 'voice-connection-status.voice-connection-status-inner.media-section', 'voice-connection-status.voice-connection-status-inner.controls', 'voice-connection-status.audio-processing-button.control-button.click', 'compact-voice-call-view.compact-voice-call-view-inner.control-bar-section']) used.set('voice.' + name, ['call.js'])
say(used.size > 0, `找到 ${used.size} 个 data-flx 名字`)

// 4. 网站的 JS：先取首页列出的，再取它们提到的按需加载的分块。
const seen = new Set()
let js = ''
let queue = [...new Set([...shell.matchAll(/\/assets\/([\w.-]+)\.js/g)].map(m => m[1]))]
while (queue.length) {
  const batch = queue.splice(0, 12).filter(n => !seen.has(n) && seen.add(n))
  for (const r of await Promise.all(batch.map(n => get(`/assets/${n}.js`)))) {
    if (r.status !== 200 || !r.type.includes('javascript')) continue
    const text = r.body.toString()
    js += text + '\n'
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
say(js.includes('恢复工具包是找回账号的唯一途径'), '提醒保存恢复工具包的原话没变，login.js 靠它换成我们的话')
say(js.includes('"Failed to start"') && page.includes('id="fluxer-boot-shell"'), '网页没加载完时的提示和占位画面没变，login.js 靠它们自己重试')
for (const tab of ['linked_accounts', 'notifications', 'accessibility', 'advanced_settings']) say(js.includes('`settings-tab-${') && js.includes(`type:"${tab}"`), `设置里还有 ${tab} 那一项，我们的几项插在它前面`)
say(js.includes('in-call-behavior'), '设置里还有“通话中的行为”，P2P 开关加在那里')
for (const name of ['data-settings-tab', 'data-settings-sidebar-list', 'data-expandable', 'sidebarItem_', 'sidebarItemSelected_']) say(js.includes(name), `设置里我们那几项用到的 ${name}`)
say(js.includes('ENTRANCE_SOUND_PLAY'), '音效板用的入场音效事件还叫 ENTRANCE_SOUND_PLAY，老人版靠它放')
const fix = await get('/easy/sounds/web.js')
say(page.includes('<script src="/easy/sounds/web.js"') && fix.status === 200 && fix.body.includes('ENTRANCE_SOUND_PLAY'), '网页里加了 sounds/web.js，文件也在')
for (const [name, ok] of [['_mediaEngineFacade', js.includes('window._mediaEngineFacade=')], ['getAllVoiceStatesInChannel', js.includes('getAllVoiceStatesInChannel(')], ['connectionId', js.includes('get connectionId()')], ['放入场音效的 createBufferSource', /"EntranceSoundPlaybackEngine"[^]{0,6000}createBufferSource\(\)/.test(js)], ['duration_ms', js.includes('duration_ms')], ['播放器 _entranceSoundPlaybackEngine', js.includes('window._entranceSoundPlaybackEngine=')], ['收消息的 dataReceived', js.includes('dataReceived')], ['当前服务器 voiceServerEndpoint', js.includes('voiceServerEndpoint')], ['通话的 room、engine.sendDataPacket、publishData', ['get room()', 'sendDataPacket', 'publishData', 'localParticipant'].every(s => js.includes(s))], ['语音里的身份 user_编号_', js.includes('^user_(\\d+)')], ['直连的 p2p.invalid', js.includes('p2p.invalid')], ['在网页里用 JSON.parse 读消息', /JSON\.parse\(\w+\);[^;]{0,200}Gateway payload missing/.test(js)]]) say(ok, `sounds/web.js 用到的 ${name}`)
// 换语音服务器、抬高和压低直播画质。认模块靠 retainedSnapshot=null 和 getPublishedSource(){，前一个不在就只剩首尔的画质，后一个不在回首尔时压不下来
for (const name of ['window._mediaEngineFacade=', 'rspackChunkfluxer_app', 'retainedSnapshot=null', 'getSnapshotOrNull', 'max_screen_share_resolution', 'max_screen_share_frame_rate', 'max_screen_share_bitrate', 'updateActiveScreenShareSettings(', 'getPublishedSource(){', 'setTarget(', 'ceilingBps', 'get guildId()', 'get channelId()']) say(js.includes(name), `换服务器和直播画质用到的 ${name}`)
// 小程序用消息上的这两个记号定房间，从这个库里读登录
for (const name of ['data-message-id', 'data-channel-id', 'FluxerAccounts', 'getAllVoiceStatesInGuild']) say(new RegExp(`\\b${name}\\b`).test(js), `小程序用到的 ${name}`)
// 我们的网页和小程序挑登录时看这三项。isValid 在别的库里有几百处，所以前两项只认账号记录里的
for (const name of ['isValid', 'lastActive']) say(new RegExp(`userData:[^{}]*\\b${name}:`).test(js), `登录用到的 ${name}`)
say(/\bapiEndpoint\b/.test(js), '登录用到的 apiEndpoint')
// 前四个换来电铃声，后三个认头像是谁的、在哪个社区、多大
for (const name of ['FluxerCustomSounds', 'customSounds', 'entranceSound', 'incoming-ring', 'data-flx-user-id', 'data-flx-guild-id', 'data-flx-size']) say(js.includes(`"${name}"`), `打扮用到的 ${name}`)
// 头像框和名字的光认名字里带 Speaking 的样式，除了 SpeakingRing。多出不认识的，要看它是不是没人说话也挂着
const speaking = ['containerSpeaking', 'stackAvatarSpeaking', 'avatarRingSpeaking', 'participantRowSpeaking', 'participantNameSpeaking', 'participantButtonSpeaking', 'deviceIconSpeaking', 'previewTileSpeaking', 'liveKitSpeakingRing']
const lights = new Set([...js.matchAll(/module__(\w*?Speaking[A-Za-z]*)/g)].map(m => m[1])), odd = [...lights].filter(name => !speaking.includes(name))
say(lights.has('containerSpeaking') && lights.has('avatarRingSpeaking') && !odd.length, `说话时会亮的样式 ${lights.size} 种${odd.length ? `，不认识的：${odd.join('、')}` : ''}`)
// 安卓壳靠这几个认来电、接听、挂断、看通话里还有谁
for (const name of ['data-incoming-call', '_mediaEngineFacade', 'getAllVoiceStatesInChannel', 'connectToVoiceChannel', 'disconnectFromVoiceChannel']) say(js.includes(name), `安卓壳用到的 ${name}`)
// noise.js 靠这几个把强力降噪换回默认。名字变了，还没换回来的人就一直是强力降噪
for (const name of ['fluxer-app-storage', 'VoiceSettings', 'voiceProcessingMode', 'voiceProcessingModeByDeviceLabel', 'noiseSuppressionBackendPrefV1', 'deep_filter']) say(new RegExp(`\\b${name}\\b`).test(js), `撤回降噪用到的 ${name}`)
say(/"fluxer-app-storage"[^{}]{0,200}"entries"/.test(js), '撤回降噪用到的 entries，Fluxer 存设置的那张表')
// noise/swap.js 认这个名字才换得上我们的降噪，装好、出错、停下也照它的说法。名字变了就悄悄退回 RNNoise
for (const [what, ok] of [['名字', js.includes('@sapphi-red/web-noise-suppressor/rnnoise')], ['destroy', /postMessage\(["`]destroy["`]\)/.test(js)], ['ready 和 error', /"ready"===(\w+)\.type\|\|"error"===\1\.type/.test(js)]]) say(ok, `换降噪用到的 RNNoise 的${what}`)
// Windows 壳通话时替人按这两个默认键
for (const [what, key] of [['mute', 'm'], ['deafen', 'd']]) say(new RegExp(`action:"voice_toggle_${what}",label:[^{}]*combo:\\{key:"${key}",ctrlOrMeta:!0,shift:!0,`).test(js), `Windows 壳用到的 Ctrl+Shift+${key.toUpperCase()}`)
for (const name of ['navigator.setAppBadge', 'navigator.clearAppBadge']) say(js.includes(name), `Windows 壳画未读数用到的 ${name}`)
say(used.size > 0 && !lost.length, `data-flx ${used.size - lost.length}/${used.size}`)

console.log(bad ? `${bad} 处有问题` : '全部正常')
process.exitCode = bad ? 1 : 0
