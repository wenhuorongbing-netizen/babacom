import('../font.js').catch(() => {}) // 自己挑的界面字体，和聊天里一样
// 版本、哈希和字节数只写在 ../windows.txt，壳看有没有新版本也读它。
if (!/Windows/.test(navigator.userAgent)) {
  document.querySelector('#other').hidden = false
  document.querySelector('#get').className = 'ghost'
}
const about = document.querySelector('#about'), hash = document.querySelector('#hash')
fetch('../windows.txt').then(r => r.text()).then(text => {
  const [version, , , , , sha256, bytes] = text.split('\n')
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw 0
  about.textContent = `Windows 10 和 11 能用 · ${Math.ceil(bytes / 1024)} KB · ${version} 版`
  hash.textContent = sha256
}).catch(() => { about.textContent = hash.textContent = '没读到，刷新一下再看' })
