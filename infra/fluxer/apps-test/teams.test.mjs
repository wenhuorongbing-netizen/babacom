// 内战分队：分出来的是不是最平均的，用另一种写法把所有分法排一遍来对。
import './hooks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { MOST, start, step, best } = await import('../easy/apps/teams/rules.js');

let seed = 7; // 每次跑都一样
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const upTo = n => Math.floor(random() * n);
function room(...all) {
  let s = start(), n = 0;
  const go = d => { const next = step(s, { n: ++n, do: d, random }); if (next) s = next; return !!next; };
  all.forEach((level, i) => assert.ok(go({ add: { id: 'p' + i, name: '人' + i, level } })));
  return { get s() { return s; }, go };
}
const sides = ({ people, split }) => [1, 0].map(side => people.filter((_, i) => (split.way >> i & 1) === side));
const sum = team => team.reduce((n, p) => n + p.level, 0);
const obeys = ([one], pairs) => pairs.every(({ a, b, apart }) => (one.some(p => p.id === a) !== one.some(p => p.id === b)) === apart);

// 一个人一个人往两边放，放完一种交一种。每种分法和它的对调都会出现
function* every(people, one = [], two = []) {
  if (one.length + two.length === people.length) return yield [one, two];
  const p = people[one.length + two.length];
  yield* every(people, [...one, p], two);
  yield* every(people, one, [...two, p]);
}
function brute({ people, pairs }) {
  const fair = [...every(people)].filter(t => Math.abs(t[0].length - t[1].length) <= 1 && obeys(t, pairs)), gaps = fair.map(([a, b]) => Math.abs(sum(a) - sum(b)));
  const gap = Math.min(...gaps);
  return { gap, ways: gaps.filter(g => g === gap).length / 2 };
}

test('2 到 12 人，有没有条件，分出来的都是所有分法里总分差最小的', () => {
  let none = 0;
  for (let size = 2; size <= MOST; size++) for (let i = 0; i < 24; i++) {
    const r = room(...Array.from({ length: size }, () => 1 + upTo(5)));
    for (let k = i % 4 * 2; k--;) r.go({ pair: { a: 'p' + upTo(size), b: 'p' + upTo(size), apart: k % 2 === 0 } });
    const want = brute(r.s);
    assert.ok(r.go({ split: true }));
    assert.equal(r.s.split.ways, want.ways);
    if (!want.ways) { none++; continue; }
    const [one, two] = sides(r.s);
    assert.ok(Math.abs(one.length - two.length) <= 1);
    assert.equal(one.length + two.length, size);
    assert.equal(Math.abs(sum(one) - sum(two)), want.gap);
    assert.equal(r.s.split.gap, want.gap);
    assert.ok(obeys([one, two], r.s.pairs));
  }
  assert.ok(none, '也碰到了分不成的');
});

test('再点一次换一种，每一种都轮得到；只有一种就还是那种', () => {
  const r = room(3, 3, 3, 3), seen = new Set();
  for (let i = 0, was; i < 60; i++, was = r.s.split.way) { r.go({ split: true }); assert.notEqual(r.s.split.way, was); seen.add(r.s.split.way); }
  assert.equal(seen.size, 3);
  assert.equal(r.s.split.ways, 3);
  const one = room(5, 1);
  one.go({ split: true });
  const { split } = one.s;
  one.go({ split: true });
  assert.deepEqual(one.s.split, split);
});

test('条件：各最多三对，同一对只留后说的；做不到时不给分', () => {
  const r = room(1, 2, 3, 4, 5, 1, 2, 3), pair = (a, b, apart) => r.go({ pair: { a: 'p' + a, b: 'p' + b, apart } });
  assert.ok(pair(0, 1, true) && pair(2, 3, true) && pair(4, 5, true));
  assert.ok(!pair(6, 7, true), '第四对');
  assert.ok(pair(1, 0, false), '改主意');
  assert.equal(r.s.pairs.length, 3);
  assert.ok(!pair(1, 1, true) && !pair(1, 9, true));
  assert.ok(pair(0, 1) && r.s.pairs.length === 2, '去掉');
  r.go({ drop: 'p2' });
  assert.deepEqual(r.s.pairs, [{ a: 'p4', b: 'p5', apart: true }], '人走了，和他有关的也没了');

  const four = room(1, 1, 1, 1), tie = (a, b, apart) => four.go({ pair: { a: 'p' + a, b: 'p' + b, apart } });
  tie(0, 1, false); tie(1, 2, false);
  four.go({ split: true });
  assert.deepEqual(four.s.split, { ways: 0 });
  assert.ok(best({ ...four.s, pairs: [four.s.pairs[1]] }).ways.length, '去掉一条就行');
});

test('名单：改了就作废；不合规矩的不算；上次的只填进新房间', () => {
  const r = room(3, 3);
  for (const change of [{ add: { name: '小王' } }, { rate: '小王', level: 5 }, { pair: { a: 'p0', b: 'p1', apart: true } }, { drop: 'p1' }]) {
    r.go({ split: true });
    assert.ok(r.s.split && r.go(change) && !r.s.split);
  }
  assert.deepEqual(r.s.people[1], { id: '小王', name: '小王', level: 5 });
  for (const bad of [{ add: { name: '小王' } }, { add: { name: '  ' } }, { add: { name: 'x', level: 6 } }, { rate: '小王', level: 0 }, { rate: 'p9', level: 1 }, { drop: 'p9' }, { fill: [{ name: '晚了' }] }, {}]) assert.ok(!r.go(bad), JSON.stringify(bad));
  for (let i = 0; i < 20; i++) r.go({ add: { name: '客' + i } });
  assert.equal(r.s.people.length, MOST);
  r.s.people.forEach(p => r.go({ drop: p.id }));
  assert.ok(!r.go({ split: true }), '没人分不了');

  const fresh = step(start(), { n: 1, do: { fill: r.s.people.concat([{ id: '1', name: '甲', level: 4 }, { id: '1', name: '甲', level: 2 }]) } });
  assert.deepEqual(fresh.people, [{ id: '1', name: '甲', level: 4 }]);
});

test('整个小程序的代码不超过 8 KB', () => {
  const dir = new URL('../easy/apps/teams/', import.meta.url), size = fs.readdirSync(dir).filter(f => /\.(js|css)$/.test(f)).reduce((n, f) => n + fs.statSync(new URL(f, dir)).size, 0);
  assert.ok(size <= 8192, `${size} 字节`);
});
