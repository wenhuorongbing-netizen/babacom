import('../font.js').catch(() => {}) // 自己挑的界面字体，和聊天里一样
// 版本、哈希和字节数只写在 ../android.txt，壳看有没有新版本也读它。只有第一行，就是还没有能发的安装包。
const $ = id => document.getElementById(id), get = $('get'), about = $('about'), hash = $('hash')
const instead = text => {
  $('other').hidden = false
  $('other').firstElementChild.textContent = text
  get.className = 'ghost'
}
if (!/Android/.test(navigator.userAgent)) instead('这是装在安卓手机上的，这台设备装不了。在这里用网页版就行。')
fetch('../android.txt').then(r => r.text()).then(text => {
  const [, page, sha256, bytes] = text.split('\n')
  if (!page) {
    instead('安装包还没做好，先用网页版。')
    get.hidden = true
    hash.textContent = about.textContent = '还没有安装包'
    return
  }
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw 0
  about.textContent = `安卓 8 以上能用 · APK · ${Math.ceil(bytes / 1024)} KB · ${text.split('\n')[0]} 版`
  hash.textContent = sha256
}).catch(() => { about.textContent = hash.textContent = '没读到，刷新一下再看' })
