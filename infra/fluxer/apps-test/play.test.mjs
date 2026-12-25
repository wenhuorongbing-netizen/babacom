// 同步：真的中继、真的 link.js 和 sdk.js，Fluxer 是假的。规则用真的棋。
import './hooks.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const { join, serve } = await import('../easy/apps/link.js');
const { connect, hash } = await import('sdk');
const rules = await import('../easy/apps/chess/rules.js');

const ROOM = '100000000000000001-abc', SECRET = '100000000000000002-abc';
const people = { 'token-of-alice': 'alice', 'token-of-bob': 'bob', 'token-of-carol': 'carol', 'token-of-dave': 'dave' };
const listen = s => new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
const until = async (ok, what, ms = 15e3) => { for (const end = Date.now() + ms; !ok();) { if (Date.now() > end) assert.fail('等不到：' + what); await new Promise(r => setTimeout(r, 2)); } };

let asked = 0;
const fluxer = http.createServer((req, res) => {
  asked++;
  const who = people[req.headers.authorization], say = (status, body = {}) => { res.writeHead(status); res.end(JSON.stringify(body)); };
  if (!who) return say(401);
  if (req.url === '/api/v1/users/@me') return say(200, { id: '9000' + who, username: who, global_name: who.toUpperCase() });
  if (who === 'dave') return say(403);
  say(req.url.endsWith('02') && who !== 'alice' ? 404 : 200);
});
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-apps-'));
for (const [app, m] of Object.entries({ chess: JSON.parse(fs.readFileSync(new URL('../easy/apps/chess/manifest.json', import.meta.url))), table: { kind: 'room', rules: 1, seats: 2, away: 1, choices: { main: '' } }, list: { kind: 'room', rules: 1, choices: { main: '' } }, one: { kind: 'solo', choices: { main: '' } } })) {
  fs.mkdirSync(path.join(box, 'apps', app), { recursive: true });
  fs.writeFileSync(path.join(box, 'apps', app, 'manifest.json'), JSON.stringify(m));
}
const FLUXER = 'http://127.0.0.1:' + await listen(fluxer);
let relay, port = 0, logs = '';
function up() {
  relay = spawn(process.execPath, [new URL('../apps-server.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')], { env: { ...process.env, DATA: path.join(box, 'data'), APPS: path.join(box, 'apps'), FLUXER, PORT: String(port) } });
  relay.stderr.on('data', d => { logs += d; process.stderr.write(d); });
  return new Promise(ok => relay.stdout.on('data', d => { logs += d; const p = String(d).match(/中继在 (\d+)/); if (p) ok(port = +p[1]); }));
}
await up();

// 站在客户端和中继中间：能断线，能吃掉回音
const wires = new Set();
const wire = { cut: false, mute: false };
const proxy = net.createServer(a => {
  if (wire.cut) return a.destroy();
  const b = net.connect(port, '127.0.0.1');
  wires.add(a); wires.add(b);
  a.pipe(b);
  b.on('data', d => { if (!wire.mute) a.write(d); });
  for (const [x, y] of [[a, b], [b, a]]) { x.on('error', () => {}); x.on('close', () => { wires.delete(x); y.destroy(); }); }
});
const far = await listen(proxy);
const drop = () => { for (const w of wires) w.destroy(); };

const open = [];
function client(name, app, setup, the, { rest = '/' + ROOM, at = port } = {}) {
  const base = `http://127.0.0.1:${at}/easy/play/`, { port1, port2 } = new MessageChannel();
  const c = { name, hashes: [], calls: 0, news: [], ops: [] };
  const end = serve(port1, { room: `${base}room/${app}/${setup}${rest}`, save: `${base}save/${app}`, token: 'token-of-' + name }, m => c.news.push(m));
  const sdk = connect(port2, { me: { id: '9000' + name, name }, kind: 'room', setup });
  c.close = () => { end(); port2.close(); };
  c.sdk = sdk;
  open.push(c);
  if (the) c.act = sdk.room({ start: the.start, step(s, op) { c.ops.push(op.n); const n = the.step(s, op); c.hashes[op.n] = hash(n ?? s); return n; } }, (s, view) => { c.state = s; c.view = view; c.calls++; });
  return c;
}
const list = { start: () => [], step: (s, op) => [...s, op.do] };
after(() => { open.forEach(c => c.close()); relay.kill(); fluxer.closeAllConnections(); fluxer.close(); proxy.close(); drop(); setTimeout(() => fs.rmSync(box, { recursive: true, force: true, maxRetries: 5 }), 200).unref(); });

