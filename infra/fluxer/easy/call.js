// 通话时的“音效”按钮。电脑上在左下角通话面板里，点开是一个小窗，开着就能一直按；手机上在通话画面底部，点开是整页。
// 小窗里就是 sounds/ 那个网页。p2p.js 加载它。它没加载，或者 Fluxer 改了通话面板，音效板照常从设置里进。
import { h } from './apps/shell.js'
import { frame, onPhone } from './settings.js'

const $ = (name, from = document) => from.querySelector(`[data-flx="${name}"]`)
const STATUS = 'voice.voice-connection-status.voice-connection-status-inner.'
const HORN = 'M155.5 24.8a8 8 0 0 0-8.4.9L77.3 80H32a16 16 0 0 0-16 16v64a16 16 0 0 0 16 16h45.3l69.8 54.3A8 8 0 0 0 160 224V32a8 8 0 0 0-4.5-7.2ZM184 96h16v64h-16zM216 72h16v112h-16z'

let dock
function shut() {
  const on = dock?.contains(document.activeElement)
  dock?.remove()
  dock = null
  const b = document.querySelector('#bb-call button')
  if (b) b.ariaExpanded = false
  if (on) b?.focus()
}
// 贴在通话面板上面，和它一样宽。窗口矮了就跟着矮，不超出屏幕
function open(button) {
  if (dock) return shut()
  const { left, top, width } = $(STATUS + 'voice-connection-container').getBoundingClientRect(), bottom = innerHeight - top + 8
  const close = h('button', { type: 'button', ariaLabel: '关掉音效板', onclick: shut })
  close.innerHTML = '<svg viewBox="0 0 256 256" aria-hidden="true"><path d="m139 128 63 63-11 11-63-63-63 63-11-11 63-63-63-63 11-11 63 63 63-63 11 11Z"/></svg>'
  dock = h('div', { id: 'bb-dock', role: 'dialog', ariaLabel: '音效板' }, h('div', { className: 'bb-head' }, close, h('h1', {}, '音效板')), frame('sounds', '', true, shut))
  Object.assign(dock.style, { left: `${left}px`, bottom: `${bottom}px`, width: `${Math.max(width, 340)}px`, height: `min(480px, calc(100vh - ${bottom + 8}px))` })
  document.body.append(dock)
  button.ariaExpanded = true
}
function button(onclick) {
  const b = h('button', { type: 'button', onclick })
  b.innerHTML = `<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="${HORN}"/></svg>音效`
  return b
}
// Fluxer 重画面板时会把我们的一行丢掉，所以每次都看一眼，已经在的不动
function put() {
  const panel = $(STATUS + 'voice-connection-container'), bar = !panel && $('voice.compact-voice-call-view.compact-voice-call-view-inner.control-bar-section')
  if (dock && !panel) shut() // 挂断了
  const media = panel && $(STATUS + 'media-section', panel), at = media ? panel : !$('app.user-area.user-area-inner.control-button.settings-click') && bar
  if (!at || at.querySelector('#bb-call')) return
  const row = h('div', { id: 'bb-call' })
  if (media) {
    // 照着“开摄像头”那一行，外观就一直和 Fluxer 一样
    const b = button(() => open(b))
    row.className = media.className
    b.className = media.querySelector('button').className
    b.ariaExpanded = !!dock
    row.append(b)
    media.after(row)
  } else {
    row.className = 'bb-over'
    row.append(button(() => onPhone('sounds', '')))
    at.prepend(row)
  }
}
new MutationObserver(put).observe(document, { childList: true, subtree: true })
put()
