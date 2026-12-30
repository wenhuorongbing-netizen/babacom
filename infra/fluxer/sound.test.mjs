// 音效板的测试：node --test sound.test.mjs
// 跑的是真的 fluxer.js、老人版和音效板的 app.js，只把浏览器换成什么都答应的假货。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { webPage } from './sound.check.mjs'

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
  const document = Object.assign(fake(), { cookie: '', querySelector: $, querySelectorAll: s => s === '#call audio' ? [...$('#call').kids] : [], createElement: () => fake() })
  const box = { document, console, URL, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, matchMedia: () => ({ matches: false }), requestAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {} }, location: new URL('https://a.test/easy/'), innerWidth: 1000, ...extra }
  for (const k of ['navigator', 'history', 'indexedDB', 'WebSocket', 'Audio', 'LivekitClient', 'voice', 'live', 'icon', 'AudioBufferSourceNode', 'GainNode', 'ResizeObserver', 'IntersectionObserver', 'MutationObserver']) box[k] ??= fake()
  const code = files.map(f => readFileSync(new URL('easy/' + f, import.meta.url), 'utf8')).join('\n')
  return { $, ...vm.runInNewContext(`${code}\n;(${names})`, box) }
}

const sound = { user_id: '2', channel_id: '10', url: 'https://cdn.test/entrance-sounds/2/abc' }
function call(change = {}) {
  const p = open(['fluxer.js', 'app.js'], '{ page, voices, hangUp, hearSounds, set: c => { call = c } }')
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
test('老人版：设置里关了音效就不放，再打开又放', () => {
  const p = call()
  p.hearSounds(false); p.hear()
  assert.deepEqual(p.playing(), [])
  p.hearSounds(true); p.hear()
  assert.deepEqual(p.playing(), ['/entrance-sounds/2/abc'])
})
test('老人版：挂断时正在放的也停', () => {
  const p = call()
  p.hear()
  p.hangUp()
  assert.deepEqual(p.playing(), [])
})

async function press(status) {
  const started = [], stopped = []
  class Source { constructor(_, { buffer }) { this.buffer = buffer } connect(x) { return x } addEventListener() {} start() { started.push(this) } stop() { stopped.push(this) } }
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

// 网页版：跑的是官方自己登记“谁刚进来”的那段代码（sound.official.js）和真的 easy/sounds/web.js
const official = readFileSync(new URL('sound.official.js', import.meta.url), 'utf8')
const alice = { userId: '2', channelId: '10' }
function browser(options = {}, code = [official]) {
  const chimes = []
  const others = () => ({ A: { shouldSuppressRejoinSounds: () => false }, Wo: { UserJoin: 'join' }, S: () => false, u$: async x => (chimes.push(x), true) })
  const p = webPage(code, { others, ...options })
  p.chimes = chimes
  const book = Object.keys(p.modules).map(p.need).find(m => m.gV)
  p.used.length = 0
  // 下面三个照抄官方收到消息时的做法：有人进来，有人走，有人放声音
  p.join = (id, who = alice) => book.Ou(who, id, stop => book.qN(id, stop))
  p.leave = (who = alice) => book.cg(who)
  p.press = d => { p.hear(d); return book.gV(alice) }
  return p
}
const later = async (t, ms) => { for (let at = 0; at < ms; at += 500) { t.mock.timers.tick(500); await new Promise(setImmediate) } }
const verdict = async (t, wait) => { let r; wait.then(x => { r = x }); await later(t, 2000); return r }

test('网页版：放的人早就进来了也放；没有 web.js 时官方会丢掉', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const fixed of [false, true]) {
    const p = browser({ fixed })
    p.join('c2')
    assert.equal(await verdict(t, p.press()), 'started')
    for (const wait of [45000, 80000, 300000]) {
      await later(t, wait)
      assert.equal(await verdict(t, p.press()), fixed ? 'started' : 'expired-before-start')
    }
    assert.equal(p.chimes.length, 1)
    assert.equal(p.looked, fixed ? 1 : 0)
  }
})
test('网页版：模块换了编号照样认得', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = browser({}, [official.replace('315721', '12').replace('983626', '34').replace('247137', '5678')])
  assert.equal(await verdict(t, p.press()), 'started')
})
test('网页版：官方内容变了、有两份、整个没了，都不动，也不出错', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const code of [official.replace('3e4', '6e4'), official.replace('"started":"unavailable"', '"unavailable":"started"')]) {
    assert.notEqual(code, official)
    const p = browser({}, [code])
    assert.equal(await verdict(t, p.press()), 'expired-before-start')
  }
  const two = browser({}, [official, official.replace('315721', '12')])
  assert.equal(await verdict(t, two.press()), 'expired-before-start')
  const none = webPage([])
  none.hear()
  assert.deepEqual(none.used, [])
})
test('网页版：没进语音、在别的频道、放的人不在名单里，连找都不找', () => {
  const nobody = { getAllVoiceStatesInChannel: () => ({}) }
  for (const call of [{ connected: false }, { channelId: '11' }, nobody]) {
    const p = browser({ call })
    p.hear()
    assert.equal(p.looked, 0)
  }
})
test('网页版：放过声音以后，别人进来、本人退出再进，进场提示音一次不少', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = browser()
  for (let i = 0; i < 5; i++) {
    p.press()
    await later(t, 3000)
    p.leave(); p.join('c2-' + i)
    p.join('c3-' + i, { userId: '3', channelId: '10' })
    await later(t, 3000)
    p.leave({ userId: '3', channelId: '10' })
  }
  assert.equal(p.chimes.length, 10)
})

