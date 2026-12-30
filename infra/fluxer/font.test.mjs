// 界面字体的测试：node --test font.test.mjs
// 字换没换、Fluxer 认不认，要在测试站上看。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fonts, base, read } from './easy/font.js'
import { packs, restyle } from './fonts.mjs'

test('cookie 里只认清单里的字体和自己的那份', () => {
  assert.equal(read('a=1; bb_font=wenkai; b=2'), 'wenkai')
  assert.equal(read('bb_font=mine'), 'mine')
  for (const bad of ['', 'bb_font=', 'bb_font=nope', 'bb_font=../x', 'xbb_font=wenkai', 'bb_font=toString']) assert.equal(read(bad), undefined, bad)
})
test('能挑的每一款都写了从哪里取', () => { assert.deepEqual(Object.keys(packs), fonts) })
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
  for (const k of fonts) {
    const css = fs.readFileSync(new URL(k + '/font.css', here), 'utf8')
    for (const [, f] of css.matchAll(/url\(([^)]+)\)/g)) assert.equal(fs.readFileSync(new URL(`${k}/${f}`, here)).subarray(0, 4).toString(), 'wOF2', f)
    const has = [...css.matchAll(/unicode-range:([^}]+)/g)].flatMap(m => m[1].split(',')).map(r => r.slice(2).split('-').map(x => parseInt(x, 16)))
    assert.deepEqual(common.filter(c => !has.some(([a, b = a]) => a <= c && c <= b)), [], k)
    assert.match(fs.readFileSync(new URL(k + '/OFL.txt', here), 'utf8'), /SIL Open Font License, Version 1\.1/i, k)
  }
})
