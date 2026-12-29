// 手机上用手指拖动裁剪窗口里的图片（头像、横幅、社区图标都用这个窗口）。
// Fluxer 的这个窗口只听鼠标，所以把手指的动作换成同样的鼠标动作交给它，位置和边界还是它自己算。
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
// 图片框里不滚动页面。只挂在这个框上，别处滑动不受影响。
// 不用 touch-action: none：那样快速一甩之后，第一下点“保存”会被浏览器吃掉
const stay = e => { if (e.cancelable) e.preventDefault() }
document.addEventListener('load', e => {
  if (e.target.matches?.(PICTURE)) e.target.closest(BOX)?.addEventListener('touchmove', stay, { passive: false })
}, true)
