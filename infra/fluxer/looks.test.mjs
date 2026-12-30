// 打扮的测试：node --test looks.test.mjs
// 跑的是真的 looks-server.js 和 looks.js，只把磁盘和 Fluxer 的回答换成内存里的假货。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import * as L from './easy/looks/looks.js'
import * as names from './easy/looks/names.js'
import { fonts } from './easy/font.js'

const disk = new Map()
globalThis.fakeFs = {
  readFileSync(path) { if (path.endsWith('looks.css')) return '/* looks.css */'; if (!disk.has(path)) throw Object.assign(new Error('没有 ' + path), { code: 'ENOENT' }); return disk.get(path) },
  writeFileSync: (path, text) => disk.set(path, text),
  renameSync(a, b) { disk.set(b, disk.get(a)); disk.delete(a) },
  readdirSync: dir => [...disk.keys()].filter(p => p.startsWith(dir)).map(p => p.slice(dir.length)),
}
registerHooks({ resolve(name, context, next) {
  if (context.parentURL?.endsWith('/looks-server.js')) {
    if (name === 'fs') return { url: 'data:text/javascript,export default globalThis.fakeFs', shortCircuit: true }
    if (name === 'looks.js' || name.startsWith('sets/')) return next('./easy/looks/' + name, context)
  }
  return next(name, context)
} })
const server = (await import('./looks-server.js')).default // 四套也是它装进 looks.js 的

const JIA = '100000000000000001', YI = '100000000000000002', BING = '100000000000000003', DING = '100000000000000004', GUILD = '200000000000000001', OTHER = '200000000000000002'
const joined = { [JIA]: [{ id: GUILD, name: '社区', owner_id: JIA, permissions: '0' }], [YI]: [{ id: GUILD, name: '社区', owner_id: JIA, permissions: '1024' }],
  [BING]: [{ id: GUILD, name: '社区', owner_id: JIA, permissions: String(0x20) }], // 管理社区
  [DING]: [{ id: GUILD, name: '社区', owner_id: JIA, permissions: String(0x10000000) }] } // 管理身份组
async function send(who, handler, { method = 'GET', body, args = {}, custom = '@import url("/easy/looks/all.css");', host = 'app.example' } = {}) {
  const out = {}
  await server[handler]({
    method, args, headersIn: { Host: host }, headersOut: {}, requestText: typeof body === 'string' ? body : JSON.stringify(body),
    async subrequest(path) {
      const answer = x => ({ status: 200, responseText: JSON.stringify(x), headersOut: {} })
      if (path === '/easy/looks/fluxer') return answer({ app_public: { branding: { custom_css: custom } } })
      if (path === '/easy/looks/manifest') return answer({ name: 'BabaCom', icons: [] })
      if (!who) return { status: 401, responseText: '', headersOut: {} }
      return answer(path === '/easy/looks/me' ? { id: who } : joined[who])
    },
    return(status, text) { Object.assign(out, { status, text }) }, error() {},
  })
  return out
}
const put = (who, body) => send(who, 'mine', { method: 'PUT', body }), putGuild = (who, body, id = GUILD) => send(who, 'guilds', { method: 'PUT', args: { id }, body })
const everything = async () => (await send(null, 'all')).text + (await send(null, 'discovery')).text

const full = i => ({
  frame: at(L.frames, i), plate: at(L.plates, i), badge: at(L.badges, i), effect: at(L.effects, i), border: at(L.borders, i),
  name: { style: at(L.styles, i), font: at(L.fonts, i), a: '#e2b36a', b: '#7FC4B4' }, card: { a: '#c8a96e', b: '#4f6fae' }, tag: GUILD,
})
const pack = i => { const k = at(L.sets, i); return { ...full(i), frame: k, plate: k, effect: k, name: { style: k } } }
const at = (list, i) => Object.keys(list)[i % Object.keys(list).length]
const fullGuild = { tag: { text: '开黑', mark: 'peak', color: '#c8a96e' }, roles: [{ a: '#d9705f', b: '#f0c98a' }, { a: '#5f93d9', b: '#7fe0b8', c: '#b48cf0' }], over: 'role' }
const everyone = Array.from({ length: 12 }, (_, i) => [String(300000000000000000n + BigInt(i)), i % 3 ? full(i) : pack(i / 3)])

