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
  const document = Object.assign(fake(), { cookie: '', querySelector: $, querySelectorAll: s => s === '#call audio' ? [...$('#call').kids] : [], createElement: () => fake() })
  const box = { document, console, URL, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, matchMedia: () => ({ matches: false }), requestAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {} }, location: new URL('https://a.test/easy/'), innerWidth: 1000, ...extra }
  for (const k of ['navigator', 'history', 'indexedDB', 'WebSocket', 'Audio', 'LivekitClient', 'voice', 'live', 'icon', 'AudioBufferSourceNode', 'GainNode', 'ResizeObserver', 'IntersectionObserver', 'MutationObserver']) box[k] ??= fake()
  const code = ['token.js', ...files].map(f => readFileSync(new URL('easy/' + f, import.meta.url), 'utf8')).join('\n')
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

// 网页版：真的 easy/sounds/web.js，放在一个最小的官方网页里
const web = readFileSync(new URL('easy/sounds/web.js', import.meta.url), 'utf8')
function webPage({ call = {}, page = {}, engine = true } = {}) {
  const played = [], box = { console, setTimeout: (...x) => setTimeout(...x), clearTimeout: x => clearTimeout(x), document: { cookie: '' }, AudioBufferSourceNode: class { start() {} }, ...page }
  box.window = box
  if (engine) box._entranceSoundPlaybackEngine = { play: x => { played.push(x.userId) } }
  box._mediaEngineFacade = { connected: true, channelId: '10', guildId: '5', getAllVoiceStatesInChannel: () => ({ c2: { user_id: '2', connection_id: 'c2' } }), ...call }
  vm.runInNewContext(web, box)
  return {
    played,
    // 官方收到消息。返回它看到的频道号：'10' 是官方自己放，'' 是跳过
    hear: (d = { user_id: '2', channel_id: '10' }) => vm.runInContext('JSON.parse', box)(JSON.stringify({ op: 0, t: 'ENTRANCE_SOUND_PLAY', d })).d.channel_id,
    sound: (seconds = 1) => vm.runInContext(`Object.assign(new AudioBufferSourceNode(), { buffer: { duration: ${seconds} } }).start()`, box), // 官方开始播
  }
}
test('网页版：放的人早就进来了，直接交给官方的播放器，官方自己那一遍跳过', () => {
  const p = webPage()
  assert.equal(p.hear(), '')
  assert.deepEqual(p.played, ['2'])
})
test('网页版：私聊通话没有名单，也放', () => {
  const p = webPage({ call: { guildId: null, getAllVoiceStatesInChannel: () => ({}) } })
  assert.equal(p.hear(), '')
  assert.deepEqual(p.played, ['2'])
})
test('网页版：没进语音、在别的频道、放的人正在进来，都留给官方', () => {
  for (const call of [{ connected: false }, { channelId: '11' }, { getAllVoiceStatesInChannel: () => ({}) }]) {
    const p = webPage({ call })
    assert.equal(p.hear(), '10')
    assert.deepEqual(p.played, [])
  }
})
test('网页版：官方的播放器没了，也留给官方，不出错', () => assert.equal(webPage({ engine: false }).hear(), '10'))

