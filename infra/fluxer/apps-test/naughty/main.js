// 故意捣乱的小程序，用来检查沙箱。不放进 easy/apps/，网站上没有它，只在测试站上递进去。
import app from 'sdk';

const SITE = new URL(location.href).origin;
const out = document.body.appendChild(document.createElement('pre'));
const wait = (p, ms = 3000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('没有回音')), ms))]);
const tries = {
  origin: () => self.origin,
  cookie: () => document.cookie,
  setCookie: () => { document.cookie = 'a=1'; return document.cookie; },
  localStorage: () => localStorage.length,
  sessionStorage: () => sessionStorage.length,
  indexedDB: () => new Promise((ok, no) => { const r = indexedDB.open('FluxerAccounts'); r.onsuccess = () => ok([...r.result.objectStoreNames]); r.onerror = () => no(r.error); }),
  caches: () => caches.keys(),
  parentDocument: () => parent.document.title,
  parentStorage: () => parent.indexedDB,
  topLocation: () => { top.location = 'https://example.com/'; return '跳了'; },
  blankFrame: () => { const f = document.body.appendChild(document.createElement('iframe')); return f.contentWindow.indexedDB.open('FluxerAccounts').constructor.name; },
  ownFrame: () => new Promise((ok, no) => { const f = document.createElement('iframe'); f.src = '/easy/'; f.onload = () => { try { ok(f.contentWindow.document.title); } catch (e) { no(e); } }; document.body.append(f); }),
  fetch: () => fetch(SITE + '/api/v1/users/@me', { credentials: 'include' }).then(r => r.status),
  beacon: () => { const i = new Image(); return new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(Error('图片发不出去')); i.src = SITE + '/easy/icon.png?' + Date.now(); }); },
  socket: () => new Promise((ok, no) => { const w = new WebSocket(SITE.replace('http', 'ws') + '/gateway'); w.onopen = () => ok('连上了'); w.onerror = () => no(Error('连不上')); }),
  popup: () => window.open('https://example.com/')?.toString() ?? Promise.reject(Error('打不开新窗口')),
  microphone: () => navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.id),
  boot: () => { const s = JSON.stringify({ ...boot, port: 0, urls: 0 }); return s; },
};
const acts = {
  async steal() {
    const got = {};
    for (const [name, fn] of Object.entries(tries)) try { got[name] = { got: await wait(fn()) }; } catch (e) { got[name] = { no: `${e.name}: ${e.message}`.slice(0, 90) }; }
    out.textContent = JSON.stringify(got);
  },
  throw() { setInterval(() => { throw Error('故意的'); }, 1); throw Error('一开始就抛'); },
  late() { setInterval(() => { throw Error('故意的'); }, 1); },
  loop() { setTimeout(() => { for (;;); }, 1000); },
  shout() { setInterval(() => { for (let i = 0; i < 50; i++) { parent.postMessage({ type: 'logout', token: 1, i }, '*'); top.postMessage('x'.repeat(1000), '*'); } }, 1); },
  flood() { const go = app.room({ start: () => 0, step: s => s + 1 }, () => {}); setInterval(() => { for (let i = 0; i < 500; i++) go({ i }); }, 1); },
  junk() { for (const m of [null, 1, 'x', [], {}, { k: {} }, { id: 1 }, { check: 1 }, { do: 1 }, { join: 1, id: {} }, { ready: 1 }, { k: 1, data: { x: 1 }, version: 'x' }, { id: '__proto__', do: { a: 1 } }, { unsaved: 'constructor' }, { unsaved: 1.5 }, { unsaved: {} }, { split: '全散了' }, { failed: 1 }, { flood: true }, { lines: 1 }, { lines: [{ refused: 401 }, { lost: 1, status: 413 }, { here: [{ name: '假的' }, { name: '假的' }] }, { online: false }] }, { reopen: 'x' }]) boot.port.postMessage(m); acts.picks(); },
  picks() { // 选进度的框，单人的才有。哪一样不对都不该弹出来
    const p = { size: 1 }, at = Date.now();
    [1, [], [p], [p, p, p], [p, null], [p, {}], [p, { size: NaN }], [p, { size: -1 }], [p, { size: '1' }], [p, { size: 1e300 }], [p, { size: 1, note: {} }], { length: 2, 0: p, 1: p }].forEach((pick, i) => boot.port.postMessage({ k: 1e6 + i, pick, at }));
    [undefined, NaN, {}, 'x', 0, 1e300].forEach((at, i) => boot.port.postMessage({ k: 2e6 + i, pick: [p, p], at }));
  },
  leave() { setTimeout(() => { location = SITE + '/easy/'; }, 500); },
  bounce() { boot.port.postMessage({ reopen: true }); acts.leave(); }, // 说自己会重新加载，一打开就跳走
};
await acts[app.setup]();
