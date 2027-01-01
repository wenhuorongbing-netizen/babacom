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
const { serve } = await import('../easy/apps/link.js'), { join } = await import('../easy/apps/room.js');
const { connect, hash } = await import('sdk');
const rules = await import('../easy/apps/chess/rules.js');

const ROOM = '100000000000000001-abc', SECRET = '100000000000000002-abc';
const people = { 'token-of-alice': 'alice', 'token-of-bob': 'bob', 'token-of-carol': 'carol', 'token-of-dave': 'dave' };
for (let i = 0; i < 48; i++) people['token-of-user' + i] = 'user' + i;
const listen = s => new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
const until = async (ok, what, ms = 15e3) => { for (const end = Date.now() + ms; !ok();) { if (Date.now() > end) assert.fail('等不到：' + what); await new Promise(r => setTimeout(r, 2)); } };

let asked = 0, sick = false;
const BOT = 'Bot bot-token', moved = [], at = { alice: '100000000000000005', bob: '100000000000000006' }; // 换语音服务器：机器人收到的，和谁在哪个语音里
const fluxer = http.createServer((req, res) => {
  asked++;
  if (sick) return res.destroy();
  const who = people[req.headers.authorization], say = (status, body = {}) => { res.writeHead(status); res.end(JSON.stringify(body)); };
  if (req.method === 'PATCH') {
    let text = '';
    return req.on('data', d => { text += d; }).on('end', () => { moved.push({ url: req.url, as: req.headers.authorization, body: JSON.parse(text), why: decodeURIComponent(req.headers['x-audit-log-reason']) }); say(req.headers.authorization !== BOT ? 401 : req.url.endsWith('06') ? 403 : 200); });
  }
  if (!who) return say(401);
  if (req.url === '/api/v1/guilds/200000000000000001/voice-states/@me') return at[who] ? say(200, { channel_id: at[who] }) : say(404);
  if (req.url === '/api/v1/users/@me') return say(200, { id: '9000' + who, username: who, global_name: who.toUpperCase() });
  if (who === 'dave') return say(403);
  say(req.url.endsWith('02') && who !== 'alice' ? 404 : 200);
});
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-apps-'));
for (const [app, m] of Object.entries({ chess: JSON.parse(fs.readFileSync(new URL('../easy/apps/chess/manifest.json', import.meta.url))), table: { kind: 'room', rules: 1, seats: 2, away: 1, choices: { main: '' } }, town: { kind: 'room', rules: 1, seats: 50, choices: { main: '' } }, farm: { kind: 'room', rules: 1, tick: 1, choices: { main: '' } }, grow: { kind: 'room', rules: 1, choices: { main: '' } }, list: { kind: 'room', rules: 1, choices: { main: '' } }, one: { kind: 'solo', choices: { main: '' } } })) {
  fs.mkdirSync(path.join(box, 'apps', app), { recursive: true });
  fs.writeFileSync(path.join(box, 'apps', app, 'manifest.json'), JSON.stringify(m));
}
fs.copyFileSync(new URL('../easy/apps/sdk.js', import.meta.url), path.join(box, 'apps', 'sdk.js'));
const FLUXER = 'http://127.0.0.1:' + await listen(fluxer);
const HEAP = fs.readFileSync(new URL('../compose.override.yaml', import.meta.url), 'utf8').match(/--max-old-space-size=\d+/)[0]; // 和线上一样大
let relay, port = 0, logs = '';
function up(more) {
  relay = spawn(process.execPath, [more?.HEAP || HEAP, new URL('../apps-server.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')], { env: { ...process.env, DATA: path.join(box, 'data'), APPS: path.join(box, 'apps'), FLUXER, PORT: String(port), ...more } });
  relay.stderr.on('data', d => { logs += d; process.stderr.write(d); });
  return new Promise((ok, bad) => relay.on('exit', bad).stdout.on('data', d => { logs += d; const p = String(d).match(/中继在 (\d+)/); if (p) ok(port = +p[1]); }));
}
const again = async more => { relay.kill(); await new Promise(r => relay.on('exit', r)); await up(more); };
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
function client(name, app, setup, the, { rest = '/' + ROOM, at = port, old } = {}) {
  const base = `http://127.0.0.1:${at}/easy/play/`, { port1, port2 } = new MessageChannel();
  const c = { name, hashes: [], calls: 0, news: [], ops: [] };
  const end = serve(port1, { room: `${base}room/${app}/${setup}${rest}`, save: `${base}save/${app}`, token: 'token-of-' + name }, m => c.news.push(m));
  const sdk = connect(port2, { me: { id: '9000' + name, name }, kind: 'room', setup, old });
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

test('中间少了一步：不往下算，重连补上', async () => {
  const asks = [], line = n => JSON.stringify({ n, id: 'op-' + n, do: n }) + '\n';
  const holey = http.createServer((req, res) => {
    const after = +new URL(req.url, 'http://x').searchParams.get('after');
    asks.push(after);
    let say = JSON.stringify({ room: {}, from: after, now: 3 }) + '\n';
    for (let n = after + 1; n <= 3; n++) if (asks.length > 1 || n !== 2) say += line(n);
    res.write(say); // 第一次漏掉第 2 步，也不断开。第 1、3 步在同一块里：第 1 步不能跟着丢
  });
  const got = [], skipping = join(`http://127.0.0.1:${await listen(holey)}/`, 'token', lines => got.push(...lines.filter(l => l.n).map(l => l.n)));
  try {
    await until(() => got.includes(3), '第 3 步');
    assert.deepEqual(got, [1, 2, 3]);
    assert.deepEqual(asks, [0, 1]);
  } finally { skipping.close(); holey.closeAllConnections(); holey.close(); }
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

const call = (what, token = 'token-of-alice', method = 'GET', body, from = '127.0.0.1') => fetch(`http://127.0.0.1:${port}/easy/play/${what}`, { method, headers: { Authorization: token, 'X-Forwarded-For': from }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }).then(async r => { const v = { status: r.status, value: r.headers.get('content-type')?.includes('ndjson') ? await r.body.cancel() : await r.text() }; return v; });
test('座位：坐下的人才能动，别人的操作不记', async () => {
  const id = '100000000000000001-sit', rest = '/' + id, file = path.join(box, 'data', 'rooms', 'table~main~' + id);
  const post = async (who, body) => (await call('room/table/main' + rest, 'token-of-' + who, 'POST', { id: crypto.randomUUID(), ...body })).status;
  const the = { start: () => [], step: (s, op) => [...s, [op.name, op.sit === undefined ? op.do : 'sit' + op.sit]] };
  const a = client('alice', 'table', 'main', the, { rest }), b = client('bob', 'table', 'main', the, { rest, at: far }), c = client('carol', 'table', 'main', the, { rest });
  await until(() => a.state && b.state && c.state, '都进来');
  await new Promise(r => setTimeout(r, 2000)); // 前面的测试用掉了请求数，等它攒回来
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
  await again();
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
test('长期房间：10,000 步，旧的压成快照', async () => {
  const id = '100000000000000001-long', rest = '/' + id, file = path.join(box, 'data', 'rooms', 'town~main~' + id), MOST = 10_000;
  const the = { start: () => ({ by: {}, last: [] }), step: (s, op) => ({ by: { ...s.by, [op.by]: (s.by[op.by] ?? 0) + 1 }, last: [...s.last.slice(-19), [op.n, op.random()]] }) };
  const post = (who, body) => call('room/town/main' + rest, 'token-of-' + who, 'POST', body);
  const a = client('alice', 'town', 'main', the, { rest }), b = client('bob', 'town', 'main', the, { rest, at: far });
  await until(() => a.state && b.state, '都进来');
  a.act.sit(48); b.act.sit(49);
  await until(() => b.view.n === 2, '坐下');
  const users = Array.from({ length: 48 }, (_, i) => 'user' + i), last = {};
  for (const [i, u] of users.entries()) assert.equal((await post(u, { id: 'sit-' + u, sit: i })).status, 200);
  let left = MOST - 50, most = 0;
  const seen = setInterval(() => { most = Math.max(most, fs.statSync(file).size); }, 50).unref();
  const work = Promise.all(users.map(async u => { while (left > 0) {
    const n = left--, body = { id: 'one-step-' + n, do: 'x'.repeat(60) };
    for (let r; (r = await post(u, body)).status !== 200;) { assert.equal(r.status, 429); await new Promise(ok => setTimeout(ok, 100)); }
    last[u] = body;
  } }));
  await until(() => a.view.n > 4000, '4000 步', 60e3);
  wire.cut = true; drop(); // bob 断线的时候，房间压了不止一次
  await until(() => a.view.n > 7000, '7000 步', 60e3);
  wire.cut = false;
  await work;
  clearInterval(seen);
  await until(() => a.view.n === MOST && b.view.n === MOST, '10,000 步', 60e3);
  assert.deepEqual(b.state, a.state);
  assert.ok(b.ops.length < MOST - 1000, 'bob 是从快照接上的');
  assert.equal(Object.values(a.state.by).reduce((x, y) => x + y), MOST, '一步不多一步不少');
  for (const when of ['中途进来', '中继重启以后进来']) {
    const t = performance.now(), c = client('carol', 'town', 'main', the, { rest });
    await until(() => c.state, when);
    const took = performance.now() - t;
    assert.ok(took < 3000);
    assert.equal(c.view.n, MOST);
    assert.deepEqual(c.state, a.state);
    assert.ok(c.ops.length <= 1100);
    console.log(`# ${MOST} 步的房间，${when}：${took.toFixed()} 毫秒，重放 ${c.ops.length} 步；文件现在 ${fs.statSync(file).size >> 10} KB，最大时 ${most >> 10} KB`);
    c.close();
    await again();
  }
  // 压掉以后：重发的还认得，座位还在，乱交的快照不收
  assert.deepEqual(await post('user7', last.user7), await post('user7', last.user7));
  assert.ok(+JSON.parse((await post('user7', last.user7)).value).n <= MOST);
  assert.equal((await post('user7', { id: 'sit-again', sit: 48 })).status, 423);
  assert.equal((await call('room/town/main' + rest, 'token-of-user7', 'PUT', { n: MOST, state: { by: {} } })).status, 409);
  await until(() => a.view.online && b.view.online, '接回来');
  assert.equal(a.view.n, MOST);
  assert.ok(![a, b].some(x => x.news.some(m => m.split)));
  a.close(); b.close();
});
test('写满了的房间：有人进来就压掉，接着能用；对不上的快照不收', async () => {
  const id = '100000000000000001-full', url = 'room/list/main/' + id, file = path.join(box, 'data', 'rooms', 'list~main~' + id);
  const the = { start: () => 0, step: (s, op) => s + op.do.length }, act = () => call(url, 'token-of-user1', 'POST', { id: crypto.randomUUID(), do: 'x'.repeat(1500) }).then(r => r.status);
  let text = JSON.stringify({ app: 'list', setup: 'main', rules: 1, seed: '00'.repeat(16) }) + '\n', n = 0;
  while (text.length < (1 << 20) - 4000) text += JSON.stringify({ n: ++n, at: 1, r: 1, id: 'made-' + n, by: '9000bob', name: 'BOB', do: 'x'.repeat(3900) }) + '\n';
  fs.writeFileSync(file, text);
  let was;
  while ((was = await act()) === 200) n++;
  assert.equal(was, 409);
  const put = state => call(url, 'token-of-user1', 'PUT', { n, state }).then(r => r.status);
  assert.equal(await put(5), 409, '还没对过账');
  await call(url, 'token-of-user1', 'POST', { check: { n, hash: hash(5) } });
  assert.equal(await put(6), 400, '和对账的不一样');
  assert.ok(fs.statSync(file).size > 1e6);
  const a = client('bob', 'list', 'main', the, { rest: '/' + id });
  await until(() => a.state, '进来');
  assert.equal(await act(), 409, '两个人说的不一样，不压');
  a.act('还是满的');
  await again(); // 对过的账只在内存里
  await until(() => a.view.online, '他先连回来'); // 他手里已经是最新的一步，也要再报一次
  await new Promise(r => setTimeout(r, 700));
  const b = client('alice', 'list', 'main', the, { rest: '/' + id });
  await until(() => fs.statSync(file).size < 1000, '压掉');
  assert.equal(await act(), 200);
  await until(() => a.view.n > n && b.view?.n === a.view.n, '接着用');
  assert.equal(a.state, b.state);
  a.close(); b.close();
});
test('换了新规则：旧房间接着用', async () => {
  const rest = '/100000000000000001-old', V1 = await import('./old/1.js');
  const V2 = { start: () => ({ sum: 0, since: 0 }), step: (s, op) => ({ ...s, sum: s.sum + 2 * op.do }) }, now = { rest, old: ['../../apps-test/old/1.js'] };
  const a = client('alice', 'grow', 'main', V1, { rest });
  await until(() => a.state === 0, '第 1 版');
  for (let i = 1; i <= 4; i++) a.act(i);
  await until(() => a.state === 10, '走了 4 步');
  fs.writeFileSync(path.join(box, 'apps', 'grow', 'manifest.json'), JSON.stringify({ kind: 'room', rules: 2, old: now.old, choices: { main: '' } }));
  const b = client('bob', 'grow', 'main', V2, now);
  await until(() => b.state, '第 2 版进来');
  assert.deepEqual(b.state, { sum: 10, since: 5 });
  await until(() => a.news.some(m => m.lines?.some(l => l.rules === 2)), '开着旧版的人，外壳会知道');
  a.close();
  b.act(7);
  await until(() => b.state.sum === 24, '用新规则算');
  const c = client('carol', 'grow', 'main', V2, now), d = client('carol', 'grow', 'main', V2, { ...now, rest: '/100000000000000001-new' });
  await until(() => c.state && d.state, '再进来一个，再开一间');
  assert.deepEqual([c.state, c.view.n], [b.state, 6], '只升一次');
  assert.deepEqual([d.state, d.view.n], [V2.start(), 0]);
  b.close(); c.close(); d.close();
  const { whole } = await import('../apps-pack.mjs');
  assert.throws(() => whole({ rules: 2 }, {}), /old/);
  assert.throws(() => whole({ rules: 2, old: ['old/1.js'] }, {}), /old/);
  assert.ok(whole({ rules: 2, old: ['old/1.js'] }, { 'old/1.js': 'x' }));
});
test('房间里的钟：没人动，时间也走，各端一样', async () => {
  const rest = '/100000000000000001-farm', RIPE = 3000;
  const the = { start: () => ({ at: 0 }), step: (s, op) => op.do === 'plant' ? { at: op.at, planted: op.at } : { ...s, at: op.at, ticks: (s.ticks ?? 0) + (op.tick && !op.by ? 1 : 0), ripe: op.at - s.planted >= RIPE } };
  const all = ['alice', 'bob', 'carol'].map(n => client(n, 'farm', 'main', the, { rest })), [a] = all;
  await until(() => all.every(x => x.state), '都进来');
  await new Promise(r => setTimeout(r, 4500));
  assert.equal(a.view.n, 0, '没人走过第一步，不记钟');
  a.act('plant');
  await until(() => all.every(x => x.state.ripe), '熟了');
  assert.ok(a.state.at - a.state.planted < 10e3);
  assert.ok(all.every(x => hash(x.state) === hash(a.state)));
  all.forEach(x => x.close());
  const { n } = a.view, { at } = a.state;
  await new Promise(r => setTimeout(r, 5000));
  const d = client('bob', 'farm', 'main', the, { rest });
  await until(() => d.state, '过一会儿再来');
  assert.equal(d.view.n, n + 1, '没人在的时候不记，进来时补一次');
  assert.ok(d.state.at - at >= 5000);
  d.close();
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
test('乱编的令牌：同一个只问一次 Fluxer，同一个来源连着错太多次就不问了', async () => {
  const at = async (token, from) => (await call('save/one', token, 'GET', undefined, from)).status;
  asked = 0;
  assert.deepEqual(new Set(await Promise.all(Array.from({ length: 50 }, () => at('made-up-token', '10.0.0.1')))), new Set([401]));
  for (let i = 0; i < 50; i++) assert.equal(await at('made-up-token', '10.0.0.1'), 401);
  assert.equal(asked, 1);
  // 每次换一个，一起来
  const many = await Promise.all(Array.from({ length: 100 }, (_, i) => at('made-up-token-' + i, '10.0.0.2')));
  assert.equal(many.filter(s => s === 401).length, 20);
  assert.equal(many.filter(s => s === 429).length, 80);
  assert.equal(asked, 21);
  assert.equal(await at('token-of-user1', '10.0.0.1'), 200);
  assert.equal(await at('token-of-user1', '10.0.0.2'), 200, '已经认识的人照常');
  assert.equal(await at('token-of-user40', '10.0.0.2'), 429, '没见过的要等一会儿');
  assert.equal(await at('token-of-user40', '10.0.0.3'), 200, '别的来源不受影响');
  // 中间对过一次就重新数
  for (let i = 0; i < 38; i++) assert.equal(await at(i === 19 ? 'token-of-user41' : 'made-up-again-' + i, '10.0.0.4'), i === 19 ? 200 : 401);
  // IPv6 换后半段没用
  for (let i = 0; i < 21; i++) assert.equal(await at('made-up-six-' + i, `2001:db8:1:2:${i}::1`), i < 20 ? 401 : 429);
  // Fluxer 没答上来不算错，也不记住
  sick = true;
  for (let i = 0; i < 25; i++) assert.equal(await at('token-of-user42', '10.0.0.5'), 502);
  sick = false;
  assert.equal(await at('token-of-user42', '10.0.0.5'), 200);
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
  // 整个请求没超，但这一步自己超了：{"do":"…"} 正好 4096 字节收，多 1 字节不收
  assert.equal((await post({ id: 'just-over', do: 'x'.repeat(4088) })).status, 413);
  assert.equal((await post({ id: 'just-fits', do: 'x'.repeat(4087) })).status, 200);
  const many = await Promise.all(Array.from({ length: 80 }, () => post('{')));
  assert.ok(many.some(r => r.status === 429));
});
test('聊天里的卡片：看一眼就走，写着谁和谁、轮到谁', async () => {
  const id = '100000000000000001-card', at = 'room/chess/chess/' + id, look = async n => (await (await fetch(`http://127.0.0.1:${port}/easy/play/${at}?peek&after=${n}`, { headers: { Authorization: 'token-of-carol' } })).text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
  const a = client('alice', 'chess', 'chess', rules, { rest: '/' + id }), b = client('bob', 'chess', 'chess', rules, { rest: '/' + id });
  await until(() => a.state && b.state, '都进来');
  await new Promise(r => setTimeout(r, 2000)); // 同上
  const { port1, port2 } = new MessageChannel();
  globalThis.boot = { port: port2, kind: 'room' };
  await import('../easy/apps/chess/card.js');
  const cards = ['alice', 'bob', 'carol'].map(name => {
    const { port1: port, port2: far } = new MessageChannel(), c = { last: 0, port };
    port.onmessage = ({ data }) => { if (data.join) c.in = true; if (data.say) c.say = data.say; };
    port1.postMessage({ setup: 'chess', me: { id: '9000' + name } }, [far]);
    return c;
  });
  const says = async want => {
    for (const c of cards) { await until(() => c.in, '卡片备好'); const lines = await look(c.last); c.last = lines[0].now; c.port.postMessage(lines); }
    await until(() => cards.every((c, i) => c.say === want[i]), want.join(' / '));
  };
  try {
    await says(['等人来下', '等人来下', '等人来下']);
    a.act.sit(0); await until(() => b.state.seats[0], 'alice 坐下');
    b.act.sit(1); await until(() => a.state.seats[1], 'bob 坐下');
    await says(['ALICE 和 BOB\n轮到你', 'ALICE 和 BOB\n轮到ALICE', 'ALICE 和 BOB\n轮到ALICE']);
    a.act({ move: 'e2e4', ply: 0 }); await until(() => b.state.line.length, '走一步');
    assert.equal((await look(2)).length, 2, '只给没看过的');
    await says(['ALICE 和 BOB\n轮到BOB', 'ALICE 和 BOB\n轮到你', 'ALICE 和 BOB\n轮到BOB']);
    b.act({ resign: true }); await until(() => a.state.over, '认输');
    await says(['ALICE 和 BOB\n你赢了', 'ALICE 和 BOB\nALICE赢了', 'ALICE 和 BOB\nALICE赢了']);
    assert.deepEqual(a.view.here.map(p => p.name).sort(), ['ALICE', 'BOB'], '看一眼的人不算在场');
    assert.equal((await call(at + '?peek', 'token-of-dave')).status, 403);
  } finally { delete globalThis.boot; for (const p of [port1, ...cards.map(c => c.port)]) p.close(); }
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
test('满是小对象的大存档，几个人一起反复存和读，中继不会没内存', async () => {
  const data = `[${'{},'.repeat(170e3)}0]`, who = [40, 41, 42, 43].map(n => 'token-of-user' + n);
  await again({ HEAP: '--max-old-space-size=24' }); // 比线上小一半：存的时候把旧的那份也拆开，这么大就不够
  for (let version = 0; version < 3; version++) {
    const got = await Promise.all(who.map(t => call('save/one', t, 'PUT', `{"version":${version},"data":${data}}`)));
    assert.deepEqual(got.map(r => r.status), [200, 200, 200, 200]);
    for (const r of await Promise.all(who.map(t => call('save/one', t)))) assert.ok(r.value.startsWith(`{"version":${version + 1},"data":${data},"at":`) && JSON.parse(r.value).now > 0);
  }
  assert.equal(relay.exitCode, null);
  await again();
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
test('一个人占的地方有上限：满了只拦他，别人照常', async () => {
  const OWN = { OWN: 20_000 }, disk = async () => JSON.parse((await call('')).value).disk;
  const was = await disk();
  await again(OWN);
  assert.equal(await disk(), was, '重启后重新数，和一直记着的一样');
  const at = n => 'room/list/main/100000000000000001-own' + n, step = async (who, n) => (await call(at(n), 'token-of-' + who, 'POST', { id: crypto.randomUUID(), do: 1 })).status;
  const save = async (who, version, data) => (await call('save/one', 'token-of-' + who, 'PUT', { version, data })).status;
  for (let n = 1; n <= 4; n++) assert.equal(await step('user30', n), 200);
  assert.equal(await step('user30', 5), 402, '开不了第 5 间');
  assert.equal(await save('user30', 0, 'x'), 402, '也不能存档');
  assert.equal(await step('user31', 5), 200, '别人能开');
  assert.equal(await step('user31', 1), 200, '别人在他开的房间里照常');
  assert.equal(await step('user30', 5), 200, '他在别人开的房间里照常');
  assert.equal(await save('user31', 0, 'x'.repeat(8000)), 200);
  assert.equal(await save('user31', 1, 'x'.repeat(16_000)), 402);
  assert.equal(await save('user31', 1, 'x'), 200, '变小的总能存');
  // 只有他自己收到提示
  const a = client('user30', 'list', 'main', list, { rest: '/100000000000000001-own1' }), b = client('user31', 'list', 'main', list, { rest: '/100000000000000001-own1' });
  await until(() => a.state && b.state, '都进来');
  a.act('x'.repeat(3000));
  const lost = c => c.news.flatMap(m => m.lines ?? []).filter(l => l.lost).map(l => l.status);
  await until(() => lost(a).length, '他知道没记下来');
  b.act('照常');
  await until(() => a.state.at(-1) === '照常', '别人的他也收得到');
  assert.deepEqual([lost(a), lost(b)], [[402], []]);
  await assert.rejects(a.sdk.save('x'), { status: 402 });
  a.close(); b.close();
  await again(OWN);
  assert.equal(await step('user30', 6), 402, '重启以后还记得');
  // 房间到期删掉，地方就还给他
  relay.kill();
  await new Promise(r => relay.on('exit', r));
  const old = path.join(box, 'data', 'rooms', 'list~main~100000000000000001-own2'), long = Date.now() / 1000 - 91 * 86400;
  fs.utimesSync(old, long, long);
  fs.writeFileSync(old + '.new', 'half');
  await up(OWN);
  assert.ok(!fs.existsSync(old) && !fs.existsSync(old + '.new'));
  assert.equal(await step('user30', 6), 200);
  await again();
});
test('硬盘满了，换过规则的房间也打得开', async () => {
  const file = path.join(box, 'apps', 'list', 'manifest.json'), was = fs.readFileSync(file, 'utf8'), room = 'room/list/main/100000000000000001-full';
  const step = async () => (await call(room, 'token-of-user32', 'POST', { id: crypto.randomUUID(), do: 1 })).status;
  assert.equal(await step(), 200);
  await again({ DISK: 1 });
  assert.equal(await step(), 507, '真的满了');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(was), rules: 2 }));
  try {
    const gone = new AbortController(), r = await fetch(`http://127.0.0.1:${port}/easy/play/${room}`, { headers: { Authorization: 'token-of-user32' }, signal: gone.signal });
    gone.abort();
    assert.equal(r.status, 200);
  } finally { fs.writeFileSync(file, was); await again(); }
});
test('写不进、清单或存档坏了，日志里有原因', async () => {
  const room = 'room/list/main/100000000000000001-dir', file = path.join(box, 'data', 'rooms', 'list~main~100000000000000001-dir'), said = logs.length;
  const step = async what => (await call(what, 'token-of-user33', 'POST', { id: crypto.randomUUID(), do: 1 })).status;
  assert.equal(await step(room), 200);
  fs.rmSync(file);
  fs.mkdirSync(file);
  assert.equal(await step(room), 507);
  fs.rmdirSync(file);
  const manifest = path.join(box, 'apps', 'list', 'manifest.json'), was = fs.readFileSync(manifest, 'utf8');
  fs.writeFileSync(manifest, '{');
  try { assert.equal(await step('room/list/main/100000000000000001-bad'), 500); } finally { fs.writeFileSync(manifest, was); }
  const save = path.join(box, 'data', 'saves', 'list~9000user33');
  for (const broken of ['', '{"version":1,"data":[']) {
    fs.writeFileSync(save, broken);
    for (const how of [[], ['PUT', { version: 1, data: 1 }]]) assert.equal((await call('save/list', 'token-of-user33', ...how)).status, 500, '坏了的存档不当成好的，也不盖掉');
  }
  fs.rmSync(save);
  await until(() => /EISDIR[^]*JSON[^]*存档坏了/.test(logs.slice(said)), '日志');
  await again();
});
test('删房间：只有开的人能删，在里面的人马上知道，地方还给他，旧链接不会再长出一间', async t => {
  const at = '100000000000000001-gone', what = 'room/table/main/' + at, rest = '/' + at, file = path.join(box, 'data', 'rooms', 'table~main~' + at);
  const del = async (who, where = what) => (await call(where, who && 'token-of-' + who, 'DELETE')).status, own = async who => JSON.parse((await call('rooms', 'token-of-' + who)).value);
  const refused = c => c.news.flatMap(m => m.lines ?? []).filter(l => l.refused).map(l => l.refused);
  const all = ['alice', 'bob', 'carol'].map(n => client(n, 'table', 'main', list, { rest })), [a, b, c] = all;
  await until(() => all.every(x => x.state), '都进来');
  assert.equal(await del('alice'), 403, '没人走过的房间不算谁的');
  a.act.sit(0);
  await until(() => b.view.n === 1, 'alice 坐下');
  b.act.sit(1);
  await until(() => a.view.n === 2, 'bob 坐下');
  b.act('x'.repeat(3000));
  await until(() => all.every(x => x.view.n === 3), '走一步');
  assert.equal((await call('rooms', '')).status, 401);
  assert.equal((await call('rooms', 'token-of-alice', 'POST', {})).status, 405);
  assert.equal((await call('save/one', 'token-of-alice', 'DELETE')).status, 405);
  assert.deepEqual([await del(''), await del('nobody'), await del('bob'), await del('carol'), await del('dave')], [401, 401, 403, 403, 403]);
  assert.equal(await del('alice', what + '-no'), 404);
  assert.equal(await del('alice', what + 'no'), 403, '没有的房间和别人的房间，回答一样');
  assert.ok(!(await own('bob')).rooms.some(r => r.at === 'table/main/' + at), '只列自己开的');
  const was = await own('alice'), it = was.rooms.find(r => r.at === 'table/main/' + at), others = was.rooms.filter(r => r !== it), saves = JSON.stringify((await call('save/list', 'token-of-alice')).value.replace(/"now".*/, ''));
  assert.equal(it.size, fs.statSync(file).size + 4096);
  assert.ok(Math.abs(Date.now() - it.moved) < 60e3);
  let went = 0;
  const real = fetch;
  globalThis.fetch = (url, ...more) => { if (String(url).includes(at)) went++; return real(url, ...more); };
  t.after(() => { globalThis.fetch = real; });
  const from = performance.now();
  assert.equal(await del('alice'), 204);
  await until(() => all.every(x => refused(x).length), '三个人都知道了');
  const took = performance.now() - from;
  assert.ok(took < 3000);
  assert.deepEqual(all.map(refused), [[410], [410], [410]]);
  went = 0;
  await new Promise(r => setTimeout(r, 4000));
  assert.equal(went, 0, '不再重连');
  const now = await own('alice');
  assert.equal(was.used - now.used, it.size, '还回来的正好是它占的');
  assert.deepEqual(now.rooms, others, '别的房间没动');
  assert.equal(JSON.stringify((await call('save/list', 'token-of-alice')).value.replace(/"now".*/, '')), saves, '存档没动');
  const dead = async () => {
    for (const who of ['alice', 'bob', 'carol']) for (const m of [['GET'], ['POST', { id: crypto.randomUUID(), do: 1 }], ['POST', { id: crypto.randomUUID(), sit: 0 }], ['PUT', { n: 1, state: 1 }], ['DELETE']]) assert.equal((await call(what, 'token-of-' + who, ...m)).status, 410);
    assert.equal((await call(what, 'token-of-dave')).status, 403);
    assert.ok(!fs.existsSync(file));
  };
  await dead();
  // 备份时正好在删，恢复出来两边都有：算删了
  relay.kill();
  await new Promise(r => relay.on('exit', r));
  fs.writeFileSync(file, `{"app":"table","setup":"main","rules":1,"by":"9000alice"}\n`);
  await up();
  await dead();
  assert.deepEqual(await own('alice'), now, '重启后重新数，一样');
  const late = client('bob', 'table', 'main', list, { rest });
  await until(() => refused(late).length, '旧链接');
  assert.deepEqual(refused(late), [410]);
  console.log(`# 删掉以后 ${took.toFixed()} 毫秒，三个人都看到了；还回 ${it.size} 字节`);
  [...all, late].forEach(x => x.close());
});
test('房间算开它的人的：别人先走一步也不变，也抢不走、塞不给别人', async () => {
  const at = n => 'list/main/100000000000000001-open' + n, to = async (who, n, body, method = 'POST') => (await call('room/' + at(n), 'token-of-' + who, method, body)).status;
  const begin = (who, n, more) => to(who, n, { open: true, ...more }), step = (who, n) => to(who, n, { id: crypto.randomUUID(), do: 1 }), del = (who, n) => to(who, n, undefined, 'DELETE');
  const own = async who => JSON.parse((await call('rooms', 'token-of-' + who)).value), has = async (who, n) => (await own(who)).rooms.find(r => r.at === at(n));
  const [a, b, c] = ['user34', 'user35', 'user36'], before = await own(a);
  assert.equal(await begin(a, 1), 204);
  const empty = (await has(a, 1)).size;
  assert.equal(await begin(a, 1), 204, '没收到回音，再发一次');
  assert.equal((await own(a)).used - before.used, empty, '只算一次');
  assert.equal(await begin(b, 1), 409, '已经有主了');
  assert.equal(await step(b, 1), 200);
  assert.equal(await begin(b, 1), 409);
  assert.ok((await has(a, 1)).size > empty, 'B 走的也占 A 的');
  assert.equal((await own(b)).used, 0);
  // 自己报的名字不算数
  assert.equal(await begin(b, 2, { by: '9000' + c, me: { id: '9000' + c }, id: '9000' + c }), 204);
  assert.ok(await has(b, 2));
  assert.equal(await has(c, 2), undefined);
  assert.deepEqual([await begin('nobody', 3), await begin('dave', 3)], [401, 403]);
  // 没经过“开启”的：算走第一步的人的，以后也认领不走
  assert.equal(await step(b, 4), 200);
  assert.equal(await begin(a, 4), 409);
  assert.ok(await has(b, 4));
  const was = [await own(a), await own(b)];
  await again();
  assert.deepEqual([await own(a), await own(b)], was, '重启后重新数，一样');
  assert.equal(await begin(c, 1), 409);
  assert.deepEqual([await del(b, 1), await del(a, 1)], [403, 204]);
  assert.equal(await begin(a, 1), 410, '删了就不再开');
  assert.deepEqual(await own(a), before);
  // 空房间重启后照常进、照常走
  assert.equal(await begin(a, 5), 204);
  await again();
  const all = [a, b].map(n => client(n, 'list', 'main', list, { rest: '/' + at(5).split('/')[2] }));
  await until(() => all.every(x => x.state), '进空房间');
  all[1].act('先走');
  await until(() => all.every(x => x.state.length === 1), 'B 先走');
  assert.ok(await has(a, 5));
  all.forEach(x => x.close());
  console.log(`# 一间空房间算 ${empty} 字节`);
});
test('只开不玩：上限照样管，90 天没人动就清掉', async () => {
  await again({ OWN: 20_000 });
  const at = n => 'room/list/main/100000000000000001-idle' + n, begin = async (n, who = 'user37') => (await call(at(n), 'token-of-' + who, 'POST', { open: true })).status;
  const own = async () => JSON.parse((await call('rooms', 'token-of-user37')).value);
  for (let n = 1; n <= 4; n++) assert.equal(await begin(n), 204);
  assert.equal(await begin(5), 402, '一个人的占满了');
  assert.equal((await own()).rooms.length, 4);
  assert.equal(await begin(5, 'user38'), 204, '没开成的不占号');
  await new Promise(r => setTimeout(r, 1500));
  assert.ok((await Promise.all(Array.from({ length: 80 }, () => begin(1)))).includes(429), '太快');
  relay.kill();
  await new Promise(r => relay.on('exit', r));
  for (const [n, days] of [[1, 91], [2, 89]]) { const t = Date.now() / 1000 - days * 86400; fs.utimesSync(path.join(box, 'data', 'rooms', at(n).slice(5).replaceAll('/', '~')), t, t); }
  await up({ OWN: 20_000 });
  assert.deepEqual((await own()).rooms.map(r => r.at.at(-1)).sort(), ['2', '3', '4']);
  assert.equal(await begin(6), 204, '地方还回来了');
  await again({ DISK: 1 });
  assert.equal(await begin(7, 'user38'), 507, '全部的满了');
  await again();
});
test('占满的人删一间，马上能再开', async () => {
  await again({ OWN: 20_000 });
  const at = n => 'room/list/main/100000000000000001-room' + n, step = async n => (await call(at(n), 'token-of-user33', 'POST', { id: crypto.randomUUID(), do: 1 })).status;
  for (let n = 1; n <= 4; n++) assert.equal(await step(n), 200);
  assert.equal(await step(5), 402);
  assert.equal((await call(at(2), 'token-of-user33', 'DELETE')).status, 204);
  assert.equal(await step(5), 200);
  assert.equal(await step(6), 402, '只还了一间的');
  await again();
});
test('一边走一边删：不出错，删了的不会活过来', async () => {
  const said = logs.length, pid = relay.pid;
  for (let i = 0; i < 20; i++) {
    const at = 'room/list/main/100000000000000001-race' + i, step = who => call(at, 'token-of-' + who, 'POST', { id: crypto.randomUUID(), do: 1 }), [a, b] = ['user' + (2 * i), 'user' + (2 * i + 1)];
    assert.equal((await step(a)).status, 200);
    const all = await Promise.all([step(b), step(b), step(b), call(at, 'token-of-' + a, 'DELETE'), step(b), step(b), step(a)]);
    assert.equal(all[3].status, 204);
    assert.ok(all.every((r, i) => i === 3 || [200, 410].includes(r.status)), String(all.map(r => r.status)));
    assert.equal((await step(b)).status, 410);
    assert.ok(!fs.existsSync(path.join(box, 'data', 'rooms', 'list~main~100000000000000001-race' + i)));
  }
  assert.equal(relay.pid, pid);
  assert.equal(relay.exitCode, null);
  assert.equal(logs.slice(said), '');
});
test('收得慢的人连接到期，别人接着走，中继不退出', async () => {
  await again({ LIFE: 1500 });
  const at = 'room/list/main/100000000000000001-slow', step = async n => (await call(at, 'token-of-user' + n % 40, 'POST', { id: crypto.randomUUID(), do: 'x'.repeat(3500) })).status;
  for (let n = 0; n < 230; n++) assert.equal(await step(n), 200); // 比网络缓冲大得多，才会积在中继里
  const slow = net.connect(port, '127.0.0.1').on('error', () => {}).pause();
  slow.write(`GET /easy/play/${at} HTTP/1.1\r\nHost: x\r\nAuthorization: token-of-user47\r\n\r\n`);
  await new Promise(r => setTimeout(r, 2000));
  for (let n = 0; n < 3; n++) { assert.equal(await step(n), 200); await new Promise(r => setTimeout(r, 50)); }
  assert.equal(relay.exitCode, null);
  slow.destroy();
  await again();
});
test('换语音服务器：只有正在这个语音里的人能换，机器人只改这一项', async () => {
  const V = 'voice/200000000000000001/100000000000000005', put = (who, body = { region: 'europe' }, to = V) => call(to, 'token-of-' + who, 'PUT', body).then(r => r.status);
  assert.equal(await put('alice'), 403, '没填令牌');
  await again({ SERVER_BOT_TOKEN: 'bot-token' });
  assert.equal(await put('bob'), 403, '在别的语音里');
  assert.equal(await put('carol'), 403, '不在语音里');
  assert.equal(await put('nobody'), 401);
  assert.equal(await put('alice', { region: 'europe' }, 'voice/200000000000000002/100000000000000005'), 403, '社区对不上');
  for (const body of [{}, { region: '' }, { region: 5 }, { region: '../x' }, { name: '改名' }]) assert.equal(await put('alice', body), 400);
  assert.equal(await put('alice', { region: 'europe', name: 'x'.repeat(300) }), 413);
  assert.equal((await call(V)).status, 405);
  assert.equal((await call(V, 'token-of-alice', 'DELETE')).status, 405);
  assert.deepEqual(moved, []);
  assert.equal(await put('alice', { region: 'europe', name: '改名' }), 204);
  assert.equal(await put('alice', { region: null }), 204);
  const one = { url: '/api/v1/channels/100000000000000005', as: BOT, why: 'ALICE 换语音服务器' };
  assert.deepEqual(moved, [{ ...one, body: { rtc_region: 'europe' } }, { ...one, body: { rtc_region: null } }]);
  assert.equal(await put('bob', { region: 'europe' }, 'voice/200000000000000001/100000000000000006'), 403, '机器人在那个频道没有权限');
  at.alice = at.bob;
  assert.equal(await put('alice'), 403, '走了就不能换，每次都重新问');
  at.alice = '100000000000000005';
  await again({ SERVER_BOT_TOKEN: 'CHANGE_ME' });
  assert.equal(await put('alice'), 403, '令牌不对，不能说成是他登录过期');
  await again();
});
