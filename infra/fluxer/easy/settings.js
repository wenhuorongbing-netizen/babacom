// 把打扮、音效板、一起玩、下载应用、新手引导和管理放进 Fluxer 设置自己的那几组里，和它原来的设置页混着排，不单开一组。
// 每一页还是 /easy/ 下面原来的网页，用同源的框放在右边。以前的链接频道和消息里的链接，点了也到这里。
// 个人资料页的“显示名称”下面还有一个按钮，直接到打扮里挑名字的字体。
// p2p.js 加载它。它没加载，或者 Fluxer 改了设置窗口，那些链接照常打开网页。
import { h, get, savedToken } from './apps/shell.js'

const app = window.chrome?.webview || window.babacom || globalThis.bbSite // 已经在 Windows 或安卓应用里的，不用再下载
// 名字、图标，有的还有搜设置时也认的词。加一页，下面的 PLACES 也要加
const PAGES = {
  sounds: ['音效板', 'M155.5 24.8a8 8 0 0 0-8.4.9L77.3 80H32a16 16 0 0 0-16 16v64a16 16 0 0 0 16 16h45.3l69.8 54.3A8 8 0 0 0 160 224V32a8 8 0 0 0-4.5-7.2ZM184 96h16v64h-16zM216 72h16v112h-16z', '声音 soundboard'],
  looks: ['打扮', 'M248 84 192 40h-28a36 36 0 0 1-72 0H64L8 84l28 48 28-12v96h128v-96l28 12Z', '头像框 名字 界面字体 图标 铃声'],
  apps: ['一起玩', 'M80 60h96a56 56 0 0 1 56 56l8 52a36 36 0 0 1-64 28l-24-28h-48l-24 28a36 36 0 0 1-64-28l8-52a56 56 0 0 1 56-56ZM76 88v20H56v16h20v20h16v-20h20v-16H92V88ZM152 108v16h48v-16Z', '游戏 小程序 棋'],
  ...!app && { download: ['下载应用', 'M120 32h16v106l34-34 11 11-53 53-53-53 11-11 34 34ZM40 160h16v40h144v-40h16v56H40Z', 'windows 安卓 android'], windows: ['下载应用'], android: ['下载应用'] },
  admin: ['管理', 'M32 72h88v16H32zM184 72h40v16h-40zM152 52a28 28 0 1 0 .1 0ZM32 168h40v16H32zM136 168h88v16h-88zM104 148a28 28 0 1 0 .1 0Z'],
}
// 目录里的每一项。Windows 和安卓两页从“下载应用”里进。新手引导没有自己的网页，点了就收起设置，去圈聊天界面
const { windows, android, ...listed } = PAGES
const ROWS = { ...listed, guide: ['新手引导', 'M128 24a104 104 0 1 0 .1 0ZM176 80l-28 68-68 28 28-68Z'] }
// 每一项插在 Fluxer 的哪一项前面。都不放在一组的最后，这样手机上的分隔线不用另外管。
// 手机上的项没有编号，只能数：第几组、第几项，从 0 数起，-1 是最后一项。Fluxer 多了或少了一项，会排得差一位；多了或少了一组，会进错组
const PLACES = { admin: ['linked_accounts', 0, -1], looks: ['notifications', 1, 2], sounds: ['accessibility', 1, 6], apps: ['accessibility', 1, 6], download: ['advanced_settings', 1, -1], guide: ['advanced_settings', 1, -1] }
const $ = (name, from = document) => from.querySelector(`[data-flx="${name}"]`)
const LAYOUT = 'app.settings-modal-layout.settings-modal-', LIST = 'app.mobile-settings-view.', CONTENT = LAYOUT + 'desktop-content-component.desktop-content'
const box = () => $(LAYOUT + 'container.container')

document.head.append(h('link', { rel: 'stylesheet', href: new URL('settings.css', import.meta.url).href }))

// 管理只给站长看
let boss = false
const secret = name => name === 'admin' && !boss
const reveal = name => { for (const e of document.querySelectorAll(`[data-bb=${name}]`)) e.hidden = secret(name) }
// 换过账号也要对，所以每次打开设置都问一遍
async function whoami() {
  const token = await savedToken()
  const me = token && await get('/api/v1/users/@me', { headers: { Authorization: token }, cache: 'no-store' }, 'json')
  boss = !!me?.acls?.includes('*')
  reveal('admin')
}

