// 小程序唯一能用的接口，用法见 docs/apps.md。小程序里写 import app from 'sdk'。

// 局面的指纹。各端拿它对账。
export function hash(state) {
  const s = JSON.stringify(state);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x9e3779b1);
    b = Math.imul(b ^ c, 0x5f356495);
    a ^= b >>> 15; b ^= a >>> 13;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
// 从一个种子出来的一串数，各端一样，0 ≤ x < 1
function dice(seed) {
  return () => {
    let t = seed = seed + 0x6d2b79f5 | 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
}
// 规则算的时候，时钟和随机数都不许用：每个人那里不一样，局面就散了
const no = () => { throw Error('规则里不能用时钟和 Math.random()，请用 op.at 和 op.random()'); };
const clock = new Proxy(Date, { construct: (D, a) => a.length ? new D(...a) : no(), apply: no, get: (D, k) => k === 'now' ? no : D[k] });
function pure(fn) {
  const { random } = Math, D = Date;
  Math.random = no;
  globalThis.Date = clock;
  try { return freeze(fn()); } finally { Math.random = random; globalThis.Date = D; }
}
function freeze(x) {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) Object.values(Object.freeze(x)).forEach(freeze);
  return x;
}

const WHY = { 400: '外壳不认这句话', 0: '网不通，没存上', 402: '你占的地方满了', 409: '另一台设备先存了，请重新读', 413: '存档太大了', 507: '服务器存不下了' };

const whole = n => Number.isInteger(n) && n >= 0;
const need = (ok, words) => { if (!ok) throw TypeError(words); };

export function connect(port, { me, kind, setup, opener = false, urls = {}, old = [] }) {
  const asks = new Map(), coming = {};
  let count = 0, version = 0, saving = Promise.resolve(), hear = () => {};
  const ask = m => new Promise((ok, bad) => { asks.set(++count, { ok, bad }); port.postMessage({ k: count, ...m }); });
  port.addEventListener('message', ({ data }) => {
    if (!Array.isArray(data)) return;
    if (!data[0]?.k) return hear(data);
    const { k, value, status } = data[0], { ok, bad } = asks.get(k) ?? {};
    if (!asks.delete(k)) return;
    status === undefined ? ok(value) : bad(Object.assign(Error(WHY[status] || '没存上'), { status }));
  });
  port.start?.();

  return {
    me, kind, setup, opener,
    url: file => urls[file],
    // 清单里写了 later 的文件：要的时候才下，下好了给网址
    async file(name) {
      return urls[name] ??= await (coming[name] ??= ask({ file: name }).then(URL.createObjectURL, ({ status }) => { throw Object.assign(Error('没下到 ' + name), { status }); }).finally(() => { delete coming[name]; }));
    },
    // 存档：每人一份，存在服务器上。at 是上次存的时间，now 是现在，都是服务器的钟。
    // kept 是上次关掉时没送到、留在这台设备上的那份 { data, at }，没有就不写
    async load() {
      const { data, at, now, kept, ...v } = await ask({});
      version = v.version;
      return { data, at, now, kept };
    },
    save(data) {
      const one = saving.then(async () => { version = (await ask({ version, data })).version; });
      saving = one.catch(() => {});
      return one;
    },
    // 下面四句只有单人的能用，外壳会再查一遍
    // 没存上：status 是原因，不写就是存上了，提示收起来
    unsaved(status) {
      need(status === undefined || whole(status), 'unsaved(status)：status 是存档失败的状态码');
      port.postMessage({ unsaved: status ?? null });
    },
    // 上一次 save 还没完，网页就要关了：先在这台设备上留一份
    keep(data) { port.postMessage({ keep: data }); },
    // 两台设备都存了，让人选一份：mine、other 是 { size, note }，字节数和一句说明，说明可以不写；mine.at 是什么时候留下的，不写就是现在；at 是另一份存的时间。选了这台的才回来，选另一台的会重新打开
    async pick(mine, other, at) {
      need([mine, other].every(p => whole(p?.size) && ['undefined', 'string'].includes(typeof p.note)) && whole(at) && whole(mine.at ?? 0), 'pick({ size, note }, { size, note }, at)：size 是字节数，note 是一句话，at 是毫秒');
      await ask({ pick: [mine, other].map(({ size, note, at }) => ({ size, note, at })), at });
    },
    // 会重新加载自己：再加载时外壳就重开一次，不当成出错
    reopen() { port.postMessage({ reopen: true }); },
    // 房间：rules 是 { start, step }，draw 在局面变了以后调用。返回的函数用来走一步，它的 sit(几号) 和 stand() 是坐下和起身。
    room({ start, step }, draw) {
      const view = { n: 0, here: [], voice: [], online: false, waiting: [] }, sent = new Map();
      let state, now = Infinity, splits = 0, kept, since = 0, checks = 0;
      let past, rules; // 以前各版的规则，第 1 版在 0 号；房间现在用第几版
      const law = () => past[rules - 1] ?? { start, step };
      function vouch() { // 报上现在的局面
        kept = { n: view.n, state };
        port.postMessage({ check: { n: view.n, hash: hash(state) } });
      }
      function take(m) {
        if (m.room) {
          now = m.now;
          if (m.from && !('state' in m)) { if (view.n === now) vouch(); return; } // 中继可能重启过，不记得对过的账
          view.n = m.from;
          rules = m.room.rules;
          state = m.from ? freeze(m.state) : pure(() => law().start({ setup, random: dice(parseInt(m.room.seed.slice(0, 8), 16)) }));
          if (m.from) sent.clear(); // 压进快照的那些步不会再来了
        } else if (m.n) {
          const { r, id, ...op } = m, { n } = op;
          view.n = n;
          sent.delete(id);
          op.random = dice(r);
          try {
            if (m.rules) while (rules < m.rules) { state = pure(() => law().upgrade(state, op)); rules++; }
            else state = pure(() => law().step(state, op)) ?? state;
          } catch (e) { console.error(`第 ${n} 步出错，跳过`, e); }
          // 每 10 步对一次账。一秒里对过 5 次以后每 100 步一次，免得占掉自己的请求数
          if (Date.now() - since > 1000) { since = Date.now(); checks = 0; }
          if (n % (checks < 5 ? 10 : 100) === 0 && n > now - 10 || n === now) {
            checks++;
            vouch();
          }
        } else if (m.snap) port.postMessage({ snap: kept }); // 中继要把旧的步压掉，交上刚对过账的局面
        else if (m.here) view.here = m.here;
        else if (m.voice) view.voice = m.voice;
        else if (m.lost) sent.delete(m.lost);
        else if ('online' in m) view.online = m.online;
        else if (m.split) port.postMessage(splits++ ? { split: m.split } : { again: true }); // 先从头重算一次，还不对就报出来
      }
      const show = () => { if (view.n >= now) draw(state, { ...view, waiting: [...sent.values()] }); };
      hear = lines => { lines.forEach(take); show(); };
      Promise.all(old.map(file => import('app/' + file))).then(all => { past = all; port.postMessage({ join: true }); }, e => { console.error(e); port.postMessage({ failed: true }); });
      const send = (what, shown) => {
        const id = crypto.randomUUID();
        sent.set(id, shown);
        port.postMessage({ id, ...what });
        show();
      };
      const sit = i => send({ sit: i }, { sit: i });
      return Object.assign(what => send({ do: what }, what), { sit, stand: () => sit(null) });
    },
  };
}

export default globalThis.boot && connect(boot.port, boot);
