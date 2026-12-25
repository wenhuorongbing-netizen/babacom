// 网页游戏的适配层：存档、换设备、存不上、找文件。网页那一半在测试站上用 idle/ 试。
import './hooks.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { hashes } from '../apps-pack.mjs';

const page = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { hidden: false });
globalThis.addEventListener = page.addEventListener.bind(page);
const { storage, saves, finder, restyle } = await import('../easy/vendor/webgame.js');
const { later } = await import('../easy/apps/solo.js'), { serve } = await import('../easy/apps/link.js'), { connect } = await import('sdk');

mock.timers.enable({ apis: ['setTimeout'] });
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
const pass = async ms => { for (; ms > 0; ms -= 500) { mock.timers.tick(Math.min(ms, 500)); await settle(); } };

// 服务器上的一份，和 apps-server.js 一样按版本收
const server = () => ({ version: 0, data: null, puts: 0, down: false, full: false, mute: false, max: 1000 });
async function open(s) {
  let version = 0;
  const fail = status => { throw Object.assign(Error('存不上'), { status }); };
  const c = { said: [], asked: [] };
  c.local = await saves({
    async load() { if (s.down) fail(0); version = s.version; return { data: structuredClone(s.data), at: 1, now: 2 }; },
    async save(data) {
      if (s.down) fail(0);
      if (s.full) fail(507);
      if (JSON.stringify(data).length > s.max) fail(413);
      if (version !== s.version) fail(409);
      s.data = structuredClone(data); s.version++; s.puts++;
      if (s.mute) fail(0);
      version = s.version;
    },
  }, why => c.said.push(why), (other, mine) => new Promise(ok => c.asked.push({ other: other.data.items, mine: { ...mine }, ok })));
  return c;
}
const hide = async () => { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); await settle(); document.hidden = false; };

test('用起来和 localStorage 一样', () => {
  let n = 0;
  const s = storage({ old: '1' }, () => n++);
  assert.equal(s.getItem('old'), '1');
  assert.equal(s.getItem('none'), null);
  assert.equal(s.none, undefined);
  s.setItem('a', 5); s.b = { toString: () => 'x' };
  assert.deepEqual([s.a, s.b, s.length, s.key(1), s.key(9)], ['5', 'x', 3, 'a', null]);
  assert.deepEqual(Object.keys(s), ['old', 'a', 'b']);
  assert.ok('a' in s);
  assert.equal(n, 2);
  s.a = 5;
  assert.equal(n, 2, '没变就不算改动');
  s.removeItem('a'); delete s.b;
  assert.deepEqual({ ...s }, { old: '1' });
  s.clear();
  assert.equal(s.length, 0);
});

test('攒一会儿存一次；要被隐藏或关掉时马上存', async () => {
  const s = server(), a = await open(s);
  for (let i = 1; i <= 10; i++) { a.local.n = i; await pass(200); }
  assert.equal(s.puts, 0);
  await pass(3000);
  assert.equal(s.puts, 1);
  assert.equal(s.data.items.n, '10');
  await pass(60e3);
  assert.equal(s.puts, 1, '没改就不存');
  a.local.n = 11;
  await hide();
  assert.equal(s.data.items.n, '11', '隐藏时存上了');
  for (const [n, e] of [['12', 'pagehide'], ['13', 'beforeunload']]) {
    a.local.n = n;
    page.dispatchEvent(new Event(e));
    await settle();
    assert.equal(s.data.items.n, n, e + ' 时存上了');
  }
  assert.equal((await open(s)).local.n, '13', '换一台设备接着玩');
});

test('两台设备都改了：问，选之前两份都在，选哪份就是哪份', async () => {
  const s = server(), a = await open(s), b = await open(s);
  a.local.n = 'a'; await pass(3000);
  b.local.n = 'b'; await pass(3000);
  assert.deepEqual(b.asked.map(({ mine, other }) => [mine.n, other.n]), [['b', 'a']]);
  b.local.n = 'b2';
  await hide(); await pass(60e3);
  assert.equal(b.asked.length, 1, '只问一次');
  assert.equal(s.data.items.n, 'a', '没选就不动服务器上的');
  assert.equal(b.local.n, 'b2', '没选也不动这台的');
  a.local.n = 'a2'; await pass(3000);
  assert.equal(s.data.items.n, 'a2', '没选的时候另一台还在玩');
  b.asked[0].ok(); await settle();
  assert.equal(b.asked.length, 1, '选过了就不为同一台再问');
  assert.equal(s.data.items.n, 'b2', '选了这台的，选的时候又涨的也算');
  a.local.n = 'a3'; await pass(3000);
  assert.equal(a.asked[0].other.n, 'b2', '轮到另一台被问');
  assert.equal(s.data.items.n, 'b2');
});

test('存上了但没收到回音，不算另一台设备', async () => {
  const s = server(), a = await open(s);
  s.mute = true;
  a.local.n = 1; await pass(3000);
  s.mute = false;
  a.local.n = 2; await pass(10e3);
  assert.equal(a.asked.length, 0);
  assert.equal(s.data.items.n, '2');
  assert.deepEqual(a.said, [0, undefined]);
});