// ---------- 右边的那一页 ----------
let pane, watcher
function shut() {
  watcher?.destroy()
  watcher = null
  pane?.remove()
  pane = null
  const b = box()
  if (!b) return
  delete b.dataset.bbOpen
  mark(b)
}
// 关掉整个设置。手机上只关这一页，回到刚才的地方
function leave() {
  const close = pane?.closest('[data-bb-open]') && $('app.settings-modal-header.button.close', $(CONTENT))
  shut()
  close?.click()
}
// close：里面点了“回到聊天”或按了 Esc，怎么关。call.js 的小窗也用这个框
export function frame(name, hash, keys = true, close = leave) {
  const f = h('iframe', { src: new URL(`${name}/${hash}`, import.meta.url).href, title: PAGES[name][0] })
  f.onload = () => {
    const page = f.contentWindow, doc = f.contentDocument
    if (!doc) return f.replaceWith(h('div', { className: 'bb-miss', role: 'alert' }, h('p', {}, '没打开'), h('button', { type: 'button', onclick: e => e.target.parentElement.replaceWith(frame(name, hash, true, close)) }, '再试')))
    doc.documentElement.classList.add('inside') // 样式在 wide.css
    f.dataset.ready = ''
    page.addEventListener('pagehide', () => delete f.dataset.ready)
    page.addEventListener('keydown', e => e.key === 'Escape' && !e.defaultPrevented && !doc.querySelector('dialog[open]') && close())
    page.addEventListener('click', e => {
      const a = e.target.closest?.('a[href]')
      if (!a || a.origin !== location.origin) return
      if (a.pathname === '/') { e.preventDefault(); close() } // “回到聊天”“用网页版”
    }, true)
    if (keys) page.focus() // 用上下键在目录里走的时候不能抢光标
    keys = false
  }
  return f
}
const phoneBack = () => $('app.mobile-settings-components.mobile-header.back-button', box() ?? h('i'))?.click()
async function tour() {
  const { guide } = await import('./guide.js') // 先加载，加载不了就别关设置
  shut()
  $('app.settings-modal-header.button.close', $(CONTENT) ?? h('i'))?.click()
  phoneBack()
  guide()
}
// 在一起玩里开了一盘：先收起设置，再把它盖在聊天上，和点消息里的卡片一样
addEventListener('bb-play', e => {
  leave()
  phoneBack() // 手机上的设置不关，会挡在小程序前面
  import('./apps/shell.js').then(s => s.open(...e.detail))
})

function onDesktop(name, hash, keys) {
  const b = box(), theirs = $(CONTENT, b), old = part => $(`${LAYOUT}desktop-content-component.${part}`, theirs).cloneNode(false)
  shut()
  const head = $('app.native-drag-region.native-drag-region-inner.native-drag-region', theirs).cloneNode(true), title = $('app.settings-modal-header.title', head)
  title.textContent = PAGES[name][0]
  $('app.settings-heading-link-button.button.copy', head)?.remove()
  $('app.settings-modal-header.button.close', head).onclick = leave
  for (const e of head.querySelectorAll('[style]')) e.removeAttribute('style') // 刚打开时，它的标题还在淡入
  const card = old('desktop-content-card'), pad = old('desktop-content-pad')
  card.append(head, frame(name, hash, keys))
  pad.append(card)
  pane = theirs.cloneNode(false)
  pane.id = 'bb-pane'
  pane.removeAttribute('aria-labelledby')
  pane.ariaLabel = PAGES[name][0]
  pane.append(pad)
  theirs.after(pane)
  b.dataset.bbOpen = name
  mark(b)
}
export function onPhone(name, hash) {
  shut()
  const back = h('button', { type: 'button', ariaLabel: '返回', onclick: shut })
  back.innerHTML = '<svg viewBox="0 0 256 256" aria-hidden="true"><path d="M224 128a8 8 0 0 1-8 8h-96v64a8 8 0 0 1-13.7 5.7l-72-72a8 8 0 0 1 0-11.4l72-72A8 8 0 0 1 120 56v64h96a8 8 0 0 1 8 8Z"/></svg>'
  pane = h('div', { id: 'bb-pane', className: 'bb-phone', role: 'dialog', ariaLabel: PAGES[name][0] }, h('div', { className: 'bb-head' }, back, h('h1', {}, PAGES[name][0])), frame(name, hash))
  ;(box() ?? document.body).append(pane) // 设置开着就放在它里面，不然它会把输入框的光标抢回去
  if (globalThis.CloseWatcher) (watcher = new CloseWatcher()).onclose = shut // 手机上的返回键
}
const until = (find, ms = 3000) => new Promise(done => {
  const end = Date.now() + ms
  const look = () => { const it = find(); it || Date.now() > end ? done(it) : setTimeout(look, 50) }
  look()
})
// 设置没开就先打开它。返回 false 就是打不开，照旧开网页
async function show(name, hash = '') {
  if (name === 'admin' && !boss) await whoami().catch(() => {})
  if (name === 'admin' && !boss) return false
  const gear = $('app.user-area.user-area-inner.control-button.settings-click')
  if (!gear) return onPhone(name, hash), true
  if (!box()) gear.click()
  if (!await until(() => $(CONTENT, box() ?? h('i')))) return false
  return put(name, hash)
}
function put(name, hash, keys) {
  try { onDesktop(name, hash, keys) } catch (e) { console.error('放不进设置', e); shut(); return false }
  return true
}