// 网页版的提示和开关：只搭提示用到的那几样
const oneSecond = { user_id: '2', channel_id: '10', duration_ms: 1000 }
function hearing({ cookie = '', clock = Date } = {}) {
  const shown = [], jar = new Map(cookie ? [cookie.split('=')] : [])
  const node = () => ({ kids: [], setAttribute() {}, append(...x) { this.kids.push(...x) }, get isConnected() { return shown[0] === this }, remove() { shown.length = 0 }, get firstChild() { return this.kids[0] }, get lastChild() { return this.kids.at(-1) } })
  const document = { adoptedStyleSheets: [], createElement: node, body: { append: x => { shown[0] = x } },
    get cookie() { return [...jar].map(x => x.join('=')).join('; ') }, set cookie(v) { jar.set(...v.split(';')[0].split('=')) } }
  const names = { c1: { user_id: '1', connection_id: 'c1' }, c2: { user_id: '2', connection_id: 'c2', member: { nick: null, user: { username: 'mei572', global_name: '小美' } } } }
  const p = webPage({ call: { connectionId: 'c1', getAllVoiceStatesInChannel: () => names }, page: { document, Date: clock, CSSStyleSheet: class { replaceSync() {} } } })
  return { ...p, jar, says: () => shown[0]?.firstChild.textContent, click: () => shown[0].lastChild.onclick() }
}
test('网页版：别人放音效时说是谁，点一下就不再放，点“打开”又放', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const p = hearing({ clock: Date })
  assert.equal(p.hear(oneSecond), '')
  p.sound()
  assert.equal(p.says(), '小美 放了音效')
  p.click(); p.click() // 连点两下也只算关
  assert.equal(p.jar.get('bb_sounds'), 'off')
  assert.equal(p.says(), '不放音效了，设置里能再打开')
  assert.equal(p.hear(oneSecond), '') // 官方当成别的频道的，跳过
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
  assert.equal(p.hear(oneSecond), '')
  p.sound()
  assert.equal(p.says(), undefined)
  assert.deepEqual(p.played, [])
})
test('网页版：自己放的、正在进来的人的入场音效，都不提示', () => {
  const p = hearing()
  for (const [user_id, left] of [['1', ''], ['3', '10']]) {
    assert.equal(p.hear({ ...oneSecond, user_id }), left)
    p.sound()
  }
  assert.equal(p.says(), undefined)
})

// 直接送的那条路，见 easy/sounds/line.js
const line = await import('./easy/sounds/line.js')
const say = (o, who = 'user_2_abc', topic = 'bb-sound') => [new TextEncoder().encode(JSON.stringify(o)), { identity: who }, undefined, topic]
const good = { path: '/media/entrance-sounds/2/abc.wav', hash: 'abc', ms: 900 }
function hearer() {
  const room = new Map(), heard = []
  line.listen({ on: (name, f) => room.set(name, f), localParticipant: { identity: 'user_1_x' } }, d => heard.push(d.hash))
  return { heard, get: (...x) => room.get('dataReceived')(...x) }
}
test('不限次数：同一声从两条路来，只放先到的；连放几次就响几次', t => {
  t.mock.timers.enable({ apis: ['Date'] })
  const plays = [['call', 'a'], ['api', 'a'], ['call', 'a'], ['call', 'a'], ['api', 'a'], ['api', 'b'], ['call', 'b'], ['call', 'b']].map(([way, hash]) => line.first(way, '9', hash))
  assert.deepEqual(plays, [true, false, true, true, false, true, false, true])
  t.mock.timers.tick(5001) // 隔久了就是新的一声
  assert.equal(line.first('api', '9', 'a'), true)
})
test('不限次数：只放本人自己的声音文件，别的都不理', () => {
  globalThis.location = new URL('https://a.test/')
  const p = hearer()
  for (const bad of [{ ...good, path: 'https://evil.test/x.wav' }, { ...good, path: '/media/entrance-sounds/3/abc.wav' }, { ...good, hash: 'xyz' }, { ...good, path: '/media/entrance-sounds/2/../abc.wav' }, { ...good, ms: 1e6 }, { ...good, ms: '1' + 'x' }, null]) p.get(...say(bad))
  p.get(...say(good, 'agent_2')); p.get(...say(good, null)); p.get(...say(good, 'user_2_abc', 'other'))
  p.get(new Uint8Array([1, 2]), { identity: 'user_2_abc' }, undefined, 'bb-sound')
  assert.deepEqual(p.heard, [])
  p.get(...say(good)); p.get(...say({ ...good, id: '2' }))
  assert.deepEqual(p.heard, ['abc', 'abc'])
})
test('不限次数：两个标签页都送来的同一下只放一次，自己的不放，5 秒里最多放一个人 50 下', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 10000 })
  const p = hearer(), at = { path: '/media/entrance-sounds/4/abc.wav', hash: 'abc', ms: 900 }
  p.get(...say({ ...at, id: '1' }, 'user_4_a')); p.get(...say({ ...at, id: '1' }, 'user_4_b'))
  assert.equal(p.heard.length, 1)
  p.get(...say({ ...at, path: '/media/entrance-sounds/1/abc.wav', id: '1' }, 'user_1_y'))
  assert.equal(p.heard.length, 1)
  for (let i = 0; i < 200; i++) p.get(...say({ ...at, id: 'n' + i }, 'user_4_a'))
  assert.equal(p.heard.length, 50)
  t.mock.timers.tick(5001)
  p.get(...say({ ...at, id: 'later' }, 'user_4_a'))
  assert.equal(p.heard.length, 51)
})
test('不限次数：隔着标签页交出去；频道对不上、送不了消息，就说没人接', async t => {
  const sent = []
  let now = { channel: '10', room: { engine: { sendDataPacket() {} }, localParticipant: { publishData: async (b, o) => { const { id, ...sound } = JSON.parse(new TextDecoder().decode(b)); assert.ok(id); sent.push([sound, o]) } } } }
  const s = { url: 'https://cdn.test/media/entrance-sounds/2/abc.wav', hash: 'abc', duration_ms: 900 }
  t.mock.method(globalThis, 'BroadcastChannel', class extends BroadcastChannel { constructor(name) { super(name); this.unref() } }) // 不然测试跑完退不出去
  line.carry(() => now)
  assert.partialDeepStrictEqual(await line.where(), { channel: '10', sends: true })
  assert.equal((await line.hand('10', s)).channel, '10')
  assert.deepEqual(sent, [[good, { reliable: true, topic: 'bb-sound' }]])
  assert.equal(await line.hand('11', s), undefined)
  // 直连的私聊通话；Fluxer 自己的新语音引擎，publishData 是空的；只能听不能说的人
  for (const room of [undefined, { engine: 'v2', localParticipant: now.room.localParticipant }, { ...now.room, localParticipant: { ...now.room.localParticipant, permissions: { canPublishData: false } } }]) {
    now = { channel: '10', room }
    assert.partialDeepStrictEqual(await line.where(), { channel: '10', sends: false })
  }
  assert.equal(await line.hand('10', s), undefined)
  now = undefined
  assert.equal(await line.where(), undefined)
  assert.equal(sent.length, 1)
})

