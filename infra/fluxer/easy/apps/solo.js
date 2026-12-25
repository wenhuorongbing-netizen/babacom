// 外壳里只有单人小程序才用的部分，看到清单是单人的才取。小程序的话先查过再用，查不过的回 400。
import { h, sheet, size } from './shell.js';

// 存档没存上，进度还在小程序的内存里
const UNSAVED = { __proto__: null, 0: '网不通，进度还没存上。先别关，网好了会自己存', 401: '登录过期了，进度存不上，关掉就没了', 402: '你开的房间和存档占满了，进度还没存上。先别关，会自己再试', 413: '存档太大，进度存不上，关掉就没了', 507: '服务器存不下了，进度还没存上。先别关，会自己再试' };
const CSS = `#pick { position: absolute; inset: 0; display: grid; place-content: center; gap: .8em; padding: 1.2em; background: #090A0CE6; color: var(--text-primary); outline: 0; }
#pick p { max-width: 28em; margin-bottom: .8em; }
#pick .ghost { justify-content: center; height: auto; min-height: 2.8em; white-space: normal; font-size: 1em; }`;
const no = status => Object.assign(Error(), { status });
const count = n => Number.isInteger(n) && n >= 0;

// 让人选的两份进度：size 是字节数，note 是游戏自己的一句说明，可以没有。说明只留一行 40 个字，排不了版
const line = note => [...note.slice(0, 200).replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 40).join('');
export function sides({ pick, at }) {
  if (!Array.isArray(pick) || pick.length !== 2 || !pick.every(p => count(p?.size) && p.size < 1e9 && ['undefined', 'string'].includes(typeof p.note)) || !(count(at) && at > 1e12 && at < 1e13)) throw no(400);
  return pick.map(p => [line(p.note ?? ''), size(p.size)].filter(Boolean).join('，'));
}

export function solo({ root, frame, tell, again, names, load, signal }) {
  const { bring, rest } = later(names, load, signal);
  // 两台设备都存了，让人选一份。选之前两份都在：一份在服务器上，一份在小程序的内存里。选了这台的才有回音
  const pick = m => new Promise(ok => {
    const [mine, other] = sides(m);
    if (frame.inert) throw no(400);
    const box = h('div', { id: 'pick', role: 'alertdialog', ariaLabel: '选一份进度', tabIndex: -1 },
      h('p', {}, '另一台设备也在玩，两边的进度接不上了。选一份接着玩，另一份就没有了。不选就关掉，留下的是另一台的。'),
      h('button', { className: 'ghost', onclick() { box.remove(); frame.inert = false; frame.focus(); ok(true); } }, `用这台的，${mine}，现在`),
      h('button', { className: 'ghost', onclick: again }, `用另一台的，${other}，${new Date(m.at).toLocaleString('zh-CN')} 存的`));
    tell('');
    frame.inert = true;
    root.adoptedStyleSheets.push(sheet(CSS));
    frame.after(box);
    box.focus();
  });
  return {
    rest,
    unsaved: why => tell(why === null ? '' : UNSAVED[why] || '进度还没存上。先别关，会自己再试', true, why),
    answer: m => 'pick' in m ? pick(m) : bring(m.file),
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