// ---------- 左边的目录 ----------
// 照着旁边现成的一项复制，外观就一直和 Fluxer 一样
function copies(row, fill) {
  const rows = {}
  for (const name in ROWS) {
    const item = rows[name] = row.cloneNode(true)
    item.dataset.bb = name
    item.hidden = secret(name)
    fill(item, name)
  }
  whoami().catch(() => {})
  return rows
}
function icon(svg, name) {
  svg.setAttribute('viewBox', '0 0 256 256')
  svg.innerHTML = `<path fill-rule="evenodd" d="${ROWS[name][1]}"/>`
}
// 放到各自的位置。搜索时 Fluxer 会拿走再放回它自己的项，所以每次都对一遍，已经对的不动
function place(rows, find) {
  const next = new Map()
  for (const name of Object.keys(rows).reverse()) {
    const spot = find(...PLACES[name])
    if (!spot) continue
    const after = next.get(spot) ?? spot
    if (rows[name].nextElementSibling !== after) after.before(rows[name])
    next.set(spot, rows[name])
  }
}
function mark(b) {
  const at = b.dataset.bbOpen, row = at in ROWS ? at : at && 'download' // 旧链接直接打开的 Windows 和安卓两页，算在“下载应用”里
  for (const e of b.querySelectorAll('button[data-bb]')) {
    const on = row === e.dataset.bb
    e.setAttribute('aria-selected', on)
    e.className = e.plain + (on ? ' ' + e.plain.replace('sidebarItem_', 'sidebarItemSelected_') : '')
  }
}
function sidebar(b) {
  if (!b.rows) {
    // 社区设置和频道设置用同一个外框，那里的编号是 guild-settings-tab- 和 channel-settings-tab- 开头，不往里放
    const row = b.querySelector('button[id^="settings-tab-"][aria-selected=false]:not([data-expandable])')
    if (!row) return
    b.rows = copies(row, (item, name) => {
      for (const a of ['id', 'aria-controls', 'data-tab-id', 'data-selected']) item.removeAttribute(a)
      item.plain = item.className.split(' ').find(c => /sidebarItem_/.test(c)) ?? item.className
      item.tabIndex = -1
      icon(item.querySelector('svg'), name)
      $('app.desktop-settings-view.span', item).textContent = ROWS[name][0]
      item.onclick = e => { if (name === 'guide') tour(); else if (b.dataset.bbOpen !== name && !put(name, '', e.detail > 0)) open.call(window, new URL(name + '/', import.meta.url).href) }
    })
    b.addEventListener('input', () => search(b)) // 从一个搜不到的词换到另一个，它的画面不变，下面的观察器看不到
    $(LAYOUT + 'desktop-sidebar.desktop-sidebar', b).addEventListener('click', e => { if (pane && !e.target.closest('[data-bb], input')) shut() }, true)
  }
  // 搜索时，要挨着的那一项可能不在，就放在它搜到的几组后面
  const theirs = [...b.querySelector('[data-settings-sidebar-list]')?.firstElementChild?.children ?? []].filter(e => !e.dataset.bb)
  const rest = theirs[theirs.findLastIndex(e => e.matches('section')) + 1]
  place(b.rows, tab => b.querySelector('#settings-tab-' + tab) ?? rest)
  search(b)
  mark(b)
}
function phoneList(list) {
  const row = e => $(LIST + 'mobile-settings-list.div', e)
  list.rows ??= copies(row(list), (item, name) => {
    $(LIST + 'pressable-settings-item.attention-dot', item)?.remove()
    icon($(LIST + 'pressable-settings-item.settings-item-icon', item), name)
    $(LIST + 'pressable-settings-item.settings-item-label', item).textContent = ROWS[name][0]
    const press = item.firstElementChild, go = () => name === 'guide' ? tour() : onPhone(name, '')
    Object.assign(press, { role: 'button', tabIndex: 0, ariaLabel: ROWS[name][0], onclick: go, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } })
  })
  const groups = [...list.querySelectorAll(`[data-flx="${LIST}mobile-settings-list.category-section"]`)].map(e => [...row(e)?.parentElement.children ?? []].filter(r => !r.dataset.bb))
  place(list.rows, (tab, group, at) => groups[group]?.at(at))
}
// 搜设置的时候，只留名字对得上的
function search(b) {
  const words = b.querySelector('input')?.value.trim().toLowerCase() ?? ''
  if (!b.rows || b.words === words) return
  b.words = words
  if (words) shut() // 让出右边，给它放搜索结果
  for (const name in b.rows) b.rows[name].hidden = secret(name) || !`babacom ${ROWS[name][0]} ${ROWS[name][2] ?? ''}`.toLowerCase().includes(words)
}
// 名字的字体不在 Fluxer 的个人资料里，大家会去那里找，所以放个入口。电脑和手机是同一页
function nameRow() {
  const spot = $('user.my-profile-tab.my-profile-tab-component.div--2')
  if (!spot || spot.querySelector('.bb-name')) return
  spot.append(h('button', { type: 'button', className: 'bb-name', onclick: () => show('looks', '#font').then(ok => ok || open.call(window, new URL('looks/#font', import.meta.url).href)) }, '换名字的字体和颜色'))
}
new MutationObserver(() => {
  const b = box(), list = $(LIST + 'mobile-settings-list.scroller-container')
  try {
    if (b) sidebar(b)
    if (list) phoneList(list)
    nameRow()
  } catch (e) { console.error('加不进设置', e) }
  if (pane && !pane.isConnected) shut()
}).observe(document, { childList: true, subtree: true })

