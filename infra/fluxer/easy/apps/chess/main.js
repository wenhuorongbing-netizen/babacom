// 象棋和国际象棋的桌面。规则在 rules.js，棋盘的样子在 look.js，联网和身份都在 sdk 里。
import app from 'sdk';
import { GAMES, start, step, now, turn, seat, chair, away } from 'app/rules.js';
import { board } from 'app/look.js';

const { moves, play, START } = GAMES[app.setup];
const SIDES = ['先手', '后手'];
const WHY = { mate: '将死', stuck: app.setup === 'xiangqi' ? '困毙' : '无子可动', bare: '剩下的子赢不了', chase: '对方一直将军', again: '同一局面出现三次', quiet: '很久没有吃子', long: '步数太多', resign: '对方认输', agree: '双方同意' };

function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
const table = h('div', { id: 'table' }), sides = ['top', 'low'].map(id => h('div', { id, className: 'side' })), line = h('ol', { id: 'line' }), acts = h('div', { id: 'acts' }), note = h('p', { id: 'note', role: 'status' });
document.body.append(h('main', {}, sides[0], table, sides[1], note, acts, line));

let s, v, me;              // 局面、旁边的情况、我坐哪边（-1 是旁观）
let view;                  // 正在回看第几步，没在回看是 null
let from, to = [], ask;    // 拿起来的子、它能去的格子、等着选升变的那一步
let sure, shown = 0, flat; // 认输要按两次；上次画到第几步；现在的棋盘

const act = app.room({ start, step }, (state, around) => {
  if (s && (state.line.length !== s.line.length || state.round !== s.round)) from = ask = sure = null;
  if (s?.round !== state.round || view > state.line.length) view = null;
  s = state;
  v = around;
  me = seat(s, app.me.id);
  paint();
});
const button = (label, onclick, className = 'ghost', name = label) => h('button', { type: 'button', className, onclick, ariaLabel: name }, label);
const live = () => view === null, who = i => s.seats[i]?.name ?? SIDES[i];
const myTurn = () => me >= 0 && !s.over && turn(s) === me && !v.waiting.some(w => w.move);

function paint() {
  const flip = me === 1, n = view ?? s.line.length;
  flat = board(s.game, flip);
  let { fen = START, m: last, check } = s.line[n - 1] ?? {};
  const mine = live() && v.waiting.find(w => w.move && w.ply === n); // 我刚走、还没得到回音的一步，先淡淡地画上
  if (mine) try { ({ fen, check } = play(fen, mine.move)); last = mine.move; } catch {}
  to = from ? moves(fen).filter(m => m.startsWith(from)).map(m => m.slice(2, 4)) : [];
  table.innerHTML = flat.draw({ fen, last, from, to: [...new Set(to)], check, ghost: !!mine });
  table.classList.toggle('mine', live() && myTurn());
  if (ask) table.append(h('div', { id: 'pick' }, ...Object.entries({ q: '后', r: '车', b: '象', n: '马' }).map(([p, ariaLabel]) =>
    h('button', { type: 'button', ariaLabel, innerHTML: flat.icon(me ? p : p.toUpperCase()), onclick: () => go(ask + p) }))));
  slide(n, last, mine);

  drawSide(sides[0], flip ? 0 : 1);
  drawSide(sides[1], flip ? 1 : 0);
  line.replaceChildren(...s.line.flatMap((l, i) => [i % 2 ? null : h('li', { className: 'no' }, `${i / 2 + 1}`), h('li', {}, h('button', { type: 'button', ariaCurrent: String(i === n - 1), onclick: () => look(i + 1) }, l.t))]).filter(Boolean));
  const cur = line.querySelector('[aria-current=true]');
  line.scrollTop = cur ? cur.offsetTop - line.offsetTop - line.clientHeight / 2 : 0;
  note.textContent = words();
  acts.replaceChildren(...buttons().filter(Boolean));
}
// 新走的一步滑过去，150 毫秒
function slide(n, m, mine) {
  if (n === shown + 1 && m && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const [a, b] = [m, m.slice(2)].map(x => flat.at(flat.index(x))), e = table.querySelector(`[data-i="${flat.index(m.slice(2))}"]`);
    e?.animate([{ transform: `translate(${a[0]}px, ${a[1]}px)` }, { transform: `translate(${b[0]}px, ${b[1]}px)` }], { duration: 150, easing: 'ease-out' });
  }
  shown = n + (mine ? 1 : 0);
}
function drawSide(box, i) {
  const p = s.seats[i], here = v.here.some(x => x.id === p?.id), gone = away(s, Date.now()) && turn(s) === i;
  const free = me < 0 && !s.over && (!p || gone);
  box.className = 'side' + (!s.over && s.line.length + (s.seats[0] && s.seats[1] ? 1 : 0) && turn(s) === i ? ' turn' : '');
  box.replaceChildren(...[h('i', { innerHTML: flat.icon(i ? 'k' : 'K') }), h('b', {}, p?.name ?? (free ? SIDES[i] : `${SIDES[i]}，还没人坐`)), p && h('small', {}, here ? SIDES[i] : `${SIDES[i]}，不在`),
    free && button(p ? '接着下' : '坐这边', () => act.sit(chair(s, i)), !i || s.seats[0] ? 'main' : 'ghost')].filter(Boolean));
}
function words() {
  if (!live()) return `第 ${view} 步，共 ${s.line.length} 步`;
  if (s.over) {
    const { win, why } = s.over;
    if (win < 0) return `和棋，${WHY[why]}`;
    return `${who(win)}赢了，${WHY[why]}`;
  }
  const next = who(turn(s)), check = s.line.at(-1)?.check ? '将军，' : '';
  if (s.ask) {
    const what = s.ask.what === 'undo' ? '悔棋' : '讲和';
    return s.ask.by === me ? `等对方答应${what}` : `${who(s.ask.by)}想${what}`;
  }
  if (me >= 0) return turn(s) === me ? `${check}轮到你走` : s.seats[1 - me] ? `${check}等${next}走` : '等人坐下来';
  return s.seats.every(Boolean) || s.line.length ? `${check}轮到${next}` : '';
}
function buttons() {
  if (!live()) return [button('‹', () => look(view - 1), 'ghost', '上一步'), button('›', () => look(view + 1), 'ghost', '下一步'), button('回到现在', () => look(null), 'main')];
  if (me < 0) return [];
  if (s.over) return [button('再来一盘', () => act({ again: true }), 'main')];
  if (s.ask) return s.ask.by === me ? [button('算了', () => act({ no: true }))] : [button('同意', () => act({ yes: true }), 'main'), button('不同意', () => act({ no: true }))];
  if (!s.line.length) return [button('站起来', () => act.stand())];
  return [s.line.length > me && button('悔棋', () => act({ ask: 'undo' })), s.seats[1 - me] && button('讲和', () => act({ ask: 'draw' })),
    button(sure ? '真的认输' : '认输', () => { if (sure) act({ resign: true }); sure = !sure; paint(); }, sure ? 'ghost wrong' : 'ghost')];
}

