// 通话时换语音服务器，和欧洲那台放开的直播画质。按钮由 call.js 放进通话面板。
// 直播上限在 Fluxer 里全站只有一个数，照首尔的带宽定。欧洲那台带宽大，人在那里通话时，就在这个网页里把上限抬高。
import { get, h, savedToken } from './apps/shell.js'

const call = () => window._mediaEngineFacade
// 欧洲那台的网址是 voice-eu 开头。认不出的都算首尔，宁可画质低一点。加一台就在这里和 CHOICES 里各加一个
export function place() {
  const at = call()?.connected && call().voiceServerEndpoint
  if (!at) return ''
  return at.includes('p2p.invalid') ? '直连' : /^\w+:\/\/[\w-]*eu\./.test(at) ? '欧洲' : '首尔'
}

const CHOICES = [[null, '自动', '挑离得近的'], ['default', '首尔', '国内更顺。直播最高 720p、30 帧'], ['europe', '欧洲', '直播最高 2K、120 帧']]
const WHY = { 401: '登录过期了，请重新登录', 403: '这里还不能换，找管理员看看', 404: '通话已经结束了' }
let menu
export const shut = () => { if (menu?.isConnected) menu.hidePopover() } // 这样收，焦点会回到按钮上
// 社区频道换的是频道的设置，下次还是它；私聊换的是这一次通话，换了就不能再回直连，所以没有“自动”
export async function open(button) {
  if (menu?.isConnected) return // 开着，浏览器会替这个按钮收起它
  const { channelId, guildId } = call(), url = `/api/v1/channels/${channelId}${guildId ? '' : '/call'}`
  const say = h('p', { role: 'status' }, `通话里的人一起换，声音会断一下${guildId ? '。下次进来还是这台' : ''}`)
  const ask = async (method, body, to = url) => get(to, { method, headers: { Authorization: await savedToken(), 'Content-Type': 'application/json' }, cache: 'no-store', body: body && JSON.stringify(body) }, method === 'GET' ? 'json' : 'text')
  let busy
  const rows = (guildId ? CHOICES : CHOICES.slice(1)).map(([id, name, about]) => {
    const row = h('button', { type: 'button', onclick: async () => {
      if (busy) return
      if (row.ariaPressed === 'true') return shut()
      busy = true
      say.textContent = '正在换…'
      try {
        // 没有“管理频道”权限的人，由服务器代换，只换这一项，见 apps-server.js
        await ask('PATCH', guildId ? { rtc_region: id } : { region: id }).catch(e => {
          if (!guildId || e.status !== 403) throw e
          return ask('PUT', { region: id }, `/easy/play/voice/${guildId}/${channelId}`)
        })
        shut()
      } catch (e) {
        say.textContent = WHY[e.status] ?? '没换成，再试一次'
        busy = false
      }
    } }, h('b', {}, name), h('span', {}, about))
    if (!guildId) row.ariaPressed = name === place()
    return row
  })
  const { left, top } = button.getBoundingClientRect()
  // popover 自带点外面收起；和按钮配成一对以后，这一下点完浏览器就把它打开。Esc 会被 Fluxer 拦掉，自己来
  menu = h('div', { id: 'bb-menu', popover: 'auto', autofocus: true, tabIndex: -1, ariaLabel: '语音服务器', role: 'group', onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); shut() } } }, h('h2', {}, '语音服务器'), ...rows, say)
  menu.ontoggle = e => { if (e.newState === 'closed') e.target.remove() }
  Object.assign(menu.style, { left: `clamp(8px, ${left}px, calc(100vw - 296px))`, bottom: `${innerHeight - top + 8}px`, maxHeight: `${top - 16}px` })
  document.body.append(menu)
  button.popoverTargetElement = menu
  if (guildId) ask('GET').then(c => rows.forEach((r, i) => { r.ariaPressed = CHOICES[i][0] === (c.rtc_region ?? null) }), () => {})
}

const HIGH = { max_screen_share_resolution: 1440, max_screen_share_frame_rate: 120, max_screen_share_bitrate: 8e6 }
let modules
// Fluxer 自己的模块，按里面的一段字找
function inside(words) {
  if (!modules) window.rspackChunkfluxer_app.push([['bb-region'], {}, r => { modules = r }])
  return Object.values(modules(Object.keys(modules.m).find(id => String(modules.m[id]).includes(words))))[0]
}
let config
const raised = new WeakSet()
// Fluxer 每次打开直播的窗口都来读这几个数，所以换成现读现算的，离开欧洲马上变回去
function raise() {
  config ??= inside('retainedSnapshot=null')
  for (const { limits } of config.getSnapshotOrNull()?.limits?.rules ?? []) {
    if (raised.has(limits)) continue
    raised.add(limits)
    for (const [name, high] of Object.entries(HIGH)) {
      const low = limits[name]
      Object.defineProperty(limits, name, { enumerable: true, configurable: true, get: () => place() === '欧洲' ? Math.max(high, low ?? 0) : low })
    }
  }
}
// 开着 2K 直播离开欧洲，Fluxer 会原样搬过去，首尔受不了，所以降到首尔的上限。本来就低的不动
// 帧率和码率记在它的 target 里，之后每次发送都照那一份，只改这一次发送的会被它改回去
async function lower() {
  const most = Math.min(...config.getSnapshotOrNull().limits.rules.map(r => r.limits.max_screen_share_bitrate ?? 1.5e6)) // 已经离开欧洲，读到的是全站那个数
  const share = inside('getPublishedSource(){'), now = share.getTarget()
  if (!now) return // 没在直播
  const small = Math.min(1, Math.sqrt(1280 * 720 / (now.width * now.height)))
  const [width, height] = [now.width, now.height].map(n => Math.floor(n * small / 2) * 2), frameRate = Math.min(now.frameRate, 30)
  share.setTarget({ ...now, ...small < 1 && { resolution: 'medium', rung: 'medium' }, width, height, frameRate, maxBitrate: Math.min(now.maxBitrate, most), bitrate: { ...now.bitrate, ceilingBps: most } })
  await call().updateActiveScreenShareSettings({ resolution: { width, height, frameRate } })
}
// 官方不说什么时候换了服务器，只能每秒看一眼
const sorry = e => console.error('直播画质没改成', e)
let was = '', failed = 0
export const watch = draw => setInterval(() => {
  const now = place()
  if (now !== was) failed = 0
  try {
    if (now === '欧洲') { if (failed < 5) raise() } // Fluxer 改了名字就一直找不到，每次都要翻遍它的代码，试 5 次就算了
    else if (was === '欧洲' && now) lower().catch(sorry)
  } catch (e) { failed++; sorry(e) }
  if (now !== was) draw(now)
  was = now
}, 1000)