// 每条都带 EVIL，样式里出现它就是漏了
const EVIL = [
  'EVILS', '#fff;}EVIL{', '#ffffff;EVIL:1', '#ffffff}EVIL{}', ' #ffffffEVIL', '#ffffff\nEVIL', '#EVIL00', 'red;EVIL', 'url(https://EVIL.example/x)', 'var(--EVIL)', 'rgb(1,2,3)EVIL',
  '"}EVIL{color:red}', "'}EVIL{", '\\22 EVIL', '\\EVIL', '*/EVIL/*', '/*EVIL', '@import "//EVIL"', 'expression(EVIL)', '</style><script>EVIL</script>', '<img src=x onerror=EVIL>', '<!--EVIL-->', '&lt;EVIL',
  'EVIL\u0000', '\u202eEVIL', 'EVIL\u2028', 'gold EVIL', 'pulse;EVIL', '__proto__EVIL', '../../EVIL',
]
// 不带标记、但一样不该收的
const ODD = ['', ' ', '#fff', '#fffffff', '#ffffff ', '#ffffff\n', '#gggggg', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 0, 1, true, [], ['pulse'], ['#ffffff'], {}, { toString: 'pulse' }, 1e21, '”', '。', '：', '😀', '\u3000', '"', '\\', '\n', '}', ';', '开黑开黑开', 'ab c']
const file = path => readFileSync(new URL('easy/' + path, import.meta.url), 'utf8')
const shared = file('looks/looks.css')
const alone = look => L.css([[JIA, look]])
// 这份打扮用到的插画，去掉重复。每张都要在，也不能太大
const art = look => [...new Set([...alone(look).matchAll(/url\("\/easy\/looks\/art\/([\w-]+\.webp)"\)/g)].map(m => m[1]))].sort().map(name => {
  assert.ok(readFileSync(new URL('easy/looks/art/' + name, import.meta.url)).length < 40000, name)
  return name
})
const swap = (x, path, v) => { const y = structuredClone(x); let o = y; for (const k of path.slice(0, -1)) o = o[k]; o[path.at(-1)] = v; return y }
const leaves = (x, path = []) => (x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => leaves(v, [...path, k])) : [path])

test('正常的选择收得下，也写得进样式', async () => {
  disk.clear()
  for (const look of [...Array(4).keys()].map(pack).concat([...Array(12).keys()].map(full))) assert.equal((await put(JIA, look)).status, 204)
  assert.equal((await putGuild(JIA, fullGuild)).status, 204)
  assert.deepEqual(JSON.parse((await send(JIA, 'mine')).text), L.clean(full(11)))
  const text = await everything()
  assert.match(text, /content:"开黑"/); assert.match(text, new RegExp(JIA))
})

test('每个能输入的字段都拒绝注入串', async () => {
  let tried = 0
  for (const [who, sample, give, sift, fields] of [[JIA, full(0), put, L.clean, L.known], [JIA, pack(0), put, L.clean, L.known], [JIA, fullGuild, putGuild, L.cleanGuild, L.guildKnown]]) {
    const paths = [...leaves(sample), ...fields.map(k => [k])]
    assert.deepEqual([...new Set(paths.map(p => p[0]))].sort(), [...fields].sort(), '每个字段都在样本里')
    for (const path of paths) for (const v of [...EVIL, ...ODD]) {
      if (path.join() === 'roles' && Array.isArray(v) && !v.length) continue // 空的身份组列表是正常的：一个都不要
      disk.clear()
      const body = swap(sample, path, v), key = path[0]
      assert.equal(sift(body)[key], undefined, `${path.join('.')} 收下了 ${JSON.stringify(v)}`)
      assert.equal((await give(who, body)).status, 400, `${path.join('.')} 服务器收下了 ${JSON.stringify(v)}`)
      assert.equal(disk.size, 0)
      tried++
    }
  }
  assert.ok(tried > 1000)
})

