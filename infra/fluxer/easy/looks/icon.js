// 自定义应用图标。在打扮页挑，只存在这台设备上；没挑过的人，这个文件什么也不做。
// nginx 把它加进 Fluxer 的每个网页。换三处：标签页的图标、iPhone 加到桌面的图标、装成应用时用的那份说明。
(() => {
  // 和 p2p.js 一样用 cookie：Fluxer 启动后会把 localStorage 从网页上拿掉。
  const icon = document.cookie.match(/(?:^|; )bb_icon=(\w+)/)?.[1]
  if (!icon) return
  const png = `/easy/looks/icons/${icon}.png`
  const want = { icon: png, 'apple-touch-icon': png, manifest: `/easy/looks/app.webmanifest?icon=${icon}` }
  const change = () => {
    for (const rel in want) for (const link of document.querySelectorAll(`link[rel="${rel}"]`)) {
      const now = link.getAttribute('href')
      // data: 是 Fluxer 画的未读数，留着
      if (now !== want[rel] && !now?.startsWith('data:')) link.setAttribute('href', want[rel])
    }
  }
  change()
  new MutationObserver(change).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] })
})()
