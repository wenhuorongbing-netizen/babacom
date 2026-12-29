// 手机上用手指拖动裁剪窗口里的图片（头像、横幅、社区图标都用这个窗口）。
// Fluxer 的这个窗口只听鼠标，所以把手指的动作换成同样的鼠标动作交给它，位置和边界还是它自己算。
// settings.css 里关掉了这一块的触摸滚动，不然手指一动，浏览器就当成滚动收走了。
// p2p.js 加载它。官方应用不加载我们的脚本。
const BOX = '[data-flx="messaging.image-crop-modal.cropper-container"]'
const PICTURE = '[data-flx="messaging.image-crop-modal.image.mouse-down"]'
const AS_MOUSE = { pointerdown: 'mousedown', pointermove: 'mousemove', pointerup: 'mouseup', pointercancel: 'mouseup' }
let dragging = false
for (const type in AS_MOUSE) addEventListener(type, e => {
  if (e.pointerType !== 'touch' || !e.isPrimary) return // 第二根手指不管，免得图片来回跳
  const picture = type === 'pointerdown' ? e.target.closest?.(BOX)?.querySelector(PICTURE) : null
  if (type === 'pointerdown') dragging = !!picture
  if (!dragging) return
  if (AS_MOUSE[type] === 'mouseup') dragging = false
  ;(picture || window).dispatchEvent(new MouseEvent(AS_MOUSE[type], { bubbles: true, cancelable: true, view: window, clientX: e.clientX, clientY: e.clientY }))
}, true)
