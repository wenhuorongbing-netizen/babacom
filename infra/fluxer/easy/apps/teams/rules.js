export const MOST = 12, PAIRS = 3;
export const start = () => ({ people: [], pairs: [], split: null });

// 挨个试，留下人数差不超过 1、总分差最小的。第 i 位是 1，people[i] 就在一队；头一个人总在一队，对调不算另一种
export function best({ people, pairs }) {
  let gap = Infinity, ways = [];
  for (let m = 1; m < 1 << people.length; m += 2) {
    const side = id => m >> people.findIndex(p => p.id === id) & 1;
    let size = 0, sum = 0;
    people.forEach((p, i) => { const way = m >> i & 1 || -1; size += way; sum += way * p.level; });
    sum = Math.abs(sum);
    if (Math.abs(size) > 1 || sum > gap || pairs.some(p => side(p.a) !== side(p.b) !== p.apart)) continue;
    if (sum < gap) { gap = sum; ways = []; }
    ways.push(m);
  }
  return { gap, ways };
}

const grade = n => [1, 2, 3, 4, 5].includes(n);
// 手打的拿名字当 id
const add = (people, { name, id = name, level = 3 }) =>
  name.trim() && grade(level) && people.length < MOST && !people.some(p => p.id === id) ? [...people, { id, name, level }] : people;

// 名单或条件变了，分好的就作废
export function step({ people, pairs, split }, { n, do: d, random }) {
  const has = id => people.some(p => p.id === id), now = more => ({ people, pairs, split: null, ...more });
  if (d.fill && n === 1) return now({ people: d.fill.reduce(add, []) }); // 只填进新房间
  const all = d.add ? add(people, d.add) : people;
  if (all !== people) return now({ people: all });
  if (has(d.drop)) return now({ people: people.filter(p => p.id !== d.drop), pairs: pairs.filter(p => p.a !== d.drop && p.b !== d.drop) });
  if (has(d.rate) && grade(d.level)) return now({ people: people.map(p => p.id === d.rate ? { ...p, level: d.level } : p) });
  if (d.pair) { // 不写 apart 是去掉
    const { a, b, apart } = d.pair, rest = pairs.filter(p => ![a, b].every(x => x === p.a || x === p.b));
    if (apart === undefined) return now({ pairs: rest });
    if (a === b || !has(a) || !has(b) || typeof apart !== 'boolean' || rest.filter(p => p.apart === apart).length >= PAIRS) return;
    return now({ pairs: [...rest, { a, b, apart }] });
  }
  if (d.split && people.length > 1) {
    const { gap, ways } = best({ people, pairs }), others = ways.filter(m => ways.length < 2 || m !== split?.way);
    return now({ split: ways.length ? { ways: ways.length, gap, way: others[Math.floor(random() * others.length)] } : { ways: 0 } });
  }
}
