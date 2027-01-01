// 小程序的中继：给一个房间里的每步操作编号、盖时间、记到文件，再发给房间里的每个人。它不懂任何游戏的规则。
// 只用 Node 自带的模块。接口说明见 docs/apps.md。令牌不保存，也不写日志。
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { createHash, randomBytes, randomInt } = require('node:crypto');

const { DATA = '/data', APPS = '/apps', FLUXER = 'http://fluxer:8080', PORT = '8080' } = process.env;
const DAY = 864e5;
const OP = 4096, LOG = 1 << 20, SAVE = 1 << 19;   // 一步、一个房间、一份存档或快照最多多少字节
const STEPS = 1000;                               // 攒了这么多步，或者四分之一个房间，就该压成快照
const DISK = +process.env.DISK || 512 << 20;      // 全部加起来
const OWN = +process.env.OWN || 32 << 20;         // 一个成员：他开的房间和他的存档一共
const BLOCK = 4096;                               // 再小的文件也占硬盘这么多，每个文件多算这些
const BURST = 40, PER_SECOND = 20, STREAMS = 8;   // 每个人：一下子最多几个请求、之后每秒几个、同时开几个房间
const BEAT = 4000, LIFE = +process.env.LIFE || 600e3; // 多久发一次心跳；一条连接最多活多久，到点重连时重新查权限
const TRUST = 60e3;                               // 查过的身份和权限用多久，假令牌也记这么久
const WRONG = 20;                                 // 同一个来源连着这么多个假令牌，就歇 TRUST 这么久再替它问
const IDLE = 90 * DAY;                            // 房间多久没人动就删

const { hash } = require(path.resolve(APPS, 'sdk.js')); // 和小程序里算局面哈希的是同一个

class No extends Error { constructor(status) { super(status); this.status = status; } }

