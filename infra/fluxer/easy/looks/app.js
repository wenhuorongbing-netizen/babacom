// 打扮：名字和资料卡的颜色。上面是别人看到的你，下面挑。登录在 ../fluxer.js，提示和重试在 ../wide.js。
// 选项和样式规则在 looks.js，服务器用同一份给所有人生成样式。
import { fonts, styles, clean, rules } from './looks.js';

const parts = { name: '名字', card: '资料卡' };
let part = 'name', look, saved;
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

async function mine(method, body) {
  const r = await fetch('mine', { method, body, headers: { Authorization: token }, signal: AbortSignal.timeout?.(20000) });
  if (!r.ok) throw new Error('mine ' + r.status);
  return method === 'GET' ? r.json() : null;
}

// ---------- 上面：和 Fluxer 里同样的记号，所以同一份规则直接生效 ----------
function hook(e, name, id) {
  e.dataset.flx = name;
  if (id) e.dataset.flxUserId = id;
  return e;
}
const picture = () => { const e = h('span', { className: 'pic' }, userFace(me.id)); e.dataset.flxUserId = me.id; return e; };
function show() {
  const name = nameOf(me.id), said = hook(h('b', {}, name), 'channel.message-username.preview');
  said.dataset.userId = me.id;
  $('#look').replaceChildren(
    h('div', { className: 'said' }, picture(), h('p', {}, said, h('br'), '今晚几点开？')),
    hook(h('button', { className: 'row', tabIndex: -1 }, picture(), hook(h('b', {}, name), 'channel.member-list-item.name')), 'channel.member-list-item.button.context-menu'),
    hook(h('div', { className: 'card' },
      hook(h('div', { className: 'head' }, picture()), 'user.profile.profile-card.profile-card-banner.header-section'),
      hook(h('b', {}, name), 'user.profile.profile-card.profile-card-user-info.name-button.display-name-click')), 'user.profile.profile-card.profile-card-layout.profile-card'));
}

// ---------- 下面：挑 ----------
const plain = { style: 'solid', font: 'sans', a: '#f5c542', b: '#ff7a59' };
const pick = (label, on, onclick) => h('button', { className: 'pick', ariaPressed: String(!!on), onclick: () => { onclick(); draw(); } }, label);
const line = (list, now, set) => h('div', {}, pick('不要', !now, () => set()), ...Object.entries(list).map(([k, label]) => pick(label, now === k, () => set(k))));
const lines = {
  name: () => [
    line(styles, look.name?.style, k => (look.name = k && { ...plain, ...look.name, style: k })),
    look.name && h('div', {}, ...Object.entries(fonts).map(([k, label]) => pick(label, look.name.font === k, () => (look.name.font = k)))),
  ],
  card: () => [
    h('div', {}, pick('原来的颜色', !look.card, () => (look.card = undefined)), pick('自己配色', look.card, () => (look.card ??= { a: '#ca8a04', b: '#7a1f3d' }))),
  ],
};
const same = () => JSON.stringify(clean(look)) === JSON.stringify(saved);
const worn = () => Object.keys(saved).length > 0;
function paint() { sheet.replaceSync(rules(me.id, clean(look))); }
function draw() {
  if (!look) return;
  paint();
  $('#parts').replaceChildren(...Object.entries(parts).map(([k, label]) => pick(label, part === k, () => (part = k))));
  $('#choices').className = part;
  $('#choices').replaceChildren(...lines[part]().filter(Boolean));
  const colors = look[part];
  $('#paints').hidden = !colors;
  $('#second').hidden = part === 'name' && colors?.style === 'solid';
  if (colors) { $('#a').value = colors.a; $('#b').value = colors.b; }
  foot();
}
function foot() {
  $('#acts').replaceChildren(
    h('button', { className: 'gold', disabled: !!busy || same(), onclick: save }, same() && worn() ? '穿着呢' : '换上'),
    ...(same() ? [worn() && h('small', {}, '别人五分钟内看到')].filter(Boolean) : [text('不换了', () => { look = structuredClone(saved); draw(); })]));
}
for (const k of ['a', 'b']) $('#' + k).oninput = e => { look[part][k] = e.target.value; paint(); foot(); };
const save = () => act(async () => { const now = clean(look); await mine('PUT', JSON.stringify(now)); saved = now; });
window.draw = draw; // wide.js 在出错和重试之后调用

async function load() {
  if (look) return show();
  try { saved = clean(await mine('GET')); } catch { return broken(); }
  look = structuredClone(saved);
  clearTimeout(slow);
  note();
  $('#look').hidden = false;
  show();
  draw();
}
Object.assign(page, { signedOut: start, READY: load });
async function start(rejected) {
  $('#look').hidden = true;
  await signIn(rejected, () => { clearTimeout(slow); note('打扮', '登录', openLogin); });
  note();
  $('#look').hidden = !look;
  connect();
}
start();
