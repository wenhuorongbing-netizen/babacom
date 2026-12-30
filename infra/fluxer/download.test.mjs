// 下载页和它连着的两页：链接都要通，设置和登录页里要进得来。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const at = path => new URL(path, new URL('easy/', import.meta.url))
const read = path => fs.readFileSync(at(path), 'utf8')
const later = /\/BabaCom(-Setup\.exe|\.zip|\.apk)$/ // 不入仓，发版时才上传

for (const page of ['download', 'windows', 'android']) test(`${page} 页里的相对链接都有文件`, () => {
  for (const [, link] of read(`${page}/index.html`).matchAll(/(?:href|src)="([^"/#:][^":]*)"/g)) {
    const url = new URL(link, at(`${page}/`))
    if (!later.test(url.pathname)) assert.ok(fs.existsSync(link.endsWith('/') ? new URL('index.html', url) : url), link)
  }
})

test('四种设备各有一块，下载链接指向两个安装包', () => {
  const html = read('download/index.html'), js = read('download/page.js')
  for (const id of ['windows', 'android', 'iphone', 'web']) {
    assert.ok(html.includes(`<li id="${id}">`), id)
    assert.ok(js.includes(`'${id}'`), id)
  }
  for (const file of ['../windows/BabaCom-Setup.exe', '../android/BabaCom.apk']) assert.ok(html.includes(`href="${file}" download`), file)
})

test('设置、侧栏和登录页都通到下载页', () => {
  const settings = read('settings.js')
  assert.match(settings, /download: \['下载应用'/)
  assert.ok(settings.includes("show('download')"))
  assert.ok(read('login.js').includes("'/easy/download/'"))
})
