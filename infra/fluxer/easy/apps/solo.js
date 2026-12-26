// 外壳里只有单人小程序才用的部分，看到清单是单人的才取。小程序的话先查过再用，查不过的回 400。
import { h, sheet, size } from './shell.js';

// 存档没存上，进度还在小程序的内存里
const UNSAVED = { __proto__: null, 0: '网不通，进度还没存上。先别关，网好了会自己存', 401: '登录过期了，进度只留在这台设备上。重新登录再打开，会接着存', 402: '你开的房间和存档占满了，进度还没存上。先别关，会自己再试', 413: '存档太大，进度存不上，关掉就没了', 507: '服务器存不下了，进度还没存上。先别关，会自己再试' };
const CSS = `#pick { position: absolute; inset: 0; display: grid; place-content: center; gap: .8em; padding: 1.2em; background: #090A0CE6; color: var(--text-primary); outline: 0; }
#pick p { max-width: 28em; margin-bottom: .8em; }
#pick .ghost { justify-content: center; height: auto; min-height: 2.8em; white-space: normal; font-size: 1em; }`;
const no = status => Object.assign(Error(), { status });
const count = n => Number.isInteger(n) && n >= 0;

// 让人选的两份进度：size 是字节数，note 是游戏自己的一句说明，可以没有。at 是什么时候的，这台的不写就是现在。说明只留一行 40 个字，排不了版
const line = note => [...note.slice(0, 200).replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 40).join('');
const stamp = at => count(at) && at > 1e12 && at < 1e13;
export function sides({ pick, at }) {
  if (!Array.isArray(pick) || pick.length !== 2 || !pick.every(p => count(p?.size) && p.size < 1e9 && ['undefined', 'string'].includes(typeof p.note)) || !stamp(at) || !stamp(pick[0].at ?? at)) throw no(400);
  return pick.map(p => [line(p.note ?? ''), size(p.size)].filter(Boolean).join('，'));
}

export function solo({ app, root, frame, tell, again, names, load, signal }) {
  const { bring, rest } = later(names, load, signal), when = at => new Date(at).toLocaleString('zh-CN');
  let mine; // 这台设备上留的那份
  // 两台设备都存了，让人选一份。选之前两份都在：一份在服务器上，一份在小程序的内存里。选了这台的才有回音
  const pick = m => new Promise(ok => {
    const [here, other] = sides(m), { at } = m.pick[0];
    if (frame.inert) throw no(400);
    const box = h('div', { id: 'pick', role: 'alertdialog', ariaLabel: '选一份进度', tabIndex: -1 },
      h('p', {}, '另一台设备也在玩，两边的进度接不上了。选一份接着玩，另一份就没有了。不选就关掉，下次打开再问。'),
      h('button', { className: 'ghost', onclick() { box.remove(); frame.inert = false; frame.focus(); ok(true); } }, `用这台的，${here}，${at ? when(at) + ' 留下的' : '现在'}`),
      h('button', { className: 'ghost', onclick() { mine?.close(); again(); } }, `用另一台的，${other}，${when(m.at)} 存的`));
    tell('');
    frame.inert = true;
    root.adoptedStyleSheets.push(sheet(CSS));
    frame.after(box);
    box.focus();
  });
  return {
    rest,
    shelf: user => mine = shelf(user, app),
    unsaved: why => tell(why === null ? '' : UNSAVED[why] || '进度还没存上。先别关，会自己再试', true, why),
    answer: m => 'pick' in m ? pick(m) : bring(m.file),
  };
}

// 存档在这台设备上留的一份：关网页那一下，大的送不完。名字里有账号，换个人登录拿不到。
// Fluxer 把 localStorage 从它的网页上拿掉了，那里借一个空白的同源框，一直留着：外壳关掉以后还有最后一份要放
let blank;
function drawer() {
  if (globalThis.localStorage) return localStorage;
  if (!blank?.isConnected) document.body.append(blank = h('iframe', { hidden: true }));
  return blank.contentWindow.localStorage;
}
export function shelf(user, app) {
  const key = `save:${user}:${app}`;
  let closed = false;
  const act = use => { try { return use(drawer()); } catch {} }; // 放不下、不让放，就和没有一样
  const drop = sent => act(d => { if (!sent || d.getItem(key)?.slice(13) === sent) d.removeItem(key); }); // 又放了新的，就不动
  return {
    drop,
    get: () => act(d => { const s = d.getItem(key); return s ? { at: +s.slice(0, 13), data: JSON.parse(s.slice(13)) } : undefined; }), // 前 13 个字是时间
    put: (data, at) => act(d => {
      const text = JSON.stringify(data);
      if (!closed && text.length <= 2 ** 19) d.setItem(key, at + text); // 比这大的，服务器也不收
      return text;
    }),
    close() { closed = true; drop(); }, // 选了另一台的：拿掉，关掉时也不再放
  };
}

// 打开以后才下的文件。要到哪个就先下哪个，其余的 3 个 3 个接着下，下次就都在浏览器里了
export function later(names, load, signal) {
  const coming = new Map();
  // 一个文件：20 秒没有一点进展就重来，隔 2、4、8、16、32 秒再试，还不行就算了，等下次再要
  async function get(name) {
    for (let wait = 2e3;; wait *= 2) {
      const cut = new AbortController();
      let slow;
      const alive = () => { clearTimeout(slow); slow = setTimeout(() => cut.abort(), 20e3); };
      alive();
      try { return await load(name, AbortSignal.any([signal, cut.signal]), alive); } catch (e) { if (signal.aborted || wait > 32e3) throw e; } finally { clearTimeout(slow); }
      await new Promise(done => setTimeout(done, wait));
    }
  }
  const bring = name => {
    if (!names.includes(name)) throw no(404);
    if (!coming.has(name)) coming.set(name, get(name).finally(() => coming.delete(name)));
    return coming.get(name);
  };
  return {
    bring,
    rest() {
      if (navigator.connection?.saveData) return;
      const left = [...names];
      for (let i = 0; i < 3; i++) (async () => { while (left.length && !signal.aborted) await bring(left.shift()).catch(() => {}); })();
    },
  };
}
