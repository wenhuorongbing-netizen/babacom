/* 农场样例页。只摆东西，画法都在 art.js。 */
import { MS, place, palette, kinds, stages, icons, draw, act } from './art.js';
import { flat, wire } from './compare.js';
const $ = s => document.querySelector(s);
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const names = { wheat: '小麦', radish: '萝卜', pumpkin: '南瓜', corn: '玉米', tomato: '番茄', cabbage: '卷心菜', sunflower: '向日葵', grape: '葡萄' };

let light = 1;
const all = [];                                          // 光变了要重画的画布
/* 一张画布：w×h 是设计尺寸，按屏幕像素画清楚。at(x, y, 倍数, fn) 把原点移到那里 */
function sheet(c, w, h, paint, zoom = 1) {
  const s = Math.max(2, devicePixelRatio) * zoom, ctx = c.getContext('2d');
  c.width = w * s; c.height = h * s; c.style.aspectRatio = `${w} / ${h}`;
  const at = (x, y, k, fn) => { ctx.setTransform(s * k, 0, 0, s * k, x * s, y * s); fn(ctx); };
  const redraw = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); paint(at, ctx); };
  redraw(); all.push(redraw);
  return redraw;
}
const soil = { seed: 'tilled', sprout: 'wet', grown: 'wet', ripe: 'tilled', withered: 'dry' };
const planted = (g, kind, stage, opts) => { draw(g, 'land', soil[stage], light, opts); draw(g, kind, stage, light, opts); };

/* 1 三种画法 */
const ways = [
  ['A 纯色体块', '最省，小图也清楚。但没有体积，离之前被否过的扁平方案最近。', flat],
  ['B 细线勾边', '有科技感，但缩到 32 像素线挤在一起，能收的也不够跳。', wire],
  ['C 柔和明暗，选这个', '体积清楚，小图也分得出阶段。顶边那条细线和界面的“顶光细边”是同一条规则。', undefined],
];
for (const [name, why, paint] of ways) {
  const d = el('div', paint ? '' : 'chosen'), c = el('canvas'); d.append(c, el('h3', '', name), el('p', '', why)); $('.three').append(d);
  sheet(c, 400, 372, at => ['wheat', 'radish', 'pumpkin'].forEach((kind, row) => stages.slice(0, 4).forEach((stage, i) => {
    at(50 + i * 100, 78 + row * 104, 1.4, g => planted(g, kind, stage, { paint }));
    at(26 + (row * 4 + i) * 31.5, 352, .47, g => planted(g, kind, stage, { paint }));
  })));
}

/* 2 示例场景：一行一个 y，一列一个 x。大写字母后面跟阶段 0 到 4，点是空地 */
const letters = { W: 'wheat', R: 'radish', P: 'pumpkin', C: 'corn', T: 'tomato', K: 'cabbage', S: 'sunflower', G: 'grape' };
const map = [
  '..  ..  ..  W2  W3  W2  ..  ..',
  '..  ..  ..  W3  W3  W2  ..  ..',
  '..  ..  ..  ..  ..  ..  ..  ..',
  'C2  C2  ..  S3  S2  ..  G2  G2',
  'C1  C3  ..  S1  S0  ..  G2  G3',
  '..  ..  ..  ..  ..  ..  ..  ..',
  'T3  T1  ..  P2  P3  ..  R1  R0',
  'T2  T4  ..  K3  K2  ..  R2  R3',
].map(r => r.trim().split(/\s+/));
/* 小雨有头像图，另外两个人没有，用名字的第一个字 */
const moon = el('canvas'); moon.width = moon.height = 64;
{ const m = moon.getContext('2d'); m.fillStyle = palette.pine; m.fillRect(0, 0, 64, 64); m.fillStyle = palette.mint; m.arc(32, 30, 17, 0, 7); m.fill(); m.beginPath(); m.fillStyle = palette.pine; m.arc(40, 24, 15, 0, 7); m.fill(); }
const people = [{ name: '阿哲', color: 'rose' }, { name: '小雨', color: 'mist', image: moon }, { name: 'Kevin', color: 'violet' }];
const props = [
  ['barn', '', .5, .5], ['well', '', 7, 0], ['lamp', '', 2, 2], ['lamp', '', 5, 5], ['mailbox', 'full', 2, 7],
  ['friend', '', 2, 3, people[0]], ['friend', 'gift', 2, 6, people[1]], ['friend', '', 5, 6, people[2]],
  ...[2, 3, 4, 5, 6, 7].map(x => ['fence', 'x', x, -.5]), ['fence', 'post', 7.5, -.5],
  ...[2, 3, 4, 5, 6, 7].map(y => ['fence', 'y', -.5, y]), ['fence', 'post', -.5, 7.5],
];
function field(at) {
  const put = (x, y, fn) => { const [px, py] = place(x, y); at(280 + px, 54 + py, 1, fn); };
  const plants = [];
  map.forEach((row, y) => row.forEach((c, x) => {
    const kind = letters[c[0]], stage = stages[c[1]];
    put(x, y, g => draw(g, 'land', kind ? soil[stage] : 'empty', light));
    if (kind) plants.push([kind, stage, x, y]);
  }));
  for (const [kind, stage, x, y, who] of [...plants, ...props].sort((a, b) => a[2] + a[3] - b[2] - b[3])) put(x, y, g => draw(g, kind, stage, light, { who }));
}
/* 数钛金：色相在 30 到 48 度、够饱和、不太暗的像素，占整张画布多少 */
function goldShare(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]], top = Math.max(r, g, b), span = top - Math.min(r, g, b);
    if (d[i + 3] > 127 && top === r && top > 70 && span > top * .25 && (g - b) / span > .5 && (g - b) / span < .8) n++;
  }
  return n / (d.length / 4);
}
const farm = $('#field'), paintField = sheet(farm, 560, 312, field, 2);
window.farm = { paintField, goldShare: () => goldShare(farm) };

