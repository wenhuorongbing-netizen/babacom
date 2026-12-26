// 音效板在官方网页版里也随时听得到。nginx 把这个文件加进 Fluxer 的每个网页。
// 为什么要有它：音效板借的是“入场音效”，官方网页只在放的人进语音后约 30 秒内肯放，过了就当成迟到的丢掉。
// 这里在收到声音的那一刻告诉官方网页“这个人刚进来”，由它自己下载、放、管音量和静音。
// 官方改成随时能放以后，把这个文件和 nginx 里那一段删掉。
(() => {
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
  function allow({ user_id, channel_id }) {
    const call = window._mediaEngineFacade
    if (!call?.connected || call.channelId !== channel_id) return
    // 名单里还没有这个人，就是正在进来：官方自己会放，还要响进场提示音，不插手
    const there = Object.values(call.getAllVoiceStatesInChannel(call.guildId, channel_id)).find(v => v.user_id === user_id)
    if (!there) return
    if (!looked) { looked = true; join = find() }
    join?.({ userId: user_id, channelId: channel_id }, there.connection_id, async () => true)
  }

  // 官方网页没有给外面听消息的地方，只能在它读消息时看一眼
  const parse = JSON.parse
  JSON.parse = function () {
    const m = parse.apply(this, arguments)
    if (m?.t === 'ENTRANCE_SOUND_PLAY') try { allow(m.d) } catch {}
    return m
  }
})()
