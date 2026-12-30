// 认出这台设备，把它那一块挪到最前。版本和字节数只写在 ../windows.txt 和 ../android.txt。
const ua = navigator.userAgent
// iPad 说自己是 Mac，但 Mac 没有触摸屏
const here = /Windows/.test(ua) ? 'windows' : /Android/.test(ua) ? 'android' : /iPhone|iPad/.test(ua) || /Mac/.test(ua) && navigator.maxTouchPoints > 1 ? 'iphone' : 'web'
const mine = document.getElementById(here)
mine.classList.add('mine')
mine.parentElement.prepend(mine) // 按 Tab 和读屏的顺序也跟着变
for (const a of document.querySelectorAll('.get')) a.classList.add(mine.contains(a) ? 'main' : 'ghost')
for (const name of ['windows', 'android']) fetch(`../${name}.txt`).then(r => r.text()).then(text => {
  const [version, , sha256, bytes] = text.split('\n')
  if (/^[0-9a-f]{64}$/.test(sha256)) document.querySelector(`#${name} .about span`).textContent = ` · ${Math.ceil(bytes / 1024)} KB · ${version} 版`
}).catch(() => {}) // 读不到就不写，照样能下载
