// 打扮：左边台上是别人看到的你，右边摊位上挑，点一下就穿，再点一下摘掉。登录在 ../fluxer.js，提示和重试在 ../wide.js。
// 选项和样式规则在 looks.js，服务器用同一份给所有人生成样式。
import { frames, plates, effects, fonts, styles, clean, rules, lettering } from './looks.js';

const parts = { frame: '头像框', name: '名字', plate: '铭牌', card: '资料卡' };
const plain = { style: 'sign', font: 'sans', a: '#ffcc24', b: '#ff432b' }, tint = { a: '#ff432b', b: '#101522' };
let part = 'frame', look, saved;
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

async function mine(method, body) {
  const r = await fetch('mine', { method, body, headers: { Authorization: token }, signal: AbortSignal.timeout?.(20000) });
  if (!r.ok) throw new Error('mine ' + r.status);
  return method === 'GET' ? r.json() : null;
}

// ---------- 台上：和 Fluxer 里同样的记号，所以同一份规则直接生效 ----------
const hook = (e, flx, data) => (Object.assign(e.dataset, { flx, ...data }), e);
const picture = () => hook(h('span', { className: 'pic' }, userFace(me.id)), '', { flxUserId: me.id });
const title = () => hook(h('b', { className: 'own' }, nameOf(me.id)), 'channel.message-username.preview', { userId: me.id });
const scenes = {
  frame: () => [picture(), title()],
  name: () => [h('p', { className: 'strip' }, title())],
  plate: () => [hook(h('button', { className: 'row', tabIndex: -1 }, picture(), hook(h('b', { className: 'own' }, nameOf(me.id)), 'channel.member-list-item.name')), 'channel.member-list-item.button.context-menu')],
  card: () => [hook(h('div', { className: 'card' },
    hook(h('div', {}, picture()), 'user.profile.profile-card.profile-card-banner.header-section'),
    hook(h('b', { className: 'own' }, nameOf(me.id)), 'user.profile.profile-card.profile-card-user-info.name-button.display-name-click')), 'user.profile.profile-card.profile-card-layout.profile-card')],
};
function show() {
  $('#look').className = part;
  $('#look').replaceChildren(...scenes[part]());
}
// 穿上的时候落一下
const land = () => matchMedia('(prefers-reduced-motion: reduce)').matches || $('#look').firstChild.animate({ scale: [.8, 1.06, 1] }, { duration: 330, easing: 'ease-out' });

// ---------- 摊位：挑 ----------
const pick = (label, on, onclick, sample) => h('button', { className: 'pick', ariaPressed: String(!!on), onclick: () => { onclick(); draw(); land(); } }, sample, h('span', {}, label));
const goods = (list, now, set, sample) => h('div', { className: 'goods' }, ...Object.entries(list).map(([k, label]) => pick(label, now === k, () => set(now === k ? undefined : k), sample(k))));
const image = src => h('img', { src, alt: '' });
const inks = (now, set) => ['a', 'b'].map((k, i) => h('input', { type: 'color', value: now[k], ariaLabel: `颜色${i + 1}`, oninput: e => { set(k, e.target.value); paint(); foot(); } }));
const shelves = {
  frame: () => [goods(frames, look.frame, k => (look.frame = k), k => image(`f/${k}.webp`))],
  plate: () => [goods(plates, look.plate, k => (look.plate = k), k => image(`p/${k}.webp`))],
  name: () => [
    goods(styles, look.name?.style, k => (look.name = k && { ...plain, ...look.name, style: k }), k => h('b', { className: 'own as-' + k }, nameOf(me.id))),
    look.name && h('div', { className: 'mix' }, ...inks(look.name, (k, v) => (look.name[k] = v)),
      ...Object.entries(fonts).map(([k, label]) => { const e = pick(label, look.name.font === k, () => (look.name.font = k)); e.classList.add(k); return e; })),
  ],
  card: () => [
    goods(effects, look.effect, k => (look.effect = k), k => image(`fx/${k}.svg`)),
    h('div', { className: 'mix' }, ...inks(look.card ?? tint, (k, v) => (look.card = { ...tint, ...look.card, [k]: v })),
      look.card ? text('不上色', () => { look.card = undefined; draw(); }) : h('small', {}, '卡片颜色')),
  ],
};
const same = () => JSON.stringify(clean(look)) === JSON.stringify(saved);
const samples = () => Object.keys(styles).map(k => `.as-${k}{${lettering({ ...plain, ...look.name, style: k })}}`).join('\n');
function paint() { sheet.replaceSync(rules(me.id, clean(look)) + samples()); }
function draw() {
  if (!look) return;
  paint();
  show();
  $('#parts').replaceChildren(...Object.entries(parts).map(([k, label]) => h('button', { className: 'tab', ariaPressed: String(part === k), onclick: () => { part = k; draw(); } }, label)));
  $('#choices').className = part;
  $('#choices').replaceChildren(...shelves[part]().filter(Boolean));
  foot();
}
function foot() {
  const worn = same() && Object.keys(saved).length > 0;
  $('#acts').replaceChildren(...[
    h('button', { className: 'gold', disabled: !!busy || same(), onclick: save }, worn ? '穿着呢' : '换上'),
    text('随便来', () => { look = anything(); draw(); land(); }),
    same() ? worn && h('small', {}, '别人刷新后看到') : text('不换了', () => { look = structuredClone(saved); draw(); }),
  ].filter(Boolean));
}
const save = () => act(async () => { const now = clean(look); await mine('PUT', JSON.stringify(now)); saved = now; });

// 随便来：从头到脚抽一套
const some = list => { const all = Array.isArray(list) ? list : Object.keys(list); return all[Math.floor(Math.random() * all.length)]; };
const pairs = [['#ffcc24', '#ff432b'], ['#fff4d8', '#ff432b'], ['#ff432b', '#ffcc24'], ['#7ee0c0', '#1f6f8b'], ['#ff8fb1', '#7a2cff'], ['#a6e22e', '#0f7a43'], ['#6ec6ff', '#ff5fa2']];
function anything() {
  const [a, b] = some(pairs), [c, d] = some(pairs);
  return { frame: some(frames), plate: some(plates), effect: some(effects), name: { style: some(styles), font: some(fonts), a, b }, card: { a: c, b: d } };
}
window.draw = draw; // wide.js 在出错和重试之后调用

async function load() {
  if (look) return draw();
  try { saved = clean(await mine('GET')); } catch { return broken(); }
  look = structuredClone(saved);
  clearTimeout(slow);
  note();
  draw();
}
Object.assign(page, { signedOut: start, READY: load });
async function start(rejected) {
  await signIn(rejected, () => { clearTimeout(slow); note('你是谁？', '登录', openLogin); });
  note();
  connect();
}
start();
