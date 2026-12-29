// 手机网页在通话时不让屏幕自己熄灭。熄屏后系统可能停掉网页，通话就断了，Fluxer 自己没管这件事。
// 只管自动熄屏：自己按熄屏键或换到别的应用，浏览器会收回这个许可，回来时再要一次。
// iPhone 只在刚点过屏幕的几秒里答应，对方接得慢就会被拒，所以通话中点一下屏幕也再要一次。
// p2p.js 加载它。官方应用不加载我们的脚本。
if (matchMedia('(pointer: coarse)').matches && navigator.wakeLock && window.RTCPeerConnection) {
  const calls = new Set()
  let lock, asking
  const check = async () => {
    for (const c of calls) if (c.connectionState === 'closed') calls.delete(c)
    if (!calls.size) {
      lock?.release().catch(() => {})
      lock = null
    } else if (!asking && document.visibilityState === 'visible' && (!lock || lock.released)) {
      asking = true
      lock = await navigator.wakeLock.request('screen').catch(() => null) // 省电模式会拒绝，通话照常
      asking = false
      if (lock) check() // 等许可的时候可能已经挂断
    }
  }
  const { setRemoteDescription, close } = RTCPeerConnection.prototype
  RTCPeerConnection.prototype.setRemoteDescription = function (...a) {
    calls.add(this)
    check()
    return setRemoteDescription.apply(this, a)
  }
  RTCPeerConnection.prototype.close = function () {
    close.call(this)
    check()
  }
  document.addEventListener('visibilitychange', check)
  document.addEventListener('click', check, true)
}
