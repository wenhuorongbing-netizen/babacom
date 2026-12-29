// 安卓壳的发版信息对不对得上。APK 不入仓，本机放了才比哈希。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
const read = path => fs.readFileSync(new URL(path, import.meta.url))
const [version, page, sha256, bytes] = read('easy/android.txt').toString().split('\n')

test('android.txt 的版本和 build.sh 一样；写了下载页就四行都在', () => {
  assert.equal(version, read('../apps/android/build.sh').toString().match(/^version=(\S+)/m)[1])
  if (!page) return // 还没有签好名的包，只有版本号
  assert.equal(page, 'https://app.beidi.games/easy/android/')
  assert.match(sha256, /^[0-9a-f]{64}$/)
  assert.match(bytes, /^[1-9]\d*$/)
})

const apk = 'easy/android/BabaCom.apk'
test('要上传的 APK 就是 android.txt 写的那一份', { skip: !fs.existsSync(new URL(apk, import.meta.url)) && '本机没有 APK' }, () => {
  assert.equal(createHash('sha256').update(read(apk)).digest('hex'), sha256)
  assert.equal(read(apk).length, +bytes)
})
