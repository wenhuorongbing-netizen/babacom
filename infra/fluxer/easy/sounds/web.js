// 音效板在官方网页版里也随时听得到。nginx 把这个文件加进 Fluxer 的每个网页。
// 为什么要有它：音效板借的是“入场音效”，官方网页只在放的人进语音后约 30 秒内肯放，过了就当成迟到的丢掉。
// 这里在收到声音的那一刻告诉官方网页“这个人刚进来”，由它自己下载、放、管音量和静音。
// 官方改成随时能放以后，把 allow 这一套删掉。
// 不想听的人可以关：有人放的时候屏幕上方有提示，平时在“设置 → 语音和视频”、音效板和老人版的设置里。
(() => {
  // 和 p2p.js 一样用 cookie，只记在这台设备上。每次现读，别的标签页里关了这里也马上算数
  const off = () => /(^|; )bb_sounds=off/.test(document.cookie)
  const save = on => { document.cookie = `bb_sounds=${on ? 'on' : 'off'}; path=/; max-age=31536000; secure; samesite=lax` }
  if (off()) save(false) // 续期

  // 提示放 6 秒，后一条盖掉前一条
  let tip, timer
  function show(words, label, on) {
    if (!tip) {
      const css = new CSSStyleSheet()
      css.replaceSync(`#bb-sound{position:fixed;z-index:99999;top:calc(env(safe-area-inset-top) + 64px);left:50%;transform:translateX(-50%);display:flex;align-items:center;width:max-content;max-width:calc(100vw - 32px);padding-left:16px;border:1px solid #ffffff1a;border-radius:8px;background:#17191E;box-shadow:0 8px 24px #0008;font-size:14.5px;color:#F3F4F6}
#bb-sound span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#bb-sound button{flex:none;height:44px;padding:0 16px;border:0;background:none;font:inherit;color:inherit;text-decoration:underline;text-underline-offset:4px;cursor:pointer}
#bb-sound button:hover{color:#C8A96E}`)
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, css]
      tip = document.createElement('div')
      tip.id = 'bb-sound'
      tip.setAttribute('role', 'status')
      tip.append(document.createElement('span'), document.createElement('button'))
    }
    tip.firstChild.textContent = words
    tip.lastChild.textContent = label
    const at = Date.now()
    tip.lastChild.onclick = () => {
      if (on && Date.now() - at < 600) return // 连点两下，第二下别又打开了
      save(on)
      on ? hide() : show('不放音效了，设置里能再打开', '打开', true)
    }
    if (!tip.isConnected) document.body.append(tip)
    clearTimeout(timer)
    timer = setTimeout(hide, 6000)
  }
  const hide = () => tip.remove()

  // 真的响了才提示：单独静音了这个人、关了耳机，官方就不会播。按长短认是不是这一声
  let next
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function () {
    try {
      if (next && Date.now() < next.until && !(Math.abs(this.buffer.duration * 1000 - next.ms) > 100)) {
        show(next.words, '不听音效', false)
        next = undefined
      }
    } catch {}
    return start.apply(this, arguments)
  }

  // 官方那段代码的指纹。模块编号和压缩出来的短名字不算，别的改了一点都对不上，那就什么都不做。
  // 对不上时 after-upgrade.mjs 会报出新数字。先看官方改了什么，确认意思没变，再改这里和 sound.official.js。
  const MARK = 2079957554
  const print = code => {
    const names = new Map()
    const plain = code.slice(code.indexOf('(')).replace(/(\w\()\d+\)/g, '$1#)')
      .replace(/(?<![\w$])[A-Za-z_$][\w$]?(?![\w$])/g, x => names.get(x) ?? names.set(x, '$' + names.size).get(x))
    let n = 0
    for (let i = 0; i < plain.length; i++) n = Math.imul(n ^ plain.charCodeAt(i), 16777619)
    return n >>> 0
  }

  // 官方登记“这个人进来了”的函数。正好认出一个才用
  function find() {
    let need
    window.rspackChunkfluxer_app.push([['bb-sound'], {}, r => { need = r }])
    const same = Object.keys(need.m).filter(id => {
      const code = String(need.m[id])
      return code.includes('joinToken') && print(code) === MARK
    })
    if (same.length !== 1) return
    const joins = Object.values(need(same[0])).filter(f => String(f).includes('joinToken'))
    return joins.length === 1 ? joins[0] : undefined
  }

  let join, looked
  function allow({ user_id, channel_id, duration_ms }) {
    const call = window._mediaEngineFacade
    if (!call?.connected || call.channelId !== channel_id) return
    // 名单里还没有这个人，就是正在进来：官方自己会放，还要响进场提示音，不插手
    const all = Object.values(call.getAllVoiceStatesInChannel(call.guildId, channel_id))
    const there = all.find(v => v.user_id === user_id)
    if (!there) return
    if (!looked) { looked = true; join = find() }
    join?.({ userId: user_id, channelId: channel_id }, there.connection_id, async () => true)
    if (all.some(v => v.connection_id === call.connectionId && v.user_id === user_id)) return // 自己放的，不用提示
    const { nick, user } = there.member || {}
    next = { words: `${nick || user?.global_name || user?.username || '有人'} 放了音效`, ms: duration_ms, until: Date.now() + 5000 }
  }

  // 官方网页没有给外面听消息的地方，只能在它读消息时看一眼
  const parse = JSON.parse
  JSON.parse = function () {
    const m = parse.apply(this, arguments)
    // 关着就把频道号清掉：官方当成别的频道的声音，自己跳过
    if (m?.t === 'ENTRANCE_SOUND_PLAY') try { off() ? m.d.channel_id = '' : allow(m.d) } catch {}
    return m
  }
})()