for (const setup of ['chess', 'xiangqi']) test(`两个人下、第三个人看，随机走 200 步：${setup}`, async () => {
  const [a, b, c] = ['alice', 'bob', 'carol'].map(n => client(n, 'chess', setup, rules));
  const all = [a, b, c];
  await until(() => all.every(x => x.state), '三个人都进来');
  a.act.sit(0);
  await until(() => a.state.seats[0], '先手坐下');
  b.act.sit(1);
  let moved = 0, rounds = 1;
  const settle = async () => { const n = Math.max(...all.map(x => x.view.n)); await until(() => all.every(x => x.view.n >= n && !x.view.waiting.length), '第 ' + n + ' 步到齐'); };
  await until(() => a.state.seats[1], '后手坐下');
  while (moved < 200) {
    await settle();
    const s = c.state, one = [a, b].find(x => '9000' + x.name === s.seats[rules.turn(s)].id), n = one.view.n;
    if (s.over) { one.act({ again: true }); rounds++; }
    else { const ways = rules.GAMES[setup].moves(rules.now(s)); one.act({ move: ways[Math.random() * ways.length | 0], ply: s.line.length }); moved++; }
    await until(() => all.every(x => x.view.n > n), '走了一步');
  }
  const n = c.view.n;
  assert.equal(n, moved + rounds - 1 + 2);
  for (let i = 1; i <= n; i++) assert.ok(a.hashes[i] && a.hashes[i] === b.hashes[i] && b.hashes[i] === c.hashes[i], `第 ${i} 步`);
  for (const x of all) assert.deepEqual(x.ops, Array.from({ length: n }, (_, i) => i + 1), '每一步正好一次');
  // 中途进来的人
  const t = performance.now(), d = client('carol', 'chess', setup, rules);
  await until(() => d.state, '中途进来');
  const took = performance.now() - t;
  assert.equal(d.calls, 1, '赶上以后才画第一次');
  assert.equal(d.hashes[n], a.hashes[n]);
  assert.ok(took < 3000);
  assert.ok(!all.concat(d).some(x => x.news.some(m => m.split)));
  console.log(`# ${setup}：${moved} 步，${rounds} 盘；中途进来 ${took.toFixed()} 毫秒补上 ${n} 步`);
  [...all, d].forEach(x => x.close());
});

test('断网、吃掉回音、中继重启：一步不丢，不重复，顺序一样', async () => {
  const rest = '/100000000000000001-cut';
  const a = client('alice', 'list', 'main', list, { rest }), b = client('bob', 'list', 'main', list, { rest, at: far });
  await until(() => a.state && b.state, '都进来');
  const put = (x, n) => { for (let i = 0; i < n; i++) x.act(x.name + i + '/' + x.view.n); };
  put(a, 5); put(b, 5);
  await until(() => a.state.length === 10 && b.state.length === 10, '10 步');
  wire.cut = true; drop();
  await until(() => !b.view.online, 'bob 知道断了');
  put(a, 5); put(b, 5);
  assert.equal(b.view.waiting.length, 5);
  await until(() => a.state.length === 15, 'alice 照常');
  wire.cut = false;
  let t = performance.now();
  await until(() => a.state.length === 20 && b.state.length === 20 && !b.view.waiting.length, '接回来');
  const back = performance.now() - t;
  assert.ok(back < 15e3);
  // 发出去了，回音没回来
  wire.mute = true;
  b.act('没有回音');
  await until(() => a.state.at(-1) === '没有回音', '中继收到');
  wire.mute = false; drop();
  await until(() => b.state.length === 21 && b.view.waiting.length === 0, '重发以后');
  // 不声不响地断：连接还在，什么都收不到
  wire.mute = true;
  put(a, 1);
  await until(() => a.state.length === 22, 'alice 照常');
  t = performance.now();
  await until(() => !b.view.online, 'bob 自己发现');
  wire.mute = false;
  await until(() => b.state.length === 22, '接回来');
  const silent = performance.now() - t;
  assert.ok(silent < 15e3);
  // 中继重启
  relay.kill();
  await new Promise(r => relay.on('exit', r));
  put(a, 3); put(b, 3);
  await up();
  await until(() => a.state.length === 28 && b.state.length === 28, '重启以后');
  assert.deepEqual(a.state, b.state);
  assert.equal(new Set(a.state).size, 28);
  assert.deepEqual(b.ops, Array.from({ length: 28 }, (_, i) => i + 1));
  console.log(`# 断网后 ${back.toFixed()} 毫秒接回；没有任何提示的断线，发现加接回 ${silent.toFixed()} 毫秒`);
  a.close(); b.close();
});

