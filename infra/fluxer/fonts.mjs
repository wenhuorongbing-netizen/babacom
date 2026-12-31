// 取大家能挑的字体，界面的和名字的，放进 easy/fonts/。在 infra/fluxer 里执行：node fonts.mjs
// 字体不入仓（约 30 MB），传 easy/ 到服务器之前先取一次。版本和哈希都写死，对不上就不要。
// 都是 OFL 1.1 许可，可以放到网站上给人用，许可文件跟着一起放。
// 加一款：下面加一行。给界面用，在 easy/font.js 的 fonts 和 easy/looks/names.js 的 faces 各加一个；给名字用，在 easy/looks/looks.js 和 names.js 的 fonts 各加一个。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { base } from './easy/letters.js'

export const packs = {
  wenkai: ['lxgw-wenkai-screen-webfont', '1.7.0', 'lxgwwenkaigbscreen.css', 'OFL.txt', 'xvfF4V26Mb335xKg3uxljz+V2nq4F5ek0ku9pmyKgT0Dzo/d2rHi7WpnqgvM9mlXAcAKOrxrcDmUZiIs/ZQ9bQ=='],
  smiley: ['@fontsource/smiley-sans', '6.0.3', 'index.css', 'LICENSE', '1L6BW2wUQS/Pbmu8ecHqZs2AyDrUaPw0E8Ib5PxWIqBi3stcDHoGFeDkX0rbln/lZvazj41sGVhplBek95DMgw=='],
  marker: ['@fontsource/lxgw-marker-gothic', '6.0.1', 'index.css', 'LICENSE', 'ksWwsM8kLP8DMvbd3JUMMma+IDxCkqTZHeXjzeGzgDaDyniWDi2V24fL0YNH7KqZOQJXldMaUY+acqa/l7sAiw=='],
  kuaile: ['@fontsource/zcool-kuaile', '6.0.1', 'index.css', 'LICENSE', 'GjpGrFVNj29hBJOqH/tv10yDqUeZQqiYCQwpB9dJqjyDMgdgZV7A2DB1utbK7YPdrytyyKo27U2U2Iq0oGe5iw=='],
  xiaowei: ['@fontsource/zcool-xiaowei', '6.0.1', 'index.css', 'LICENSE', 'BG8H9UH7XNa8C6ZyGklyL2/a5ojrsx1D0a8LPRgUP6GCcRlpOzIFJm5P5jEJtf4JP3wynv0/pWcLpJFWQ46YOQ=='],
  huangyou: ['@fontsource/zcool-qingke-huangyou', '6.0.1', 'index.css', 'LICENSE', 'j3FgTdHYbShKGUE+V2I0iCKbceg2kfT9cpeQU5JA5QOOLUz7VHBpiJeTXQTZ+0t41TomgsZ7mhEeRQOZcjeCPw=='],
  songti: ['@fontsource/noto-serif-sc', '6.0.1', '500.css', 'LICENSE', '2KFXOPnI6fZhP4bJmp7zOerN4Drdl1vVD4NCIDjeVtVikgvQL7KPSzLaR/kYfREgMQj0bLthJxGqU6eX7QyTjQ=='],
  // 下面的只给名字用
  kaishu: ['@fontsource/ma-shan-zheng', '6.0.1', 'index.css', 'LICENSE', '1x3mEmhbfpYTJGXmvFp+9RmmmZd5Dq+JMjdJN4Pccs/d9hsaKKXwFWtqMux4BrSJuKGoafSqPOCHnvCegFcvVg=='],
  xingshu: ['@fontsource/zhi-mang-xing', '6.0.1', 'index.css', 'LICENSE', 'U7MTcn3Rs/Pnl/ejcKoeicsNZwDhaF/ul6W/T6J8KxKWOyzDUGlO9enUp3aIyITrfy9k9p9yn5uuVVoo/4gzrA=='],
  pixel: ['@fontsource/fusion-pixel-12px-proportional-sc', '6.0.2', 'index.css', 'LICENSE', 'HtM1fRWe+7JJAGjSyB9fZbLKRofCoeozhHYP/p1DUOM8QD/fxEJkKrtXOCVtZCH64MWtaUAof+BZdWsSsWl4AA=='],
  mono: ['@fontsource/jetbrains-mono', '6.0.2', 'index.css', 'LICENSE', 'aXZcShfPkEzCVVQ5qytl3U+IpYH70vXWp7Cw9BNW3fjpUG+6euNo+kmub1sE/wBV6iNXe07/1HbqFSXIzJYu2Q=='],
  orbitron: ['@fontsource/orbitron', '6.0.0', 'index.css', 'LICENSE', 'qoNugjQwOriIAuvUVwBblw3xaxKCUHbLDGVVubLgc284pJxye74LJDR8dZ6tnIV2jSMDtTUhFT4zDlU37GHizg=='],
  arcade: ['@fontsource/press-start-2p', '6.0.1', 'index.css', 'LICENSE', 'yxBVthCbeA96Zxu08Svc4dfqd8Ux5TCH1SfOBxQF2H7XIF8AQTpm1iudS12dFKHfJHB9LaEZOLE7AfyVsZXX3g=='],
  bebas: ['@fontsource/bebas-neue', '6.0.1', 'index.css', 'LICENSE', 'qZNDN7TWMmv1gmuhk4d3gHo3HKaXQZbeN0NseGuSG5a1b2YRwoE7F+A5qroXwbCNCrI71iLOQagbNyYpGWRkow=='],
  pacifico: ['@fontsource/pacifico', '6.0.2', 'index.css', 'LICENSE', 'WhtclWOUW7b2leOq9PuFuPZGsvRkbsGwpUFSe6XZP1oqZBzsFk1z1k1Hdn72Qnz4uaSlYqqyDsyYtuxWdvQg/w=='],
}