test('就算坏数据已经在磁盘上，样式里也不出现', async () => {
  for (const [name, sample] of [[`${JIA}.json`, full(3)], [`${JIA}.json`, pack(2)], [`g${GUILD}.json`, fullGuild]])
    for (const path of leaves(sample)) for (const v of EVIL) {
      disk.clear()
      disk.set(`/looks/${YI}.json`, JSON.stringify(full(5))); disk.set(`/looks/g${GUILD}.json`, JSON.stringify(fullGuild))
      disk.set('/looks/' + name, JSON.stringify(swap(sample, path, v)))
      assert.ok(!(await everything()).includes('EVIL'), `${path.join('.')} 漏了 ${JSON.stringify(v)}`)
    }
  disk.clear()
  for (const name of ['EVIL.json', '1"]{EVIL}.json', 'gEVIL.json', `${JIA}.json.new`]) disk.set('/looks/' + name, JSON.stringify(full(1)))
  disk.set(`/looks/${YI}.json`, '不是 JSON EVIL')
  assert.equal((await send(null, 'all')).text, '/* looks.css */\n')
})

test('读不出来的文件不当成没有，不然一存就把原来的盖掉', async () => {
  disk.clear()
  assert.deepEqual(await send(JIA, 'mine'), { status: 200, text: '{}' })
  for (const [name, handler] of [[`${JIA}.json`, 'mine'], [`g${GUILD}.json`, 'guilds']]) {
    disk.set('/looks/' + name, '{"tag":')
    await assert.rejects(send(JIA, handler), SyntaxError)
  }
  await assert.rejects(putGuild(JIA, fullGuild), SyntaxError)
  assert.equal(disk.get(`/looks/g${GUILD}.json`), '{"tag":')
})

test('多出来的字段不存，原型上的名字不算选项', async () => {
  disk.clear()
  assert.equal((await put(JIA, '{"frame":"pulse","EVIL":"x","__proto__":{"plate":"EVIL"},"name":{"style":"solid","font":"sans","a":"#ffffff","b":"#ffffff","EVIL":"x"}}')).status, 204)
  assert.ok(![...disk.values()].join().includes('EVIL'))
  // 套系的名字样式只存名字，跟着交上来的字体和颜色都扔掉
  assert.deepEqual(L.clean({ name: { style: 'neon', font: '}EVIL{', a: 'EVIL', b: { EVIL: 1 } } }), { name: { style: 'neon' } })
  for (const body of ['', '{', '"x"EVIL', 'EVIL']) assert.equal((await put(JIA, body)).status, 400)
  assert.equal((await put(JIA, 'null')).status, 400)
  const many = Array.from({ length: 13 }, () => ({ a: '#ffffff', b: '#ffffff' }))
  assert.equal((await putGuild(JIA, { roles: many })).status, 400)
})

test('只能改自己的，管身份组的人才能改社区的', async () => {
  disk.clear()
  await put(JIA, { frame: 'pulse' })
  assert.equal((await send(YI, 'mine', { method: 'PUT', args: { id: JIA }, body: { id: JIA, frame: 'dots' } })).status, 204)
  assert.equal(disk.get(`/looks/${JIA}.json`), '{"frame":"pulse"}')
  assert.equal(disk.get(`/looks/${YI}.json`), '{"frame":"dots"}')
  assert.equal((await put(null, { frame: 'dots' })).status, 401)
  assert.equal((await put(YI, { tag: OTHER })).status, 403)
  assert.equal((await putGuild(YI, fullGuild)).status, 403)
  assert.equal((await putGuild(JIA, fullGuild, OTHER)).status, 403)
  assert.equal((await putGuild(JIA, fullGuild, '../' + JIA)).status, 403)
  assert.equal((await putGuild(null, fullGuild)).status, 401)
  assert.equal(disk.size, 2)
})

