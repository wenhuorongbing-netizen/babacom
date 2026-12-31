// 音效板在官方网页版里也随时听得到。nginx 把这个文件加进 Fluxer 的每个网页。
// 为什么要有它：音效板借的是“入场音效”，官方网页只在放的人进语音后约 30 秒内肯放，过了就当成迟到的丢掉；私聊通话里也常丢。
// 所以在收到消息的那一刻直接交给官方的播放器放，音量、静音、关耳机还是官方管。
// 音效板不限次数走的是另一条路，见 line.js：声音在通话里直接送来，也交给同一个播放器。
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
      if (next && Date.now() < next.until && Math.abs(this.buffer.duration * 1000 - next.ms) <= 100) {
        show(next.words, '不听音效', false)
        next = undefined
      }
    } catch {}
    return start.apply(this, arguments)
  }

  // 交给官方的播放器。自己在别的设备上放的，不用提示
  function play({ user_id, hash, url, duration_ms }) {
    if (off()) return
    const call = window._mediaEngineFacade
    const all = Object.values(call.getAllVoiceStatesInChannel(call.guildId, call.channelId))
    const { nick, user } = all.find(v => v.user_id === user_id)?.member || {}
    if (!all.some(v => v.connection_id === call.connectionId && v.user_id === user_id)) next = { words: `${nick || user?.global_name || user?.username || '有人'} 放了音效`, ms: duration_ms, until: Date.now() + 5000 }
    window._entranceSoundPlaybackEngine.play({ userId: user_id, hash, url, durationMs: duration_ms })
  }

  // Fluxer 的接口送来的，要不要由这里放
  function ours({ user_id, channel_id }) {
    const call = window._mediaEngineFacade
    if (!call?.connected || call.channelId !== channel_id) return false
    // 社区里，名单里还没有这个人就是正在进来：官方自己会放，还要先响进场提示音，不插手。私聊通话没有名单
    return !call.guildId || Object.values(call.getAllVoiceStatesInChannel(call.guildId, channel_id)).some(v => v.user_id === user_id)
  }

  let first = () => true, room
  import('/easy/sounds/line.js').then(line => {
    first = line.first
    // 直连的私聊通话送不了，消息会不见。音效板没等到回话，就走 Fluxer 的接口
    line.carry(() => { const call = window._mediaEngineFacade; return call?.connected && { channel: call.channelId, room: !call.voiceServerEndpoint?.includes('p2p.invalid') && call.room } })
    // 官方不说什么时候进了通话、换了服务器，只能每秒看一眼
    setInterval(() => {
      const now = window._mediaEngineFacade?.room
      if (now && now !== room) line.listen(now, play)
      room = now
    }, 1000)
  }).catch(() => {})

  // 官方网页没有给外面听消息的地方，只能在它读消息时看一眼
  const parse = JSON.parse
  JSON.parse = function () {
    const m = parse.apply(this, arguments)
    // 关着、通话里已经送来过、这里已经放了，就把频道号清掉：官方当成别的频道的声音，自己跳过
    if (m?.t === 'ENTRANCE_SOUND_PLAY') try {
      if (off() || !first('api', m.d.user_id, m.d.hash)) m.d.channel_id = ''
      else if (ours(m.d)) { play(m.d); m.d.channel_id = '' }
    } catch {}
    return m
  }
})()
