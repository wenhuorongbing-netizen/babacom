// 打扮：头像框、铭牌、徽章、资料卡特效。上面试声音，下面挑。登录在 ../fluxer.js，提示和重试在 ../wide.js，头像框和试声台在 ../style/。
// 选项和 Fluxer 里的样式规则在 looks.js，服务器用同一份给所有人生成样式。
import { plates, effects, clean, css } from './looks.js';

const marks = { wave: '声波', star: '星标', half: '半圆', slash: '斜线' }, tints = { titanium: '钛金', grey: '冷灰' };
const lights = { dawn: ['晨线', '光沿着地平线走'], vinyl: ['唱片', '光扫过唱片纹'], window: ['窗光', '光斜着落下来'] };
let look, saved;
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

async function mine(method, body) {
  const r = await fetch('mine', { method, body, headers: { Authorization: token }, signal: AbortSignal.timeout?.(20000) });
  if (!r.ok) throw new Error('mine ' + r.status);
  return method === 'GET' ? r.json() : null;
}

// ---------- 上面：跟着声音动的 ----------
function ava(kind, size, by) {
  const face = userFace(me.id), e = h('span', { className: 'ava' }, face);
  face.classList.add('face');
  e.style.setProperty('--s', size + 'px');
  return kind ? frame(e, kind, size, by) : e;
}
const mark = () => { const s = h('span', { className: 'mark' }); if (look.badge) s.innerHTML = badge(marks[look.badge]); return s; };
const tint = e => { e.classList.add('plate'); if (look.plate) e.style.setProperty('--c', `rgb(${plates[look.plate]})`); return e; };
function show() {
  const name = nameOf(me.id);
  $('#big').replaceChildren(ava(look.frame, 96));
  $('#loud').replaceChildren(
    h('div', { className: 'said' }, ava(look.frame, 40), h('p', {}, h('b', {}, name), h('br'), '我开麦了')),
    tint(h('div', { className: 'row' }, ava(look.frame, 32), h('b', {}, name), mark())));
}
// ---------- 和 Fluxer 里同样的记号，所以同一份规则直接生效 ----------
function hook(e, name) { e.dataset.flx = name; return e; }
const picture = size => { const e = h('span', { className: 'pic' }, userFace(me.id)); e.dataset.flxUserId = me.id; e.style.setProperty('--s', size + 'px'); return e; };
function chat() {
  const name = nameOf(me.id);
  $('#chat').replaceChildren(
    h('div', { className: 'said' }, picture(40), h('p', {}, h('b', {}, name), h('br'), '这张拍得真好')),
    hook(h('button', { className: 'row', tabIndex: -1 }, picture(32), h('b', {}, name)), 'channel.member-list-item.button.context-menu'));
}
live.push(() => { for (const e of document.querySelectorAll('.pic')) e.classList.toggle('isSpeaking', voice.level > .05); });

// 小资料卡。每款用一个假的用户号，四张才能各穿各的
function card(kind) {
  const top = hook(h('span', { className: 'banner' }), 'preview.banner-wrapper.'), who = h('span', { className: 'pic' }, userFace(me.id));
  who.dataset.flxUserId = kind || 'none';
  if (me.banner) { const img = h('img', { alt: '', src: `/media/banners/${me.id}/${me.banner}.webp?size=300` }); img.onerror = () => img.remove(); top.append(img); }
  return hook(h('span', { className: 'card' }, h('header', {}, top, who), h('i', {}, nameOf(me.id))), 'preview.profile-card-layout.profile-card');
}

// ---------- 下面：挑 ----------
function pick(k, v, ...inside) {
  return h('button', { type: 'button', className: 'pick', ariaPressed: String(look[k] === v), onclick() { look[k] = v; draw(); $(`#${k} [aria-pressed=true]`).focus({ preventScroll: true }); } }, ...inside);
}
const none = (k, ...inside) => pick(k, undefined, ...inside, h('b', {}, '不要'));
function choices() {
  $('#frame').replaceChildren(none('frame', ava(null, 40)), ...Object.entries(frameNames).map(([k, [name, what]]) => pick('frame', k, ava(k, 40), h('b', {}, name), h('small', {}, what))));
  $('#plate').replaceChildren(none('plate'), ...Object.entries(tints).map(([k, name]) => { const b = pick('plate', k, h('b', {}, name)); b.classList.add('plate'); b.style.setProperty('--c', `rgb(${plates[k]})`); return b; }));
  $('#badge').replaceChildren(none('badge'), ...Object.entries(marks).map(([k, name]) => { const b = pick('badge', k); b.innerHTML = badge(name); b.append(h('b', {}, name)); return b; }));
  $('#effect').replaceChildren(none('effect', card()), ...Object.entries(lights).map(([k, [name, what]]) => pick('effect', k, card(k), h('b', {}, name), h('small', {}, what))));
}
const same = () => JSON.stringify(clean(look)) === JSON.stringify(saved);
const worn = () => Object.keys(saved).length > 0;
function draw() {
  if (!look) return;
  sheet.replaceSync(css([[me.id, { ...clean(look), effect: undefined }], ...Object.keys(effects).map(k => [k, { effect: k }])]));
  show();
  choices();
  $('#acts').replaceChildren(
    h('button', { className: 'gold', disabled: !!busy || same(), onclick: save }, same() && worn() ? '穿着呢' : '换上'),
    ...(same() ? [worn() && h('small', {}, '别人五分钟内看到')].filter(Boolean) : [text('不换了', () => { look = { ...saved }; draw(); })]));
}
const save = () => act(async () => { const now = clean(look); await mine('PUT', JSON.stringify(now)); saved = now; });
window.draw = draw; // wide.js 在出错和重试之后调用

async function load() {
  if (look) { chat(); return draw(); }
  try { saved = clean(await mine('GET')); } catch { return broken(); }
  look = { ...saved };
  clearTimeout(slow);
  note();
  $('#look').hidden = false;
  chat();
  draw();
}
Object.assign(page, { signedOut(rejected) { look = undefined; start(rejected); }, READY: load }); // 换了账号就重新读
async function start(rejected) {
  $('#look').hidden = true;
  await signIn(rejected, () => { clearTimeout(slow); note('打扮', '登录', openLogin); });
  note();
  $('#look').hidden = !look;
  connect();
}
bench($('#bench'), $('#say'));
start();
