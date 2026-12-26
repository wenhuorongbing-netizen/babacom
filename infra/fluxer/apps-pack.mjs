// 改了小程序以后跑一次：node apps-pack.mjs
// 把每个文件的哈希、大小和先后写进清单，再把所有小程序的种类和名字写进 easy/apps/list.json。
import fs from 'node:fs'
import { createHash } from 'node:crypto'

const here = new URL('easy/apps/', import.meta.url)
const text = value => JSON.stringify(value, null, 2) + '\n'
const FIRST = /\.(html?|css|m?js|woff2?|ttf|otf|eot)$/i
const path = (url, from = '') => URL.parse(url, 'http://x/' + from)?.pathname
// 一个小程序目录里的文件（连子目录）和它用到的共用库 → '哈希 大小'，打开以后才下的再加 ' later'。
// later 是清单里写的几个开头。代码、字体、样式和样式里用到的图不算在内，总是先下。
export function hashes(dir, later = []) {
  const files = {}
  const all = fs.readdirSync(dir, { recursive: true }).map(n => n.replaceAll('\\', '/')).filter(n => n !== 'manifest.json' && fs.statSync(new URL(n, dir)).isFile()).sort()
  const used = new Set(all.filter(n => /\.(css|html?)$/i.test(n)).flatMap(n => [...fs.readFileSync(new URL(n, dir), 'utf8').matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)].map(m => path(m[2], n))))
  const add = (name, url) => {
    const body = fs.readFileSync(url), late = later.some(p => name.startsWith(p)) && !FIRST.test(name) && !used.has(path(name))
    files[name] = `${createHash('sha256').update(body).digest('hex')} ${body.length}${late ? ' later' : ''}`
  }
  for (const name of all) {
    add(name, new URL(name, dir))
    if (name.endsWith('.js')) for (const [, lib] of fs.readFileSync(new URL(name, dir), 'utf8').matchAll(/from 'app\/(vendor\/[\w.-]+)'/g)) add(lib, new URL('../' + lib, here))
  }
  return files
}
// 旧房间靠以前各版的规则才打得开，少一份就不给打包
export function whole({ rules = 1, old = [] }, files) {
  if (old.length !== rules - 1 || old.some(f => !files[f])) throw Error(`rules 是 ${rules}，old 里要有前 ${rules - 1} 版的规则，一版一个文件`)
  return files
}
// 返回该写的内容：文件 → 文字。测试拿它和现在的比。
export function pack(apps = here) {
  const out = new Map(), list = {}
  for (const { name: app } of fs.readdirSync(apps, { withFileTypes: true }).filter(d => d.isDirectory())) {
    const dir = new URL(app + '/', apps), at = new URL('manifest.json', dir), m = JSON.parse(fs.readFileSync(at))
    if (m.later && m.kind !== 'solo') throw Error(app + '：later 只有 solo 能用')
    // 别人的游戏不入仓，在 game/ 里。没取下来，就照清单里原来的写
    const kept = fs.existsSync(new URL('game/', dir)) ? [] : Object.entries(m.files ?? {}).filter(([n]) => n.startsWith('game/'))
    if (kept.length) console.log(`${app}：没有 game/，那 ${kept.length} 个文件照清单里原来的写。取法见 docs/apps.md`)
    out.set(at, text({ ...m, files: whole(m, { ...Object.fromEntries(kept), ...hashes(dir, m.later) }) }))
    list[app] = { kind: m.kind, choices: m.choices }
  }
  return out.set(new URL('list.json', apps), text(list))
}
if (import.meta.main) for (const [url, words] of pack()) fs.writeFileSync(url, words)
