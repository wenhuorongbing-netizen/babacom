// 改了小程序以后跑一次：node apps-pack.mjs
// 把每个文件的哈希写进清单，再把所有小程序的种类和名字写进 easy/apps/list.json。
import fs from 'node:fs'
import { createHash } from 'node:crypto'

const apps = new URL('easy/apps/', import.meta.url)
const text = value => JSON.stringify(value, null, 2) + '\n'
// 一个小程序目录里的文件（连子目录）和它用到的共用库 → 哈希
export function hashes(dir) {
  const files = {}
  const add = (name, url) => { files[name] = createHash('sha256').update(fs.readFileSync(url)).digest('hex') }
  const all = fs.readdirSync(dir, { recursive: true }).map(n => n.replaceAll('\\', '/'))
  for (const name of all.filter(n => n !== 'manifest.json' && fs.statSync(new URL(n, dir)).isFile()).sort()) {
    add(name, new URL(name, dir))
    if (name.endsWith('.js')) for (const [, lib] of fs.readFileSync(new URL(name, dir), 'utf8').matchAll(/from 'app\/(vendor\/[\w.-]+)'/g)) add(lib, new URL('../' + lib, apps))
  }
  return files
}
// 旧房间靠以前各版的规则才打得开，少一份就不给打包
export function whole({ rules = 1, old = [] }, files) {
  if (old.length !== rules - 1 || old.some(f => !files[f])) throw Error(`rules 是 ${rules}，old 里要有前 ${rules - 1} 版的规则，一版一个文件`)
  return files
}
// 返回该写的内容：文件 → 文字。测试拿它和现在的比。
export function pack() {
  const out = new Map(), list = {}
  for (const { name: app } of fs.readdirSync(apps, { withFileTypes: true }).filter(d => d.isDirectory())) {
    const dir = new URL(app + '/', apps), at = new URL('manifest.json', dir), m = JSON.parse(fs.readFileSync(at))
    out.set(at, text({ ...m, files: whole(m, hashes(dir)) }))
    list[app] = { kind: m.kind, choices: m.choices }
  }
  return out.set(new URL('list.json', apps), text(list))
}
if (import.meta.main) for (const [url, words] of pack()) fs.writeFileSync(url, words)
