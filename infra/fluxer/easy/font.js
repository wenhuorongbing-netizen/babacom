// 界面字体。在打扮页挑，只管这台设备。没挑过的人，界面不变，也不下载界面字体。
// p2p.js 在 Fluxer 里加载它，wide.js 在打扮、音效板、小程序里加载它。最下面还管在 Fluxer 里取名字的字体。
import { family, sheet, use } from './letters.js'
export const fonts = ['wenkai', 'smiley', 'marker', 'kuaile', 'xiaowei', 'huangyou', 'songti']
const MINE = (globalThis.bbSite || '') + '/easy/fonts/mine' // 自己的字体文件在浏览器缓存里的名字，不会上传

// 和 p2p.js 一样用 cookie：Fluxer 启动后会把 localStorage 从网页上拿掉。
export const read = (cookie = document.cookie) => {
  const k = cookie.match(/(?:^|; )bb_font=(\w+)/)?.[1]
  return k === 'mine' || fonts.includes(k) ? k : undefined
}
const save = k => { document.cookie = `bb_font=${k || ''}; path=/; max-age=${k ? 31536000 : 0}; secure; samesite=lax` }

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
const open = data => new FontFace('BabaCom mine', data).load().catch(() => { throw new Error('font') }) // 不是字体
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
  if (ready && k !== 'mine') sheet(k).catch(() => {})
  const root = document.documentElement
  for (const [name, rest] of [['--font-sans-primary', '"Fluxer Sans"'], ['--sans']]) {
    root.style.removeProperty(name)
    const after = rest ?? getComputedStyle(root).getPropertyValue(name)
    if (ready && after) root.style.setProperty(name, `${family(k)}, ${after}`)
  }
}

let bell, turn = 0
// 换字体。k 不写就是原来的，file 是自己的字体文件。开着的别的网页一起换。
// 等文件的时候又点了别的，就听后点的，这次返回 false。
export async function put(k, file) {
  const my = ++turn
  try {
    if (file) {
      await open(await file.arrayBuffer())
      if (my === turn) await (await box()).put(MINE, new Response(file))
    } else if (k && k !== 'mine') await sheet(k)
  } catch (e) { if (my === turn) throw e }
  if (my !== turn) return false
  save(k)
  await wear()
  bell.postMessage(0)
  return true
}

if (globalThis.document) {
  save(read()) // 续期
  bell = new BroadcastChannel('babacom-font')
  bell.onmessage = wear
  wear()

  // Fluxer 把大家的打扮放在这个 style 里，五分钟更新一次。里面有谁的名字用了我们的字体，就去取
  let seen
  const look = () => {
    const css = document.getElementById('fluxer-instance-custom-css')?.textContent
    if (!css || css === seen) return
    seen = css
    use(css).catch(() => setTimeout(() => { seen = null; look() }, 60000)) // 没取到，过一分钟再试。马上试会停不下来：去掉没取到的那行，也算页面有变化
  }
  new MutationObserver(look).observe(document.head, { childList: true, subtree: true })
  look()
}
