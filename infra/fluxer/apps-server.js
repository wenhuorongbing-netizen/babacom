// 小程序的中继：给一个房间里的每步操作编号、盖时间、记到文件，再发给房间里的每个人。它不懂任何游戏的规则。
// 只用 Node 自带的模块。接口说明见 README.md 的“小程序”。令牌不保存，也不写日志。
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { createHash, randomBytes, randomInt } = require('node:crypto');

const { DATA = '/data', APPS = '/apps', FLUXER = 'http://fluxer:8080', PORT = '8080' } = process.env;
const DAY = 864e5;
const OP = 4096, LOG = 1 << 20, SAVE = 1 << 19;   // 一步、一个房间、一份存档最多多少字节
const DISK = 512 << 20;                           // 全部加起来
const BURST = 40, PER_SECOND = 20, STREAMS = 8;   // 每个人：一下子最多几个请求、之后每秒几个、同时开几个房间
const BEAT = 4000, LIFE = +process.env.LIFE || 600e3; // 多久发一次心跳；一条连接最多活多久，到点重连时重新查权限
const TRUST = 60e3;                               // 查过的身份和权限用多久
const IDLE = 90 * DAY;                            // 房间多久没人动就删

class No extends Error { constructor(status) { super(status); this.status = status; } }

// ---------- 你是谁，看得到这个频道吗 ----------
const known = new Map(); // 令牌的哈希 → 这个人
async function ask(token, what) {
  const r = await fetch(FLUXER + '/api/v1' + what, { headers: { Authorization: token }, signal: AbortSignal.timeout(5000) }).catch(() => { throw new No(502); });
  if (r.ok) return r.json();
  await r.body?.cancel();
  throw new No([401, 403, 404].includes(r.status) ? r.status : 502);
}
async function who(req) {
  const token = req.headers.authorization || '';
  if (!/^[\x21-\x7e ]{10,400}$/.test(token)) throw new No(401);
  const key = createHash('sha256').update(token).digest('base64');
  let p = known.get(key);
  if (!p || p.until < Date.now()) {
    p = { until: Date.now() + TRUST, sees: new Map() };
    p.me = ask(token, '/users/@me').then(u => ({ id: u.id, name: String(u.global_name || u.username).slice(0, 40) }));
    p.me.catch(() => known.delete(key));
    known.set(key, p);
  }
  const me = await p.me;
  spend(me.id);
  return { ...me, async sees(channel) {
    if (!p.sees.has(channel)) {
      const q = ask(token, '/channels/' + channel).catch(e => { p.sees.delete(channel); throw e.status === 404 ? new No(403) : e; });
      p.sees.set(channel, q);
    }
    await p.sees.get(channel);
  } };
}
const buckets = new Map(); // 用户 → 还能发几个请求
function spend(id) {
  const now = Date.now(), b = buckets.get(id) || { left: BURST, at: now };
  b.left = Math.min(BURST, b.left + (now - b.at) / 1000 * PER_SECOND);
  b.at = now;
  buckets.set(id, b);
  if (b.left < 1) throw new No(429);
  b.left--;
}

// ---------- 房间 ----------
// 一个房间一个文件：第一行是房间本身，后面一行一步，只往后加。没人走过第一步的房间不落盘。
// 清单里写了 seats 的，坐下和起身也各是一步；没坐下的人是看的人，发不了操作。
const ROOMS = path.join(DATA, 'rooms'), SAVES = path.join(DATA, 'saves');
for (const d of [ROOMS, SAVES]) fs.mkdirSync(d, { recursive: true });
let disk = 0;
for (const d of [ROOMS, SAVES]) for (const f of fs.readdirSync(d)) disk += fs.statSync(path.join(d, f)).size;

