// 撤回强力降噪的测试：node --test noise.test.mjs
// 只测“该不该改、改成什么”。真的写进浏览器、Fluxer 认不认，要在测试站上看。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { undo } from './easy/noise.js'

const ours = { __mps__: { version: 1 }, inputVolume: 70, voiceProcessingMode: 'custom', noiseSuppressionBackendPrefV1: 'deep_filter', deepFilterDefaultRetiredMigratedV1: true, echoCancellation: true, vadAutoSensitivity: true }

test('我们改过的人：换回 Fluxer 的默认，别的设置不动，改完不再改', () => {
  const back = undo(JSON.stringify(ours))
  assert.deepEqual(JSON.parse(back), { ...ours, voiceProcessingMode: 'voice', noiseSuppressionBackendPrefV1: null })
  assert.equal(undo(back), null)
})
test('后来按麦克风选过别的方式：默认照样换回来，选的留着', () => {
  const old = { ...ours, voiceProcessingModeByDeviceLabel: { 麦克风: 'studio' } }
  assert.deepEqual(JSON.parse(undo(JSON.stringify(old))), { ...old, voiceProcessingMode: 'voice', noiseSuppressionBackendPrefV1: null })
})
test('给一支麦克风选了“自定义”：那支照旧，别的麦克风换回默认', () => {
  const old = { ...ours, voiceProcessingModeByDeviceLabel: { 麦克风: 'custom' } }
  assert.deepEqual(JSON.parse(undo(JSON.stringify(old))), { ...old, voiceProcessingMode: 'voice' })
})
test('不是我们改的：不动', () => {
  for (const old of [{}, { voiceProcessingMode: 'studio' }, { ...ours, noiseSuppressionBackendPrefV1: 'rnnoise' }, { ...ours, voiceProcessingMode: 'voice' }]) assert.equal(undo(JSON.stringify(old)), null)
})
test('没存过或存坏了：不动，也不报错', () => { for (const bad of [undefined, '{不是 JSON', 'null']) assert.equal(undo(bad), null) })

// 下面是换上去的降噪。声音好不好、快不快，在真的浏览器里量过，数字在架构文档 A15。
const { HOP, LAG, fft, start, stream } = await import('./easy/noise/stream.js')
const noise = n => Float32Array.from({ length: n }, (_, i) => Math.sin(i * i * .7) * .5)
const near = (a, b, most) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < most, `第 ${i} 个：${x} 和 ${b[i]}`))

test('傅里叶变换和照定义硬算的一样，不改传进来的', () => {
  const re = Float64Array.from(noise(960)), im = Float64Array.from(noise(960).reverse()), was = re.slice()
  const [r, i] = fft(re, im)
  for (const k of [0, 1, 7, 480, 959]) {
    let a = 0, b = 0
    for (let n = 0; n < 960; n++) { const w = -2 * Math.PI * k * n / 960; a += re[n] * Math.cos(w) - im[n] * Math.sin(w); b += re[n] * Math.sin(w) + im[n] * Math.cos(w) }
    near([r[k], i[k]], [a, b], 1e-9)
  }
  assert.deepEqual(re, was)
})
test('原声和模型的声音对得齐：都正好晚 LAG 段', async () => {
  const input = noise(HOP * 20), late = Array.from({ length: LAG - 1 }, () => new Float32Array(962))
  const model = async spec => { late.push(spec); return late.shift() } // 假的模型：不降噪，和真的一样晚 4 段
  for (const keep of [0, .5, 1]) {
    late.fill(new Float32Array(962))
    const push = stream(model, keep), out = []
    for (let b = 0; b < 20; b++) out.push(...await push(input.slice(b * HOP, b * HOP + HOP)))
    near(out.slice(HOP * LAG), input, 1e-5)
  }
})
test('模型开始的状态从模型文件里读；读不出就报错', () => {
  const entry = (name, value) => { // 和 ONNX 里一样：总长、名字、值，长度超过 127 就占两个字节
    const size = n => n < 128 ? [n] : [n & 127 | 128, n >> 7], v = Buffer.from(value), body = Buffer.from([10, name.length, ...Buffer.from(name), 18, ...size(v.length), ...v])
    return Buffer.from([114, ...size(body.length), ...body])
  }
  const list = (n, x) => Array(n).fill(x).join(',')
  const file = Buffer.concat([Buffer.alloc(70000, 7), entry('state_size', '1000'), entry('erb_norm_init', list(481, '-1.5')), entry('spec_norm_init', list(96, '0.25'))])
  const state = start(file)
  assert.equal(state.length, 1000)
  assert.deepEqual([state[0], state[480], state[481], state[576], state[577]], [-1.5, -1.5, .25, .25, 0])
  assert.throws(() => start(file.subarray(0, 70500)))
})

