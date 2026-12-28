// 新手引导：几步提示，圈出要点的地方。注册不到 7 天的人第一次进社区时自己出来，设置的“BabaCom”那一组里能再看一遍。
// settings.js 加载它。样式在 settings.css。
import { h, get, savedToken } from './apps/shell.js'

const DAY = 864e5
const all = name => [...document.querySelectorAll(`[data-flx="${name}"]`)].filter(e => e.getClientRects().length)
const LIST = 'app.channel-list-content.', VOICE = `[data-flx="${LIST}voice-group"]`, NAV = 'app.mobile-bottom-nav.nav-button.'
const groups = voice => all(LIST + 'channel-group').filter(e => !!e.querySelector(VOICE) === voice).slice(0, 1)
// 每一步：圈哪里、标题、说明。找不到要圈的地方就没有这一步，所以话筒和齿轮只有电脑上有，“你”只有手机上有。
// 没确认过隐私设置的人，在手机上点齿轮，Fluxer 每次都先打开“隐私”
const STEPS = [
  [() => groups(false), '打字聊天', '点一个频道，就能看消息、发消息、发图片。'],
  [() => groups(true), '语音聊天', '点一下就进去了，能直接说话。朋友点同一个，就在一起了。'],
  [() => all('app.user-area.user-area-inner.control-button.mute'), '闭麦', '不想让人听见，就点话筒。再点一次打开。'],
  [() => all('app.user-area.user-area-inner.control-button.settings-click'), '设置', '音效板、打扮和一起玩，都在设置的“BabaCom”那一组。想再看一遍引导，也在那里。'],
  [() => all(NAV + 'navigation--2'), '设置', '点“你”，再点齿轮，找到“BabaCom”那一组。音效板、打扮、一起玩和这份引导都在里面。要是先打开了“隐私”，点一下返回。'],
]
const calling = () => document.querySelector('[data-flx^="voice.incoming-call-ui"]')

let box // 正开着的引导
function run(done) {
  const steps = STEPS.filter(([find]) => find().length)
  if (box || !steps.length) return
  let at = -1, frame, key, lost
  const ring = h('i'), count = h('small'), title = h('h2', { id: 'bb-guide-title' }), words = h('p', { id: 'bb-guide-words' })
  const next = h('button', { type: 'button', className: 'main', onclick: go }), skip = h('button', { type: 'button', textContent: '跳过', onclick: end })
  const card = h('div', { className: 'card' }, h('div', { ariaLive: 'polite' }, count, title, words), h('div', { className: 'row' }, skip, next))
  box = h('dialog', { id: 'bb-guide' }, ring, card)
  box.setAttribute('aria-labelledby', title.id)
  box.setAttribute('aria-describedby', words.id)
  box.oncancel = e => { e.preventDefault(); end() } // 手机上的返回键
  box.onkeyup = e => { if (e.key === 'Escape') end() } // 按下 Esc 那一下被 Fluxer 截走了，只收得到松开
  box.onkeydown = e => e.stopPropagation() // 不让 Fluxer 的快捷键收到
  ring.onclick = go // 照着圈点下去的人，也算“下一步”

  function close() {
    cancelAnimationFrame(frame)
    box.remove()
    box = null
  }
  function end() { close(); done() }
  function go() {
    if (++at >= steps.length) return end()
    const [find, name, about] = steps[at], last = at === steps.length - 1
    count.textContent = `${at + 1} / ${steps.length}`
    title.textContent = name
    words.textContent = about
    next.textContent = last ? '知道了' : '下一步'
    skip.hidden = last
    find()[0]?.scrollIntoView({ block: 'nearest' })
    key = lost = null
    next.focus()
  }
  // 窗口会变大变小，频道会多会少，所以一直跟着
  function follow(now) {
    if (calling()) return close() // 来电话了，让他接。没看完，下次打开网页再来
    frame = requestAnimationFrame(follow)
    if (!box.contains(document.activeElement)) next.focus() // 点过鼠标以后，Fluxer 会把焦点收走
    const spot = steps[at][0]()[0]?.getBoundingClientRect()
    if (!spot) { if (now - (lost ??= now) > 1000) go(); return }
    lost = null
    const W = innerWidth, H = innerHeight, gap = 12, w = card.offsetWidth, t = card.offsetHeight
    const left = Math.max(spot.left - 4, 4), top = Math.max(spot.top - 4, 4), right = Math.min(spot.right + 4, W - 4), bottom = Math.min(spot.bottom + 4, H - 4)
    if (key === (key = [left, top, right, bottom, W, H, t].join())) return
    const beside = right + gap + w + gap <= W, below = bottom + gap + t + gap <= H
    const fit = (x, size, room) => Math.max(gap, Math.min(x, room - size - gap))
    Object.assign(ring.style, { left: left + 'px', top: top + 'px', width: right - left + 'px', height: bottom - top + 'px' })
    Object.assign(card.style, { left: (beside ? right + gap : fit(left, w, W)) + 'px', top: fit(beside ? top : below ? bottom + gap : top - gap - t, t, H) + 'px' })
  }
  document.body.append(box)
  box.showModal()
  go()
  frame = requestAnimationFrame(follow)
}

const wait = ms => new Promise(done => setTimeout(done, ms))
// 从设置里打开。不在社区里就先进第一个社区，不然没有频道可以圈
export async function guide() {
  for (let i = 0; i < 20 && !groups(true).length && !groups(false).length; i++) {
    if (i % 5 === 0) (all('app.sidebar-nav.guild-list-item-presentation.guild-list-item.click')[0] ?? all(NAV + 'home-navigation')[0])?.click()
    await wait(200)
  }
  run(() => {})
}

// 看过的记在这台设备上，按账号记。过了 7 天本来就不会再出来，所以只记 8 天
let asked = false, calm = 0
async function look() {
  if (!location.pathname.startsWith('/channels/')) return asked = false // 可能换了账号
  if (asked || box) return
  // 等频道出来，而且没有弹窗挡着。刚注册会先弹恢复工具包，要让人存好
  calm = groups(false).length && !calling() && !document.querySelector('[role=dialog], [role=alertdialog], dialog[open]') ? calm + 1 : 0
  if (calm < 2) return
  asked = true
  const token = await savedToken()
  if (!token) return asked = false
  const { id } = await get('/api/v1/users/@me', { headers: { Authorization: token } }, 'json')
  const born = Number(BigInt(id) >> 22n) + 1420070400000, seen = `bb_guide_${id}=1` // 账号的编号里带着注册时间
  if (Date.now() - born < 7 * DAY && !document.cookie.split('; ').includes(seen))
    run(() => { document.cookie = `${seen}; path=/; max-age=${8 * DAY / 1000}; secure; samesite=lax` })
}
setInterval(() => look().catch(e => console.error('新手引导没打开', e)), 700)
