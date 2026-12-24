// 象棋的走法。局面是一行字：从对面底线往下十行，再加轮到谁（w 先手，b 后手）；大写是先手的子。
// 位置写成 a0 到 i9，先手的底线是 0。走法是两个位置连着写，例如 h2e2。
export const START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';

const first = c => c < 'a';
export const spot = i => 'abcdefghi'[i % 9] + (9 - (i / 9 | 0));
export const place = s => (9 - s[1]) * 9 + s.charCodeAt(0) - 97;
export function read(fen) {
  const [rows, turn] = fen.split(' ');
  return { b: rows.replaceAll('/', '').replace(/\d/g, d => ' '.repeat(d)).split(''), turn };
}
const write = (b, turn) => Array.from({ length: 10 }, (_, y) => b.slice(y * 9, y * 9 + 9).join('').replace(/ +/g, s => s.length)).join('/') + ' ' + turn;

const CROSS = [[-1, 0], [1, 0], [0, -1], [0, 1]], SLANT = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const JUMP = CROSS.flatMap(([y, x]) => [-1, 1].map(s => [y, x, y * 2 + (x ? s : 0), x * 2 + (y ? s : 0)])); // 马：先看蹩不蹩脚，再看落点

// 一个子能去的地方，先不管走完自己会不会被将
function reach(b, i) {
  const p = b[i], kind = p.toLowerCase(), me = first(p), y = i / 9 | 0, x = i % 9, out = [];
  const at = (r, c) => r < 0 || r > 9 || c < 0 || c > 8 ? undefined : b[r * 9 + c];
  const go = (r, c) => { const t = at(r, c); if (t === ' ' || t && first(t) !== me) out.push(r * 9 + c); };
  const palace = (r, c) => c > 2 && c < 6 && (me ? r > 6 : r < 3);
  switch (kind) {
    case 'k': case 'a': for (const [r, c] of kind === 'k' ? CROSS : SLANT) if (palace(y + r, x + c)) go(y + r, x + c); break;
    case 'b': for (const [r, c] of SLANT) if (at(y + r, x + c) === ' ' && (me ? y + 2 * r > 4 : y + 2 * r < 5)) go(y + 2 * r, x + 2 * c); break;
    case 'n': for (const [r, c, dy, dx] of JUMP) if (at(y + r, x + c) === ' ') go(y + dy, x + dx); break;
    case 'p': go(y + (me ? -1 : 1), x); if (me ? y < 5 : y > 4) { go(y, x - 1); go(y, x + 1); } break;
    default: for (const [r, c] of CROSS) { // 车和炮
      let k = 1;
      while (at(y + r * k, x + c * k) === ' ') go(y + r * k, x + c * k++);
      if (kind === 'c') do k++; while (at(y + r * k, x + c * k) === ' ');
      go(y + r * k, x + c * k);
    }
  }
  return out;
}
// 这一方的将（帅）是不是正被对方打着，包括两个将对脸
function hit(b, me) {
  const k = b.indexOf(me ? 'K' : 'k'), other = b.indexOf(me ? 'k' : 'K');
  if (k % 9 === other % 9) {
    let i = Math.min(k, other) + 9;
    while (b[i] === ' ') i += 9;
    if (i === Math.max(k, other)) return true;
  }
  return b.some((p, i) => p !== ' ' && first(p) !== me && reach(b, i).includes(k));
}
export function moves(fen) {
  const { b, turn } = read(fen), me = turn === 'w', out = [];
  b.forEach((p, i) => {
    if (p === ' ' || first(p) !== me) return;
    for (const j of reach(b, i)) {
      const next = b.with(j, p);
      next[i] = ' ';
      if (!hit(next, me)) out.push(spot(i) + spot(j));
    }
  });
  return out;
}

export const HAN = '一二三四五六七八九', NAMES = { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵', k: '将', a: '士', b: '象', n: '马', r: '车', c: '炮', p: '卒' };
// 炮二平五。同一路上有几个一样的子，用前后分；两路都叠着兵的时候分不清是哪一路，照样这么写。
export function name(b, m) {
  const i = place(m), j = place(m.slice(2)), p = b[i], me = first(p), num = n => me ? HAN[n - 1] : String(n);
  const road = c => num(me ? 9 - c : c + 1), dy = ((i / 9 | 0) - (j / 9 | 0)) * (me ? 1 : -1);
  const same = 'abAB'.includes(p) ? [i] : b.flatMap((q, k) => q === p && k % 9 === i % 9 ? k : []);
  if (!me) same.reverse();
  const at = same.indexOf(i), last = same.length - 1;
  const head = !last ? NAMES[p] + road(i % 9) : (at === 0 ? '前' : at === last ? '后' : last === 2 ? '中' : HAN[at]) + NAMES[p];
  return head + (dy > 0 ? '进' : dy < 0 ? '退' : '平') + (dy && 'krcp'.includes(p.toLowerCase()) ? num(Math.abs(dy)) : road(j % 9));
}

// 走一步。不合规则就抛错。
export function play(fen, m) {
  if (!moves(fen).includes(m)) throw Error('不能这么走');
  const { b, turn } = read(fen), t = name(b, m), i = place(m), j = place(m.slice(2)), eat = b[j] !== ' ';
  b[j] = b[i];
  b[i] = ' ';
  const next = write(b, turn === 'w' ? 'b' : 'w'), check = hit(b, turn !== 'w');
  const end = !moves(next).length ? check ? 'mate' : 'stuck' : !/[rncp]/i.test(next.split(' ')[0]) ? 'bare' : null;
  return { fen: next, t, check, end, fresh: eat };
}
