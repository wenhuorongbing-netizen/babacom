// 认出这台设备，把它那一块挪到最前。版本和字节数只写在 ../windows.txt 和 ../android.txt。
import('../font.js').catch(() => {}) // 自己挑的界面字体，和聊天里一样
const ua = navigator.userAgent
// iPad 说自己是 Mac，但 Mac 没有触摸屏
const here = /Windows/.test(ua) ? 'windows' : /Android/.test(ua) ? 'android' : /iPhone|iPad/.test(ua) || /Mac/.test(ua) && navigator.maxTouchPoints > 1 ? 'iphone' : 'web'
const mine = document.getElementById(here)
mine.classList.add('mine')
mine.parentElement.prepend(mine) // 按 Tab 和读屏的顺序也跟着变
for (const a of document.querySelectorAll('.get')) a.classList.add(mine.contains(a) ? 'main' : 'ghost')
for (const name of ['windows', 'android']) fetch(`../${name}.txt`).then(r => r.text()).then(text => {
  const [version, page, ...rest] = text.split('\n'), [sha256, bytes] = rest.slice(name === 'windows' ? 3 : 0), about = document.querySelector(`#${name} .about span`)
  if (/^[0-9a-f]{64}$/.test(sha256)) about.textContent = ` · ${Math.ceil(bytes / 1024)} KB · ${version} 版`
  else if (version && !page) { // 只有第一行，就是还没有能发的安装包
    about.textContent = ' · 还没有安装包'
    document.querySelector(`#${name} .get`).hidden = true
  }
}).catch(() => {}) // 读不到就不写，照样能下载
