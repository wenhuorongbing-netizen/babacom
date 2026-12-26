// 网页游戏的适配层：存档、换设备、存不上、找文件。网页那一半在测试站上用 idle/ 试。
import './hooks.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { hashes, pack } from '../apps-pack.mjs';

const page = globalThis.document = Object.assign(new EventTarget(), { hidden: false }); // 网页上的事会冒到 window
globalThis.addEventListener = page.addEventListener.bind(page);
const { storage, saves, finder, restyle } = await import('../easy/vendor/webgame.js');
const { later, sides, shelf } = await import('../easy/apps/solo.js'), { serve } = await import('../easy/apps/link.js'), { connect } = await import('sdk');

mock.timers.enable({ apis: ['setTimeout'] });
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
const pass = async ms => { for (; ms > 0; ms -= 500) { mock.timers.tick(Math.min(ms, 500)); await settle(); } };

// 服务器上的一份，和 apps-server.js 一样按版本收
const server = () => ({ cut: false, version: 0, data: null, puts: 0, down: false, full: false, mute: false, max: 1000 });
// cut 是网页关得快，没送到。at 是哪台设备，外壳在上面留一份
async function open(s, first, at = {}) {
  let version = 0;
  const fail = status => { throw Object.assign(Error('存不上'), { status }); };
  const c = { said: [], asked: [] };
  c.local = await saves({
    async load() { if (s.down) fail(0); version = s.version; return { data: structuredClone(s.data), at: 1, now: 2, kept: structuredClone(at.kept) }; },
    async save(data) {
      at.kept = { data: structuredClone(data), at: 7 };
      if (s.cut) await new Promise(() => {});
      if (s.down) fail(0);
      if (s.full) fail(507);
      if (JSON.stringify(data).length > s.max) fail(413);
      if (version !== s.version) fail(409);
      s.data = structuredClone(data); s.version++; s.puts++;
      if (s.mute) fail(0);
      version = s.version;
      delete at.kept;
    },
    keep(data) { if (!c.gone) data ? at.kept = { data: structuredClone(data), at: 8 } : delete at.kept; },
  }, why => c.said.push(why), (other, mine, left) => new Promise(ok => c.asked.push({ other: other.data.items, mine: { ...mine }, left, ok })), first);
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

test('隐藏着一直在变：30 秒存一次；回来、关掉时马上存，正忙也补上', async () => {
  const s = server(), a = await open(s);
  let n = 0;
  const grow = async ms => { for (; ms > 0; ms -= 500) { a.local.n = ++n; await pass(500); } };
  a.local.n = ++n;
  document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); await settle();
  assert.deepEqual([s.puts, s.data.items.n], [1, '1'], '藏起来的那一下马上存');
  await grow(120e3);
  assert.equal(s.puts, 5, '两分钟里存 4 次');
  a.local.n = ++n;
  page.dispatchEvent(new Event('pagehide')); await settle();
  assert.equal(s.data.items.n, String(n), '藏着的时候关掉，也马上存');
  a.local.n = ++n;
  document.hidden = false; document.dispatchEvent(new Event('visibilitychange')); await settle();
  assert.equal(s.data.items.n, String(n), '回来的那一下存');
  // 正在存的时候又变了，又藏起来：存完马上再存
  a.local.n = ++n; page.dispatchEvent(new Event('beforeunload')); a.local.n = ++n;
  await hide(); await settle();
  assert.equal(s.data.items.n, String(n));
  const puts = s.puts;
  a.local.n = ++n; await pass(2500); assert.equal(s.puts, puts); await pass(500); assert.equal(s.puts, puts + 1, '看得见的时候还是 3 秒');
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

// 改一下，马上关掉，没送到
async function snatch(s, c, n) { s.cut = true; c.local.n = n; page.dispatchEvent(new Event('beforeunload')); await settle(); s.cut = false; c.gone = true; }

test('关得快，没送到：下次打开接着玩，自己补上，不问', async () => {
  const s = server(), pc = {}, a = await open(s, {}, pc);
  a.local.n = 1; await pass(3000);
  assert.equal(pc.kept, undefined, '送到了就不留');
  await snatch(s, a, 2);
  assert.equal(s.data.items.n, '1');
  const b = await open(s, {}, pc);
  assert.equal(b.local.n, '2');
  await pass(3000);
  assert.deepEqual([s.data.items.n, b.asked.length, pc.kept], ['2', 0, undefined], '没再改也补上');
  // 正存着又改了，这时关掉：留的是后来的
  s.cut = true; b.local.n = 3; await pass(3000); await snatch(s, b, 4);
  const c = await open(s, {}, pc);
  assert.equal(c.local.n, '4');
  await snatch(s, c, 5); // 补的那份又没送到
  assert.equal((await open(s, {}, pc)).local.n, '5');
  assert.equal((await open(s)).local.n, '2', '别的设备拿不到这台留的');
});

test('这台留的早就送到了，手机上又玩过：不问，也不拿旧的盖', async () => {
  const s = server(), pc = {}, a = await open(s, {}, pc);
  s.mute = true; a.local.n = 1; page.dispatchEvent(new Event('beforeunload')); await settle(); s.mute = false; // 送到了，没等到回音
  assert.equal(pc.kept.data.items.n, '1');
  for (const n of ['2', '3']) { const phone = await open(s); phone.local.n = n; await pass(3000); assert.equal(s.data.items.n, n); }
  const b = await open(s, {}, pc);
  await pass(60e3);
  assert.deepEqual([b.local.n, s.data.items.n, b.asked.length, pc.kept], ['3', '3', 0, undefined]);
});

test('这台留的没送到，手机上又玩过：问，不选就两份都在，选了才定', async () => {
  const s = server(), pc = {}, a = await open(s, {}, pc);
  a.local.n = 1; await pass(3000); await snatch(s, a, 'pc');
  const phone = await open(s); phone.local.n = 'phone'; await pass(3000);
  let b = await open(s, {}, pc);
  await pass(60e3);
  assert.deepEqual(b.asked.map(x => [x.mine.n, x.other.n, x.left]), [['pc', 'phone', 7]]);
  assert.deepEqual([s.data.items.n, pc.kept.data.items.n], ['phone', 'pc']);
  b = await open(s, {}, pc); // 没选就关掉，下次再问
  await pass(3000);
  assert.equal(b.asked.length, 1);
  b.asked[0].ok(); await settle();
  assert.deepEqual([s.data.items.n, b.asked.length, pc.kept], ['pc', 1, undefined]);
  phone.local.n = 'phone2'; await pass(3000);
  assert.deepEqual([phone.asked.length, s.data.items.n], [1, 'pc'], '轮到手机被问');
});

test('以前的存档没有写改到第几下，照样接着玩', async () => {
  const s = server(), pc = {};
  Object.assign(s, { version: 3, data: { id: 'old', items: { n: 'old' } } });
  const a = await open(s, {}, pc);
  await snatch(s, a, 'new');
  const b = await open(s, {}, pc);
  await pass(3000);
  assert.deepEqual([b.local.n, s.data.items.n, b.asked.length], ['new', 'new', 0]);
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

test('first 是一开始就有的，存档里有同名的用存档的', async () => {
  const s = server(), a = await open(s, { lang: 'zh_cn' });
  assert.equal(a.local.lang, 'zh_cn');
  await pass(5000);
  assert.equal(s.puts, 0, '没玩过就不存');
  a.local.lang = 'en';
  await pass(5000);
  assert.equal((await open(s, { lang: 'zh_cn' })).local.lang, 'en');
});

test('打包连子目录一起', () => {
  const names = Object.keys(hashes(new URL('idle/', import.meta.url)));
  for (const name of ['main.js', 'game/index.html', 'game/css/look.css', 'game/img/tile.png', 'vendor/webgame.js']) assert.ok(names.includes(name), name);
  assert.ok(!names.some(n => n === 'manifest.json' || n.includes('\\') || n === 'game'));
});

test('别人的游戏没取下来：清单照旧，说一句；取下来了就重算', t => {
  const said = t.mock.method(console, 'log', () => {}), apps = pathToFileURL(fs.mkdtempSync(os.tmpdir() + '/pack-') + '/');
  t.after(() => fs.rmSync(apps, { recursive: true }));
  fs.mkdirSync(new URL('a/', apps));
  fs.writeFileSync(new URL('a/main.js', apps), '1');
  fs.writeFileSync(new URL('a/manifest.json', apps), JSON.stringify({ kind: 'solo', files: { 'game/x.js': '旧的 1', 'gone.js': '旧的 2' } }));
  const files = () => JSON.parse([...pack(apps).values()][0]).files;
  assert.deepEqual([Object.keys(files()), files()['game/x.js']], [['game/x.js', 'main.js'], '旧的 1'], '只有 game/ 里的照旧');
  assert.match(said.mock.calls[0].arguments[0], /^a：没有 game\/，那 1 个文件/);
  fs.mkdirSync(new URL('a/game/', apps));
  assert.deepEqual(Object.keys(files()), ['main.js']);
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
  const end = serve(port1, { later: names, ask: async m => files.bring(m.file) }, m => said.push(m));
  const app = connect(port2, { me: {}, kind: 'solo', setup: 'main' });
  t.after(async () => { cut.abort(); end(); port2.close(); await pass(1000); });
  const got = Promise.all(names.map(n => app.file(n))), again = app.file(names[0]);
  await pass(30e3);
  assert.deepEqual(said, []);
  assert.equal(new Set(await got).size, 300);
  assert.equal(await again, app.url(names[0]));
  assert.equal(loads.filter(n => n === 'img/0.png').length, 1);
  assert.equal(loads.filter(n => n === 'img/7.png').length, 3, '断了自己再试');
  assert.equal(loads.filter(n => n === 'img/8.png').length, 2, '20 秒没进展就重来');
  await assert.rejects(app.file('../../secret'), { status: 404, message: '没下到 ../../secret' });
  loads.length = 0;
  files.rest(); await pass(1000);
  assert.equal(loads.length, 300, '其余的接着下');
});

// 小程序那头的 SDK 和外壳这头的 link.js 接在一起
function pair(t, ask) {
  const { port1, port2 } = new MessageChannel(), heard = [], asked = [];
  const end = serve(port1, { ask: ask && (async m => { asked.push(m); return ask(m); }) }, m => heard.push(m));
  t.after(async () => { end(); port2.close(); await pass(1000); });
  return { heard, asked, port: port2, app: connect(port2, { me: {}, kind: 'solo', setup: 'main' }) };
}
const AT = 1.7e12;

test('外壳留的那份：没送到才在，按账号和小程序分开，选了另一台的就不再放', async t => {
  const box = new Map(), sent = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => box.get(k) ?? null, setItem(k, v) { box.set(k, v); }, removeItem: k => box.delete(k) } });
  let up = true;
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    if (body) sent.push(JSON.parse(new TextDecoder().decode(body)).data);
    if (body && !up) throw Error('没送到');
    return Response.json(body ? { version: 1 } : { version: 0, data: null, at: 0, now: Date.now() + 5000 });
  });
  const start = (user, app = 'idle') => {
    const { port1, port2 } = new MessageChannel(), mine = shelf(user, app), end = serve(port1, { save: '/save', token: 'x', shelf: mine }, () => {});
    t.after(async () => { end(); port2.close(); await pass(1000); });
    return { mine, app: connect(port2, { me: {}, kind: 'solo', setup: 'main' }) };
  };
  const a = start('1'), big = 'x'.repeat(4e5);
  assert.equal((await a.app.load()).kept, undefined);
  await a.app.save({ big }); await settle();
  assert.equal(box.size, 0, '送到了就拿掉');
  up = false;
  await assert.rejects(a.app.save({ big, n: 1 }), { status: 0 });
  const { kept } = await start('1').app.load();
  assert.deepEqual(kept.data, { big, n: 1 });
  assert.ok(Math.abs(kept.at - Date.now() - 5000) < 2000, '时间按服务器的钟');
  for (const [user, app] of [['2', 'idle'], ['1', 'other']]) assert.equal((await start(user, app).app.load()).kept, undefined, '换了人、换了小程序都拿不到');
  a.app.keep({ n: 2 }); await settle();
  assert.deepEqual((await a.app.load()).kept.data, { n: 2 });
  a.app.keep({ n: 'x'.repeat(2 ** 19) }); await settle();
  assert.deepEqual((await a.app.load()).kept.data, { n: 2 }, '比服务器肯收的还大，不留');
  a.app.keep(null); await settle();
  assert.equal(box.size, 0);
  a.app.keep({ n: 3 }); await settle();
  a.mine.close(); a.app.keep({ n: 4 }); await settle();
  assert.equal(box.size, 0, '选了另一台的');
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem() { throw Error('不让用'); }, setItem() { throw Error('满了'); }, removeItem() {} } });
  up = true;
  const b = start('1');
  assert.equal((await b.app.load()).kept, undefined);
  await b.app.save({ n: 5 });
  assert.deepEqual(sent.at(-1), { n: 5 }, '没地方留，照样存');
});