/* 光：滑块连续，三个字是三个固定的点 */
function shine(v) {
  light = v / 100;
  const s = $('#light'); s.value = v; s.style.setProperty('--v', v);
  document.querySelectorAll('[data-light]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.light === +v));
  for (const redraw of all) redraw();
  $('#count').textContent = '钛金占这张画面 ' + (goldShare(farm) * 100).toFixed(1) + '%';
}
let asked;
$('#light').oninput = e => { cancelAnimationFrame(asked); asked = requestAnimationFrame(() => shine(e.target.value)); };
document.querySelectorAll('[data-light]').forEach(b => { b.onclick = () => shine(b.dataset.light); });

/* 3 作物：一格宽 64 像素和 32 像素 */
for (const kind of kinds) {
  const f = el('figure', '', `<figcaption>${names[kind]}</figcaption><div><canvas></canvas><canvas></canvas></div>`), [big, small] = f.querySelectorAll('canvas');
  for (const [c, k] of [[big, 1], [small, .5]]) { c.style.width = 350 * k + 'px'; sheet(c, 350 * k, 92 * k, at => stages.forEach((stage, i) => at((35 + i * 70) * k, 68 * k, k, g => planted(g, kind, stage)))); }
  $('.rows').append(f);
}
$('#grey').onclick = e => { const on = $('#crops').classList.toggle('grey'); e.currentTarget.setAttribute('aria-pressed', on); };

/* 4 地和物件 */
const shelf = [
  ['空地', 'land', 'empty'], ['翻过的', 'land', 'tilled'], ['湿的', 'land', 'wet'], ['干的', 'land', 'dry'],
  ['水井', 'well'], ['仓库，占四格', 'barn'], ['篱笆', 'fence', 'x'], ['灯', 'lamp'], ['信箱', 'mailbox', 'empty'], ['信箱里有东西', 'mailbox', 'full'],
  ['朋友来了', 'friend', '', people[0]], ['朋友带了东西', 'friend', 'gift', people[1]],
];
for (const [name, kind, stage, who] of shelf) {
  const f = el('figure', '', `<canvas></canvas><figcaption>${name}</figcaption>`), k = kind === 'barn' ? .95 : 1.6;
  sheet(f.firstChild, 148, 148, at => {
    if (kind === 'barn') for (const [x, y] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { const p = place(x, y); at(74 + p[0] * k, 96 + p[1] * k, k, g => draw(g, 'land', 'empty', light)); }
    else if (kind !== 'land') at(74, 104, k, g => draw(g, 'land', 'empty', light));
    at(74, kind === 'land' ? 84 : kind === 'barn' ? 96 : 104, k, g => draw(g, kind, stage, light, { who }));
  });
  $('.shelf').append(f);
}

/* 5 操作：一块地加一个信箱。这里的先后只为了看动作，不是游戏规则 */
const plot = { kind: 0, stage: -1, bag: false, mail: 'empty', act: '', t: 1 };
const paintPlot = sheet($('#plot'), 300, 190, at => {
  const { stage, act: now, t } = plot, kind = kinds[plot.kind % kinds.length], name = stages[stage];
  at(105, 118, 2, g => {
    draw(g, 'land', name === 'seed' || !name ? 'tilled' : 'wet', light, { t: now === 'water' && stage === 1 ? t : 1 });
    if (name && !(now === 'sow' && t < 1)) draw(g, kind, name, light, { t: now === 'water' ? t : 1 });
    if (now !== 'give') act(g, now, t, light, kinds[(plot.kind + kinds.length - 1) % kinds.length]);
  });
  at(233, 150, 1.6, g => { draw(g, 'land', 'empty', light); draw(g, 'mailbox', now === 'give' && t < 1 ? 'empty' : plot.mail, light); if (now === 'give') act(g, 'give', t, light); });
});
const moves = {
  播种: ['sow', () => plot.stage < 0, () => { plot.stage = 0; }],
  浇水: ['water', () => plot.stage >= 0 && plot.stage < 3, () => { plot.stage++; }],
  收: ['reap', () => plot.stage === 3, () => { plot.stage = -1; plot.kind++; plot.bag = true; }],
  送: ['give', () => plot.bag, () => { plot.bag = false; plot.mail = 'full'; }],
};
const keys = Object.entries(moves).map(([name, [does, can, go]]) => {
  const b = el('button', '', `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg><span>${name}</span>`);
  b.type = 'button'; $('.keys').append(b);
  b.onclick = () => {
    go(); plot.act = does; const from = performance.now();
    const step = now => { plot.t = still.matches ? 1 : Math.min(1, Math.max(0, (now - from) / MS)); paintPlot(); if (plot.t < 1) requestAnimationFrame(step); };
    step(from); check();
  };
  return () => { b.disabled = !can(); };
});
const check = () => keys.forEach(k => k());
check();

/* 6 颜色 */
const roles = { sage: '叶', pine: '暗处的叶', olive: '禾本的叶', mint: '卷心菜', rose: '萝卜，黄昏的光', violet: '葡萄', wood: '木头，枯叶', mist: '水，夜里的光' };
for (const n in palette) { const s = el('div', '', `<i></i><b>${palette[n]}</b>${roles[n]}`); s.firstChild.style.background = palette[n]; $('.swatches').append(s); }
shine(100);