// ---------- 你是谁，看得到这个频道吗 ----------
const known = new Map(); // 令牌的哈希 → 这个人，假的也记着
const wrong = new Map(); // 来源 → 连着几个假令牌
// 前面的 nginx 写上了对方的地址，对方自己写的会被盖掉。IPv6 一家人有一整段，算同一个来源
const source = req => { const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''; return ip.includes('.') ? ip : ip.split('::')[0].split(':').slice(0, 4).join(':'); };
async function ask(token, what, how) {
  const r = await fetch(FLUXER + '/api/v1' + what, { ...how, headers: { Authorization: token, ...how?.headers }, signal: AbortSignal.timeout(5000) }).catch(() => { throw new No(502); });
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
    const from = source(req), old = wrong.get(from), bad = old?.until > Date.now() ? old : { n: 0 };
    if (bad.n >= WRONG) throw new No(429);
    bad.n++; // 先算错的，问到了再清掉，免得一起来的都放过去
    bad.until = Date.now() + TRUST;
    wrong.set(from, bad);
    p = { until: Date.now() + TRUST, sees: new Map() };
    p.me = ask(token, '/users/@me').then(u => ({ id: u.id, name: String(u.global_name || u.username).slice(0, 40) }));
    p.me.then(() => wrong.delete(from), e => { if (e.status === 502) { known.delete(key); bad.n--; } }); // Fluxer 没答上来，不怪他
    known.set(key, p);
  }
  const me = await p.me;
  spend(me.id);
  return { ...me, token, async sees(channel) {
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
// 一个房间一个文件：第一行是房间本身，后面一行一步，只往后加。没人开过、也没人走过第一步的房间不落盘。
// 压过的房间，第二行是压到第几步和那时的座位，第三行是那时的局面，后面接着是新的步。
// 清单里写了 seats 的，坐下和起身也各是一步；没坐下的人是看的人，发不了操作。
// 删掉的房间在 GONE 里留一个同名的空文件，旧链接就不会再长出一间新的。
const ROOMS = path.join(DATA, 'rooms'), SAVES = path.join(DATA, 'saves'), GONE = path.join(DATA, 'gone');
for (const d of [ROOMS, SAVES, GONE]) fs.mkdirSync(d, { recursive: true });
let disk = 0;
const used = new Map(), theirs = new Map(); // 用户 → 占了多少；用户 → 他开的房间
function grow(id, n, room) { // 多了或少了一整个房间才写 room
  disk += n;
  if (!id) return;
  used.set(id, (used.get(id) || 0) + n);
  if (!room) return;
  if (!theirs.has(id)) theirs.set(id, new Set());
  theirs.get(id)[n > 0 ? 'add' : 'delete'](room);
}
function fits(id, n) {
  if (n > 0 && id && (used.get(id) || 0) + n > OWN) throw new No(402);
  if (n > 0 && disk + n > DISK) throw new No(507);
}
// 这个文件算谁的。房间算开它的人的，没人开过就算走第一步的人的，写在第一行里
function owner(d, f) {
  if (d === SAVES) return f.split('~')[1];
  const b = Buffer.alloc(512), fd = fs.openSync(path.join(d, f));
  try { return JSON.parse(b.toString('utf8', 0, fs.readSync(fd, b)).split('\n')[0]).by; } catch {} finally { fs.closeSync(fd); }
}
const gone = key => fs.existsSync(path.join(GONE, key));
for (const d of [ROOMS, SAVES]) for (const f of fs.readdirSync(d)) {
  if (f.endsWith('.new') || d === ROOMS && gone(f)) fs.unlinkSync(path.join(d, f)); // 写到一半断电留下的；备份时正好在删的
  else grow(owner(d, f), fs.statSync(path.join(d, f)).size + BLOCK, d === ROOMS && f);
}

function manifest(app) {
  try { return JSON.parse(fs.readFileSync(path.join(APPS, app, 'manifest.json'), 'utf8')); } catch (e) { throw e.code === 'ENOENT' ? new No(404) : e; }
}
const rooms = new Map();
function room(app, setup, id) {
  const key = `${app}~${setup}~${id}`;
  if (rooms.has(key)) return rooms.get(key);
  if (gone(key)) throw new No(410);
  const m = manifest(app);
  if (m.kind === 'solo' || !Object.hasOwn(m.choices, setup)) throw new No(404);
  const file = path.join(ROOMS, key), text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const whole = text.slice(0, text.lastIndexOf('\n') + 1); // 写到一半断电的那一行不算
  if (whole !== text) fs.truncateSync(file, Buffer.byteLength(whole));
  const r = { key, m, file, streams: new Set(), checks: new Map(), used: Date.now(), ...read(whole || JSON.stringify({ app, setup, rules: m.rules, seed: randomBytes(16).toString('hex') }) + '\n') };
  if (!whole) r.size = 0;
  rooms.set(key, r);
  return r;
}
// 从文件里的字读出房间现在的样子。till：只读到第几步
function read(text, till = Infinity) {
  const lines = text.split('\n'), snap = JSON.parse(lines[1] || '{}').snap;
  const { rules, by } = JSON.parse(lines[0]), r = { head: lines[0], rules, by, count: 0, at: 0, moved: 0, seats: [], ...snap, ids: new Map(snap?.ids) };
  r.base = r.count;                                                // 压到第几步，没压过是 0
  r.skip = snap ? 3 : 1;                                           // 前面几行不是步
  r.size = Buffer.byteLength(text);
  r.first = Buffer.byteLength(lines.slice(0, r.skip).join('\n')); // 它们占多少
  for (const line of lines.slice(r.skip, -1)) { const o = JSON.parse(line); if (o.n > till) break; mark(r, o); }
  return r;
}
// 记下了一步，房间跟着变
function mark(r, o) {
  r.count = o.n;
  r.at = o.at;
  if (o.rules) r.rules = o.rules;
  if (!o.by) return; // 中继自己记的
  r.moved = o.at;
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
  if (r.seats.includes(me.id) || r.seats[sit] && !(Date.now() - r.moved > r.m.away * 1e3)) throw new No(423);
}
function owned(r, me) { r.by = me.id; r.head = JSON.stringify({ ...JSON.parse(r.head), by: me.id }); }
// 开一间新的，发卡片以前就记下是谁开的。只记自己：落了盘的房间，别人开不了
function begin(r, me) {
  if (r.size && r.by !== me.id) throw new No(409);
  if (r.size) return; // 重发的
  owned(r, me);
  write(r, '', me.id);
}
function add(r, me, id, what) {
  const mine = me.id + ' ' + id;
  if (r.ids.has(mine)) return r.ids.get(mine); // 重发的，已经记过
  allow(r, me, what);
  if (!r.size) owned(r, me);
  return put(r, { id, by: me.id, name: me.name, ...what });
}
function put(r, what) {
  const o = { n: r.count + 1, at: Math.max(r.at, Date.now()), r: randomInt(2 ** 32), ...what }; // 时间只往前走
  const line = JSON.stringify(o) + '\n';
  write(r, line, what.by, what.rules); // 先记下来再发出去
  mark(r, o);
  tell(r, line);
  return o.n;
}
const unwritten = e => { console.error('写不进', e.message); return new No(507); }; // 不一定是满了，原因看日志
// 加到文件后面，头一次带上房间那一行。写一半失败就退回原样
function write(r, line, by, unchecked) {
  const first = !r.size, text = first ? r.head + '\n' + line : line, size = Buffer.byteLength(text), more = first ? size + BLOCK : size;
  if (!unchecked) { // 换规则的那一行不拦，不然满了的房间再也打不开
    if (r.size + size > LOG) throw new No(409);
    fits(by === r.by && r.by, more); // 开房间的人占满了，只拦他，别人在这里照常
  }
  try { fs.appendFileSync(r.file, text); } catch (e) { try { fs.truncateSync(r.file, r.size); } catch {} throw unwritten(e); }
  r.size += size;
  grow(r.by, more, first && r.key);
}
function tell(r, line, only) { // only 是只告诉这个人
  for (const s of r.streams) {
    if (only && s.me.id !== only) continue;
    if (s.writableLength > LOG) s.destroy(); else s.write(line); // 收得太慢的断开，让它重连再补
  }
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
  if (plays(r, me.id) && due(r) && agreed(r, n)) tell(r, JSON.stringify({ snap: n }) + '\n', me.id);
}

// ---------- 快照：把旧的步压成一份局面，房间就写不满，进来的人也不用从头算 ----------
// 中继不懂规则，局面由玩的人交上来。两个玩的人算出来一样才收；只有一个玩的人在场，就信他。
const due = r => r.count - r.base > STEPS || r.size - r.first > LOG / 4;
function agreed(r, n) {
  const c = r.checks.get(n), here = new Set([...r.streams].map(s => s.me.id).filter(id => plays(r, id)));
  return c?.hash && !c.told && n > r.base && [...c.said].filter(([id, his]) => his === c.hash && plays(r, id)).length >= Math.min(2, here.size);
}
function shrink(r, { n, state }) {
  if (!due(r) || !agreed(r, n)) throw new No(409);
  if (state === undefined || hash(state) !== r.checks.get(n).hash) throw new No(400);
  const text = fs.readFileSync(r.file, 'utf8'), old = read(text, n), last = new Map();
  // 每个人最后几步的编号留着：他断线时发的那步可能已经压进去了，回来重发还要认得
  for (const [id, at] of [...old.ids].reverse()) { const by = id.split(' ')[0], l = last.get(by) || []; if (l.length < 3) last.set(by, [...l, [id, at]]); }
  const snap = { count: n, at: old.at, moved: old.moved, seats: old.seats, ids: [...last.values()].flat() };
  const whole = [JSON.stringify({ ...JSON.parse(r.head), rules: old.rules }), JSON.stringify({ snap }), JSON.stringify(state), ...text.split('\n').slice(r.skip + n - r.base)].join('\n');
  const size = Buffer.byteLength(whole);
  if (size >= r.size) throw new No(413); // 局面比那些步还大，压了也没用
  try { fs.writeFileSync(r.file + '.new', whole); fs.renameSync(r.file + '.new', r.file); } catch (e) { throw unwritten(e); }
  grow(r.by, size - r.size);
  Object.assign(r, read(whole));
}

// 删掉自己开的房间。里面的人断开，重连时收到 410
function drop(key, me) {
  if (gone(key)) throw new No(410);
  if (!theirs.get(me.id)?.has(key)) throw new No(403);
  const file = path.join(ROOMS, key), left = path.join(GONE, key), { size } = fs.statSync(file), r = rooms.get(key);
  fs.renameSync(file, left);
  fs.truncateSync(left);
  grow(me.id, -size - BLOCK, key);
  rooms.delete(key);
  r?.streams.forEach(s => s.end());
  r?.streams.clear(); // 已经说完再见的，别再往里写
}
const own = me => ({ used: used.get(me.id) || 0, most: OWN, rooms: [...theirs.get(me.id) || []].map(key => {
  const s = fs.statSync(path.join(ROOMS, key));
  return { at: key.replaceAll('~', '/'), size: s.size + BLOCK, moved: s.mtimeMs };
}) });

const streams = new Map(); // 用户 → 开着几条
function listen(r, me, after, res, peek) { // peek：看一眼就走，不算进来，什么都不记
  if (!peek) {
    r.m = manifest(r.key.split('~')[0]);
    if (r.m.rules > r.rules) put(r, { rules: r.m.rules }); // 小程序换了新规则：记一行，各端在这一行把局面换过去
    tick(r);
    const open = (streams.get(me.id) || 0) + 1;
    if (open > STREAMS) throw new No(429);
    streams.set(me.id, open);
  }
  const from = after >= r.base && after <= r.count ? after : r.base;
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const fresh = r.base && after !== from; // 他手里的接不上了，从快照给起
  // 读旧的和加入房间在同一轮里做完，中间不会漏掉新的一步
  const lines = r.count > from || fresh ? fs.readFileSync(r.file, 'utf8').split('\n') : [];
  const state = fresh ? `,"state":${lines[2]}` : '';
  res.write(`{"room":${r.head},"from":${from},"now":${r.count}${state}}\n`);
  if (r.count > from) res.write(lines.slice(r.skip + from - r.base).join('\n'));
  if (peek) return res.end();
  res.me = { id: me.id, name: me.name };
  r.streams.add(res);
  crowd(r);
  const end = setTimeout(() => { r.streams.delete(res); res.end(); }, LIFE); // 先拿掉：他要是收得慢，end 以后再往里写，整个中继会退出
  res.on('close', () => {
    clearTimeout(end);
    r.streams.delete(res);
    r.used = Date.now();
    const left = streams.get(me.id) - 1;
    left ? streams.set(me.id, left) : streams.delete(me.id);
    crowd(r);
  });
}

// 房间里的钟：清单里写了 tick 的，有人在、又这么多秒没有新的一步，就记一行现在几点
function tick(r) {
  if (r.count && Date.now() - r.at >= r.m.tick * 1e3) try { put(r, { tick: true }); } catch {} // 满了就不记
}

// ---------- 存档：每人每个小程序一份 ----------
// 读出来的是文件里的原文，不拆开：满是小对象的 512 KB，拆开要占几十倍内存，新旧两份一起拆，整个中继就没了
function load(app, me) {
  const name = `${app}~${me.id}`;
  let text;
  try { text = fs.readFileSync(path.join(SAVES, name), 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; return '{"version":0,"data":null,"at":0}'; }
  if (!/^\{"version":\d+,/.test(text) || !text.endsWith('}')) throw new Error('存档坏了：' + name);
  return text;
}
function save(app, me, { version, data }) {
  const old = +load(app, me).match(/^\{"version":(\d+),/)[1], file = path.join(SAVES, `${app}~${me.id}`);
  if (version !== old) throw new No(409); // 另一台设备先存了
  if (data === undefined) throw new No(400);
  const text = JSON.stringify({ version: version + 1, data, at: Date.now() });
  const more = Buffer.byteLength(text) - (old ? fs.statSync(file).size : -BLOCK);
  fits(me.id, more);
  fs.writeFileSync(file + '.new', text);
  fs.renameSync(file + '.new', file);
  grow(me.id, more);
  return { version: version + 1 };
}

// ---------- 换语音服务器 ----------
// Fluxer 里能换的人也能改名和删频道，所以普通成员由我们的机器人代换，它只改这一项。令牌只在服务器的 apps.env 里。
// 人在不在这个语音里，拿他自己的令牌去问，每次都问。没填令牌，或者那个社区没有请机器人，就是 403。
async function move(me, guild, channel, { region }) {
  if (region !== null && !(typeof region === 'string' && /^[a-z0-9-]{1,40}$/.test(region))) throw new No(400);
  if (!process.env.SERVER_BOT_TOKEN) throw new No(403);
  const at = await ask(me.token, `/guilds/${guild}/voice-states/@me`).catch(e => { throw e.status === 404 ? new No(403) : e; });
  if (at.channel_id !== channel) throw new No(403);
  await ask('Bot ' + process.env.SERVER_BOT_TOKEN, '/channels/' + channel, {
    method: 'PATCH', body: JSON.stringify({ rtc_region: region }),
    headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(`${me.name} 换语音服务器`) },
  }).catch(e => { console.error('换语音服务器没成', e.status); throw [401, 404].includes(e.status) ? new No(403) : e; }); // 401 是机器人的令牌不对，不是他的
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
// value 是字符串的，就是已经拼好的 JSON
const reply = (res, value) => { res.writeHead(value ? 200 : 204, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(value && typeof value !== 'string' ? JSON.stringify(value) : value); };
const NAME = '([a-z][a-z0-9-]{0,30})';
const ROOM = new RegExp(`^/easy/play/room/${NAME}/${NAME}/((\\d{10,20})-\\w{1,32})$`), MINE = new RegExp(`^/easy/play/save/${NAME}$`), VOICE = /^\/easy\/play\/voice\/(\d{10,20})\/(\d{10,20})$/;

async function answer(req, res) {
  const url = new URL(req.url, 'http://x'), write = req.method === 'POST' || req.method === 'PUT';
  if (url.pathname === '/easy/play/') return reply(res, { ok: true, rooms: rooms.size, disk });
  const at = url.pathname.match(ROOM), mine = url.pathname.match(MINE), voice = url.pathname.match(VOICE);
  if (!at && !mine && !voice && url.pathname !== '/easy/play/rooms') throw new No(404);
  if (!(at ? ['GET', 'PUT', 'POST', 'DELETE'] : mine ? ['GET', 'PUT'] : voice ? ['PUT'] : ['GET']).includes(req.method)) throw new No(405);
  const me = await who(req);
  if (voice) return reply(res, await move(me, voice[1], voice[2], await body(req, 200)));
  if (!at && !mine) return reply(res, own(me));
  if (req.method === 'DELETE') return reply(res, drop(at.slice(1, 4).join('~'), me)); // 看不到那个频道了也能删，占的还是他的地方
  if (mine) {
    manifest(mine[1]);
    return reply(res, write ? save(mine[1], me, await body(req, SAVE)) : load(mine[1], me).slice(0, -1) + `,"now":${Date.now()}}`);
  }
  await me.sees(at[4]);
  const snap = req.method === 'PUT', m = write && await body(req, snap ? SAVE : OP + 200);
  if (res.destroyed) return; // 等的时候对方已经走了
  const r = room(at[1], at[2], at[3]);
  r.used = Date.now();
  if (snap) return reply(res, shrink(r, m));
  if (!write) return listen(r, me, Number(url.searchParams.get('after')) || 0, res, url.searchParams.has('peek'));
  if (m.check) return reply(res, check(r, me, m.check));
  if (m.open) return reply(res, begin(r, me));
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

setInterval(() => { for (const r of rooms.values()) if (r.streams.size) { tell(r, '\n'); tick(r); } }, BEAT);
setInterval(() => { // 忘掉没人用的
  const now = Date.now();
  for (const [k, r] of rooms) if (!r.streams.size && now - r.used > TRUST) rooms.delete(k);
  for (const m of [known, wrong]) for (const [k, p] of m) if (p.until < now) m.delete(k);
  for (const [k, b] of buckets) if (now - b.at > TRUST) buckets.delete(k);
}, TRUST);
function sweep() { // 删掉很久没人动的房间，存档不删
  for (const f of fs.readdirSync(ROOMS)) {
    const s = fs.statSync(path.join(ROOMS, f));
    if (Date.now() - s.mtimeMs > IDLE && !rooms.has(f)) { grow(owner(ROOMS, f), -s.size - BLOCK, f); fs.unlinkSync(path.join(ROOMS, f)); }
  }
}
sweep();
setInterval(sweep, DAY);
process.on('SIGTERM', () => process.exit());
server.listen(+PORT, () => console.log('中继在', server.address().port));