test('没存上、选一份、会重新加载：说得对的才到外壳', async t => {
  const { app, heard, asked } = pair(t, sides);
  app.unsaved(0); app.unsaved(507); app.unsaved(); app.reopen();
  assert.equal(await app.pick({ size: 1 }, { size: 3 * 2 ** 20 }, AT), undefined);
  assert.deepEqual(heard, [{ unsaved: 0 }, { unsaved: 507 }, { unsaved: null }, { reopen: true }]);
  assert.deepEqual(asked.map(m => m.pick), [[{ size: 1, note: undefined, at: undefined }, { size: 3 * 2 ** 20, note: undefined, at: undefined }]]);
  await app.pick({ size: 1, note: '第 3 天', at: AT - 5 }, { size: 2 }, AT);
  assert.deepEqual(asked.pop().pick[0], { size: 1, note: '第 3 天', at: AT - 5 });
  for (const bad of ['0', NaN, -1, null, {}]) assert.throws(() => app.unsaved(bad), TypeError);
  for (const bad of [[], [{ size: 1 }], [{ size: 1 }, { size: NaN }, AT], [{ size: 1 }, { size: 2 }, 'x'], [{ size: 1 }, { size: 2, note: 5 }, AT], [{ size: 1, at: 'x' }, { size: 2 }, AT]]) await assert.rejects(app.pick(...bad), TypeError);
  assert.equal(asked.length, 1);
  await assert.rejects(pair(t).app.pick({ size: 1 }, { size: 2 }, AT), { status: 400 }, '不是单人的不能用');
});

