// 私聊通话默认走 P2P，不再每次询问；连不通就自动改走服务器。
// 开关在 Fluxer 的“设置 → 语音和视频 → 通话中的行为”里，只存在这台设备上。“听音效”的开关也由这里加进去。
// nginx 把这个文件加进 Fluxer 的每个网页。它没加载时，Fluxer 照常弹窗询问。
import('/easy/settings.js').catch(() => {}) // 设置里我们加的几项。放在这里加载，就不用再改 nginx
import('/easy/call.js').catch(() => {}) // 通话时的“音效”和换服务器
import('/easy/awake.js').catch(() => {}) // 手机通话时保持亮屏
import('/easy/crop.js').catch(() => {}) // 手机上能用手指拖动头像裁剪框
import('/easy/shrink.js').catch(() => {}) // 头像之类的图先变小再上传
import('/easy/noise.js').catch(() => {}) // 把强力降噪换回 Fluxer 的默认
import('/easy/noise/swap.js').catch(() => {}) // 电脑上通话的降噪换成更好的
import('/easy/font.js').catch(() => {}) // 自己挑的界面字体
;(() => {
  // 不用 localStorage：Fluxer 启动后会把它从网页上拿掉。
  const saved = name => ({
    set: on => { document.cookie = `${name}=${on ? 'on' : 'off'}; path=/; max-age=31536000; secure; samesite=lax` },
    get: () => !document.cookie.split('; ').includes(name + '=off'),
  })
  const p2p = saved('bb_p2p'), sounds = saved('bb_sounds') // 音效那个由 sounds/web.js 照着做
  if (!p2p.get()) p2p.set(false) // 续期

  const done = new WeakSet()
  let auto = false // 这次通话的 P2P 是我们代选的
  let ringing = false
  let rang = 0 // 来电卡片最后一次还在的时间

  const press = (modal, button) => {
    done.add(modal)
    const layer = modal.closest('.modal-backdrop')
    if (layer) layer.style.display = 'none' // 不让弹窗闪一下
    button.click()
  }

  function answer(modal) {
    const button = name => modal.querySelector(`[data-flx$="-modal.button.${name}"]`)
    if (modal.dataset.flx.includes('peer-failed')) {
      const change = button('switch')
      if (auto && change) press(modal, change)
      return
    }
    const direct = button('p2p')
    const standard = button('standard') // 只有自己发起私聊通话时才有这个按钮
    if (!direct) return
    const joining = !standard && (location.pathname.startsWith('/channels/@me/') || Date.now() - rang < 3000)
    auto = p2p.get() && (!!standard || joining)
    if (auto) press(modal, direct)
    else if (standard) press(modal, standard)
    else done.add(modal) // 社区语音频道，或者开关关着：让本人决定
  }

  function addSwitch(section, id, words, more, { get, set }) {
    const theirs = section.querySelector('[data-flx="ui.form.switch.container"]')
    if (!theirs) return
    const mine = document.getElementById(id)
    if (mine) return mine.draw() // 开着设置的时候，可能在别处改了
    const row = theirs.cloneNode(true)
    const part = name => row.querySelector(`[data-flx="ui.form.switch.${name}"]`)
    const button = row.querySelector('[role=switch]')
    const label = part('label')
    const about = part('description')
    label.textContent = words
    about.textContent = more
    button.id = row.querySelector('label').htmlFor = id
    button.setAttribute('aria-labelledby', label.id = id + '-label')
    button.setAttribute('aria-describedby', about.id = id + '-about')
    const draw = () => {
      const on = get()
      button.setAttribute('aria-checked', on)
      for (const e of [button, part('switch-thumb')]) e.dataset.state = on ? 'checked' : 'unchecked'
      const icon = row.querySelector('svg')
      icon.setAttribute('class', icon.getAttribute('class').replace(/icon(Unc|C)hecked/, on ? 'iconChecked' : 'iconUnchecked'))
      icon.firstElementChild.setAttribute('d', on
        ? 'M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z'
        : 'M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z')
    }
    button.addEventListener('click', () => { set(!get()); draw() })
    button.draw = draw
    draw()
    theirs.before(row)
  }

  new MutationObserver(() => {
    const was = ringing
    ringing = !!document.querySelector('[data-flx^="voice.incoming-call-ui"]')
    if (was || ringing) rang = Date.now()
    const modal = document.querySelector('[data-flx^="voice.voice-p2p-"][data-flx$=".modal-root"]')
    if (modal && !done.has(modal)) answer(modal)
    const section = document.getElementById('in-call-behavior')
    if (section) {
      // 后加的排在前面
      addSwitch(section, 'bb-p2p', '私聊通话走 P2P 直连', '声音和画面不经过服务器，对方能看到你的 IP 地址。连不通会自动改走服务器。关掉后，你打出的私聊通话都走服务器。只对这台设备有效。', p2p)
      addSwitch(section, 'bb-sounds', '听音效', '别人用音效板放的声音，还有进语音时放的声音。关掉后都不放，说话照常听得到。只对这台设备有效。', sounds)
    }
  }).observe(document, { childList: true, subtree: true })
})()
