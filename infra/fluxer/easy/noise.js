// 电脑上默认用 Fluxer 自带的强力降噪（DeepFilterNet）。Fluxer 自己默认用的是弱一些的 RNNoise。
// 只改没选过的人的默认值。在“设置 → 语音和视频”里选过处理方式的，不动；以后再选，Fluxer 按麦克风另外记，那个优先。
// 有时 Fluxer 启动得比这里早，那就从下次打开开始生效。
// 手机和平板不改：模型要下载约 11 MB，也更费电。
// p2p.js 加载它。官方应用不加载我们的脚本。
const id = '["global","VoiceSettings"]'

// 给出新的设置；不该改就给 null。
export function strong(value) {
  let old = { __mps__: { version: 1 } } // 没有 __mps__ 的，Fluxer 会当成坏的删掉
  if (value) try { old = JSON.parse(value) } catch { return null }
  if (!old) return null // 存坏了的，留给 Fluxer 自己处理
  const chosen = (old.voiceProcessingMode ?? 'voice') !== 'voice' || old.noiseSuppressionBackendPrefV1 || Object.keys(old.voiceProcessingModeByDeviceLabel ?? {}).length
  if (chosen) return null
  return JSON.stringify({
    ...old,
    voiceProcessingMode: 'custom', // 只有“自定义”能选降噪的种类
    noiseSuppressionBackendPrefV1: 'deep_filter',
    deepFilterDefaultRetiredMigratedV1: true, // 没有它，Fluxer 会把 deep_filter 清掉
    echoCancellation: true, // 这两样“专注人声”一直开着，换成“自定义”也要开着
    vadAutoSensitivity: true,
  })
}

if (globalThis.document && !matchMedia('(pointer: coarse)').matches) {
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
      const value = strong(get.result?.value)
      if (value) entries.put({ id, scope: 'global', key: 'VoiceSettings', value, updatedAt: { wall: Date.now(), seq: 0 } })
    }
    change.oncomplete = change.onabort = done
  }
}