// ---------- 侧栏的下载图标 ----------
// Fluxer 自己的，点了是它家的应用，换成开我们的下载页。custom.css 平时藏着它，这里说一声才显示
if (!app) {
  document.documentElement.dataset.bbDownload = ''
  addEventListener('click', e => {
    if (!e.target.closest?.('[data-flx="app.sidebar-nav.download-button.div"]')) return
    e.preventDefault()
    e.stopImmediatePropagation()
    show('download').then(ok => ok || open.call(window, new URL('download/', import.meta.url).href))
  }, true)
}

// ---------- 以前的链接 ----------
// 链接频道用 window.open，消息里的是普通链接。带着小程序名字的归 apps/loader.js 管。登录页上没有设置，照常打开网页
const ours = url => {
  if (document.querySelector('[data-flx^="auth."]')) return
  const u = new URL(url, location.href), name = (u.origin === location.origin || u.origin === globalThis.bbSite) && /^\/easy\/(\w+)\/$/.exec(u.pathname)?.[1]
  return name && Object.hasOwn(PAGES, name) && !(name === 'apps' && u.hash.includes('/')) && [name, u.hash]
}
const open = window.open
window.open = function (url, ...rest) {
  const to = url && ours(url)
  if (!to) return open.call(this, url, ...rest)
  show(...to).then(ok => ok || open.call(window, url, ...rest))
  return null
}
addEventListener('click', e => {
  const a = e.target.closest?.('a[href]'), to = a && !a.dataset.app && !e.ctrlKey && !e.metaKey && !e.shiftKey && ours(a.href)
  if (!to) return
  e.preventDefault()
  e.stopImmediatePropagation()
  show(...to).then(ok => ok || open.call(window, a.href))
}, true)

import('./guide.js').catch(e => console.error('没有新手引导', e)) // 放在最后：它没加载，设置里的几页照常能用
