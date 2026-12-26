import app from 'sdk';
import { MOST, PAIRS, start, step, best } from 'app/rules.js';

function h(tag, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
const button = (label, onclick, more) => h('button', { className: 'ghost', onclick, ...more }, label), key = b => b.ariaLabel ?? b.textContent;
const row = (...kids) => h('div', { className: 'row' }, ...kids), cap = (words, className = 'cap') => h('p', { className }, words);
const put = () => { act({ add: { name: typed.value.trim() } }); typed.value = ''; };
const typed = h('input', { placeholder: '手打名字', maxLength: 32, onkeydown: e => e.keyCode === 13 && put() }), type = row(typed, button('加上', put)); // 选字时是 229
const count = h('h2'), near = row(), list = h('ul'), pairs = row(), result = h('section', { id: 'result', role: 'status' });
const who = ['一个人', '另一个人'].map(ariaLabel => h('select', { ariaLabel, onchange: () => paint() })), [one, two] = who;
const tie = [true, false].map(apart => button(apart ? '分开' : '在一起', () => act({ pair: { a: one.value, b: two.value, apart } })));
const ties = h('section', {}, h('h2', {}, `指定两个人，各最多 ${PAIRS} 对`), row(...who, ...tie), pairs);
const go = h('button', { className: 'main', onclick: () => act({ split: true }) });
document.body.append(h('main', {}, h('section', {}, count, near, type, list, cap('1 最弱，5 最强。强弱只在这个小程序里用，谁都看得到。')), h('div', {}, ties, result), h('footer', {}, go)));

const last = app.load();
let s, v;
const act = app.room({ start, step }, (state, view) => {
  const old = s;
  s = state;
  v = view;
  paint();
  if (!old && !v.n) last.then(({ data }) => data && act({ fill: data }));
  if (old && old.people !== s.people) app.save(s.people).catch(app.load); // 别的设备存过，读了才能再存
  if (s.split && old?.split !== s.split) result.scrollIntoView({ block: 'nearest' });
});

function paint() {
  const { people, split } = s, full = people.length >= MOST, had = key(document.activeElement), name = id => people.find(p => p.id === id)?.name;
  count.textContent = `${people.length} 人，最多 ${MOST}`;
  const all = new Map([...v.voice, ...v.here].map(p => [p.id, p]));
  near.replaceChildren(...[...all.values()].filter(p => !full && !name(p.id) && !name(p.name)).map(({ id, name }) => button('＋ ' + name, () => act({ add: { id, name } }))));
  type.hidden = full;
  list.replaceChildren(...people.map(({ id, name, level }) => h('li', {}, h('b', {}, name),
    h('span', { className: 'picks' }, ...[1, 2, 3, 4, 5].map(n => button(n, () => act({ rate: id, level: n }), { className: '', ariaLabel: `${name}，${n}`, ariaPressed: n === level }))),
    button('×', () => act({ drop: id }), { className: 'word', ariaLabel: '去掉' + name }))));

  ties.hidden = people.length < 3;
  const ids = people.map(p => p.id).join();
  if (ties.ids !== ids) who.forEach((e, i) => { // 人没变就别打断正在选的
    const was = e.value;
    e.replaceChildren(...people.map(p => h('option', { value: p.id }, p.name)));
    e.value = was;
    if (!e.value || i && e.value === one.value) e.value = people.find(p => !i || p.id !== one.value)?.id;
  });
  ties.ids = ids;
  tie.forEach((b, i) => { b.disabled = one.value === two.value || s.pairs.filter(p => p.apart === !i).length >= PAIRS; });
  const cure = p => split?.ways === 0 && best({ people, pairs: s.pairs.filter(x => x !== p) }).ways.length;
  pairs.replaceChildren(...s.pairs.map(p => button(`${name(p.a)}和${name(p.b)}${p.apart ? '分开' : '在一起'} ×`, () => act({ pair: { a: p.a, b: p.b } }), { className: 'ghost' + (cure(p) ? ' wrong' : '') })));

  result.replaceChildren(...!split ? [] : !split.ways
    ? [cap('分不成：照这些条件，凑不出人数最多差 1 的两队。去掉一条标红的，没有就多去几条。', 'wrong')]
    : [...['一', '二'].map((no, side) => {
      const team = people.filter((_, i) => (split.way >> i & 1) !== side);
      return h('div', { className: 'panel' }, h('h2', {}, `${no}队，强弱 ${team.reduce((n, p) => n + p.level, 0)}`), ...team.map(p => cap(p.name, '')));
    }), cap(`强弱差 ${split.gap}，不能再小了，有 ${split.ways} 种分法。`)]);
  go.textContent = split?.ways > 1 ? '换一种' : '分队';
  go.disabled = people.length < 2 || split?.ways < 2;
  [...document.querySelectorAll('button')].find(b => key(b) === had)?.focus(); // 重画会丢
}
