// 音效板的测试：node --test sound.test.mjs
// 跑的是真的 fluxer.js、老人版和音效板的 app.js，只把浏览器换成什么都答应的假货。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

// 没写过的属性读出来还是一个假元素，写过的照原样还
function fake() {
  const own = { kids: [], append(...x) { own.kids.push(...x); for (const k of x) if (k?.own) k.own.remove = () => { own.kids = own.kids.filter(y => y !== k) } } }
  own.own = own
  return new Proxy(function () {}, {
    get: (_, k) => k in own ? own[k] : k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : (own[k] = fake()),
    set: (_, k, v) => (own[k] = v, true),
    apply: () => fake(),
    construct: () => fake(),
  })
}
function open(files, names, extra = {}) {
  const found = new Map(), $ = s => found.get(s) ?? found.set(s, fake()).get(s)
  const document = Object.assign(fake(), { querySelector: $, querySelectorAll: s => s === '#call audio' ? [...$('#call').kids] : [], createElement: () => fake() })
  const box = { document, console, URL, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, matchMedia: () => ({ matches: false }), requestAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {} }, location: new URL('https://a.test/easy/'), innerWidth: 1000, ...extra }
  for (const k of ['navigator', 'history', 'indexedDB', 'WebSocket', 'Audio', 'LivekitClient', 'voice', 'live', 'icon', 'AudioBufferSourceNode', 'GainNode', 'ResizeObserver']) box[k] ??= fake()
  const code = files.map(f => readFileSync(new URL('easy/' + f, import.meta.url), 'utf8')).join('\n')
  return { $, ...vm.runInNewContext(`${code}\n;(${names})`, box) }
}

const sound = { user_id: '2', channel_id: '10', url: 'https://cdn.test/entrance-sounds/2/abc' }
function call(change = {}) {
  const p = open(['fluxer.js', 'app.js'], '{ page, voices, hangUp, set: c => { call = c } }')
  p.set({ guild: { id: '1' }, channel: '10', id: 'mine', from: 1, room: { disconnect() {} }, ...change })
  p.voices.set('mine', { user_id: '1', channel_id: '10', connection_id: 'mine' })
  p.playing = () => p.$('#call').kids.map(e => e.src)
  p.hear = (d = sound) => p.page.ENTRANCE_SOUND_PLAY?.(d)
  return p
}

test('老人版：在这个频道里就放，正好一遍，放完拿掉', () => {
  const p = call()
  p.hear()
  assert.deepEqual(p.playing(), ['/entrance-sounds/2/abc'])
  assert.equal(p.$('#call').kids[0].autoplay, true)
  p.$('#call').kids[0].onended()
  assert.deepEqual(p.playing(), [])
})
test('老人版：不在语音里、在别的频道、还没接通、被关了耳朵，都不放', () => {
  const none = call(); none.set(undefined); none.hear()
  const other = call({ channel: '11' }); other.hear()
  const early = call({ from: undefined }); early.hear()
  const deaf = call(); deaf.voices.get('mine').deaf = true; deaf.hear()
  for (const p of [none, other, early, deaf]) assert.deepEqual(p.playing(), [])
})
test('老人版：挂断时正在放的也停', () => {
  const p = call()
  p.hear()
  p.hangUp()
  assert.deepEqual(p.playing(), [])
})

async function press(status) {
  const started = [], stopped = []
  class Source { constructor(_, { buffer }) { this.buffer = buffer } connect(x) { return x } start() { started.push(this) } stop() { stopped.push(this) } }
  const p = open(['fluxer.js', 'wide.js', 'sounds/app.js'], '{ voices, guilds, play, left: () => rest(), user: u => { me = u } }', {
    AudioBufferSourceNode: Source, LOUD: 1, peak: () => 1, live: [], starters: {}, still: true, AbortSignal, FormData,
    fetch: async (path, { method } = {}) => method === 'POST' ? { ok: status < 400, status, json: async () => ({}) } : { arrayBuffer: async () => 0 },
    voice: { open() {}, gate: {}, ctx: { destination: {}, decodeAudioData: async () => ({ duration: 1, getChannelData: () => [1] }) } },
  })
  p.user({ id: '1' })
  p.guilds.set('5', { id: '5', channels: new Map([['10', { name: '语音' }]]), members: new Map() })
  for (const id of ['1', '2']) p.voices.set(id, { user_id: id, channel_id: '10', guild_id: '5' })
  p.$('#toast').hidden = false // 上一次的提示还挂着
  await p.play({ id: '9', hash: 'h', url: sound.url }, fake())
  await new Promise(r => setTimeout(r, 20))
  return { quiet: started.length === stopped.length, toast: p.$('#toast').hidden ? '' : p.$('#toast span').textContent, wait: p.left() }
}
test('音效板：放出去了就照常放，不提示', async () => assert.deepEqual(await press(204), { quiet: false, toast: '', wait: 0 }))
test('音效板：被 Fluxer 限速时说清楚，不装作放出去了', async () => {
  const r = await press(429)
  assert.equal(r.toast, '放得太勤，别人没听到')
  assert.equal(r.quiet, true)
  assert.ok(r.wait > 25)
})
