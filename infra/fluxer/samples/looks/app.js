// 打扮样例。每一款都从 ../../easy/looks/ 的数据里取，名字从 names.js 和 parts.js 取。
// 页面上的记号和 Fluxer 里的一样，所以生效的是 css() 生成的同一份样式。
import { badges, icons, sets, add, css } from '../../easy/looks/looks.js';
import * as names from '../../easy/looks/names.js';
import { use } from '../../easy/letters.js'; // 要先执行 node fonts.mjs

const people = [], guilds = []; // 每一格是一个假的人
const ink = { a: '#e2b36a', b: '#7fc4b4' };
const wear = look => { const id = 'n' + people.length; people.push([id, look]); return id; };
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];
// 这一页要把深色和浅色并排放，所以把“整页是浅色”换成“这一块是浅色”
const paint = () => { use(css(people)); sheet.replaceSync(css(people, guilds).replaceAll('html:not(.theme-light)', '.dark').replaceAll('html.theme-light', '.light')); };

const hook = (e, flx, data) => { Object.assign(e.dataset, { flx, ...data }); return e; };
const box = (tag, cls, ...inside) => { const e = el(tag, cls); e.append(...inside); return e; };
const portraits = {}; // 四套的样例头像
const pic = (who, id, size) => { const e = box('span', 'pic', portraits[who] ? Object.assign(el('img'), { src: `${portraits[who]}.webp`, alt: '' }) : face(who.split(' ')[0])); e.dataset.flxUserId = id; e.style.setProperty('--s', size + 'px'); return e; };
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
/* 四套动漫风，一套一列，一屏看全；上面是深色界面，下面是浅色界面 */
bench($('.console'), $('#say'));
const loud = []; // 跟着测试声亮的头像
const part = (label, ...inside) => box('figure', '', ...inside, el('figcaption', '', label));
const online = (who, id, by) => { const row = member(who, id, by); row.firstChild.append(el('i', 'online')); return row; };
const voices = (who, id) => { const [follow, breath] = [0, 1].map(() => pic(who, id, 40)); loud.push(follow); breath.classList.add('isSpeaking'); return box('div', 'voices', follow, breath, called(id, who)); };
const column = (k, who, latin, long, words) => {
  const s = sets[k], id = wear({ frame: k, plate: k, effect: k, name: { style: k } }), hero = pic(who, id, 128); loud.push(hero);
  const hues = box('p', 'hues', ...Object.entries(s.colors).map(([hex, name]) => { const e = Object.assign(el('i'), { title: `${name} ${hex}` }); e.style.background = hex; return e; }));
  return box('div', 'look', box('div', 'title', el('h3', '', names.packs[k]), el('small', '', latin), hues),
    part('128px，跟着测试声亮', hero), part('语音 40px，右边是 Fluxer 里说话时', voices(who, id)),
    part('聊天 32px', ...words.map(w => { const e = said(who, id, w); e.firstChild.style.setProperty('--s', '32px'); return e; })),
    part('成员名单，下面是长名字', box('div', 'rows', online(who, id), online(long, id, who))), part(`资料卡，点一下再看一遍。${s.move}`, card(who, id)));
};
const cards = [['sakura', '小满 Mandy', 'SAKURA', '春风十里不如你呀小满同学', ['樱花开了，周末去看吗', '我带相机']], ['astral', 'Kevin 凯', 'ASTRAL', '星河滚烫你是人间理想型', ['今晚有流星雨', '十点上线一起看']],
  ['neon', '阿哲 Zhe', 'NEON', '霓虹街深夜便利店的店长', ['新耳机到货了', '老地方见']], ['dossier', '小雨 Rain', 'DOSSIER', '后勤部夜班值班的调度员', ['作战记录整理好了', '03:20 集合']]];
for (const [k, who] of cards) portraits[who] = k, add(k, (await import(`../../easy/looks/sets/${k}.js`)).default);
for (const shade of ['dark', 'light']) $('#sets').append(box('div', `looks long ${shade}`, ...cards.map(c => column(...c))));
$('#sets').addEventListener('click', e => { const c = e.target.closest('.card'); if (!c) return; c.classList.add('again'); void c.offsetWidth; c.classList.remove('again'); });
live.push(() => { for (const e of loud) speak(e, voice.level); });

/* 素色的头像框 */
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
