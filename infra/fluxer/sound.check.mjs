// 在 node 里搭一个最小的官方网页：装进官方的代码块和 easy/sounds/web.js，看它认不认得出那个函数。
// sound.test.mjs 和 after-upgrade.mjs 用，不传到服务器。
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const web = readFileSync(new URL('easy/sounds/web.js', import.meta.url), 'utf8')
const print = vm.runInNewContext(`(${web.match(/const print = ([\s\S]*?\n  \})\n/)[1]})`)

// chunks 是官方 .js 文件的内容。call 是官方的通话对象，others 给出那段代码要用的别的模块
export function webPage(chunks, { call = {}, others = () => ({}), fixed = true, page: extra = {} } = {}) {
  const box = { console, AbortController, setTimeout: (...x) => setTimeout(...x), clearTimeout: x => clearTimeout(x) }
  box.window = box
  box.document = { cookie: '' }
  box.AudioBufferSourceNode = class { start() {} }
  Object.assign(box, extra)
  vm.createContext(box)
  for (const code of chunks) vm.runInContext(code, box)
  const modules = Object.assign({}, ...(box.rspackChunkfluxer_app || []).map(c => c[1])), loaded = {}, used = []
  const need = id => {
    if (!modules[id]) return others(id)
    if (!loaded[id]) { used.push(id); modules[id]({}, loaded[id] = {}, need) }
    return loaded[id]
  }
  need.m = modules
  need.d = (out, get, set) => { for (const k in get) Object.defineProperty(out, k, { enumerable: true, get: get[k] }); Object.assign(out, set) }
  const page = { modules, need, used, looked: 0 }
  box.rspackChunkfluxer_app = { push: ([, , run]) => { page.looked++; run(need) } }
  box._mediaEngineFacade = { connected: true, channelId: '10', guildId: '5', getAllVoiceStatesInChannel: () => ({ c2: { user_id: '2', connection_id: 'c2' } }), ...call }
  if (fixed) vm.runInContext(web, box)
  page.marks = Object.values(modules).map(String).filter(code => code.includes('joinToken')).map(print) // 官方现在的指纹
  page.hear = (d = { user_id: '2', channel_id: '10' }) => vm.runInContext('JSON.parse', box)(JSON.stringify({ op: 0, t: 'ENTRANCE_SOUND_PLAY', d }))
  page.sound = (seconds = 1) => vm.runInContext(`Object.assign(new AudioBufferSourceNode(), { buffer: { duration: ${seconds} } }).start()`, box) // 官方开始播
  return page
}