// 只留文件和它管哪些字。表情留给 Fluxer 画。得意黑本来就是斜的，要写成 normal，不然平常的字用不上它。
// 街机的英文比别的宽一倍，名字放不下，缩小一点。
export function restyle(k, css) {
  const size = k === 'arcade' ? 'size-adjust:75%;' : ''
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].flatMap(([, rule]) => {
    const file = rule.match(/url\(['"]?\.\/files\/([\w.-]+\.woff2)/)[1]
    const range = rule.match(/unicode-range:([^;]+)/i)[1].split(',').map(r => r.trim()).filter(r => !/^U\+1F/i.test(r))
    return range.length ? [`@font-face{font-family:"BabaCom ${k}";src:url(${file})format("woff2");font-weight:400;font-style:normal;font-display:swap;${size}unicode-range:${range.join()}}`] : []
  }).join('\n') + '\n'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('.' + base, import.meta.url))
  await Promise.all(Object.entries(packs).map(async ([k, [name, version, css, licence, hash]]) => {
    const r = await fetch(`https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`)
    const data = Buffer.from(await r.arrayBuffer())
    if (createHash('sha512').update(data).digest('base64') !== hash) throw Error(`${name} ${version} 的哈希对不上，HTTP ${r.status}`)
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'babacom-font-')), from = path.join(tmp, 'package'), to = path.join(root, k)
    execFileSync('tar', ['-xzf', '-'], { cwd: tmp, input: data })
    const weigh = f => fs.statSync(path.join(from, 'files', f)).size
    // 超过 1 MB 的块不要：里面都是生僻字和符号，名字里碰上一个就要大家下几兆。那些字用系统的
    const text = restyle(k, fs.readFileSync(path.join(from, css), 'utf8')).split('\n').filter(rule => !rule || weigh(rule.match(/url\(([^)]+)/)[1]) < 1e6).join('\n')
    fs.rmSync(to, { recursive: true, force: true })
    fs.mkdirSync(to, { recursive: true })
    let size = 0
    for (const [, f] of text.matchAll(/url\(([^)]+)\)/g)) { fs.copyFileSync(path.join(from, 'files', f), path.join(to, f)); size += weigh(f) }
    fs.copyFileSync(path.join(from, licence), path.join(to, 'OFL.txt'))
    fs.writeFileSync(path.join(to, 'font.css'), text)
    fs.rmSync(tmp, { recursive: true })
    console.log(k, text.split('\n').length - 1, '个文件', (size / 1e6).toFixed(1), 'MB')
  }))
}
