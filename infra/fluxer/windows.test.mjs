// Windows 壳的发版信息对不对得上。zip 不入仓，本机放了才比哈希。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
const read = path => fs.readFileSync(new URL(path, import.meta.url))
const [version, page, sha256, bytes] = read('easy/windows.txt').toString().split('\n')

test('windows.txt 的版本和 Program.cs 一样，四行都在', () => {
  assert.equal(version, read('../apps/windows/Program.cs').toString().match(/^\[assembly: AssemblyVersion\("(.+)"\)\]/m)[1])
  assert.equal(page, 'https://app.beidi.games/easy/windows/')
  assert.match(sha256, /^[0-9a-f]{64}$/)
  assert.match(bytes, /^[1-9]\d*$/)
})

const zip = 'easy/windows/BabaCom.zip'
test('要上传的 zip 就是 windows.txt 写的那一份', { skip: !fs.existsSync(new URL(zip, import.meta.url)) && '本机没有 zip' }, () => {
  assert.equal(createHash('sha256').update(read(zip)).digest('hex'), sha256)
  assert.equal(read(zip).length, +bytes)
})