// 网页版的提示和开关：只搭提示用到的那几样
const oneSecond = { user_id: '2', channel_id: '10', duration_ms: 1000 }
function hearing({ cookie = '', clock = Date } = {}) {
  const shown = [], jar = new Map(cookie ? [cookie.split('=')] : [])
  const node = () => ({ kids: [], setAttribute() {}, append(...x) { this.kids.push(...x) }, get isConnected() { return shown[0] === this }, remove() { shown.length = 0 }, get firstChild() { return this.kids[0] }, get lastChild() { return this.kids.at(-1) } })
  const document = { adoptedStyleSheets: [], createElement: node, body: { append: x => { shown[0] = x } },
    get cookie() { return [...jar].map(x => x.join('=')).join('; ') }, set cookie(v) { jar.set(...v.split(';')[0].split('=')) } }
  const names = { c1: { user_id: '1', connection_id: 'c1' }, c2: { user_id: '2', connection_id: 'c2', member: { nick: null, user: { username: 'mei572', global_name: '小美' } } } }
  const p = webPage([], { call: { connectionId: 'c1', getAllVoiceStatesInChannel: () => names }, page: { document, Date: clock, CSSStyleSheet: class { replaceSync() {} } } })
  return { ...p, jar, says: () => shown[0]?.firstChild.textContent, click: () => shown[0].lastChild.onclick() }
}
test('网页版：别人放音效时说是谁，点一下就不再放，点“打开”又放', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const p = hearing({ clock: Date })
  assert.equal(p.hear(oneSecond).d.channel_id, '10')
  p.sound()
  assert.equal(p.says(), '小美 放了音效')
  p.click(); p.click() // 连点两下也只算关
  assert.equal(p.jar.get('bb_sounds'), 'off')
  assert.equal(p.says(), '不放音效了，设置里能再打开')
  assert.equal(p.hear(oneSecond).d.channel_id, '') // 官方当成别的频道的，跳过
  t.mock.timers.tick(700)
  p.click()
  assert.equal(p.says(), undefined)
  assert.equal(p.jar.get('bb_sounds'), 'on')
  p.hear(oneSecond); p.sound()
  assert.equal(p.says(), '小美 放了音效')
  t.mock.timers.tick(6000)
  assert.equal(p.says(), undefined)
})
test('网页版：没真的响就不提示；别的声音响了也不算', () => {
  const p = hearing()
  p.sound() // 没人放音效时的提示音
  p.hear(oneSecond) // 单独静音了这个人，官方不播
  assert.equal(p.says(), undefined)
  p.sound(0.3) // 有人进来的提示音，长短对不上
  assert.equal(p.says(), undefined)
  p.sound() // 这回才是那一声
  assert.equal(p.says(), '小美 放了音效')
})
test('网页版：事件里没写长短，或者过了 5 秒，都不提示', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const p = hearing({ clock: Date })
  p.hear({ user_id: '2', channel_id: '10' }); p.sound()
  assert.equal(p.says(), undefined)
  p.hear(oneSecond)
  t.mock.timers.tick(5000)
  p.sound()
  assert.equal(p.says(), undefined)
})
test('网页版：以前关过的，一打开就不放，也不提示', () => {
  const p = hearing({ cookie: 'bb_sounds=off' })
  assert.equal(p.hear(oneSecond).d.channel_id, '')
  p.sound()
  assert.equal(p.says(), undefined)
  assert.equal(p.looked, 0)
})
test('网页版：自己放的、正在进来的人的入场音效，都不提示', () => {
  const p = hearing()
  for (const user_id of ['1', '3']) {
    assert.equal(p.hear({ ...oneSecond, user_id }).d.channel_id, '10')
    p.sound()
  }
  assert.equal(p.says(), undefined)
})
