// 一盘棋：谁坐哪边、走到哪、谁赢了。纯函数，各端算出来都一样。两种棋的走法在 chess.js 和 xiangqi.js。
import * as chess from 'app/chess.js';
import * as xiangqi from 'app/xiangqi.js';

export const GAMES = { chess, xiangqi };
export const AWAY = 10 * 60e3;   // 轮到的人这么久没动，别人可以坐下来接着下
const QUIET = { chess: 100, xiangqi: 120 }; // 这么多步没吃子（国际象棋还要没动兵）算和
const MOST = 600;                // 一盘最多多少步

const fresh = (game, round, seats, at = 0) => ({ game, round, seats, line: [], ask: null, over: null, at });
export const start = ({ setup }) => fresh(setup, 1, [null, null]);
export const now = s => s.line.at(-1)?.fen ?? GAMES[s.game].START;
export const turn = s => s.line.length % 2;
export const seat = (s, id) => s.seats.findIndex(p => p?.id === id);
export const away = (s, at) => at - s.at > AWAY && !s.over && s.line.length > 0;

const key = fen => fen.split(' ').slice(0, 4).join(' '); // 不算国际象棋后面的两个计数

// 走完这一步，这盘完了没有
function judge(s, end) {
  const { game, line } = s, me = (line.length - 1) % 2;
  if (end) return { win: end === 'mate' || end === 'stuck' && game === 'xiangqi' ? me : -1, why: end }; // 象棋困毙算输，国际象棋无子可动算和
  const here = key(now(s)), same = line.flatMap((l, i) => key(l.fen) === here ? i : []);
  if (key(GAMES[game].START) === here) same.unshift(-1);
  if (same.length >= 3) {
    // 象棋里一直将军的一方要变着，不变就输；两边都没有或者都有，算和
    const chased = [0, 1].map(k => line.every((l, i) => i <= same.at(-3) || i % 2 !== k || l.check));
    if (game === 'xiangqi' && chased[0] !== chased[1]) return { win: chased[0] ? 1 : 0, why: 'chase' };
    return { win: -1, why: 'again' };
  }
  if (line.length >= QUIET[game] && line.slice(-QUIET[game]).every(l => !l.fresh)) return { win: -1, why: 'quiet' };
  return line.length >= MOST ? { win: -1, why: 'long' } : null;
}

// 不合规矩的操作返回 undefined，等于没发生
export function step(s, { by, name, at, do: what }) {
  const mine = seat(s, by), other = 1 - mine;
  const next = change => ({ ...s, at, ...change });
  if (!what || typeof what !== 'object') return;
  if ('sit' in what) {
    const i = what.sit;
    if (i !== 0 && i !== 1 || mine >= 0) return;
    if (s.seats[i] && !(turn(s) === i && away(s, at))) return;
    return next({ seats: s.seats.with(i, { id: by, name }) });
  }
  if (mine < 0) return;
  if (what.stand) return s.line.length && !s.over ? undefined : next({ seats: s.seats.with(mine, null) });
  if (what.again) return s.over ? fresh(s.game, s.round + 1, [s.seats[1], s.seats[0]], at) : undefined; // 换先
  if (s.over) return;
  if ('move' in what) {
    if (turn(s) !== mine || what.ply !== s.line.length || typeof what.move !== 'string') return;
    const { end, ...one } = GAMES[s.game].play(now(s), what.move);
    const after = next({ line: [...s.line, { m: what.move, ...one }], ask: null });
    return { ...after, over: judge(after, end) };
  }
  if (what.resign) return s.line.length ? next({ over: { win: other, why: 'resign' }, ask: null }) : undefined;
  if (what.ask === 'undo' || what.ask === 'draw') {
    if (s.ask || !s.line.length || what.ask === 'undo' && s.line.length <= mine) return;
    const asked = next({ ask: { what: what.ask, by: mine } });
    return s.seats[other] ? asked : what.ask === 'undo' ? undo(asked) : undefined;
  }
  if (what.no && s.ask) return next({ ask: null });
  if (what.yes && s.ask?.by === other) return s.ask.what === 'undo' ? undo(next({})) : next({ ask: null, over: { win: -1, why: 'agree' } });
}
// 退到轮到提出的人走
const undo = s => ({ ...s, ask: null, line: s.line.slice(0, turn(s) === s.ask.by ? -2 : -1) });
