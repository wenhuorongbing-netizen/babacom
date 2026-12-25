// 打扮样例。每一款都从 ../../easy/looks/ 的数据里取，名字从 names.js 和 parts.js 取。
// 页面上的记号和 Fluxer 里的一样，所以生效的是 css() 生成的同一份样式。
import { badges, icons, sets, add, css } from '../../easy/looks/looks.js';
import * as names from '../../easy/looks/names.js';
import redo from './redo.js';

const people = [], guilds = []; // 每一格是一个假的人
const ink = { a: '#e2b36a', b: '#7fc4b4' };
const wear = look => { const id = 'n' + people.length; people.push([id, look]); return id; };
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];
// 这一页要把深色和浅色并排放，所以把“整页是浅色”换成“这一块是浅色”
const paint = () => sheet.replaceSync(css(people, guilds).replaceAll('html:not(.theme-light)', '.dark').replaceAll('html.theme-light', '.light'));

const hook = (e, flx, data) => { Object.assign(e.dataset, { flx, ...data }); return e; };
const box = (tag, cls, ...inside) => { const e = el(tag, cls); e.append(...inside); return e; };
const pic = (who, id, size) => { const e = box('span', 'pic', face(who.split(' ')[0])); e.dataset.flxUserId = id; e.style.setProperty('--s', size + 'px'); return e; };
const called = (id, words, data) => { const e = hook(box('b', 'name', words), 'channel.message-username.sample', { userId: id, ...data }); return e; };
const said = (who, id, words) => { const p = box('p', '', called(id, who), el('br'), words); return box('div', 'said', pic(who, id, 40), p); };
const member = (who, id, by = who) => hook(box('button', 'row', pic(by, id, 32), hook(box('span', 'names', hook(box('b', '', who), 'channel.member-list-item.name')), 'channel.member-list-item.name-container')), 'channel.member-list-item.button.context-menu');
function card(who, id) {
  const top = hook(box('span', 'banner', face(who.split(' ')[0])), 'sample.banner-wrapper.');
  return hook(box('span', 'card', box('header', '', top, pic(who, id, 80)), box('i', '', hook(box('span', '', who), 'sample.name-button.display-name-click'))), 'sample.profile-card-layout.profile-card');
}
const cell = (thing, [name, note]) => { const d = el('div'); d.append(...[thing].flat(), el('h3', '', name), el('p', '', note)); return d; };
const fill = (at, list, make) => $(at).append(...Object.entries(list).map(([k, words], i) => cell(make(k, i), words)));
const cast = Object.keys(looks), who = i => cast[i % cast.length];

/* 社区：标签、渐变身份组、谁的颜色优先 */
guilds.push(['1', { tag: { text: '开黑', mark: 'peak', color: '#c8a96e' } }], ['2', { tag: { text: 'CHESS', mark: 'cross', color: '#8fb0d8' } }], ['3', { roles: [{ a: '#d9705f', b: '#f0c98a' }, { a: '#5f93d9', b: '#7fe0b8', c: '#b48cf0' }] }], ['4', { over: 'role' }]);
/* 1 到 4：四套风格。先是元素表，再是用它拼出来的四样，深色和浅色各一份 */
const curve = e => { // 曲线照浏览器自己算的画，不另外算一遍
  const run = new Animation(new KeyframeEffect(null, null, { duration: 1000, easing: e, fill: 'both' })), at = t => { run.currentTime = t; return run.effect.getComputedTiming().progress; };
  return `<svg viewBox="-4 -14 128 68" aria-hidden="true"><path d="M0 40H120M0 0H120"/><path d="M${Array.from({ length: 121 }, (_, i) => `${i} ${(40 - at(i / .12) * 40).toFixed(2)}`).join('L')}"/></svg>`;
};
const wall = (k, who, id, shade) => box('div', `wall ${shade}`,
  box('figure', '', box('div', 'pair', pic(who, id, 120), pic(who, id, 40), pic(who, id, 32)), el('figcaption', '', '头像框 · 120、40、32px')),
  box('figure', '', card(who, id), el('figcaption', '', '资料卡特效')),
  box('figure', '', member(who, id), el('figcaption', '', '铭牌，叠着徽章')),
  box('figure', '', called(id, who), el('figcaption', '', '名字')));