test('有人算得不一样：先从头重算，还不一样就报出来', async () => {
  const rest = '/100000000000000001-odd';
  let odd = true;
  const a = client('alice', 'list', 'main', list, { rest }), b = client('bob', 'list', 'main', { start: list.start, step: (s, op) => odd && op.n === 3 ? undefined : list.step(s, op) }, { rest });
  await until(() => a.state && b.state, '都进来');
  for (let i = 0; i < 10; i++) a.act(i);
  await until(() => b.view.n === 10, '10 步');
  odd = false;
  await until(() => b.state.length === 10, '重算以后对了');
  assert.ok(!b.news.some(m => m.split));
  odd = true;
  b.act(10);
  await until(() => b.view.n === 11, '再来');
  const c = client('bob', 'list', 'main', { start: list.start, step: () => undefined }, { rest });
  for (let i = 0; i < 9; i++) a.act(i);
  await until(() => c.news.some(m => m.split) || c.view?.n === 20, '20 步');
  for (let i = 0; i < 10; i++) a.act(i);
  await until(() => c.news.some(m => m.split), '报出来');
  assert.match(logs, /对不上：list~main/);
  a.close(); b.close(); c.close();
});

const call = (what, token = 'token-of-alice', method = 'GET', body) => fetch(`http://127.0.0.1:${port}/easy/play/${what}`, { method, headers: { Authorization: token }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }).then(async r => { const v = { status: r.status, value: r.headers.get('content-type')?.includes('ndjson') ? await r.body.cancel() : await r.text() }; return v; });
test('座位：坐下的人才能动，别人的操作不记', async () => {
  const id = '100000000000000001-sit', rest = '/' + id, file = path.join(box, 'data', 'rooms', 'table~main~' + id);
  const post = async (who, body) => (await call('room/table/main' + rest, 'token-of-' + who, 'POST', { id: crypto.randomUUID(), ...body })).status;
  const the = { start: () => [], step: (s, op) => [...s, [op.name, op.sit === undefined ? op.do : 'sit' + op.sit]] };
  const a = client('alice', 'table', 'main', the, { rest }), b = client('bob', 'table', 'main', the, { rest, at: far }), c = client('carol', 'table', 'main', the, { rest });
  await until(() => a.state && b.state && c.state, '都进来');
  assert.equal(await post('alice', { do: 1 }), 428);
  assert.ok(!fs.existsSync(file));
  for (const sit of [-1, 2, 0.5, '0', true, []]) assert.equal(await post('alice', { sit }), 400);
  assert.equal((await call('room/list/main' + rest, 'token-of-alice', 'POST', { id: 'abcdefgh', sit: 0 })).status, 400, '清单里没有座位');
  a.act.sit(0);
  await until(() => b.state.length === 1, 'alice 坐下');
  assert.equal(await post('bob', { sit: 0 }), 423, '有人了');
  assert.equal(await post('alice', { sit: 1 }), 423, '一人一个');
  b.act.sit(1);
  await until(() => b.state.length === 2, 'bob 坐下');
  // 看的人
  const size = fs.statSync(file).size;
  c.act('我也来'); c.act.stand(); c.act.sit(1);
  const lost = () => c.news.flatMap(m => m.lines ?? []).filter(l => l.lost).map(l => l.status);
  await until(() => lost().length === 3 && !c.view.waiting.length, 'carol 知道没记下来');
  assert.deepEqual(lost(), [428, 428, 423]);
  assert.equal(fs.statSync(file).size, size);
  assert.equal(c.state.length, 2);
  // 掉线、中继重启，座位都还在
  drop();
  await until(() => !b.view.online, 'bob 断了');
  await until(() => b.view.online, 'bob 接回');
  b.act('还是我');
  await until(() => a.state.length === 3, 'bob 还坐着');
  relay.kill();
  await new Promise(r => relay.on('exit', r));
  await up();
  b.act('重启也是我');
  await until(() => a.state.length === 4, '重启以后 bob 还坐着');
  assert.equal(await post('carol', { sit: 1 }), 423);
  // 很久没人动，可以接着坐；起身就空出来
  await new Promise(r => setTimeout(r, 1100));
  c.act.sit(1);
  await until(() => a.state.length === 5, 'carol 接着坐');
  assert.equal(await post('bob', { do: 1 }), 428);
  a.act.stand();
  await until(() => a.state.length === 6, 'alice 起身');
  assert.equal(await post('alice', { do: 1 }), 428);
  assert.equal(await post('bob', { sit: 0 }), 200);
  await until(() => [a, b, c].every(x => x.state.length === 7), '到齐');
  assert.deepEqual(a.state, [['ALICE', 'sit0'], ['BOB', 'sit1'], ['BOB', '还是我'], ['BOB', '重启也是我'], ['CAROL', 'sit1'], ['ALICE', 'sitnull'], ['BOB', 'sit0']]);
  assert.deepEqual([b.state, c.state], [a.state, a.state]);
  a.close(); b.close(); c.close();
});
test('看的人算得不一样：只有他自己重算', async () => {
  const rest = '/100000000000000001-see', starts = {};
  const the = name => ({ start: () => { starts[name] = (starts[name] ?? 0) + 1; return []; }, step: (s, op) => name === 'carol' && starts.carol === 1 && op.n === 5 ? undefined : list.step(s, op) });
  const [a, b, c] = ['alice', 'bob', 'carol'].map(n => client(n, 'table', 'main', the(n), { rest }));
  await until(() => a.state && b.state && c.state, '都进来');
  a.act.sit(0); b.act.sit(1);
  for (let i = 0; i < 4; i++) { a.act(i); b.act(i); }
  await until(() => a.view.n === 10 && c.state.length === 10, 'carol 重算以后对了');
  assert.deepEqual(starts, { alice: 1, bob: 1, carol: 2 });
  // 看的人先说，玩的人后说，也一样
  const said = [], say = (who, hash) => call('room/table/main' + rest, 'token-of-' + who, 'POST', { check: { n: 7, hash } });
  const hear = who => fetch(`http://127.0.0.1:${port}/easy/play/room/table/main${rest}?after=10`, { headers: { Authorization: 'token-of-' + who } }).then(async r => { for await (const d of r.body) if (Buffer.from(d).toString().includes('split')) said.push(who); }).catch(() => {});
  hear('alice'); hear('carol');
  await new Promise(r => setTimeout(r, 200));
  await say('carol', 'wrong');
  assert.deepEqual(said, []);
  await say('alice', 'right'); await say('bob', 'right');
  await until(() => said.length, 'carol 收到');
  await new Promise(r => setTimeout(r, 200));
  assert.deepEqual(said, ['carol']);
  assert.ok(![a, b].some(x => x.news.some(m => m.split)));
  a.close(); b.close(); c.close();
});
test('谁能进来', async () => {
  const at = async (...a) => (await call(...a)).status, id = 'abcdefgh', room = 'room/list/main/';
  assert.equal(await at(room + ROOM, 'token-of-nobody'), 401);
  assert.equal(await at(room + ROOM, ''), 401);
  assert.equal(await at(room + SECRET), 200);
  for (const m of [['GET'], ['POST', { id, do: 1 }]]) {
    assert.equal(await at(room + SECRET, 'token-of-carol', ...m), 403, '看不到频道');
    assert.equal(await at(room + ROOM, 'token-of-dave', ...m), 403, '不是成员');
  }
  assert.equal(await at('room/none/main/' + ROOM), 404);
  assert.equal(await at('room/list/other/' + ROOM), 404);
  assert.equal(await at('room/list/constructor/' + ROOM), 404);
  assert.equal(await at('room/one/main/' + ROOM), 404, '单人的没有房间');
  assert.equal(await at('room/list/main/..%2F..%2Fx'), 404);
  assert.ok(!logs.includes('token-of-'), '令牌不进日志');
  assert.ok(!fs.readdirSync(path.join(box, 'data', 'rooms')).some(f => f.includes('02-abc')), '没人走过的房间不落盘');
});
test('限制', async () => {
  const room = 'room/list/main/100000000000000001-max', post = (b, who = 'token-of-carol') => call(room, who, 'POST', b);
  await new Promise(r => setTimeout(r, 2000));
  assert.equal((await post('{')).status, 400);
  assert.equal((await post({ id: 'short', do: 1 })).status, 400);
  assert.equal((await post({ do: 1 })).status, 400);
  assert.equal((await post({ id: 'abcdefgh', do: 'x'.repeat(5000) })).status, 413);
  assert.equal((await post({ check: { n: 9, hash: 'x' } })).status, 400);
  assert.deepEqual(await post({ id: 'abcdefgh', do: 1 }), await post({ id: 'abcdefgh', do: 1 }), '同一个编号只记一次');
  assert.equal(JSON.parse((await post({ id: 'abcdefgh', do: 2 }, 'token-of-bob')).value).n, 2, '别人的编号不算重复');
  const many = await Promise.all(Array.from({ length: 80 }, () => post('{')));
  assert.ok(many.some(r => r.status === 429));
});
test('存档：每人一份，后存的不会盖掉先存的', async () => {
  const [a, b, c] = ['alice', 'alice', 'bob'].map(n => client(n, 'list', 'main'));
  assert.equal((await a.sdk.load()).data, null);
  await b.sdk.load();
  await Promise.all([a.sdk.save({ gold: 1 }), a.sdk.save({ gold: 2 })]);
  await assert.rejects(b.sdk.save({ gold: 9 }), { status: 409 });
  const got = await b.sdk.load();
  assert.deepEqual(got.data, { gold: 2 });
  assert.ok(got.now >= got.at && got.at > Date.now() - 60e3);
  await b.sdk.save({ gold: 3 });
  assert.equal((await c.sdk.load()).data, null);
  await assert.rejects(a.sdk.save('x'.repeat(600e3)), { status: 413 });
  a.close(); b.close(); c.close();
});
test('规则里不能用时钟和 Math.random()，局面不能在外面改', async () => {
  const rest = '/100000000000000001-pure', seen = [];
  const pure = { start: ({ random }) => ({ a: [random()] }), step(s, op) { if (op.do === 'clock') return { a: [Date.now()] }; if (op.do === 'dice') return { a: [Math.random()] }; if (op.do === 'edit') { s.a.push(1); return s; } return { a: [...s.a, op.random(), new Date(op.at).getTime() === op.at] }; } };
  const a = client('alice', 'list', 'main', pure, { rest }), b = client('bob', 'list', 'main', pure, { rest });
  await until(() => a.state && b.state, '都进来');
  for (const what of ['clock', 'dice', 'edit', 'fine']) a.act(what);
  await until(() => a.view.n === 4 && b.view.n === 4, '4 步');
  assert.equal(a.state.a.length, 3);
  assert.deepEqual(a.state, b.state);
  assert.ok(Date.now() > 0 && Math.random() < 1);
  a.close(); b.close();
});
test('说得太多的小程序会被报告', async () => {
  const c = client('alice', 'list', 'main', list, { rest: '/100000000000000001-many' });
  await until(() => c.state, '进来');
  for (let i = 0; i < 300; i++) c.act(i);
  await until(() => c.news.some(m => m.flood), '报告');
  c.close();
});
