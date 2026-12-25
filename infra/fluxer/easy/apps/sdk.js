// 小程序唯一能用的接口，用法见 README.md 的“小程序”。小程序里写 import app from 'sdk'。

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

const WHY = { 400: '外壳不认这句话', 0: '网不通，没存上', 409: '另一台设备先存了，请重新读', 413: '存档太大了', 507: '服务器存不下了' };

const whole = n => Number.isInteger(n) && n >= 0;
const need = (ok, words) => { if (!ok) throw TypeError(words); };

export function connect(port, { me, kind, setup, urls = {} }) {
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
    me, kind, setup,
    url: file => urls[file],
    // 清单里写了 later 的文件：要的时候才下，下好了给网址
    async file(name) {
      return urls[name] ??= await (coming[name] ??= ask({ file: name }).then(URL.createObjectURL, ({ status }) => { throw Object.assign(Error('没下到 ' + name), { status }); }).finally(() => { delete coming[name]; }));
    },
    // 存档：每人一份，存在服务器上。at 是上次存的时间，now 是现在，都是服务器的钟。
    async load() {
      const { data, at, now, ...v } = await ask({});
      version = v.version;
      return { data, at, now };
    },
    save(data) {
      const one = saving.then(async () => { version = (await ask({ version, data })).version; });
      saving = one.catch(() => {});
      return one;
    },
    // 下面三句只有单人的能用，外壳会再查一遍
    // 没存上：status 是原因，不写就是存上了，提示收起来
    unsaved(status) {
      need(status === undefined || whole(status), 'unsaved(status)：status 是存档失败的状态码');
      port.postMessage({ unsaved: status ?? null });
    },
    // 两台设备都存了，让人选一份：mine、other 是 { size, note }，字节数和一句说明，说明可以不写；at 是另一份存的时间。选了这台的才回来，选另一台的会重新打开
    async pick(mine, other, at) {
      need([mine, other].every(p => whole(p?.size) && ['undefined', 'string'].includes(typeof p.note)) && whole(at), 'pick({ size, note }, { size, note }, at)：size 是字节数，note 是一句话，at 是毫秒');
      await ask({ pick: [mine, other].map(({ size, note }) => ({ size, note })), at });
    },
    // 会重新加载自己：再加载时外壳就重开一次，不当成出错
    reopen() { port.postMessage({ reopen: true }); },
    // 房间：rules 是 { start, step }，draw 在局面变了以后调用。返回的函数用来走一步。
    room({ start, step }, draw) {
      const view = { n: 0, here: [], online: false, waiting: [] }, sent = new Map();
      let state, now = Infinity, splits = 0;
      function take(m) {
        if (m.room) {
          now = m.now;
          if (m.from) return;
          view.n = 0;
          state = pure(() => start({ setup, random: dice(parseInt(m.room.seed.slice(0, 8), 16)) }));
        } else if (m.n) {
          view.n = m.n;
          sent.delete(m.id);
          const { n, by, name, at } = m;
          try {
            const next = pure(() => step(state, { n, by, name, at, do: m.do, random: dice(m.r) }));
            if (next !== undefined) state = next;
          } catch (e) { console.error(`第 ${n} 步出错，跳过`, e); }
          if (n % 10 === 0 && n > now - 10) port.postMessage({ check: { n, hash: hash(state) } });
        } else if (m.here) view.here = m.here;
        else if (m.lost) sent.delete(m.lost);
        else if ('online' in m) view.online = m.online;
        else if (m.split) port.postMessage(splits++ ? { split: m.split } : { again: true }); // 先从头重算一次，还不对就报出来
      }
      const show = () => { if (view.n >= now) draw(state, { ...view, waiting: [...sent.values()] }); };
      hear = lines => { lines.forEach(take); show(); };
      port.postMessage({ join: true });
      return what => {
        const id = crypto.randomUUID();
        sent.set(id, what);
        port.postMessage({ id, do: what });
        show();
      };
    },
  };
}

export default globalThis.boot && connect(boot.port, boot);
