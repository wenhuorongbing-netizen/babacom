// 撤回强力降噪（DeepFilterNet）：2026-12-30 我们把它设成电脑上的默认，人声会变怪，2026-12-31 换回 Fluxer 自己的默认。
// 只改我们当时写进去的那种记录，手机当时没改过。自己给麦克风选过的不动：Fluxer 按麦克风另外记，那个优先。
// 有时 Fluxer 启动得比这里早，会把旧的写回来，所以下次打开再看一眼；看到已经换回来了，这台设备就不再查。
// p2p.js 加载它。官方应用不加载我们的脚本。
const id = '["global","VoiceSettings"]'
const DONE = 'bb_noise=back'

// 给出新的设置；不该改就给 null。
export function undo(value) {
  let old
  try { old = JSON.parse(value) } catch { return null } // 没存过，或者存坏了：不碰
  const ours = old?.voiceProcessingMode === 'custom' && old.noiseSuppressionBackendPrefV1 === 'deep_filter'
  if (!ours) return null
  // 给哪支麦克风选过“自定义”，它用的降噪就是这一项，留着
  const custom = Object.values(old.voiceProcessingModeByDeviceLabel ?? {}).includes('custom')
  return JSON.stringify({ ...old, voiceProcessingMode: 'voice', noiseSuppressionBackendPrefV1: custom ? 'deep_filter' : null })
}

if (globalThis.document && !matchMedia('(pointer: coarse)').matches && !document.cookie.includes(DONE)) {
  // Fluxer 启动后会把 indexedDB 从网页上拿掉，空白的内嵌页里还有。
  const frame = document.createElement('iframe')
  frame.hidden = true
  document.documentElement.append(frame)
  const open = frame.contentWindow.indexedDB.open('fluxer-app-storage')
  open.onupgradeneeded = () => open.transaction.abort() // Fluxer 还没建库，不替它建
  open.onerror = () => frame.remove()
  open.onsuccess = () => {
    const done = () => { open.result.close(); frame.remove() }
    open.result.onversionchange = done // 别挡着 Fluxer 升级自己的库
    if (!open.result.objectStoreNames.contains('entries')) return done()
    const change = open.result.transaction('entries', 'readwrite')
    const entries = change.objectStore('entries')
    const get = entries.get(id)
    get.onsuccess = () => {
      const value = undo(get.result?.value)
      if (!value) document.cookie = `${DONE}; path=/; max-age=31536000; secure; samesite=lax`
      else entries.put({ id, scope: 'global', key: 'VoiceSettings', value, updatedAt: { wall: Date.now(), seq: 0 } })
    }
    change.oncomplete = change.onabort = done
  }
}
