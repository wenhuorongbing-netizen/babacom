// 打扮样例。每一款都从 ../../easy/looks/ 的数据里取，名字从 names.js 和 parts.js 取。
// 页面上的记号和 Fluxer 里的一样，所以生效的是 css() 生成的同一份样式。
import { plates, badges, effects, borders, styles, fonts, icons, css } from '../../easy/looks/looks.js';
import * as names from '../../easy/looks/names.js';

const people = [], guilds = []; // 每一格是一个假的人
const ink = { a: '#e2b36a', b: '#7fc4b4' };
const wear = look => { const id = 'n' + people.length; people.push([id, look]); return id; };
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];
const paint = () => sheet.replaceSync(css(people, guilds));

const hook = (e, flx, data) => { Object.assign(e.dataset, { flx, ...data }); return e; };
const box = (tag, cls, ...inside) => { const e = el(tag, cls); e.append(...inside); return e; };
const pic = (who, id, size) => { const e = box('span', 'pic', face(who)); e.dataset.flxUserId = id; e.style.setProperty('--s', size + 'px'); return e; };
const called = (id, words, data) => { const e = hook(box('b', 'name', words), 'channel.message-username.sample', { userId: id, ...data }); return e; };
const said = (who, id, words) => { const p = box('p', '', called(id, who), el('br'), words); return box('div', 'said', pic(who, id, 40), p); };
const member = (who, id) => hook(box('button', 'row', pic(who, id, 32), hook(box('span', 'names', hook(box('b', '', who), 'channel.member-list-item.name')), 'channel.member-list-item.name-container')), 'channel.member-list-item.button.context-menu');
function card(who, id) {
  const top = hook(box('span', 'banner', face(who)), 'sample.banner-wrapper.');
  return hook(box('span', 'card', box('header', '', top, pic(who, id, 80)), box('i', '', hook(box('span', '', who), 'sample.name-button.display-name-click'))), 'sample.profile-card-layout.profile-card');
}
const cell = (thing, [name, note]) => { const d = el('div'); d.append(...[thing].flat(), el('h3', '', name), el('p', '', note)); return d; };
const fill = (at, list, make) => $(at).append(...Object.entries(list).map(([k, words], i) => cell(make(k, i), words)));
const cast = Object.keys(looks), who = i => cast[i % cast.length];

/* 1 */
guilds.push(['1', { tag: { text: '开黑', mark: 'peak', color: '#c8a96e' } }], ['2', { tag: { text: 'CHESS', mark: 'cross', color: '#8fb0d8' } }], ['3', { roles: [{ a: '#d9705f', b: '#f0c98a' }, { a: '#5f93d9', b: '#7fe0b8', c: '#b48cf0' }] }]);
for (const [name, words, look] of [
  ['阿哲', '今晚八点开黑', { frame: 'gmt', plate: 'contour', badge: 'peak', effect: 'dial', border: 'corners', name: { style: 'blend', font: 'sans', a: '#e2b36a', b: '#7fa0dc' }, card: { a: '#c8a96e', b: '#4f6fae' }, tag: '1' }],
  ['小雨', '我来', { frame: 'aurora', plate: 'halftone', badge: 'moon', effect: 'aurora', border: 'blend', name: { style: 'neon', font: 'round', a: '#9fd8c8', b: '#b098d4' }, card: { a: '#5fae98', b: '#8a6fc0' } }],
  ['Kevin', '还差两个', { frame: 'corners', plate: 'grid', badge: 'target', effect: 'focus', border: 'line', name: { style: 'solid', font: 'mono', a: '#d8dde6', b: '#d8dde6' }, tag: '1' }],
]) { const id = wear(look); $('.trio').append(box('div', '', card(name, id), said(name, id, words), member(name, id))); }

/* 2 */
bench($('.console'), $('#say'));
const still = [];
fill('#frames .dozen', Object.fromEntries(Object.entries(frameNames).map(([k, [name, , note]]) => [k, [name, note]])), (k, i) => {
  const small = pic(who(i), wear({ frame: k }), 40); still.push(small);
  return box('div', 'pair', avatar(who(i), 96, k), small);
});
live.push(() => { for (const e of still) e.classList.toggle('isSpeaking', voice.level > .05); });

/* 3 到 5 */
const marks = Object.keys(badges);
fill('#plates .dozen', names.plates, (k, i) => member(who(i), wear({ plate: k, badge: marks[i % marks.length] })));
fill('#effects .dozen', names.effects, (k, i) => card(who(i), wear({ effect: k })));
fill('#card .dozen', names.borders, (k, i) => card(who(i), wear({ border: k, ...(i > 2 && { card: { a: '#e0905f', b: '#7a5fc0' } }) })));
for (const [a, b, name, note] of [['#c8a96e', '#4f6fae', '暖到冷', '边框没选，只有颜色'], ['#5fae98', '#5fae98', '一个颜色', '上下选成一样的'], ['#ffffff', '#ff0000', '最刺眼的两个', '选成这样，底也还是深的']])
  $('#card .dozen').append(cell(card(who(4), wear({ card: { a, b } })), [name, note]));

/* 6 */
const written = [];
const sample = part => { const name = { style: 'blend', font: 'sans', ...ink, ...part }; written.push(name); return called(wear({ name }), '小满 Mandy'); };
fill('#styles', names.styles, style => sample({ style }));
fill('#fonts', names.fonts, font => sample({ style: 'solid', font }));
for (const [k, label] of [['a', '第一个颜色'], ['b', '第二个颜色']]) {
  const input = Object.assign(el('input'), { type: 'color', value: ink[k] });
  input.oninput = () => { for (const n of written) n[k] = input.value; paint(); };
  $('#ink').append(box('label', 'swatch', input, label));
}

/* 7 */
const group = (color, words) => { const e = called('', words, { guildId: '3' }); e.style.color = color; return e; };
$('#club .dozen').append(
  cell(called(wear({ tag: '1' }), '老王'), ['标签', '一个图形加最多 4 个字']),
  cell(called(wear({ tag: '1', name: { style: 'split', font: 'serif', ...ink } }), '大刘'), ['标签和名字样式', '标签不跟着变']),
  cell(group('#d9705f', '开黑队长'), ['两色渐变', '身份组的名字']),
  cell(group('#5f93d9', '棋友 Chess'), ['三色渐变', '自己选过名字样式的人，用自己的']));

/* 8 */
const shape = (k, size) => `<svg class="badge" style="width:${size}px;height:${size}px" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" stroke="none" d="${badges[k]}"/></svg>`;
fill('#badges .dozen', names.badges, k => el('div', 'shapes', shape(k, 36) + shape(k, 12)));

/* 9 */
fill('#icons', names.icons, k => box('div', 'shapes', ...[72, 32].map(size => Object.assign(el('img'), { src: `../../easy/looks/icons/${k}.png`, alt: '', width: size, height: size }))));
let playing;
fill('#tunes', Object.fromEntries(Object.entries(names.tunes).map(([k, note]) => [k, [k, note]])), k => {
  const b = Object.assign(el('button', 'word', '听一下'), { type: 'button' });
  b.onclick = async () => {
    const same = playing?.of === k; playing?.stop(); playing = null; if (same) return;
    const buffer = await tunes[k](); await voice.open();
    const node = playing = Object.assign(new AudioBufferSourceNode(voice.ctx, { buffer }), { of: k });
    node.connect(new GainNode(voice.ctx, { gain: .5 })).connect(voice.ctx.destination); node.start();
    b.textContent = '停'; node.onended = () => { b.textContent = '听一下'; if (playing === node) playing = null; };
  };
  return b;
});
paint();
