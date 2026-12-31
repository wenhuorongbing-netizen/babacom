// 在后台线程里跑降噪模型。swap.js 开它：先试一次够不够快，通话时再开一个，和 worklet.js 直接来往。
import * as ort from './model/ort.js'
import { HOP, queue, start, stream } from './stream.js'

const get = async name => {
  const r = await fetch(new URL('./model/' + name, import.meta.url))
  if (!r.ok) throw Error(`${name} ${r.status}`)
  return r
}

async function load() {
  // 运行库压过再传，14.8 MB 变 3.8 MB。服务器不用为它改设置
  const [wasm, model] = await Promise.all([
    get('ort.wasm.gz').then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    get('model.onnx').then(r => r.arrayBuffer()),
  ])
  Object.assign(ort.env.wasm, { numThreads: 1, wasmBinary: wasm, wasmPaths: { mjs: new URL('./model/ort-wasm.js', import.meta.url).href } })
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
  const first = start(new Uint8Array(model))
  let state = new ort.Tensor('float32', first, [first.length])
  return stream(async spec => {
    const r = await session.run({ spec: new ort.Tensor('float32', spec, [1, 1, 481, 2]), state_in: state })
    state = r.state_out
    return r.spec_e.data
  })
}

onmessage = async ({ data: port }) => {
  try {
    const push = await load()
    const took = []
    for (let i = 0; i < (port ? 10 : 120); i++) { // 头几下总是慢的，通话前先跑掉
      const at = performance.now()
      await push(new Float32Array(HOP))
      took.push(performance.now() - at)
    }
    if (!port) return postMessage({ took: took.slice(20).sort((a, b) => a - b)[50] })
    const next = queue(push, (message, move) => port.postMessage(message, move))
    port.onmessage = ({ data }) => next(data)
    port.postMessage({ ready: true })
  } catch (e) { (port ?? self).postMessage({ error: String(e) }) }
}
