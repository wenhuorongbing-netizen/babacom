// 字体的测试：node --test font.test.mjs
// 字换没换、Fluxer 认不认，要在测试站上看。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fonts, read } from './easy/font.js'
import { base, named } from './easy/letters.js'
import { fonts as forNames, sets, add, css, packs as styles } from './easy/looks/looks.js'
import { packs, restyle } from './fonts.mjs'

test('cookie 里只认清单里的字体和自己的那份', () => {
  assert.equal(read('a=1; bb_font=wenkai; b=2'), 'wenkai')
  assert.equal(read('bb_font=mine'), 'mine')
  for (const bad of ['', 'bb_font=', 'bb_font=nope', 'bb_font=../x', 'xbb_font=wenkai', 'bb_font=toString']) assert.equal(read(bad), undefined, bad)
})
test('能挑的每一款都写了从哪里取，取来的每一款都有人用', async () => {
  for (const k of styles) add(k, (await import(`./easy/looks/sets/${k}.js`)).default)
  const used = named(Object.values(forNames).join() + Object.values(sets).map(s => s.title.font).join())
  assert.deepEqual([...new Set([...fonts, ...used])].sort(), Object.keys(packs).sort())
})
test('名字的字体：每一款都先用我们自己的文件，不描粗', () => {
  for (const [k, font] of Object.entries(forNames)) {
    if (k === 'sans') continue
    assert.match(font, /^"BabaCom \w+",/, k)
    const text = css([['1', { name: { style: 'solid', font: k, a: '#ffffff', b: '#ffffff' } }]])
    assert.deepEqual(named(text), named(font), k)
    assert.match(text, /font-synthesis:none/, k)
  }
})
test('在 Fluxer 里取名字的字体：取不到时不会一直重试，过一分钟再取', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let style = '"BabaCom orbitron","BabaCom huangyou"', changed, asked = [], on = false
  const head = { append(l) { asked.push(l.href); setImmediate(() => { if (on) l.onload(); else { l.onerror(); changed() } }) } }
  const fake = { document: { head, cookie: '', getElementById: () => ({ textContent: style }), createElement: () => ({ remove() {} }), documentElement: { style: { removeProperty() {} } } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }), BroadcastChannel: class {}, MutationObserver: class { constructor(f) { changed = f } observe() {} } }
  const before = Object.keys(fake).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
  for (const k in fake) Object.defineProperty(globalThis, k, { value: fake[k], configurable: true })
  t.after(() => { for (const [k, d] of before) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k] })
  const wait = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate) }
  await import('./easy/font.js?page')
  await wait()
  assert.deepEqual(asked, ['orbitron', 'huangyou'].map(k => `${base}${k}/font.css`))
  t.mock.timers.tick(60000); on = true; changed(); await wait()
  assert.equal(asked.length, 4)
  changed(); await wait()
  assert.equal(asked.length, 4) // 样式没变，不再取
  style += '"BabaCom pixel"'; changed(); await wait()
  assert.equal(asked.length, 5) // 只取多出来的那一款
})
test('样式：斜体写成平常的，表情不管，没有字的块去掉', () => {
  const rule = (file, range) => `@font-face {\n font-family: 'X'; font-style: italic; src: url(./files/${file}) format(woff2); unicode-range: ${range};\n}\n`
  assert.equal(restyle('smiley', rule('a.woff2', 'U+20, U+4E00-4E0F,U+1f600') + rule('b.woff2', 'U+1F1E9-1F1F5')),
    '@font-face{font-family:"BabaCom smiley";src:url(a.woff2)format("woff2");font-weight:400;font-style:normal;font-display:swap;unicode-range:U+20,U+4E00-4E0F}\n')
})
const here = new URL('./easy/fonts/' + base.split('/').at(-2) + '/', import.meta.url)
test('取来的文件一个不少，常用字都有，许可文件也在', { skip: !fs.existsSync(here) && '还没取，先执行 node fonts.mjs' }, () => {
  const gb = new TextDecoder('gb18030'), common = []
  for (let a = 0xB0; a < 0xD8; a++) for (let b = 0xA1; b < 0xFF; b++) { const c = gb.decode(Uint8Array.of(a, b)); if (/^\p{Script=Han}$/u.test(c)) common.push(c.codePointAt(0)) }
  assert.equal(common.length, 3755)
  const latin = ['mono', 'orbitron', 'arcade', 'bebas', 'pacifico'] // 只有英文的
  for (const k in packs) {
    const css = fs.readFileSync(new URL(k + '/font.css', here), 'utf8')
    for (const [, f] of css.matchAll(/url\(([^)]+)\)/g)) assert.equal(fs.readFileSync(new URL(`${k}/${f}`, here)).subarray(0, 4).toString(), 'wOF2', f)
    const has = [...css.matchAll(/unicode-range:([^}]+)/g)].flatMap(m => m[1].split(',')).map(r => r.slice(2).split('-').map(x => parseInt(x, 16)))
    if (!latin.includes(k)) assert.deepEqual(common.filter(c => !has.some(([a, b = a]) => a <= c && c <= b)), [], k)
    assert.match(fs.readFileSync(new URL(k + '/OFL.txt', here), 'utf8'), /SIL Open Font License,\s+Version 1\.1/i, k)
  }
})
