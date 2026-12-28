// 壳在每次打开我们的网页时跑这一段。它只经过壳给的一个消息口说话，能说的就这几句：
//   {call: 真假}                     有没有连着的通话 → 前台服务；按了通知上的“挂断”，壳回 {hangup: 1}
//   {ask: 1}                        网页要通知权限 → 壳回 {may: 真假}
//   {note: 号, title, body}、{gone: 号}  弹出、收起一条通知；点了，壳回 {click: 号}
//   {ring: 名字或 null}               有人打来、不响了；壳回 {answer: 真假} 是接或挂
//   壳说 {front: 真假}                应用在不在眼前
(() => {
  if (window !== top || window.babacom) return
  window.babacom = true
  let port, last = 0, said
  const early = [], notes = new Map(), asks = []
  const tell = m => port ? port.postMessage(JSON.stringify(m)) : early.push(m)
  addEventListener('message', e => {
    // 壳发来的没有来源；别的框发来的有，不收
    if (e.data !== 'babacom' || e.origin || e.source || !e.ports[0]) return
    e.stopImmediatePropagation()
    port = e.ports[0]
    port.onmessage = ({ data }) => {
      const m = JSON.parse(data)
      if ('front' in m && m.front !== front) {
        front = m.front
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
        dispatchEvent(new Event(front ? 'focus' : 'blur'))
      }
      if ('may' in m) { Note.permission = m.may ? 'granted' : 'denied'; asks.splice(0).forEach(f => f(Note.permission)) }
      if (m.hangup) hang()
      if (m.click) { notes.get(m.click)?.dispatchEvent(new Event('click', { cancelable: true })); notes.delete(m.click) }
      if ('answer' in m) answer(m.answer)
    }
    early.splice(0).forEach(tell)
  })

  // 通话：数连上的 WebRTC 连接，不看 Fluxer 自己的状态。
  // 断线重连时会有一会儿一个都没有。锁屏时前台服务停了就开不回来，所以多等 30 秒。
  const live = new Set()
  const count = () => { if (said !== live.size > 0) tell({ call: said = live.size > 0 }) }
  const drop = pc => { if (live.delete(pc)) document.hidden ? setTimeout(count, 3e4) : count() }
  window.RTCPeerConnection = class extends RTCPeerConnection {
    constructor(...a) {
      super(...a)
      this.addEventListener('connectionstatechange', () => { if (this.connectionState === 'connected') { live.add(this); count() } })
    }
    close() { super.close(); drop(this) }
  }

  // 挂断走 Fluxer 自己的语音引擎，它挂在 window 上。升级 Fluxer 后要再试一遍
  const engine = () => window._mediaEngineFacade
  const hang = () => engine()?.disconnectFromVoiceChannel('user').then(count)
  // 私信通话里只剩自己满 3 分钟，挂断。看的是谁在通话里，不是有没有声音，所以对方静音不算走。
  // 社区的语音频道有 guildId，独自待着不管
  let alone = 0
  setInterval(() => {
    const e = engine(), all = e?.channelId && !e.guildId ? e.getAllVoiceStatesInChannel('@me', e.channelId) : {}
    const me = all[e?.connectionId]?.user_id, now = performance.now()
    if (!e?.channelId) count() // 已经挂断，不用等上面那 30 秒
    if (!me || Object.values(all).some(v => v.user_id !== me)) alone = 0
    else if (!alone) alone = now
    else if (now - alone >= 18e4) { alone = 0; hang() }
  }, 2000)

  // 页面顶上劝人下载应用的横幅，壳里不用看。横幅没有各自的名字，只能认上面的商店按钮；别的横幅照常显示。
  // Fluxer 一次只放一条，所以要替人点“关闭”。只藏起来的话，排在后面的“打开通知”永远轮不到
  const bar = '[data-flx="app.app-layout.nagbar-container.container"]'
  const unbar = () => {
    for (const b of document.querySelectorAll(bar + ' button')) if (b.textContent === 'Google Play') b.closest(bar + ' > *').querySelector('[data-flx="app.nagbar-content.dismiss-button"]')?.click()
  }

  // 锁屏、回桌面后，壳每 4 分钟让 WebView 可见一下，不然满 5 分钟整个网页会被暂停。
  // 那一下不算人在看，所以应用在不在眼前由壳来说。不说的话，Fluxer 会当你还在看开着的那个聊天，新消息不提醒还算已读
  let front = FRONT
  const focus = document.hasFocus.bind(document)
  document.hasFocus = () => front && focus()
  Object.defineProperty(document, 'hidden', { get: () => !front })
  Object.defineProperty(document, 'visibilityState', { get: () => front ? 'visible' : 'hidden' })

  // 通知：WebView 没有这个接口，补一个。Fluxer 照常决定哪些该提醒。
  // 网页自己问过以后才说“准了”。Fluxer 的通知开关默认是关的，一开始就说准了，它不会再提醒人打开
  class Note extends EventTarget {
    static permission = MAY ? 'granted' : 'default'
    static requestPermission() { return new Promise(ok => { asks.push(ok); tell({ ask: 1 }) }) }
    constructor(title, { body = '' } = {}) { super(); notes.set(this.id = ++last, this); this.title = String(title); this.body = String(body); if (!double(this)) tell({ note: this.id, title: this.title, body: this.body }) }
    close() { if (notes.delete(this.id)) tell({ gone: this.id }) }
  }
  window.Notification = Note
  // Fluxer 先走 service worker。让它失败，就会改用上面这个
  if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = () => Promise.reject(new Error('BabaCom'))

  // 来电：Fluxer 的网页版不发通知，只响铃和弹一张卡片，所以看卡片在不在。
  // 对方不打了，卡片先标上 inert 再退场；锁屏时退场动画走不完，卡片会一直留着，所以 inert 的不算
  const card = '[data-incoming-call]:not([inert])'
  let ringing = null, room
  // 卡片上没写是哪个通话，从 React 画它时用的参数里找
  const roomOf = e => { for (let f = e[Object.keys(e).find(k => k.startsWith('__reactFiber'))]; f; f = f.return) if (f.memoizedProps?.channel) return f.memoizedProps.channel.id }
  // Fluxer 响 30 秒就收起卡片。按了接听再输密码，可能刚好过了。对方还在通话里，就直接进去
  const answer = yes => {
    const e = engine(), button = document.querySelectorAll(card + ' button')[yes ? 1 : 0]
    if (button) button.click()
    else if (yes && e && !e.channelId && Object.keys(e.getAllVoiceStatesInChannel('@me', room)).length) e.connectToVoiceChannel(null, room)
  }
  // 打来时 Fluxer 还会发一条“某某发起了通话”的消息提醒。已经在响铃了，这条不弹
  const double = n => ringing && n.title === ringing && n.body.includes(ringing)
  new MutationObserver(() => {
    unbar()
    const e = document.querySelector(card), who = e && (e.querySelector('bdi')?.textContent || '有人')
    if (who === ringing) return
    if (e) room = roomOf(e)
    tell({ ring: ringing = who })
    for (const n of notes.values()) if (double(n)) n.close()
  }).observe(document, { childList: true, subtree: true, attributeFilter: ['inert'] })
})()