function manifest(app) {
  try { return JSON.parse(fs.readFileSync(path.join(APPS, app, 'manifest.json'), 'utf8')); } catch { throw new No(404); }
}
const rooms = new Map();
function room(app, setup, id) {
  const key = `${app}~${setup}~${id}`;
  if (rooms.has(key)) return rooms.get(key);
  const m = manifest(app);
  if (m.kind === 'solo' || !Object.hasOwn(m.choices, setup)) throw new No(404);
  const r = { key, m, file: path.join(ROOMS, key), count: 0, size: 0, at: 0, seats: [], ids: new Map(), streams: new Set(), checks: new Map(), used: Date.now() };
  const text = fs.existsSync(r.file) ? fs.readFileSync(r.file, 'utf8') : '';
  const whole = text.slice(0, text.lastIndexOf('\n') + 1); // 写到一半断电的那一行不算
  if (whole !== text) fs.truncateSync(r.file, Buffer.byteLength(whole));
  const [head, ...ops] = whole.split('\n').slice(0, -1);
  r.head = head || JSON.stringify({ app, setup, rules: m.rules, seed: randomBytes(16).toString('hex') });
  for (const line of ops) mark(r, JSON.parse(line));
  r.size = Buffer.byteLength(whole);
  rooms.set(key, r);
  return r;
}
// 记下了一步，房间跟着变
function mark(r, o) {
  r.count = o.n;
  r.at = o.at;
  r.ids.set(o.by + ' ' + o.id, o.n);
  if (o.sit === undefined) return;
  if (o.sit === null) r.seats[r.seats.indexOf(o.by)] = null; else r.seats[o.sit] = o.by;
}
const plays = (r, id) => !r.m.seats || r.seats.includes(id);
// 这一步该不该收。座位跟着人走，掉线了也留着；清单里写了 away 的，全房间这么多秒没人动，别人才能坐他的位子
function allow(r, me, { sit }) {
  if (!r.m.seats && sit === undefined) return;
  if (sit === undefined || sit === null) { if (!plays(r, me.id)) throw new No(428); return; }
  if (!Number.isInteger(sit) || sit < 0 || !(sit < r.m.seats)) throw new No(400);
  if (r.seats.includes(me.id) || r.seats[sit] && !(Date.now() - r.at > r.m.away * 1e3)) throw new No(423);
}
function add(r, me, id, what) {
  const mine = me.id + ' ' + id;
  if (r.ids.has(mine)) return r.ids.get(mine); // 重发的，已经记过
  allow(r, me, what);
  const o = { n: r.count + 1, id, by: me.id, name: me.name, at: Math.max(r.at, Date.now()), r: randomInt(2 ** 32), ...what }; // 时间只往前走
  const line = JSON.stringify(o) + '\n', text = r.count ? line : r.head + '\n' + line, size = Buffer.byteLength(text);
  if (r.size + size > LOG) throw new No(409);
  if (disk + size > DISK) throw new No(507);
  // 先记下来再发出去。写一半失败就退回原样。
  try { fs.appendFileSync(r.file, text); } catch { try { fs.truncateSync(r.file, r.size); } catch {} throw new No(507); }
  r.size += size; disk += size;
  mark(r, o);
  tell(r, line);
  return o.n;
}
function tell(r, line, only) { // only 是只告诉这个人
  for (const s of r.streams) if (only && s.me.id !== only) continue; else if (s.writableLength > LOG) s.destroy(); else s.write(line); // 收得太慢的断开，让它重连再补
}
// 谁在这里。重连会一下子变两次，所以等半秒再说。
function crowd(r) {
  r.soon ||= setTimeout(() => {
    r.soon = null;
    tell(r, JSON.stringify({ here: [...new Map([...r.streams].map(s => [s.me.id, s.me])).values()] }) + '\n');
  }, 500);
}
// 各端算出来的局面哈希。同一步，玩的人之间对不上，就让大家从头重算；看的人和玩的人对不上，只让他自己重算。
function check(r, me, { n, hash }) {
  if (!Number.isInteger(n) || n < 1 || n > r.count || !/^\w{1,32}$/.test(hash)) throw new No(400);
  const split = JSON.stringify({ split: n }) + '\n';
  let c = r.checks.get(n);
  if (!c) {
    r.checks.set(n, c = { said: new Map() }); // said：谁说是什么
    if (r.checks.size > 50) r.checks.delete(r.checks.keys().next().value);
  }
  c.said.set(me.id, hash);
  if (plays(r, me.id)) {
    c.hash ??= hash;
    if (c.hash !== hash && !c.told) {
      c.told = true;
      console.log(`对不上：${r.key} 第 ${n} 步，来自 ${me.id}`);
      tell(r, split);
    }
  }
  if (c.hash) for (const [id, his] of c.said) if (!plays(r, id)) { // 玩的人还没说的时候，看的人说的先记着
    if (his !== c.hash) tell(r, split, id);
    c.said.delete(id);
  }
}

const streams = new Map(); // 用户 → 开着几条
function listen(r, me, after, res) {
  const open = (streams.get(me.id) || 0) + 1;
  if (open > STREAMS) throw new No(429);
  streams.set(me.id, open);
  const from = after > 0 && after <= r.count ? after : 0;
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  res.write(`{"room":${r.head},"from":${from},"now":${r.count}}\n`);
  // 读旧的和加入房间在同一轮里做完，中间不会漏掉新的一步
  if (r.count > from) res.write(fs.readFileSync(r.file, 'utf8').split('\n').slice(from + 1).join('\n'));
  res.me = { id: me.id, name: me.name };
  r.streams.add(res);
  crowd(r);
  const end = setTimeout(() => res.end(), LIFE);
  res.on('close', () => {
    clearTimeout(end);
    r.streams.delete(res);
    r.used = Date.now();
    const left = streams.get(me.id) - 1;
    left ? streams.set(me.id, left) : streams.delete(me.id);
    crowd(r);
  });
}

