// 让网页游戏住进沙箱，一个字不改。用法见 docs/apps.md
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

// say 报没存上的原因。ask 让人选，选了这台的才回来
// first 是一开始就有的，存档里有同名的就用存档的
export async function saves({ load, save, keep }, say, ask, first) {
  let id = crypto.randomUUID(), turn = 0, done = 0, busy, rush, timer;
  // past：哪次打开改到第几下。has：b 有的 a 都有
  const past = {}, has = (a, b) => a?.past?.[b.id] >= (b.past?.[b.id] ?? 0);
  const learn = ({ id, past: p = { [id]: 0 } }) => { for (const k of Object.keys(p).slice(-20)) past[k] > p[k] || (past[k] = p[k]); };
  let { data, kept } = await load(), clash;
  if (kept && has(data, kept.data)) kept = keep(null);
  if (kept) { clash = data && !has(kept.data, data) && kept.at; data = kept.data; } // 两边都变过
  if (data) learn(data);
  const calm = () => document.hidden ? 3e4 : 3e3; // 多久存一次
  const changed = () => { past[id] = ++turn; later(calm()); };
  const local = storage({ ...first, ...data?.items }, changed), all = () => ({ id, items: { ...local }, past });
  const later = ms => { timer ??= setTimeout(go, ms); };
  if (kept) changed();
  async function go() {
    timer = clearTimeout(timer);
    if (busy || turn === done) return;
    busy = true;
    rush = false;
    let wait, now = turn;
    try {
      if (clash) throw { status: 409 };
      await save(all());
      done = now;
      say();
    } catch (e) {
      try {
        if (e.status !== 409) throw e;
        // 都有了，就是存上了没收到回音
        for (let other, seen; other = await load(), !has({ past }, other.data) && seen !== other.data.id; learn(other.data), seen = other.data.id) await ask(other, local, clash);
        clash = wait = 0;
      } catch (e) {
        wait = [401, 402, 413, 507].includes(e.status) ? 3e4 : 5e3;
        say(e.status ?? 0);
      }
    }
    busy = false;
    wait ??= rush ? 0 : calm();
    if (turn !== done) wait ? later(wait) : go();
  }
  const hurry = () => { if (rush = busy) keep(all()); go(); }; // 正忙就先留一份
  for (const e of ['visibilitychange', 'beforeunload', 'pagehide']) addEventListener(e, hurry); // 等到 pagehide，外壳已经没了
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

// note 给存档写一句说明，两台设备接不上时让人看着选
export async function run(page, { note, first } = {}) {
  const { urls, later } = boot, root = page.replace(/[^/]*$/, ''), LATE = 'later:'; // 还没下的，网址先写成 later:名字
  const all = { ...urls, ...Object.fromEntries(later.map(n => [n, LATE + n])) }, at = finder(all, new URL('.', location).href, root);
  const late = url => String(url).startsWith(LATE), bring = async url => all[url = url.slice(LATE.length)] = await app.file(url);
  const own = Object.defineProperty, get = fetch, read = async name => (await get(urls[name])).text();
  const sheets = {}, fresh = [], mark = new Comment();
  const side = (items, at) => {
    let said;
    try { said = note?.({ ...items }); } catch {} // 说不出就只写大小
    return { size: new Blob([JSON.stringify(items)]).size, note: typeof said === 'string' ? said : undefined, at };
  };
  let state = 'loading';
  own(self, 'localStorage', { value: await saves(app, app.unsaved, ({ data, at }, local, left) => app.pick(side(local, left), side(data.items), at), first) });
  document.querySelector('style').remove(); // 我们的样式不能碰游戏
  app.reopen(); // 游戏会重新加载自己
  for (const name in urls) if (name.endsWith('.css')) sheets[urls[name]] = restyle(await read(name), url => at(url, name.slice(root.length)));

  // 谁要文件，都换成包里的
  const { setAttribute } = Element.prototype, Sound = Audio, waits = new WeakMap(); // 谁在等哪个文件
  async function src(e, v) {
    let url = at(v);
    waits.set(e, url);
    if (late(url)) {
      if (e.play || !e.src.startsWith('blob:')) e.removeAttribute('src'); // 图片换图时，新的没到先留着旧的
      e.load?.();
      const got = await bring(url).catch(() => v);
      if (waits.get(e) !== url) return; // 等的时候又换了
      url = got;
    }
    waits.delete(e);
    setAttribute.call(e, 'src', url);
    const p = e.parentNode;
    if (e.matches('source') && p?.networkState === 3) { const { paused } = p; p.load(); paused || p.play(); }
  }
  Element.prototype.setAttribute = function (k, v) { k === 'src' ? src(this, v) : setAttribute.call(this, k, v); };
  const done = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete').get;
  own(HTMLImageElement.prototype, 'complete', { get() { return !waits.has(this) && done.call(this); } });
  for (const n of ['Image', 'Script', 'Media', 'Source']) own(self[`HTML${n}Element`].prototype, 'src', { set(v) { this.setAttribute('src', v); } });
  self.Audio = function (...a) { const e = new Sound(); if (a.length) e.src = a[0]; return e; };
  self.fetch = async (what, how) => { const url = at(what.url ?? what); return get(late(url) ? await bring(url) : url, how); };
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
