// 电脑上通话的降噪换成 DPDFNet2：Fluxer 要开自带的 RNNoise 时，给它我们的。不改 Fluxer，也不改谁的设置。为什么选它见架构文档 A15
// 换不成就还是 RNNoise：没下完、这台电脑太慢、Fluxer 改了名字。通话中途坏了，Fluxer 自己改用浏览器的降噪。
// p2p.js 加载它。手机和平板不换，怕费电、带不动。
const THEIRS = '@sapphi-red/web-noise-suppressor/rnnoise', COOKIE = 'bb_noise2'
const SLOW = 7 // 一段声音长 10 毫秒，算它不能超过 7 毫秒。i9-13900KF 闲着时 2.7，五个一起跑时 3.5 到 6

const here = name => new URL(name, import.meta.url).href
const open = () => new Worker(here('worker.js'), { type: 'module' })
// 上次试过没问题的，一打开就能用，不然刷新后马上接回通话的人用不上
let good = false
const mark = ok => {
  good = ok
  document.cookie = `${COOKIE}=${ok ? 'ok' : ''}; path=/; max-age=${ok ? 2592000 : 0}; secure; samesite=lax`
}

// 下载，再试跑一次看够不够快。文件浏览器会存着，下次不用再下。碰巧正忙也会显得慢，所以过一分钟再试，一共三次。
function prepare(left = 3) {
  if (!location.pathname.startsWith('/channels')) return setTimeout(prepare, 8000, left) // 还没登录
  const worker = open()
  const end = ok => {
    worker.terminate()
    mark(ok)
    if (!ok && left > 1) setTimeout(prepare, 60000, left - 1)
  }
  worker.onmessage = ({ data }) => end(data.took < SLOW)
  worker.onerror = () => end(false)
  worker.postMessage(null) // 不给它通话的线，就是试跑
}

function install() {
  const ready = new WeakSet() // 装好了我们那段的 AudioWorklet
  const add = AudioWorklet.prototype.addModule
  AudioWorklet.prototype.addModule = async function (...args) {
    await add.apply(this, args)
    if (!ready.has(this)) await add.call(this, here('worklet.js')).then(() => ready.add(this), () => {})
  }
  globalThis.AudioWorkletNode = new Proxy(AudioWorkletNode, {
    construct(Node, args, target) {
      const [context, name, options] = args
      if (name !== THEIRS || !good || context.sampleRate !== 48000 || !ready.has(context.audioWorklet)) return Reflect.construct(Node, args, target)
      const node = new Node(context, 'babacom-noise', { ...options, processorOptions: undefined })
      const worker = open(), { port1, port2 } = new MessageChannel(), at = performance.now()
      let started = false
      const stop = () => {
        worker.terminate()
        if (!started && performance.now() - at > 7000) mark(false) // Fluxer 等 8 秒，等不到就不要了
      }
      worker.onerror = () => node.port.postMessage({ failed: true })
      worker.postMessage(port1, [port1])
      node.port.postMessage({ worker: port2 }, [port2])
      node.port.addEventListener('message', ({ data }) => {
        if (data?.type === 'ready') started = true
        if (data?.type === 'error') mark(false)
      })
      const post = node.port.postMessage
      node.port.postMessage = function (...message) {
        if (message[0] === 'destroy') stop()
        return post.apply(this, message)
      }
      context.addEventListener('statechange', () => { if (context.state === 'closed') stop() })
      return node
    },
  })
}

if (globalThis.AudioWorkletNode && globalThis.DecompressionStream && !matchMedia('(pointer: coarse)').matches) {
  good = document.cookie.includes(`${COOKIE}=ok`)
  install()
  setTimeout(prepare, 8000) // 先让页面打开
}
