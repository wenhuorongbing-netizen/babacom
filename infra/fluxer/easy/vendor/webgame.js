// 让现成的网页游戏住进沙箱，一个字不改。用法见 README.md
import app from 'sdk';

// 样子和 localStorage 一样，内容在内存里
const way = {
  getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; },
  setItem(k, v) { this[k] = v; },
  removeItem(k) { delete this[k]; },
  clear() { for (const k in { ...this }) delete this[k]; },
  key(n) { return Object.keys(this)[n] ?? null; },
  get length() { return Object.keys(this).length; },
};
export const storage = (items, changed) => new Proxy(Object.assign(Object.create(way), items), {
  set(t, k, v) { if (t[k] !== (v = String(v))) changed(t[k] = v); return true; },
  deleteProperty(t, k) { changed(); return delete t[k]; },
});

// say 报没存上的原因，不带就是存上了。ask 让人选一份，选了这台的才回来
export async function saves({ load, save }, say, ask) {
  let id = crypto.randomUUID(), turn = 0, done = 0, busy, timer;
  const local = storage((await load()).data?.items, () => { turn++; later(3e3); }); // 攒 3 秒存一次
  const later = ms => { timer ??= setTimeout(go, ms); };
  async function go() {
    timer = clearTimeout(timer);
    if (busy || turn === done) return;
    busy = true;
    let wait, now = turn;
    try {
      await save({ id, items: { ...local } });
      done = now;
      say();
    } catch (e) {
      try {
        if (e.status !== 409) throw e;
        // 编号是自己的，就是上次存上了，只是没收到回音。没选之前 busy 不放开，不会再存
        for (let other, seen; other = await load(), ![id, seen].includes(other.data.id); seen = other.data.id) await ask(other, local);
        wait = 0;
      } catch (e) {
        wait = [401, 413, 507].includes(e.status) ? 3e4 : 5e3;
        say(e.status ?? 0);
      }
    }
    busy = false;
    if (turn !== done) wait ?? !document.hidden ? later(wait ?? 3e3) : go();
  }
  document.addEventListener('visibilitychange', () => document.hidden && go());
  for (const e of ['beforeunload', 'pagehide']) addEventListener(e, go); // 等到 pagehide，外壳已经没了
  return local;
}

// 网址 → 包里的文件，没有就原样。home 是网页的目录，在包里叫 root；from 是写着它的文件
export const finder = (urls, home, root) => (url, from = '') => {
  try {
    const [to] = new URL(url, home + from).href.split(/[?#]/);
    return to.startsWith(home) && urls[root + decodeURI(to.slice(home.length))] || url;
  } catch { return url; }
};
export const restyle = (css, at) => css.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (_, q, url) => `url(${q}${at(url)}${q})`);

export async function run(page) {
  const { urls, port } = boot, root = page.replace(/[^/]*$/, ''), at = finder(urls, new URL('.', location).href, root);
  const own = Object.defineProperty, get = fetch, read = async name => (await get(urls[name])).text();
  const sheets = {}, fresh = [], mark = new Comment();
  let chosen, state = 'loading';
  port.addEventListener('message', ({ data }) => data.picked && chosen());
  own(self, 'localStorage', { value: await saves(app, unsaved => port.postMessage({ unsaved }), ({ data, at }, local) => new Promise(ok => {
    chosen = ok;
    port.postMessage({ pick: [local, data.items].map(i => new Blob([JSON.stringify(i)]).size), at });
  })) });
  document.querySelector('style').remove(); // 我们的样式不能碰游戏
  port.postMessage({ reopen: true }); // 游戏会重新加载自己，外壳就重开一次
  for (const name in urls) if (name.endsWith('.css')) sheets[urls[name]] = restyle(await read(name), url => at(url, name.slice(root.length)));

  // 谁要文件，都换成包里的
  const { setAttribute } = Element.prototype, Sound = Audio;
  Element.prototype.setAttribute = function (k, v) { setAttribute.call(this, k, k === 'src' ? at(v) : v); };
  for (const n of ['Image', 'Script', 'Media', 'Source']) own(self[`HTML${n}Element`].prototype, 'src', { set(v) { this.setAttribute('src', v); } });
  self.Audio = function (...a) { return new Sound(...a.map(url => at(url))); };
  self.fetch = (what, how) => get(at(what.url ?? what), how);
  const give = (e, old) => { for (const a of old.attributes) e.setAttribute(a.name, a.value); return e; };
  const tidy = top => {
    for (const e of top.querySelectorAll('[src], link')) {
      const url = e.getAttribute('src'), css = sheets[at(e.getAttribute('href'))];
      if (at(url) !== url) e.setAttribute('src', url);
      if (css) e.replaceWith(Object.assign(give(document.createElement('style'), e), { textContent: css }));
    }
  };
  new MutationObserver(() => tidy(document)).observe(document, { childList: true, subtree: true });

  // 网页搬进来，脚本照原来的顺序一个一个跑
  own(document, 'readyState', { get: () => state });
  document.write = document.writeln = (...html) => {
    const t = document.createElement('template');
    t.innerHTML = html.join('');
    fresh.push(...t.content.querySelectorAll('script'));
    mark.before(t.content);
  };
  const doc = new DOMParser().parseFromString(await read(page), 'text/html');
  for (const s of doc.querySelectorAll('style')) s.textContent = restyle(s.textContent, at);
  tidy(doc);
  const slow = s => s.matches('[defer], [type=module]'), line = [...doc.scripts].sort((a, b) => slow(a) - slow(b));
  for (const k of ['documentElement', 'head', 'body']) give(document[k], doc[k]);
  document.head.append(...doc.head.childNodes);
  document.body.replaceChildren(...doc.body.childNodes);
  for (let old; old = line.shift(); line.unshift(...fresh.splice(0))) if (old.isConnected) await new Promise(next => {
    const s = give(document.createElement('script'), old);
    s.async = false;
    s.textContent = old.textContent;
    for (const e of ['load', 'error']) s.addEventListener(e, next); // 外面的进不来，跳过
    old.replaceWith(s, mark);
    if (!s.src) next();
  });
  const tell = (who, name) => who.dispatchEvent(new Event(name));
  for (state of ['interactive', 'complete']) {
    tell(document, 'readystatechange');
    tell(...state === 'complete' ? [self, 'load'] : [document, 'DOMContentLoaded']);
  }
}