test('谁优先归管理社区的人，标签和渐变归管身份组的人', async () => {
  disk.clear()
  const stored = () => JSON.parse(disk.get(`/looks/g${GUILD}.json`)), { tag, roles } = fullGuild
  assert.equal((await putGuild(JIA, { tag, roles })).status, 204) // 所有者什么都能改
  assert.equal((await putGuild(YI, { tag, roles, over: 'role' })).status, 403)
  assert.equal((await putGuild(DING, { tag, roles, over: 'role' })).status, 403)
  assert.equal((await putGuild(BING, { tag, over: 'role' })).status, 403) // 顺手删了渐变
  assert.equal(stored().over, undefined)
  assert.equal((await putGuild(BING, { tag, roles, over: 'role' })).status, 204)
  assert.equal(stored().over, 'role')
  assert.equal((await putGuild(DING, { roles, over: 'role' })).status, 204)
  assert.equal((await putGuild(DING, { roles })).status, 403)
  assert.deepEqual(stored(), { roles, over: 'role' })
  const [seen] = JSON.parse((await send(BING, 'guilds')).text)
  assert.deepEqual([seen.manage, seen.run], [false, true])
})

test('身份组优先只写给那一个社区，默认什么都不写', () => {
  const dressed = [[JIA, { name: { style: 'astral' } }], [YI, { name: full(0).name }]]
  const plain = L.css(dressed), one = L.css(dressed, [[GUILD, { over: 'role' }], [OTHER, {}]])
  assert.ok(!plain.includes('--bb-fill:none'))
  const added = one.split('\n').filter(x => !plain.includes(x))
  assert.equal(added.length, 1); assert.ok(added[0].includes(GUILD) && !added[0].includes(OTHER))
  assert.equal(L.css([], [[GUILD, { over: 'role' }]]), '') // 没有人有名字样式，就没有谁盖过谁
})

