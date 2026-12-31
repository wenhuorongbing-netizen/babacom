// 登录前后我们自己加的七件事。
// 一、没有账号的人要用注册链接。社区邀请链接注册不了，拿它来的人会一直试密码，所以写明。
// 二、没关联过的 Discord 账号登录不了，Fluxer 只说“请向管理员申请”。这里改成回到登录页，说清楚该怎么做。
// 三、没有注册链接就打开注册页的，Fluxer 只说“注册已关闭”，没有路可走。补一条去登录的链接。
// 四、登录后提醒保存恢复工具包的那个框，换成说得清楚、不吓人的话。Fluxer 说不存就再也找不回账号，这里其实还能找管理员重设。刚用重设链接改完密码的人，先看到“密码改好了”。
// 五、手机上打开网站，Fluxer 停在空的“消息”页，看不出朋友在哪聊。这里替人点一次 BabaCom，直接看到频道。
// 六、登录页下面放一条去下载应用的链接。已经在应用里的不放。
// 七、网页没加载完就停住的，自己重试三次，提示写成中文。两种情况：下载断了，Fluxer 只剩一句 Failed to start；Fluxer 刚升级、网又慢，浏览器先拿出存着的旧网页，旧网页要的文件已经没了。
// nginx 把这个文件加进 Fluxer 的每个网页。它没加载时，还是进不来，只是停在 Fluxer 自己的提示上。
(() => {
  const find = name => document.querySelector(`[data-flx="auth.${name}"]`)
  const note = document.createElement('p')
  note.setAttribute('role', 'alert')
  note.style.cssText = 'margin:0 0 24px;font-size:16px;line-height:1.6;color:var(--text-primary)'
  let failed = false
  const hint = document.createElement('p')
  hint.style.cssText = 'margin:20px 0 0;white-space:pre-line;font-size:16px;line-height:1.6;color:var(--text-secondary)'
  hint.textContent = '没有账号？找邀请你的人要一条注册链接。\n社区邀请链接注册不了。'
  if (!window.chrome?.webview && !window.babacom && !globalThis.bbSite) {
    const link = document.createElement('a')
    link.href = '/easy/download/'
    link.textContent = '下载 Windows 或安卓应用'
    link.style.cssText = 'display:inline-block;margin-top:8px;line-height:44px;color:var(--text-primary);text-decoration:underline!important;text-underline-offset:4px'
    hint.append('\n', link)
  }
  const back = document.createElement('a')
  back.href = '/login'
  back.textContent = '已经有账号？去登录'
  back.style.cssText = 'align-self:start;line-height:44px;font-size:20px;color:var(--text-primary);text-decoration:underline!important;text-underline-offset:4px'
  // Fluxer 的原话 → 我们的话。原话变了就不换，照样看得懂
  const kit = {
    '保存恢复工具包': '以后忘了密码怎么办？',
    '你的账号未绑定邮箱。如果忘记密码，恢复工具包是找回账号的唯一途径。只需一分钟即可完成。': '存一份恢复工具包，忘了密码就能自己找回账号，一分钟就好。没存的话，要找管理员帮你重设密码。',
    '暂不': '以后再说',
    '创建恢复工具包': '现在保存',
  }
  // 刚改完密码时，这两句再换一次
  const done = {
    [kit['保存恢复工具包']]: '密码改好了',
    [kit['你的账号未绑定邮箱。如果忘记密码，恢复工具包是找回账号的唯一途径。只需一分钟即可完成。']]: '要不要顺便存一份恢复工具包？以后忘了密码就能自己找回账号，一分钟就好。',
  }

  let reset = false, told = false // 正在用重设链接改密码；那个框说过“密码改好了”
  // 从通知或链接直接打开某个聊天的，不替人换地方。拿的是最初的网址，这个文件跑起来时 Fluxer 可能已经跳走了。
  // 打开首页时网址会先变成 /channels/@me，所以它不算
  let home = /^\/channels\/(?!@me$)/.test(new URL(performance.getEntriesByType('navigation')[0]?.name || location).pathname)
  let clicked = false, tries = 0 // 替人点了、还没看到换地方；一共点过几次

  // 这两种提示都只在进去之前出现，重新加载不会断掉通话。下好的文件浏览器留着，每次都能接着往下加载
  const waits = [3, 6, 9], KEY = 'babacom:start-retry' // 隔几秒；试过几次，记在这个标签页里。离上一次五分钟以上才重新数
  const stuck = () => {
    const p = document.querySelector('#root > p')
    if (p && (p.dataset.start || p.textContent === 'Failed to start')) return p
    return find('flow.auth-route-load-error.container')
  }
  // Fluxer 启动后会把 sessionStorage 从网页上拿掉，从一个空框架里拿，存的还是同一份
  let store = null
  const past = () => {
    if (!store) {
      const frame = document.createElement('iframe')
      frame.hidden = true
      document.body.append(frame)
      store = frame.contentWindow.sessionStorage
    }
    const list = JSON.parse(store.getItem(KEY) || '[]')
    return Date.now() - list.at(-1) < 300000 ? list : []
  }
  const press = 'min-height:44px;padding:0 28px;border:1px solid currentColor;border-radius:8px;font:inherit;cursor:pointer'
  let retrying = false
  const retry = () => {
    const at = stuck()
    if (!at || retrying || at.dataset.start) return
    at.dataset.start = '1'
    let tried = waits.length // 存不进去就当试完了，免得没完没了
    try { const list = past(); store.setItem(KEY, JSON.stringify(list)); tried = list.length } catch {}
    const again = retrying = tried < waits.length
    const words = again ? `网页没加载完，正在重试…（第 ${tried + 1} 次，共 ${waits.length} 次）`
      : '网页还是没加载完，可能是网络不稳。换个网络（比如手机热点），再点重试。'
    if (at.tagName === 'P') {
      at.textContent = words
      at.setAttribute('role', 'alert')
      at.parentElement.style.cssText = 'min-height:100vh;box-sizing:border-box;padding:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;font:18px/1.6 system-ui,sans-serif'
      const button = at.parentElement.querySelector('button') // Fluxer 自己的，点了就重新加载
      if (button) { button.textContent = '重试'; button.style.cssText = press }
    } else {
      const line = document.createElement('p')
      line.setAttribute('role', 'alert')
      line.style.cssText = 'margin:12px 0 0;font-size:16px;line-height:1.6;color:var(--text-primary)'
      line.textContent = words
      at.append(line)
    }
    if (again) setTimeout(() => {
      if (!stuck()) { retrying = false; return } // 已经自己好了
      store.setItem(KEY, JSON.stringify([...past(), Date.now()]))
      location.reload()
    }, waits[tried] * 1000)
  }
  // 停在灰色的占位画面 45 秒，或者画面空了 5 秒：说一声，给个按钮。不替人刷新，可能只是慢。
  // 会空，是因为 Fluxer 满一分钟或者最先要的文件坏了就撤掉占位画面，那时还什么都没有
  const slow = document.createElement('div')
  slow.setAttribute('role', 'status')
  slow.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:9999;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;font:16px/1.6 system-ui,sans-serif'
  let waited = 0, empty = 0
  const watch = setInterval(() => {
    const root = document.getElementById('root'), shell = document.getElementById('fluxer-boot-shell')
    if (root ? root.firstElementChild && !shell : document.readyState === 'complete') { clearInterval(watch); slow.remove(); return }
    waited++
    empty = shell ? 0 : empty + 1
    if (slow.isConnected || !document.body || waited < 45 && empty < 5) return
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = '刷新'
    button.style.cssText = press
    button.onclick = () => location.reload()
    document.body.append(slow)
    slow.append('网页还没加载好，可能是网络慢。可以再等等，也可以刷新，下好的不用重下。', button)
  }, 1000)

  const check = () => {
    retry()
    if (location.pathname === '/reset') reset = true
    else if (location.pathname === '/login') reset = false
    const box = document.querySelector('[data-flx="app.confirm-modal.modal-root"]')
    if (box?.querySelector('h3')?.textContent === '保存恢复工具包') {
      const words = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
      while (words.nextNode()) {
        const ours = kit[words.currentNode.data]
        if (ours) words.currentNode.data = reset && done[ours] || ours
      }
      told = reset
    } else if (told && !box) reset = told = false // 框关了，以后再弹就说平常的话
    // 从社区邀请链接进来时，登录页是另一个名字。
    const login = find('login-page.container-carousel') || document.querySelector('[data-flx="invite.invite-login-page.container-carousel"]')
    if (login) { home = clicked = false; tries = 0 }
    // 退出登录后点社区邀请链接，看到的是“注册已关闭”。登录的网址要带着邀请，登录后才会进那个社区
    const closed = find('flow.auth-register-form-core.closed-notice')
    if (!closed) back.remove()
    else if (closed.nextSibling !== back) {
      back.href = (location.pathname.match(/^\/invite\/[^/]+/)?.[0] ?? '') + '/login'
      closed.after(back)
    }
    const above = login || closed && back
    if (!above) hint.remove()
    else if (above.nextSibling !== hint) above.after(hint)
    // 人自己先去了别处、动手点了什么或者按了返回，都不再管。
    // 刚登录时 Fluxer 收尾慢，会把我们点开的 BabaCom 又换回“消息”，所以被换回来就再点，最多三次
    if (!home && location.pathname.startsWith('/channels/')) {
      if (location.pathname !== '/channels/@me') { if (tries) clicked = false; else home = true }
      else if (!clicked && tries < 3 && document.querySelector('[data-flx="app.mobile-bottom-nav.container"]')) {
        const ours = [...document.querySelectorAll('[data-flx="app.sidebar-nav.guild-list-item-presentation.guild-list-item.click"]')].find(e => e.ariaLabel?.split(', ')[0] === 'BabaCom')
        if (ours) { clicked = true; tries++; ours.click() }
      }
    }
    // 关联失败是另一张卡片，名字不同，不动它。网址里没有 code 是在 Discord 点了取消，也不动。
    if (!failed && new URLSearchParams(location.search).has('code') && find('sso-callback-page.error')) {
      failed = true
      ;(find('sso-callback-page.sso-back-button.back-to-login') || find('sso-callback-page.sso-back-button'))?.click()
    }
    if (!failed) return
    const form = find('login-page.container-carousel')
    if (form && !note.isConnected) {
      form.before(note)
      // 放进网页以后再写字，读屏软件才会念。Fluxer 不说原因，超时也会走到这里，所以写“如果”。
      note.textContent = 'Discord 登录没有成功。如果还没关联过，请先用密码登录，再到“设置 → 账号 → 登录信息”里关联 Discord。'
    } else if (!form && note.textContent) { note.remove(); note.textContent = ''; failed = false } // 离开登录页就算看过了，退出登录回来不再说
  }
  // 人动手点了就不再替他换地方。登录和注册时的点击不算
  const hand = e => { if (e.isTrusted && !document.querySelector('[data-flx^="auth."]')) home = true }
  document.addEventListener('pointerdown', hand, true)
  document.addEventListener('click', hand, true) // 键盘按回车只有 click
  addEventListener('popstate', () => { home = true }, true)
  new MutationObserver(check).observe(document, { childList: true, subtree: true })
  check() // 这个文件可能比提示来得晚
})()
