// 界面字体。在打扮页挑，只管这台设备。没挑过的人，这里什么也不改、什么也不下载。
// p2p.js 在 Fluxer 里加载它，wide.js 在打扮、音效板、小程序里加载它。字体文件由 fonts.mjs 取。
export const fonts = ['wenkai', 'smiley', 'marker', 'kuaile', 'xiaowei', 'huangyou']
export const base = '/easy/fonts/v1/' // 浏览器会存一年。换了里面的文件，就改成 v2
const MINE = '/easy/fonts/mine' // 自己的字体文件在浏览器缓存里的名字，不会上传

export const family = k => `"BabaCom ${k}"`
// 和 p2p.js 一样用 cookie：Fluxer 启动后会把 localStorage 从网页上拿掉。
export const read = (cookie = document.cookie) => {
  const k = cookie.match(/(?:^|; )bb_font=(\w+)/)?.[1]
  return k === 'mine' || fonts.includes(k) ? k : undefined
}
const save = k => { document.cookie = `bb_font=${k || ''}; path=/; max-age=${k ? 31536000 : 0}; secure; samesite=lax` }

// 样式里按字分成很多小块，屏幕上出现哪个字才下哪一块。
export function sheet(k) {
  const href = `${base}${k}/font.css`
  if (!document.querySelector(`link[href="${href}"]`)) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }))
}

let room
async function box() {
  if (!room) {
    // Fluxer 会把 caches 从网页上拿掉，空白的内嵌页里还有。
    const frame = globalThis.caches ? null : document.createElement('iframe')
    if (frame) { frame.hidden = true; document.documentElement.append(frame) }
    room = await (globalThis.caches ?? frame.contentWindow.caches).open('babacom-font')
  }
  return room
}
const open = data => new FontFace('BabaCom mine', data).load() // 不是字体就报错
let mine // 现在加载着的那份自己的字体
async function own() {
  const file = await (await box()).match(MINE)
  if (!file) return false
  const face = await open(await file.arrayBuffer())
  if (mine) document.fonts.delete(mine)
  document.fonts.add(mine = face)
  return true
}
export const hasOwn = () => own().catch(() => false)

async function wear() {
  const k = read(), ready = k && (k !== 'mine' || await hasOwn()) // 自己的那份可能被浏览器清掉了
  if (read() !== k) return // 等的时候又换了
  if (ready && k !== 'mine') sheet(k)
  const root = document.documentElement
  for (const [name, rest] of [['--font-sans-primary', '"Fluxer Sans"'], ['--sans']]) {
    root.style.removeProperty(name)
    const after = rest ?? getComputedStyle(root).getPropertyValue(name)
    if (ready && after) root.style.setProperty(name, `${family(k)}, ${after}`)
  }
}

let bell
// 换字体。k 不写就是原来的，file 是自己的字体文件。开着的别的网页一起换。
export async function put(k, file) {
  if (file) {
    await open(await file.arrayBuffer())
    await (await box()).put(MINE, new Response(file))
  }
  save(k)
  await wear()
  bell.postMessage(0)
}

if (globalThis.document) {
  save(read()) // 续期
  bell = new BroadcastChannel('babacom-font')
  bell.onmessage = wear
  wear()
}