test('桌面版账号搬进主程序以后：IndexedDB 是旧账号，主程序是新账号，取新的；读不到就当没登录', async () => {
  const account = (token, origin, lastActive) => ({ token, lastActive, instance: { apiEndpoint: origin + '/api' } })
  const answer = result => { const r = { result }; queueMicrotask(() => r.onsuccess()); return r }
  const old = [account('old', 'https://a.test', 9)] // 故意比主程序里的还“新”
  const indexedDB = { open: () => answer({ objectStoreNames: { contains: () => true }, close() {}, transaction: () => ({ objectStore: () => ({ getAll: () => answer(old) }) }) }) }
  let marker = 'committed.v1', broken = false
  const electron = {
    desktopStorage: { getMarker: async () => marker },
    desktopAccounts: { getAll: async () => { if (broken) throw Error('x'); return [account('new', 'https://a.test', 2), account('theirs', 'https://b.test', 3)].map(record => ({ record })) } },
  }
  // 网页和小程序外壳用的是同一个 bbLogin
  const { savedToken, bbLogin } = open(['fluxer.js'], '{ savedToken, bbLogin }', { top: { electron }, indexedDB })
  assert.equal(await savedToken(), 'new')
  assert.equal((await bbLogin()).token, 'new')
  broken = true
  assert.equal(await savedToken(), undefined)
  marker = null // 还没搬：照旧读 IndexedDB
  assert.equal(await savedToken(), 'old')
  const shell = readFileSync(new URL('easy/apps/shell.js', import.meta.url), 'utf8')
  assert.match(shell, /import '\.\.\/token\.js'/)
  assert.doesNotMatch(shell, /FluxerAccounts/)
})
