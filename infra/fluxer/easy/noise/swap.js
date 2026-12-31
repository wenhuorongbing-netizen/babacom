// 电脑上通话的降噪换成 DPDFNet2：Fluxer 要开自带的 RNNoise 时，给它我们的。不改 Fluxer，也不改谁的设置。为什么选它见架构文档 A15
// 换不成就还是 RNNoise：没下完、这台电脑太慢、Fluxer 改了名字。通话中途坏了，Fluxer 自己改用浏览器的降噪。
// p2p.js 加载它。手机和平板不换，怕费电、带不动。
const THEIRS = '@sapphi-red/web-noise-suppressor/rnnoise', COOKIE = 'bb_noise2'
const SLOW = 7 // 一段声音长 10 毫秒，算它不能超过 7 毫秒。i9-13900KF 闲着时 2.7，五个一起跑时 3.5 到 6

const here = name => new URL(name, import.meta.url).href
const open = () => new Worker(here('worker.js'), { type: 'module' })
// 上次试过没问题的（ok），一打开就能用，不然刷新后马上接回通话的人用不上。
// 通话中途坏过的（bad）一天内不再换：闲着时试跑得过，玩游戏时又带不动，不能每次刷新都坏一遍
let good = false
const saved = value => document.cookie.split('; ').includes(`${COOKIE}=${value}`)
const mark = (value, days) => {
  good = value === 'ok'
  document.cookie = `${COOKIE}=${value}; path=/; max-age=${days * 86400}; secure; samesite=lax`
}
const no = () => mark('', 0)

// 下载，再试跑一次看够不够快。文件浏览器会存着，下次不用再下。碰巧正忙也会显得慢，所以过一分钟再试，一共三次。
function prepare(left = 3) {
  if (!location.pathname.startsWith('/channels')) return setTimeout(prepare, 8000, left) // 还没登录
  const worker = open()
  const end = ok => {
    worker.terminate()
    if (saved('bad')) return // 试跑的时候通话里坏了
    if (ok) return mark('ok', 30)
    no()
    if (left > 1) setTimeout(prepare, 60000, left - 1)
  }
  worker.onmessage = ({ data }) => end(data.took < SLOW)
  worker.onerror = () => end(false)
  worker.postMessage(null) // 不给它通话的线，就是试跑
}

// 给 Fluxer 一个我们的节点，用法和 RNNoise 的一样。
function make(Node, context, options) {
  const worker = open(), { port1, port2 } = new MessageChannel(), at = performance.now()
  let started = false
  const stop = () => {
    context.removeEventListener('statechange', closed)
    worker.terminate()
    if (!started && performance.now() - at > 3000) no() // Fluxer 等不及了，下次给它 RNNoise
  }
  const closed = () => { if (context.state === 'closed') stop() }
  try {
    const node = new Node(context, 'babacom-noise', { ...options, processorOptions: undefined })
    worker.onerror = () => node.port.postMessage({ failed: true })
    worker.postMessage(port1, [port1])
    node.port.postMessage({ worker: port2 }, [port2])
    node.port.addEventListener('message', ({ data }) => {
      if (data?.type === 'ready') started = true
      if (data?.type === 'error') started ? mark('bad', 1) : no()
    })
    const post = node.port.postMessage
    node.port.postMessage = function (...message) {
      if (message[0] === 'destroy') stop()
      return post.apply(this, message)
    }
    context.addEventListener('statechange', closed)
    return node
  } catch (e) {
    stop()
    throw e
  }
}

function install() {
  // 先取好放在手里。Fluxer 装它自己的模块时会等我们装完，那时再去下载，网卡住就连麦克风也开不了
  let ours
  fetch(here('worklet.js')).then(r => r.ok && r.text()).then(text => { if (text) ours = URL.createObjectURL(new Blob([text], { type: 'text/javascript' })) }).catch(() => {})
  const ready = new WeakSet() // 装好了我们那段的 AudioWorklet
  const add = AudioWorklet.prototype.addModule
  AudioWorklet.prototype.addModule = async function (...args) {
    await add.apply(this, args)
    if (ours && !ready.has(this)) await add.call(this, ours).then(() => ready.add(this), () => {})
  }
  globalThis.AudioWorkletNode = new Proxy(AudioWorkletNode, {
    construct(Node, args, target) {
      const [context, name, options] = args
      if (name === THEIRS && good && context.sampleRate === 48000 && ready.has(context.audioWorklet)) try { return make(Node, context, options) } catch { no() }
      return Reflect.construct(Node, args, target)
    },
  })
}

if (globalThis.AudioWorkletNode && globalThis.DecompressionStream && !matchMedia('(pointer: coarse)').matches) {
  if (!saved('bad')) {
    good = saved('ok')
    install()
    setTimeout(prepare, 8000) // 先让页面打开
  }
}