const pipe = () => ({ sent: [], postMessage(m) { this.sent.push(m) } })
let Piece
globalThis.AudioWorkletProcessor = class { port = pipe() }
globalThis.registerProcessor = (name, made) => { assert.equal(name, 'babacom-noise'); Piece = made }
await import('./easy/noise/worklet.js')
// 放 n 段声音进去。answer 决定后台线程回不回这一段
function play(piece, worker, input, answer) {
  const out = []
  for (let at = 0; at < input.length; at += 128) {
    const o = new Float32Array(Math.min(128, input.length - at))
    piece.process([[input.subarray(at, at + 128)]], [[o]])
    out.push(...o)
    for (const { block, samples } of worker.sent.splice(0)) if (answer(block)) worker.onmessage({ data: { block: block - LAG, samples: samples.map(() => 9) } })
  }
  return out
}
const piece = () => {
  const p = new Piece(), worker = pipe()
  p.port.onmessage({ data: { worker } })
  worker.onmessage({ data: { ready: true } })
  assert.deepEqual(p.port.sent.splice(0), [{ type: 'ready' }])
  return [p, worker]
}
test('赶上的播降过噪的，没赶上的播同一时刻的原声', () => {
  const [p, worker] = piece(), input = noise(HOP * 40).map(x => x || .1)
  const out = play(p, worker, input, block => block - LAG !== 10)
  for (let b = 0; b < 32; b++) assert.deepEqual(out.slice((b + 8) * HOP, (b + 9) * HOP), b === 10 ? [...input.slice(b * HOP, b * HOP + HOP)] : Array(HOP).fill(9), `第 ${b} 段`)
  assert.equal(p.process([[]], [[new Float32Array(128)]]), true)
  p.port.onmessage({ data: 'destroy' })
  assert.equal(p.process([[]], [[new Float32Array(128)]]), false)
})
test('一直赶不上：告诉 Fluxer 坏了；静音时不再送，也不算没赶上', () => {
  const [p, worker] = piece()
  play(p, worker, noise(HOP * 510).map(x => x || .1), () => false)
  assert.equal(p.port.sent[0].type, 'error')
  const [q, calm] = piece()
  let asked = 0
  play(q, calm, new Float32Array(HOP * 510), () => { asked++; return false })
  assert.equal(asked, 6)
  assert.deepEqual(q.port.sent, [])
})

test('换降噪：只换电脑上 48 kHz 的 RNNoise；坏过一次就交还给 Fluxer', async () => {
  const workers = [], jar = {}
  globalThis.document = { get cookie() { return Object.entries(jar).map(x => x.join('=')).join('; ') }, set cookie(c) { const [k, v] = c.split(';')[0].split('='); jar[k] = v } }
  globalThis.matchMedia = () => ({ matches: false })
  globalThis.Worker = class { constructor() { workers.push(this) } postMessage() {} terminate() { this.gone = true } }
  globalThis.AudioWorklet = class { got = []; async addModule(url) { this.got.push(String(url)) } }
  globalThis.AudioWorkletNode = class { constructor(context, name) { this.name = name; this.port = Object.assign(new EventTarget(), pipe()) } }
  const later = globalThis.setTimeout
  globalThis.setTimeout = () => 0 // 试跑那一段在真的浏览器里测
  jar.bb_noise2 = 'ok'
  await import('./easy/noise/swap.js')
  globalThis.setTimeout = later
  const THEIRS = '@sapphi-red/web-noise-suppressor/rnnoise'
  const context = async (sampleRate = 48000) => { const c = Object.assign(new EventTarget(), { sampleRate, state: 'running', audioWorklet: new AudioWorklet() }); await c.audioWorklet.addModule('/assets/rnnoise.js'); return c }
  const c = await context()
  assert.deepEqual(c.audioWorklet.got.map(u => u.split('/').pop()), ['rnnoise.js', 'worklet.js'])
  assert.equal(new AudioWorkletNode(c, 'fluxer-voice-gate').name, 'fluxer-voice-gate')
  assert.equal(new AudioWorkletNode(await context(44100), THEIRS).name, THEIRS)
  assert.equal(workers.length, 0)
  const node = new AudioWorkletNode(c, THEIRS)
  assert.equal(node.name, 'babacom-noise')
  assert.ok(node instanceof AudioWorkletNode)
  node.port.sent[0].worker.close()
  node.port.postMessage('destroy')
  assert.ok(workers[0].gone && node.port.sent.includes('destroy'))
  node.port.dispatchEvent(new MessageEvent('message', { data: { type: 'error' } }))
  assert.equal(new AudioWorkletNode(c, THEIRS).name, THEIRS)
  assert.equal(jar.bb_noise2, '')
})