test('断网、太大、服务器满：进度留在内存里，说一声，能存了自己补上', async () => {
  const s = server(), a = await open(s);
  a.local.n = 1; await pass(3000);
  s.down = true;
  for (let i = 2; i <= 40; i++) { a.local.n = i; await pass(500); }
  assert.equal(a.said.at(-1), 0);
  assert.equal(s.data.items.n, '1');
  assert.equal(a.local.n, '40');
  await pass(10e3); // 不动了，也要自己再试
  s.down = false;
  await pass(6000);
  assert.equal(s.data.items.n, '40');
  assert.equal(a.said.at(-1), undefined, '提示收起来');
  a.local.big = 'x'.repeat(2000); await pass(3000);
  assert.equal(a.said.at(-1), 413);
  assert.equal(a.local.big.length, 2000);
  assert.equal(s.data.items.big, undefined);
  delete a.local.big; await pass(31e3);
  assert.equal(a.said.at(-1), undefined);
  s.full = true; a.local.n = 41; await pass(3000);
  assert.deepEqual([a.said.at(-1), s.data.items.n, a.local.n], [507, '40', '41']);
  s.full = false; await pass(31e3);
  assert.deepEqual([a.said.at(-1), s.data.items.n], [undefined, '41']);
  s.down = true;
  await assert.rejects(open(s), { status: 0 }, '读不到就不开，不能从头开始再盖掉');
});

test('网页和样式里的网址找得到包里的文件', () => {
  const urls = { 'game/img/a.png': 'blob:a', 'game/img/金 币.png': 'blob:b', 'game/css/x.css': 'blob:c', 'main.js': 'blob:m' };
  const at = finder(urls, 'https://x.test/easy/apps/', 'game/');
  assert.equal(at('img/a.png'), 'blob:a');
  assert.equal(at('./css/../img/a.png?v=3#x'), 'blob:a');
  assert.equal(at('https://x.test/easy/apps/img/a.png'), 'blob:a');
  assert.equal(at('img/金 币.png'), 'blob:b');
  for (const same of ['img/none.png', 'https://cdn.test/img/a.png', 'data:image/png;base64,AA', 'blob:a', '../main.js', '/img/a.png', 'http://']) assert.equal(at(same), same);
  const css = restyle('a{background:url(../img/a.png)}b{src:url( "../img/a.png?#ie" ),url(\'data:x,(1)\')}c{background:url(https://cdn.test/i.png)}', url => at(url, 'css/x.css'));
  assert.equal(css, 'a{background:url(blob:a)}b{src:url("blob:a"),url(\'data:x,(1)\')}c{background:url(https://cdn.test/i.png)}');
});

test('打包连子目录一起', () => {
  const names = Object.keys(hashes(new URL('idle/', import.meta.url)));
  for (const name of ['main.js', 'game/index.html', 'game/css/look.css', 'game/img/tile.png', 'vendor/webgame.js']) assert.ok(names.includes(name), name);
  assert.ok(!names.some(n => n === 'manifest.json' || n.includes('\\') || n === 'game'));
});

test('写了 later 的：代码、字体、样式里用到的图照样先下', () => {
  const all = hashes(new URL('idle/', import.meta.url), ['game/']);
  assert.deepEqual(Object.keys(all).filter(n => all[n].endsWith(' later')), ['game/img/coin.png', 'game/sound/tick.wav']);
  for (const [name, text] of Object.entries(all)) assert.match(text, /^[0-9a-f]{64} [1-9]\d*( later)?$/, name);
});

test('打开以后才下的：要几次只下一次，没进展就重来，名单外的不给，一口气要很多不算捣乱', async t => {
  const loads = [], cut = new AbortController(), names = Array.from({ length: 300 }, (_, i) => `img/${i}.png`);
  const files = later(names, async (name, signal, more) => {
    loads.push(name); more(1);
    const n = loads.filter(x => x === name).length;
    if (name === 'img/7.png' && n < 3) throw Error('断了');
    if (name === 'img/8.png' && n < 2) await new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
    return new Blob([name]);
  }, cut.signal);
  const { port1, port2 } = new MessageChannel(), said = [];
  const end = serve(port1, { later: names, file: files.bring }, m => said.push(m));
  const app = connect(port2, { me: {}, kind: 'solo', setup: 'main' });
  t.after(async () => { cut.abort(); end(); port2.close(); await pass(1000); });
  const got = Promise.all(names.map(n => app.file(n))), again = app.file(names[0]);
  await pass(30e3);
  assert.equal(new Set(await got).size, 300);
  assert.equal(await again, app.url(names[0]));
  assert.equal(loads.filter(n => n === 'img/0.png').length, 1);
  assert.equal(loads.filter(n => n === 'img/7.png').length, 3, '断了自己再试');
  assert.equal(loads.filter(n => n === 'img/8.png').length, 2, '20 秒没进展就重来');
  assert.deepEqual(said, []);
  await assert.rejects(app.file('../../secret'), { status: 404, message: '没下到 ../../secret' });
  loads.length = 0;
  files.rest(); await pass(1000);
  assert.equal(loads.length, 300, '其余的接着下');
});
