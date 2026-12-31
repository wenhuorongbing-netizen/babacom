// 大家能挑的字体，界面的和名字的，都在我们自己的服务器上，所以谁看都一样。文件由 fonts.mjs 取。
// 界面字体归 font.js 管，名字的归 looks/looks.js 管，这里只管下载。
export const base = '/easy/fonts/v1/' // 浏览器会存一年。换了里面的文件，就改成 v2
export const family = k => `"BabaCom ${k}"`

// 多数字体按字分成很多小块，屏幕上出现哪个字才下哪一块。没取到就去掉，下次再取。
const sheets = {}
export const sheet = k => sheets[k] ??= new Promise((done, fail) => {
  const link = document.createElement('link')
  const onerror = () => { link.remove(); delete sheets[k]; fail(new Error('css')) }
  document.head.append(Object.assign(link, { rel: 'stylesheet', href: `${base}${k}/font.css`, onload: done, onerror }))
})
// 一段样式里写到了哪几款
export const named = css => [...new Set(Array.from(css.matchAll(/"BabaCom (\w+)"/g), m => m[1]))]
// 把它们都取来。有一款没取到就报错，别的照常
export const use = css => Promise.all(named(css).map(sheet))
