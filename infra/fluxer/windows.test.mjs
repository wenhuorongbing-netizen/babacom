// Windows 壳的发版信息对不对得上。zip 和安装程序不入仓，本机放了才比哈希。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash, createPublicKey, verify } from 'node:crypto'
const read = path => fs.readFileSync(new URL(path, import.meta.url))
const [version, page, sha256, bytes, signature, setupSha256, setupBytes] = read('easy/windows.txt').toString().split('\n')

const source = read('../apps/windows/Program.cs').toString()
test('windows.txt 的版本和 Program.cs 一样，七行都在', () => {
  assert.equal(version, source.match(/^\[assembly: AssemblyVersion\("(.+)"\)\]/m)[1])
  assert.equal(page, 'https://app.beidi.games/easy/windows/')
  for (const hash of [sha256, setupSha256]) assert.match(hash, /^[0-9a-f]{64}$/)
  for (const size of [bytes, setupBytes]) assert.match(size, /^[1-9]\d*$/)
})

// 没签名的，朋友的应用不会自己换
test('windows.txt 签过名，壳里的公钥认得', () => {
  const xy = Buffer.from(source.match(/PublicKey = "(.+)"/)[1], 'base64'), b64 = b => b.toString('base64url')
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(xy.subarray(0, 32)), y: b64(xy.subarray(32)) } })
  assert.ok(signature, '还没签名，见 infra/apps/windows/README.md 的“发新版”')
  assert.ok(verify('sha256', `BabaCom Windows\n${version}\n${sha256}\n${bytes}`, { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64')))
})

for (const [name, hash, size] of [['BabaCom.zip', sha256, bytes], ['BabaCom-Setup.exe', setupSha256, setupBytes]]) {
  const file = 'easy/windows/' + name
  test(`要上传的 ${name} 就是 windows.txt 写的那一份`, { skip: !fs.existsSync(new URL(file, import.meta.url)) && '本机没有' }, () => {
    assert.equal(createHash('sha256').update(read(file)).digest('hex'), hash)
    assert.equal(read(file).length, +size)
  })
}