// ---------- 存档：每人每个小程序一份 ----------
function load(app, me) {
  try { return JSON.parse(fs.readFileSync(path.join(SAVES, `${app}~${me.id}`), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; return { version: 0, data: null, at: 0 }; }
}
function save(app, me, { version, data }) {
  const old = load(app, me), file = path.join(SAVES, `${app}~${me.id}`);
  if (version !== old.version) throw new No(409); // 另一台设备先存了
  if (data === undefined) throw new No(400);
  const text = JSON.stringify({ version: version + 1, data, at: Date.now() });
  const more = Buffer.byteLength(text) - (old.version ? fs.statSync(file).size : 0);
  if (more > 0 && disk + more > DISK) throw new No(507);
  fs.writeFileSync(file + '.new', text);
  fs.renameSync(file + '.new', file);
  disk += more;
  return { version: version + 1 };
}

// ---------- 网址 ----------
async function body(req, max) {
  const parts = [];
  let size = 0;
  for await (const p of req) { if ((size += p.length) > max) throw new No(413); parts.push(p); }
  let m;
  try { m = JSON.parse(Buffer.concat(parts)); } catch { throw new No(400); }
  if (!m || typeof m !== 'object') throw new No(400);
  return m;
}
const reply = (res, value) => { res.writeHead(value ? 200 : 204, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(value && JSON.stringify(value)); };
const NAME = '([a-z][a-z0-9-]{0,30})';
const ROOM = new RegExp(`^/easy/play/room/${NAME}/${NAME}/((\\d{10,20})-\\w{1,32})$`), MINE = new RegExp(`^/easy/play/save/${NAME}$`);

async function answer(req, res) {
  const url = new URL(req.url, 'http://x'), write = req.method === 'POST' || req.method === 'PUT';
  if (url.pathname === '/easy/play/') return reply(res, { ok: true, rooms: rooms.size, disk });
  const at = url.pathname.match(ROOM), mine = url.pathname.match(MINE);
  if (!at && !mine) throw new No(404);
  if (req.method !== 'GET' && req.method !== (at ? 'POST' : 'PUT')) throw new No(405);
  const me = await who(req);
  if (mine) {
    manifest(mine[1]);
    return reply(res, write ? save(mine[1], me, await body(req, SAVE)) : { ...load(mine[1], me), now: Date.now() });
  }
  await me.sees(at[4]);
  const m = write && await body(req, OP + 200);
  if (res.destroyed) return; // 等的时候对方已经走了
  const r = room(at[1], at[2], at[3]);
  r.used = Date.now();
  if (!write) return listen(r, me, Number(url.searchParams.get('after')) || 0, res);
  if (m.check) return reply(res, check(r, me, m.check));
  const what = m.sit === undefined ? { do: m.do } : { sit: m.sit };
  if (typeof m.id !== 'string' || !/^[\w-]{8,40}$/.test(m.id) || what.do === undefined && what.sit === undefined) throw new No(400);
  if (Buffer.byteLength(JSON.stringify(what)) > OP) throw new No(413);
  reply(res, { n: add(r, me, m.id, what) });
}
const server = http.createServer((req, res) => answer(req, res).catch(e => {
  if (!e.status) console.error('出错', e.message);
  if (res.headersSent) return res.destroy();
  res.writeHead(e.status || 500, { 'Cache-Control': 'no-store', Connection: 'close' });
  res.end();
}));

setInterval(() => { for (const r of rooms.values()) tell(r, '\n'); }, BEAT);
setInterval(() => { // 忘掉没人用的
  const now = Date.now();
  for (const [k, r] of rooms) if (!r.streams.size && now - r.used > TRUST) rooms.delete(k);
  for (const [k, p] of known) if (p.until < now) known.delete(k);
  for (const [k, b] of buckets) if (now - b.at > TRUST) buckets.delete(k);
}, TRUST);
function sweep() { // 删掉很久没人动的房间，存档不删
  for (const f of fs.readdirSync(ROOMS)) {
    const s = fs.statSync(path.join(ROOMS, f));
    if (Date.now() - s.mtimeMs > IDLE && !rooms.has(f)) { fs.unlinkSync(path.join(ROOMS, f)); disk -= s.size; }
  }
}
sweep();
setInterval(sweep, DAY);
process.on('SIGTERM', () => process.exit());
server.listen(+PORT, () => console.log('中继在', server.address().port));
