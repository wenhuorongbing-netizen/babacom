// 走法和一盘棋的规则。数目是公认的（perft：从开局走 n 步，一共有多少种走法）。
import './hooks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { GAMES, start, step, now, chair, AWAY } = await import('../easy/apps/chess/rules.js');
const xq = GAMES.xiangqi;

const perft = (g, fen, n) => n === 1 ? g.moves(fen).length : g.moves(fen).reduce((sum, m) => sum + perft(g, g.play(fen, m).fen, n - 1), 0);
test('象棋的走法数目', () => {
  assert.equal(perft(xq, xq.START, 1), 44);
  assert.equal(perft(xq, xq.START, 2), 1920);
  assert.equal(perft(xq, xq.START, 3), 79666);
});
test('国际象棋的走法数目', () => {
  assert.equal(perft(GAMES.chess, GAMES.chess.START, 3), 8902);
  assert.equal(perft(GAMES.chess, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 2), 2039);
});
test('象棋的记谱', () => {
  const t = (fen, m) => xq.play(fen, m).t;
  assert.equal(t(xq.START, 'h2e2'), '炮二平五');
  assert.equal(t(xq.START, 'b0c2'), '马八进七');
  assert.equal(t(xq.START, 'c3c4'), '兵七进一');
  const b = xq.play(xq.START, 'h2e2').fen;
  assert.equal(t(b, 'h9g7'), '马8进7');
  assert.equal(t(b, 'i9i8'), '车9进1');
  assert.equal(t('4k4/9/4C4/9/4C4/9/9/9/9/3K5 w', 'e5d5'), '后炮平六');
  assert.equal(t('4k4/9/9/4c4/9/9/4c4/9/9/3K5 b', 'e3f3'), '前炮平6');
});

const a = 'a', b = 'b';
function game(setup) {
  let s = start({ setup }), at = 1000;
  return { get s() { return s; }, go(by, what, later = 1000) { at += later; const n = step(s, { by, name: by, at, ...'sit' in what ? what : { do: what } }); if (n) s = n; return !!n; },
    move(m) { return this.go([a, b][s.line.length % 2], { move: m, ply: s.line.length }); } };
}
const seated = setup => { const g = game(setup); g.go(a, { sit: 0 }); g.go(b, { sit: 1 }); return g; };

// 谁能坐、没坐下的人不能动，是中继管的，在 play.test.mjs 里试
test('座位：中继说谁坐下，棋就让谁下；换先以后座位号还对得上', () => {
  const g = game('chess'), ids = () => g.s.seats.map(p => p?.id);
  g.go(a, { sit: 0 });
  assert.ok(!g.go('c', { move: 'e2e4', ply: 0 }));
  g.go(a, { sit: null });
  assert.deepEqual(ids(), [undefined, undefined]);
  g.go(a, { sit: 0 });
  assert.ok(g.go(a, { move: 'f2f3', ply: 0 }), '对面没人也可以先走');
  g.go(b, { sit: 1 });
  g.go('c', { sit: 1 }, AWAY + 1);
  assert.deepEqual([...ids(), g.s.line.length], [a, 'c', 1], '接着下');
  g.go('c', { resign: true });
  g.go(a, { again: true });
  assert.deepEqual(ids(), ['c', a]);
  g.go('c', { sit: null });
  g.go(b, { sit: chair(g.s, 0) });
  assert.equal(chair(g.s, 0), 1, 'c 空出来的还是 1 号');
  assert.deepEqual(ids(), [b, a]);
  assert.equal(JSON.parse(fs.readFileSync(new URL('../easy/apps/chess/manifest.json', import.meta.url))).away * 1e3, AWAY);
});
test('国际象棋：将死、无子可动', () => {
  const g = seated('chess');
  for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) assert.ok(g.move(m));
  assert.deepEqual(g.s.over, { win: 1, why: 'mate' });
  assert.ok(!g.move('a2a3'));
  assert.ok(g.go(b, { again: true }));
  assert.deepEqual([g.s.seats[0].id, g.s.round, g.s.line.length], [b, 2, 0]);
  assert.equal(GAMES.chess.play('7k/5Q2/8/8/8/8/8/K7 w - - 0 1', 'f7g6').end, 'stuck');
  assert.equal(GAMES.chess.play('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a7a8q').t, 'a8=Q');
});
test('象棋：困毙算输，同样的局面三次', () => {
  assert.equal(xq.play('3k5/9/9/9/9/9/9/9/8R/4K4 w', 'i1d1').end, 'mate', '两个将不能对脸，所以没处躲');
  assert.equal(xq.play('3k5/9/9/9/9/9/9/9/R8/5K3 w', 'a1a8').end, null);
  assert.equal(xq.play('3k5/9/R8/9/9/9/9/9/9/4K4 w', 'a7a8').end, 'stuck');
  const g = seated('xiangqi');
  for (let i = 0; i < 2; i++) for (const m of ['h0g2', 'h9g7', 'g2h0', 'g7h9']) assert.ok(g.move(m));
  assert.deepEqual(g.s.over, { win: -1, why: 'again' });
});
test('象棋：一直将军的一方输', () => {
  const g = seated('xiangqi');
  g.s.line.push({ fen: '', fresh: true }, { fen: '4k4/9/9/9/9/9/9/9/R8/3K5 w', fresh: true }); // 直接摆一个局面
  g.move('a1a9');
  while (!g.s.over) for (const m of ['e9e8', 'a9a8', 'e8e9', 'a8a9']) if (!g.s.over) assert.ok(g.move(m), m);
  assert.deepEqual(g.s.over, { win: 1, why: 'chase' });
});
test('悔棋和求和要对方点头', () => {
  const g = seated('xiangqi');
  g.move('h2e2'); g.move('h9g7');
  assert.ok(!g.go('c', { ask: 'undo' }));
  assert.ok(g.go(a, { ask: 'undo' }));
  assert.ok(!g.go(a, { yes: true }));
  assert.ok(g.go(b, { yes: true }));
  assert.equal(g.s.line.length, 0);
  g.move('h2e2');
  g.go(a, { ask: 'undo' }); g.go(b, { no: true });
  assert.equal(g.s.line.length, 1);
  assert.ok(!g.go(a, { move: 'b2e2', ply: 0 }), '晚到的旧操作不算');
  assert.ok(!g.go(b, { ask: 'undo' }), '自己还没走过，没有棋可悔');
  g.go(a, { ask: 'draw' }); g.go(b, { yes: true });
  assert.deepEqual(g.s.over, { win: -1, why: 'agree' });
  assert.equal(now(g.s), g.s.line[0].fen);
});

test('清单里的哈希和文件对得上', async () => {
  const { pack } = await import('../apps-pack.mjs');
  for (const [url, words] of pack()) assert.equal(fs.readFileSync(url, 'utf8'), words, '改过小程序以后要跑 node apps-pack.mjs');
});