// ---------- 走棋 ----------
function go(m) {
  from = ask = null;
  act({ move: m, ply: s.line.length });
}
function tap(x) {
  if (ask) { ask = null; return paint(); }
  if (!live()) return look(null);
  if (!myTurn() || !x) return;
  if (from && to.includes(x)) {
    const all = moves(now(s)).filter(m => m.startsWith(from + x));
    if (all.length > 1) { ask = from + x; from = null; return paint(); } // 兵到底，选变成什么
    return go(all[0]);
  }
  const p = flat.pieces(now(s))[flat.index(x)], own = p !== ' ' && (p < 'a') === (me === 0);
  from = own && x !== from ? x : null;
  paint();
}
const where = e => flat.spot(table.firstChild.getBoundingClientRect(), e.clientX, e.clientY);
let held; // 拖着的子
table.onpointerdown = e => {
  if (e.button || e.target.closest('#pick')) return;
  const x = where(e);
  tap(x);
  if (e.pointerType === 'mouse' && from && from === x) {
    held = { x: e.clientX, y: e.clientY, at: flat.at(flat.index(x)), e: table.querySelector(`[data-i="${flat.index(x)}"]`), scale: flat.W * 100 / table.firstChild.clientWidth };
    table.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
};
table.onpointermove = e => {
  if (!held) return;
  const dx = e.clientX - held.x, dy = e.clientY - held.y;
  if (!held.moved && Math.hypot(dx, dy) < 5) return;
  if (!held.moved) table.firstChild.append(held.e); // 拿在手里的画在最上面
  held.moved = true;
  held.e.setAttribute('transform', `translate(${held.at[0] + dx * held.scale} ${held.at[1] + dy * held.scale})`);
};
table.onpointerup = e => {
  const h = held;
  held = null;
  if (!h?.moved) return;
  const x = where(e);
  if (from && to.includes(x)) { shown = s.line.length + 1; tap(x); } else paint();
};
table.onpointercancel = () => { held = null; paint(); };

// ---------- 回看 ----------
function look(n) {
  view = n === null || n >= s.line.length ? null : Math.max(0, n);
  from = ask = null;
  paint();
}
addEventListener('keydown', e => {
  if (!s) return;
  const n = view ?? s.line.length, to = { ArrowLeft: n - 1, ArrowRight: n + 1, Home: 0, End: null }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  look(to);
});
setInterval(() => s && !held && !from && !ask && paint(), 30e3); // “接着下”到点了要出现
