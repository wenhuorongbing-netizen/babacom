// 没关联过的 Discord 账号登录不了，Fluxer 只说“请向管理员申请”。这里改成回到登录页，说清楚该怎么做。
// nginx 把这个文件加进 Fluxer 的每个网页。它没加载时，还是进不来，只是停在 Fluxer 自己的提示上。
(() => {
  const find = name => document.querySelector(`[data-flx="auth.${name}"]`)
  const note = document.createElement('p')
  note.setAttribute('role', 'alert')
  note.style.cssText = 'margin:0 0 20px;text-align:center;text-wrap:balance;line-height:1.6;color:var(--text-primary)'
  let failed = false

  const check = () => {
    // 关联失败是另一张卡片，名字不同，不动它。网址里没有 code 是在 Discord 点了取消，也不动。
    if (!failed && new URLSearchParams(location.search).has('code') && find('sso-callback-page.login-notice')) {
      failed = true
      find('sso-callback-page.sso-back-button.back-to-login').click()
    }
    if (!failed) return
    const form = find('login-page.container-carousel')
    if (form && !note.isConnected) {
      form.before(note)
      // 放进网页以后再写字，读屏软件才会念。Fluxer 不说原因，超时也会走到这里，所以写“如果”。
      note.textContent = 'Discord 登录没有成功。如果还没关联过，请先用密码登录，再到“设置 → 账号 → 登录信息”里关联 Discord。'
    } else if (!form && note.textContent) { note.remove(); note.textContent = ''; failed = false } // 离开登录页就算看过了，退出登录回来不再说
  }
  new MutationObserver(check).observe(document, { childList: true, subtree: true })
  check() // 这个文件可能比提示来得晚
})()