for (const [i, [k, title, who, badge]] of [['anime', '动漫', '小雨 Rain', 'star'], ['cool', '帅气', 'Kevin 凯', 'slash'], ['neon', '霓虹', '阿哲 Zhe', 'wave'], ['sakura', '樱花日式', '小满 Mandy', 'moon']].entries()) {
  add(k, (await import(`../../easy/looks/sets/${k}.js`)).default);
  const s = sets[k], id = wear({ frame: k, plate: k, effect: k, name: { style: k }, badge }), section = box('section', 'set');
  section.id = k;
  const colors = box('ul', 'colors', ...Object.entries(s.colors).map(([hex, name]) => { const li = box('li', '', el('i'), el('span', '', name), el('code', '', hex)); li.firstChild.style.background = hex; return li; }));
  const motifs = box('ul', 'motifs', ...Object.entries(s.motifs).map(([name, art]) => { const li = box('li', '', el('i'), el('span', '', name)); li.firstChild.style.background = `${art} center/78% no-repeat ${s.ink}`; return li; }));
  const word = called(wear({ name: { style: k } }), who), dot = el('i', 'dot'), move = box('button', 'move', el('span', 'curve', curve(s.ease)), dot, el('small', '', `${s.time} 秒。${s.move}`));
  Object.assign(move, { type: 'button', title: '再看一遍', onclick: () => dot.animate({ left: ['0%', '100%'] }, { duration: s.time * 1000, easing: s.ease }) });
  section.append(
    box('div', 'title', el('b', '', i + 1), el('h2', '', title), el('p', '', s.note)),
    box('div', 'sheet dark', box('div', '', el('h3', '', `${Object.keys(s.colors).length} 个颜色`), colors), box('div', '', el('h3', '', `${Object.keys(s.motifs).length} 个母题`), motifs),
      box('div', '', el('h3', '', '字'), word, el('small', '', s.title.say)), box('div', '', el('h3', '', '动法'), move)),
    box('div', 'walls', wall(k, who, id, 'dark'), wall(k, who, id, 'light')));
  $('#sets').append(section);
}

/* 三套重做的方向，两个并排；下面和樱花、旧的一套摆在一起 */
const long = '一二三四五六七八九十'.repeat(3) + '一二';
const outfit = k => wear({ frame: k, plate: k, badge: 'star' });
const board = (who, id, shade) => box('div', `wall ${shade}`, box('div', 'pair', pic(who, id, 120), pic(who, id, 40), pic(who, id, 32)), box('div', 'rows', member(who, id), member(long, id, who)));
for (const { of, title, who, ways } of redo) {
  const ids = {}, section = box('section', 'set redo long');
  section.id = 'redo-' + of;
  for (const { k } of ways) { add(k, (await import(`./sets/${k}.js`)).default); ids[k] = outfit(k); }
  const way = ({ k, motif, light, refs }, i) => { const s = sets[k]; return box('div', 'way', el('h3', '', `方向 ${'AB'[i]} · ${s.name}`), board(who, ids[k], 'dark'), board(who, ids[k], 'light'),
    box('dl', '', ...[['母题', motif], ['材质和光', light], ['动法', `${s.move}，${s.time} 秒。系统关了动画就不动。`]].flatMap(([t, d]) => [el('dt', '', t), el('dd', '', d)]),
      el('dt', '', '颜色'), box('dd', 'hues', ...Object.entries(s.colors).map(([hex, name]) => { const e = box('span', '', el('i'), name); e.firstChild.style.background = hex; return e; })),
      el('dt', '', '参考'), box('dd', '', ...refs.map(([name, href, took]) => box('p', '', Object.assign(el('a', '', name), { href, target: '_blank', rel: 'noreferrer' }), '：' + took))))); };
  const beside = [...ways.map(({ k }) => [sets[k].name, ids[k], who]), ['樱花（保留）', outfit('sakura'), who], ['现在的' + title, outfit(of), who]];
  section.append(box('div', 'title', el('b'), el('h2', '', title + ' · 重做的两个方向'), el('p', '', '还没定，选一个再做全套')), box('div', 'ways', ...ways.map(way)),
    ...['dark', 'light'].map(shade => box('div', `beside wall ${shade}`, ...beside.map(([name, id, who]) => box('figure', '', pic(who, id, 96), member(who, id), el('figcaption', '', name))))));
  $('#sets').append(section);
}