test('绕开 SDK 乱说的，外壳一句也不收', async t => {
  const { port, heard } = pair(t, sides), back = [];
  port.addEventListener('message', ({ data }) => back.push(...data));
  for (const m of [null, 1, 'x', [], {}, { ready: 1 }, { failed: 'x' }, { pong: {} }, { esc: 1 }, { reopen: 1 }, { split: '1' }, { unsaved: 'constructor' }, { unsaved: undefined }, { unsaved: 1.5 }, { flood: true }, { lines: [{ refused: 401 }] }, { picked: true }, { pick: [], at: 1 }]) port.postMessage(m);
  const p = { size: 1 }, bad = [[1, AT], [[], AT], [[p], AT], [[p, p, p], AT], [[p, null], AT], [[p, {}], AT], [[p, { size: NaN }], AT], [[p, { size: -1 }], AT], [[p, { size: '9' }], AT], [[p, { size: 1e300 }], AT], [[p, { size: 1, note: {} }], AT], [[p, { size: 1, note: null }], AT], [[{ size: 1, at: 5 }, p], AT], [[{ size: 1, at: 'x' }, p], AT], [{ length: 2, 0: p, 1: p }, AT], [[p, p]], [[p, p], NaN], [[p, p], 'x'], [[p, p], 0], [[p, p], 1e300]];
  bad.forEach(([pick, at], i) => port.postMessage({ k: i + 1, pick, at }));
  await settle();
  assert.deepEqual(heard, []);
  assert.deepEqual(back, bad.map((_, i) => ({ k: i + 1, status: 400 })));
  assert.deepEqual(sides({ pick: [{ size: 0 }, { size: 21e6 }], at: AT }), ['0 KB', '20.0 MB']);
});

test('进度的说明：游戏写的一句放在大小前面，只留一行，太长就截短', () => {
  const say = note => sides({ pick: [{ size: 0, note }, { size: 0 }], at: AT })[0];
  assert.equal(say('第 3 天，木头 120'), '第 3 天，木头 120，0 KB');
  assert.equal(say('  一\n\n二\u202e\u200b三 '), '一 二 三，0 KB', '换行、倒着写、看不见的字都不留');
  assert.equal(say(' \n'), '0 KB');
  assert.equal(say('😀'.repeat(1e5)), '😀'.repeat(40) + '，0 KB');
});

test('sdk.js 和 webgame.js 各不超过 8192 字节', () => { // 上限写在 docs/apps.md 的“上限”里
  for (const f of ['apps/sdk.js', 'vendor/webgame.js']) assert.ok(fs.statSync(new URL('../easy/' + f, import.meta.url)).size <= 8192, f + ' 太大了');
});
