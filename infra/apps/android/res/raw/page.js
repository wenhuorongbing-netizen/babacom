// 壳在每次打开我们的网页时跑这一段。它只经过壳给的一个消息口说话，能说的就这几句：
//   {call: 真假}                     有没有连着的通话 → 前台服务；按了通知上的“挂断”，壳回 {hangup: 1}
//   {ask: 1}                        网页要通知权限 → 壳回 {may: 真假}
//   {note: 号, title, body}、{gone: 号}  弹出、收起一条通知；点了，壳回 {click: 号}
//   {ring: 名字或 null}               有人打来、不响了；壳回 {answer: 真假} 是接或挂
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
      if ('may' in m) { Note.permission = m.may ? 'granted' : 'denied'; asks.splice(0).forEach(f => f(Note.permission)) }
      if (m.hangup) hang()
      if (m.click) notes.get(m.click)?.dispatchEvent(new Event('click', { cancelable: true }))
      if ('answer' in m) document.querySelectorAll(card + ' button')[m.answer ? 1 : 0]?.click()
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

  // 通知：WebView 没有这个接口，补一个。Fluxer 照常决定哪些该提醒。
  class Note extends EventTarget {
    static permission = MAY ? 'granted' : 'default'
    static requestPermission() { return new Promise(ok => { asks.push(ok); tell({ ask: 1 }) }) }
    constructor(title, { body = '' } = {}) { super(); notes.set(this.id = ++last, this); tell({ note: this.id, title: String(title), body: String(body) }) }
    close() { if (notes.delete(this.id)) tell({ gone: this.id }) }
  }
  window.Notification = Note
  // Fluxer 先走 service worker。让它失败，就会改用上面这个
  if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = () => Promise.reject(new Error('BabaCom'))

  // 来电：Fluxer 的网页版不发通知，只响铃和弹一张卡片，所以看卡片在不在。
  // 对方不打了，卡片先标上 inert 再退场；锁屏时退场动画走不完，卡片会一直留着，所以 inert 的不算
  const card = '[data-incoming-call]:not([inert])'
  let ringing = null
  new MutationObserver(() => {
    const e = document.querySelector(card), who = e && (e.querySelector('bdi')?.textContent || '有人')
    if (who !== ringing) tell({ ring: ringing = who })
  }).observe(document, { childList: true, subtree: true, attributeFilter: ['inert'] })
})()