/* 素色的头像框 */
bench($('.console'), $('#say'));
const still = [];
fill('#frames .dozen', Object.fromEntries(Object.entries(frameNames).map(([k, [name, , note]]) => [k, [name, note]])), (k, i) => {
  const small = pic(who(i), wear({ frame: k }), 40); still.push(small);
  return box('div', 'pair', avatar(who(i), 96, k), small);
});
live.push(() => { for (const e of still) e.classList.toggle('isSpeaking', voice.level > .05); });

/* 素色的铭牌、特效；边框和颜色 */
const marks = Object.keys(badges);
fill('#plates .dozen', names.plates, (k, i) => member(who(i), wear({ plate: k, badge: marks[i % marks.length] })));
fill('#effects .dozen', names.effects, (k, i) => card(who(i), wear({ effect: k })));
fill('#card .dozen', names.borders, (k, i) => card(who(i), wear({ border: k, ...(i > 2 && { card: { a: '#e0905f', b: '#7a5fc0' } }) })));
for (const [a, b, name, note] of [['#c8a96e', '#4f6fae', '暖到冷', '边框没选，只有颜色'], ['#5fae98', '#5fae98', '一个颜色', '左右选成一样的'], ['#ffffff', '#ff0000', '最刺眼的两个', '选成这样，也只有这一条']])
  $('#card .dozen').append(cell(card(who(4), wear({ card: { a, b } })), [name, note]));

/* 素色的名字 */
const written = [];
const sample = part => { const name = { style: 'blend', font: 'sans', ...ink, ...part }; written.push(name); return called(wear({ name }), '小满 Mandy'); };
fill('#styles', names.styles, style => sample({ style }));
fill('#fonts', names.fonts, font => sample({ style: 'solid', font }));
for (const [k, label] of [['a', '第一个颜色'], ['b', '第二个颜色']]) {
  const input = Object.assign(el('input'), { type: 'color', value: ink[k] });
  input.oninput = () => { for (const n of written) n[k] = input.value; paint(); };
  $('#ink').append(box('label', 'swatch', input, label));
}

/* 社区 */
const group = (color, words) => { const e = called('', words, { guildId: '3' }); e.style.color = color; return e; };
$('#club .dozen').append(
  cell(called(wear({ tag: '1' }), '老王'), ['标签', '一个图形加最多 4 个字']),
  cell(called(wear({ tag: '1', name: { style: 'split', font: 'serif', ...ink } }), '大刘'), ['标签和名字样式', '标签不跟着变']),
  cell(group('#d9705f', '开黑队长'), ['两色渐变', '身份组的名字']),
  cell(group('#5f93d9', '棋友 Chess'), ['三色渐变', '身份组的名字']),
  ...['neon', 'sakura'].flatMap(k => ['3', '4'].map(guildId => { const e = called(wear({ name: { style: k } }), '大刘 Liu', { guildId }); e.style.color = guildId === '3' ? '#9a9fa8' : '#5f93d9'; return cell(e, guildId === '3' ? ['名字样式优先', '默认。用自己选的颜色'] : ['身份组优先', '颜色换成身份组的蓝，字体和画法留着']); })));

/* 徽章 */
const shape = (k, size) => `<svg class="badge" style="width:${size}px;height:${size}px" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" stroke="none" d="${badges[k]}"/></svg>`;
fill('#badges .dozen', names.badges, k => el('div', 'shapes', shape(k, 36) + shape(k, 12)));

/* 这台设备 */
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
