// 通话的声音经过这里：每 480 个样交给 worker.js，80 毫秒后播出降噪好的那一段。哪一段没赶上，就播原声。
// 和 Fluxer 自带的 RNNoise 用同一套话：好了说 ready，坏了说 error，收到 destroy 就停。
const HOP = 480, BLOCKS = 16, SIZE = HOP * BLOCKS, DELAY = HOP * 8 // 攒满一段 1，stream.js 的 LAG 5，留给计算 2。只留 1 时每半分钟漏几段

registerProcessor('babacom-noise', class extends AudioWorkletProcessor {
  at = 0 // 收到第几个样
  raw = new Float32Array(SIZE)
  made = new Float32Array(SIZE)
  have = new Float64Array(BLOCKS).fill(-1) // made 里每一格放的是第几段
  quiet = 0 // 连着几段一点声音都没有
  sent = 0
  late = 0
  alive = true

  constructor() {
    super()
    this.port.onmessage = ({ data }) => {
      if (data === 'destroy') this.alive = false
      if (data.failed) this.port.postMessage({ type: 'error', message: '后台线程没开起来' })
      if (!data.worker) return
      this.worker = data.worker
      this.worker.onmessage = ({ data: { ready, error, block, samples } }) => {
        if (ready) this.ready = true
        if (ready || error) return this.port.postMessage(ready ? { type: 'ready' } : { type: 'error', message: error })
        if (block < 0) return
        this.made.set(samples, block % BLOCKS * HOP)
        this.have[block % BLOCKS] = block
      }
    }
  }

  process([[input]], [[output]]) {
    for (let i = 0; i < output.length; i++, this.at++) {
      const here = this.at % SIZE, play = this.at - DELAY
      this.raw[here] = input ? input[i] : 0
      if (play >= 0) {
        const block = Math.floor(play / HOP), from = play % SIZE, made = this.have[block % BLOCKS] === block
        output[i] = made ? this.made[from] : this.raw[from]
        // 每 5 秒里来不及的超过一成（50 段），这台电脑现在带不动，马上交还给 Fluxer
        if (play % HOP === 0 && !made && this.raw[from] && ++this.late === 51) this.port.postMessage({ type: 'error', message: '来不及' })
      }
      if (this.at % HOP === HOP - 1 && this.ready) this.send((this.at + 1) / HOP - 1)
    }
    return this.alive
  }

  send(block) {
    const samples = this.raw.slice(block % BLOCKS * HOP, block % BLOCKS * HOP + HOP)
    this.quiet = samples.some(Boolean) ? 0 : this.quiet + 1
    if (this.quiet > 6) return // 静音了，不占 CPU。等最后几段声音都出来了再停
    this.worker.postMessage({ block, samples }, [samples.buffer])
    if (++this.sent % 500 === 0) this.late = 0
  }
})
