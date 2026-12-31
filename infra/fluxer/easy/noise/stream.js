// 把声音切成一帧一帧送进降噪模型，再拼回来。worker.js 用它，node 里也能测。
// 模型是 Ceva 的 DPDFNet2（48 kHz）。切法照它自己的 dpdfnet/stream.py：一帧 960 个样，每次往前 480 个，两头都乘 Vorbis 窗。
export const HOP = 480
// 送进第 n 段，出来的是第 n-5 段：拼帧晚 1 段，模型自己要往后看 4 段（40 毫秒，拿录音对出来的）
export const LAG = 5
const N = 960, BINS = 481
// 原声留下这么多（-24 dB）。全用模型的，句子开头的轻音会被吃掉；留一点就回来了，噪音还是很小。数字见架构文档 A15
export const KEEP = 10 ** (-24 / 20)

const shape = Float32Array.from({ length: N }, (_, i) => Math.sin(Math.PI / 2 * Math.sin(Math.PI * (i + .5) / N) ** 2))
const cos = Float64Array.from({ length: N }, (_, i) => Math.cos(2 * Math.PI * i / N))
const sin = Float64Array.from({ length: N }, (_, i) => -Math.sin(2 * Math.PI * i / N))

// 960 点的复数傅里叶变换。反过来的那种：把实部虚部对调着传，结果再对调。
export function fft(re, im) {
  let a = [re, im], b = [new Float64Array(N), new Float64Array(N)]
  for (let [left, done, at] = [N, 1, 0]; left > 1; at++) {
    const r = [4, 4, 4, 3, 5][at], [xr, xi] = a, [yr, yi] = b
    left /= r
    for (let j = 0; j < left; j++) for (let p = 0; p < r; p++) for (let k = 0; k < done; k++) {
      let sr = 0, si = 0
      for (let q = 0; q < r; q++) {
        const from = k + (j + q * left) * done, w = (p * q * (N / r) + j * p * done) % N
        sr += xr[from] * cos[w] - xi[from] * sin[w]
        si += xr[from] * sin[w] + xi[from] * cos[w]
      }
      const to = k + (j * r + p) * done
      yr[to] = sr
      yi[to] = si
    }
    done *= r
    ;[a, b] = [b, at ? a : [new Float64Array(N), new Float64Array(N)]] // 不写回传进来的那两个
  }
  return a
}

// 模型一开始的状态写在模型文件的说明里，是两串数字。
export function start(model) {
  const from = Math.max(0, model.length - 65536), text = new TextDecoder('latin1').decode(model.subarray(from))
  const read = name => {
    // 0x0a 长度 名字 0x12 长度 内容。内容的长度可能占几个字节，最后一个小于 128
    let at = text.lastIndexOf('\n' + String.fromCharCode(name.length) + name + '\x12') + name.length + 3
    if (at < name.length + 3) return []
    let size = 0
    for (let n = 0, byte = 128; byte > 127; n += 7) { byte = model[from + at++]; size |= (byte & 127) << n }
    return text.slice(at, at + size).split(',').map(Number)
  }
  const state = new Float32Array(read('state_size')[0]), erb = read('erb_norm_init'), spec = read('spec_norm_init')
  if (erb.length !== 481 || spec.length !== 96 || [...erb, ...spec].some(Number.isNaN)) throw Error('读不出模型的初始状态')
  state.set(erb)
  state.set(spec, erb.length)
  return state
}

// run(961 个实虚相间的数) 给出同样大小的结果。每送进一段 480 个样，还回来的是 LAG 段以前的那段，已经降过噪。
export function stream(run, keep = KEEP) {
  const past = Array.from({ length: LAG }, () => new Float32Array(HOP)) // 原声也要晚这么多再混，不然像有回声
  let tail = new Float32Array(HOP)
  return async now => {
    const before = past.at(-1), same = past.shift()
    past.push(now)
    const re = new Float64Array(N), im = new Float64Array(N), spec = new Float32Array(BINS * 2)
    for (let i = 0; i < HOP; i++) { re[i] = before[i] * shape[i]; re[i + HOP] = now[i] * shape[i + HOP] }
    const [fr, fi] = fft(re, im)
    for (let i = 0; i < BINS; i++) { spec[i * 2] = fr[i]; spec[i * 2 + 1] = fi[i] }
    const made = await run(spec)
    for (let i = 0; i < BINS; i++) { re[i] = made[i * 2]; im[i] = made[i * 2 + 1] }
    im[0] = im[HOP] = 0
    for (let i = 1; i < HOP; i++) { re[N - i] = re[i]; im[N - i] = -im[i] }
    const back = fft(im, re)[1], out = new Float32Array(HOP), next = new Float32Array(HOP)
    for (let i = 0; i < HOP; i++) {
      out[i] = (tail[i] + back[i] / N * shape[i]) * (1 - keep) + same[i] * keep
      next[i] = back[i + HOP] / N * shape[i + HOP]
    }
    tail = next
    return out
  }
}

// 排队算。来不及时丢掉太旧的，丢过之后要再连着算满 LAG+1 段才往外送：前几段里混着丢之前的，对不上时间，播原声更好。
export function queue(push, post) {
  const waiting = []
  let busy = false, last = -1, row = 0
  return async data => {
    waiting.push(data)
    if (waiting.length > 4) waiting.shift()
    if (busy) return
    busy = true // 出错就不放开，只报一次
    try {
      while (waiting.length) {
        const { block, samples } = waiting.shift(), out = await push(samples)
        row = block === last + 1 ? row + 1 : 1
        last = block
        if (row > LAG) post({ block: block - LAG, samples: out }, [out.buffer])
      }
      busy = false
    } catch (e) { post({ error: String(e) }) }
  }
}
