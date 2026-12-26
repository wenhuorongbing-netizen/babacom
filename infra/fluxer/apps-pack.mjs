// 改了小程序以后跑一次：node apps-pack.mjs
// 把每个文件的哈希写进清单，再把所有小程序的名字写进 easy/apps/list.json。
import fs from 'node:fs'
import { createHash } from 'node:crypto'

const apps = new URL('easy/apps/', import.meta.url)
const text = value => JSON.stringify(value, null, 2) + '\n'
// 返回该写的内容：文件 → 文字。测试拿它和现在的比。
export function pack() {
  const out = new Map(), list = {}
  for (const { name: app } of fs.readdirSync(apps, { withFileTypes: true }).filter(d => d.isDirectory())) {
    const dir = new URL(app + '/', apps), at = new URL('manifest.json', dir), m = JSON.parse(fs.readFileSync(at)), files = {}
    const add = (name, url) => { files[name] = createHash('sha256').update(fs.readFileSync(url)).digest('hex') }
    for (const name of fs.readdirSync(dir).filter(n => n !== 'manifest.json').sort()) {
      add(name, new URL(name, dir))
      if (name.endsWith('.js')) for (const [, lib] of fs.readFileSync(new URL(name, dir), 'utf8').matchAll(/from 'app\/(vendor\/[\w.-]+)'/g)) add(lib, new URL('../' + lib, apps))
    }
    out.set(at, text({ ...m, files }))
    list[app] = m.choices
  }
  return out.set(new URL('list.json', apps), text(list))
}
if (import.meta.main) for (const [url, words] of pack()) fs.writeFileSync(url, words)