test('没人选的套系不进样式，同一套只写一遍', () => {
  assert.equal(L.css([]), '')
  const plain = alone(full(0))
  for (const k of L.packs) assert.ok(!plain.includes('bb-' + k), k)
  const wear = (n, k) => L.css(Array.from({ length: n }, (_, i) => [String(300000000000000000n + BigInt(i)), { frame: k, plate: k, effect: k, name: { style: k } }]))
  for (const k of L.packs) {
    const one = wear(1, k)
    assert.ok(Buffer.byteLength(wear(25, k)) - Buffer.byteLength(one) <= 25 * 300, k)
    assert.deepEqual(L.packs.filter(x => one.includes(`bb-${x}-`)), [k])
    assert.ok(!/(https?:)?\/\//.test(one.replaceAll('http://www.w3.org/2000/svg', '')), k + ' 里有外部地址')
  }
})

test('一套不超过 5 个颜色，画的时候也只用这几个', () => {
  for (const [k, { colors, frame, plate, effect, title }] of Object.entries(L.sets)) {
    assert.ok(Object.keys(colors).length <= 5, k);
    const used = new Set(JSON.stringify([frame, plate, effect, title]).toLowerCase().match(/(?<=#|%23)[0-9a-f]{6}\b/g))
    assert.deepEqual([...used].filter(c => !Object.keys(colors).some(x => x.toLowerCase() === '#' + c)), [], k)
  }
})

test('图标只认名单里的', async () => {
  const icon = async icon => JSON.parse((await send(null, 'app', { args: { icon } })).text).icons
  assert.equal((await icon('paper'))[0].src, '/easy/looks/icons/paper.png')
  for (const v of [...EVIL, '../x', undefined, ['paper']]) assert.deepEqual(await icon(v), [])
})

test('通话格子上一直挂着的 liveKitSpeakingRing 不算在说话', () => {
  const all = L.css(everyone, [[GUILD, fullGuild]]), any = all.split('[class*="Speaking"]').length
  assert.ok(any > 1)
  assert.equal(all.split('[class*="Speaking"]:where(:not([class*="SpeakingRing"]))').length, any)
})

test('没有循环动画，减少动态效果时不动', () => {
  const all = L.css(everyone, [[GUILD, fullGuild]])
  assert.deepEqual([...new Set(all.match(/animation:[^;}]*infinite[^;}]*/g))], ['animation:bb-breath .9s ease-in-out infinite alternate']) // 只有说话时的呼吸，下面查它
  for (const [k, effect] of Object.entries(L.effects)) for (const m of effect.matchAll(/([^{}]*)\{[^{}]*animation/g))
    assert.match(m[1], /::(before|after)$/, `${k} 动的不是那几层，减少动态效果时停不住`)
  for (const k of L.packs) { // 头像框只有光在动，说话时才呼吸，而且要系统没关动效；特效动的是上面那几层
    const css = alone({ frame: k, effect: k }), [frame] = css.match(/@media\(prefers-reduced-motion:no-preference\)\{html:not\(\.reduced-motion\) &\{&::before\{transition:[^}]*\}&:is\(\[class\*="Speaking"\][^{]*\{animation:bb-breath[^}]*\}/g)
    const rest = css.replace(frame, '')
    assert.ok(!/bb-breath \.|transition/.test(rest), k)
    for (const m of rest.matchAll(/([^{}]*)\{[^{}]*animation:/g)) assert.match(m[1], /::(before|after)$/, k)
    assert.ok(!/animation|transition/.test(alone({ plate: k, name: { style: k } })), k)
  }
  assert.match(all, /@media\(prefers-reduced-motion:reduce\)\{&::before,[^{]*\{animation:none!important\}/)
  for (const [k, style] of Object.entries(L.styles)) if (/transition|animation/.test(style)) assert.match(style, /@media\(prefers-reduced-motion:reduce\)\{&\{transition:none\}\}/, k)
  for (const list of [L.frames, L.borders]) for (const v of Object.values(list)) assert.ok(!/animation|transition/.test(v))
  for (const k in L.plates) assert.ok(!/animation|transition/.test(L.sheen(k)))
  for (const text of [shared, file('looks/style.css')]) assert.ok(!/infinite/.test(text))
})

test('样式的括号是成对的，删掉一款就等于没穿', () => {
  const all = L.css(everyone, [[GUILD, fullGuild]]).replace(/"[^"]*"/g, '')
  for (const [a, b] of ['{}', '()', '[]']) assert.equal(all.split(a).length, all.split(b).length, a + b)
  assert.deepEqual(L.clean({ frame: '删掉的那一款', plate: 'mist' }), { plate: 'mist' })
})

test('有画的铭牌都写了画有多宽，长名字和名字下面那行靠它截断', () => {
  const plain = Object.keys(L.plates).filter(k => !L.plates[k][1])
  for (const plate of [...Object.keys(L.plates), ...L.packs]) assert.equal(/--bb-w:[^;]*\d/.test(alone({ plate })), !plain.includes(plate), plate)
  assert.match(shared, /max-width:[^;]*var\(--bb-room\)/)
  assert.match(shared, /--bb-room:[^;]*var\(--bb-w\)/)
  for (const line of ['dm-item-subtext', 'dm-item-custom-status', 'member-custom-status.content']) assert.match(shared, new RegExp(`${line}"[^{]*\\{[^}]*max-width:[^;}]*var\\(--bb-w`), line)
})

// 成员名单一行 248 宽，名字以外占 52。名字样式最宽的一款每个字 17，连省略号 7 个字是 119，所以画不能超过 77
test('成员名单里每款铭牌的画前面都放得下 6 个汉字', () => {
  const max = +shared.match(/--bb-max: ([\d.]+)/)[1]
  const room = 248 - shared.match(/--bb-rest: (\d+)px/)[1] - 7 * 17 // 这一栏宽 248，6 个汉字加省略号每个 17，剩下的才是画的
  // 375 宽的手机上一行除去内边距是 311，字 16px
  const [, low, rest] = shared.match(/mobile-member-list-item\.member-list-item"\] \{[^}]*--bb-h: (\d+)px; --bb-rest: (\d+)px/), [, high] = shared.match(/mobile-member-list-item\.member-list-item"\]:has[^{]*\{ --bb-h: (\d+)px/)
  const phoneRoom = 311 - rest - 7 * 16
  assert.match(shared, /mobile-member-list-item\.member-name"\][^{]*\{\s*--bb-room/)
  for (const [plate, wide] of [...Object.entries(L.plates).map(([k, v]) => [k, v[2]]), ...L.packs.map(k => [k, L.sets[k].plate.wide])]) {
    if (!wide) continue
    assert.match(alone({ plate }), new RegExp(`--bb-z:min\\(1,var\\(--bb-max,9\\)/${wide}\\)`), plate)
    for (const row of [40, 44]) assert.ok(Math.min(wide, max) * row <= room, plate)
    for (const row of [low, high]) assert.ok(wide * row <= phoneRoom, plate + ' 手机宽度')
    assert.match(alone({ plate }), /mobile-member-list-item\.member-list-item/, plate)
  }
})

test('每一款都有名字和一句说明，没有两款说得一样', () => {
  for (const k of ['plates', 'badges', 'effects', 'borders', 'styles', 'fonts']) {
    assert.deepEqual(Object.keys(names[k]), Object.keys(L[k]), k)
    assert.equal(new Set(Object.values(names[k]).map(([, note]) => note)).size, Object.keys(L[k]).length, k)
  }
  assert.deepEqual(Object.keys(names.icons), L.icons)
  assert.deepEqual(Object.keys(names.faces), fonts)
  // 这几张表在普通脚本里，import 不了，只把那一段对象取出来
  const keys = (path, name) => Object.keys(Function(`return {${file(path).match(new RegExp(`const ${name} = \\{([^]*?)\\n\\};`))[1]}}`)())
  for (const [path, name] of [['style/parts.js', 'frameNames'], ['style/voice.js', 'frames']]) assert.deepEqual(keys(path, name), Object.keys(L.frames), path)
  assert.deepEqual(keys('looks/rings.js', 'tunes'), Object.keys(names.tunes))
  for (const k of ['frames', 'plates', 'effects']) assert.ok(Object.keys(L[k]).length + L.packs.length > 10, k)
  assert.deepEqual(Object.keys(names.packs), [...L.packs, 'plain'])
  for (const k of L.packs) assert.ok(names.packs[k] && L.sets[k].note, k)
})

test('素色里六款用的画都在，没人穿就不写进样式', () => {
  for (const [kind, ones] of [['plate', ['contour', 'beam']], ['effect', ['window', 'rain', 'ripple', 'stars']]])
    for (const k of Object.keys(L[kind + 's'])) assert.deepEqual(art({ [kind]: k }), ones.includes(k) ? [`${kind}-${k}.webp`] : [], k)
})

test('套系用到的插画都在，Windows 应用里写的是完整网址', async () => {
  for (const k of L.packs) assert.deepEqual(art({ frame: k, plate: k, effect: k }), ['frame', 'front', 'plate', 'scene'].map(part => `${part}-${k}.webp`), k)
  disk.clear(); await put(JIA, pack(0))
  const windows = async more => JSON.parse((await send(null, 'discovery', more)).text).app_public.branding.custom_css
  const app = await windows()
  assert.ok(app.includes('url("https://app.example/easy/looks/art/') && !app.includes('url("/easy/'))
  // Host 不像域名（或者没有）就不拼进去
  for (const host of ['x");}*{EVIL', null]) {
    const odd = await windows({ host })
    assert.ok(!odd.includes('EVIL') && !odd.includes('url("https://') && odd.includes('url("/easy/looks/art/'), String(host))
  }
})
