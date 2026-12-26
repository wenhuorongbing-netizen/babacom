// 外壳：在当前网页上盖一层，把小程序关进沙箱里打开。小程序的代码不可信，登录令牌只留在这一侧。
// 用法：open('chess', 'xiangqi', '频道号-房间名')。没有房间的小程序不写最后一个。
import { serve } from './link.js';

const HERE = '/easy/apps/', NOW = { cache: 'no-cache' };
const ICONS = { side: 'M3 3h10v10H3zM9 3v10', close: 'M4 4l8 8M12 4l-8 8' };
const WHY = { 401: '登录过期了，请重新登录', 402: '你开的房间和存档占满了，这一步没记下来', 403: '你看不到这个频道，所以进不去', 404: '没有这个小程序', 409: '这个房间记满了，请开一个新的', 413: '这一步太大，没记下来', 423: '这个位子坐不了', 428: '先坐下才能动', 507: '服务器存不下了，这一步没记下来' };
// 存档没存上，进度还在小程序的内存里
const UNSAVED = { __proto__: null, 0: '网不通，进度还没存上。先别关，网好了会自己存', 401: '登录过期了，进度存不上，关掉就没了', 402: '你开的房间和存档占满了，进度还没存上。先别关，会自己再试', 413: '存档太大，进度存不上，关掉就没了', 507: '服务器存不下了，进度还没存上。先别关，会自己再试' };
const NEWER = '这个小程序刚更新，重新打开就能接着玩', BAD = '小程序出错了，已经关掉';

// 和 fluxer.js 的 savedToken 一样只读不写。那个文件会往网页上放很多全局的名字，不能放进 Fluxer 的网页。
// Fluxer 启动后把 indexedDB 从它的网页上拿掉了，所以借一个空白的同源框来读，读完就扔。
async function savedToken() {
  const blank = h('iframe', { hidden: true });
  document.body.append(blank);
  try { return await readToken(blank.contentWindow.indexedDB); } finally { blank.remove(); }
}
const readToken = db => new Promise(done => {
  const r = db.open('FluxerAccounts');
  r.onupgradeneeded = () => r.transaction.abort();
  r.onerror = () => done();
  r.onsuccess = () => {
    const db = r.result;
    if (!db.objectStoreNames.contains('accounts')) { db.close(); return done(); }
    const q = db.transaction('accounts').objectStore('accounts').getAll();
    q.onerror = () => { db.close(); done(); };
    q.onsuccess = () => {
      db.close();
      const here = a => !a.instance?.apiEndpoint || new URL(a.instance.apiEndpoint, location.href).origin === location.origin;
      done(q.result.filter(a => a.token && a.isValid !== false && here(a)).sort((a, b) => b.lastActive - a.lastActive)[0]?.token);
    };
  };
});

const get = async (url, how, as = 'text') => {
  const r = await fetch(url, how);
  if (!r.ok) throw Object.assign(Error(url), { status: r.status });
  return r[as]();
};
const hex = buffer => Array.from(new Uint8Array(buffer), x => x.toString(16).padStart(2, '0')).join('');
// 取一个文件。网址里带着哈希，下过的直接用浏览器里存的；内容和清单对不上就重新下一次，再不对就不用。
async function file(app, name, hash) {
  const url = `${name.startsWith('vendor/') ? '/easy/' : `${HERE}${app}/`}${name}?v=${hash.slice(0, 16)}`;
  for (const cache of ['force-cache', 'reload']) {
    const blob = await get(url, { cache }, 'blob');
    if (hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) === hash) return [name, blob];
  }
  throw Error(`${name} 和清单对不上`);
}
function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
function button(icon, label, onclick) {
  const b = h('button', { className: 'ib', title: label, ariaLabel: label, onclick });
  b.innerHTML = `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  return b;
}

let styles; // 三份样式。小程序也拿到前两份，长得和我们的网页一样
const looks = () => styles ||= Promise.all(['../style/tokens.css', '../style/parts.css', 'shell.css'].map(f => get(HERE + f, NOW)))
  .then(all => all.map(s => s.replace(/^@import.*$/m, '')), e => { styles = null; throw e; });
const sheet = text => { const s = new CSSStyleSheet(); s.replaceSync(text); return s; };

let shut; // 关掉开着的那个
let clean = 0; // 卡死的小程序占着一个进程，新开的会被塞进同一个。Chrome 实测要 9 到 12 秒才收走，到这个时刻再开
export async function open(app, setup, room) {
  shut?.();
  const back = document.activeElement, big = parseFloat(getComputedStyle(document.body).fontSize) >= 20; // 老人版
  const host = h('babacom-app'), root = host.attachShadow({ mode: 'open' });
  const title = h('h1'), net = h('p', { id: 'net', hidden: true, role: 'status' }, '网断了，正在重连'), crowd = h('span', { id: 'crowd' });
  const side = button('side', '缩到一边', () => { side.classList.toggle('is-on', host.classList.toggle('side')); });
  const stage = h('main'), say = h('p', { id: 'say', hidden: true, role: 'alert' });
  root.append(h('header', {}, title, net, crowd, side, button('close', '关掉', close)), stage, say); // 断网的话写在标题栏里，棋盘不能挪，不然会点错格子
  host.className = big ? 'big' : '';
  for (const e of ['keydown', 'keyup', 'keypress', 'paste']) host.addEventListener(e, x => x.stopPropagation()); // 别让 Fluxer 当成在打字
  let end, pulse, slow, closed = false, missed = 0, asked, since, reopen = false;

  function stop() { // 小程序没了，外壳还在
    end?.();
    end = null;
    if (missed > 1 || missed && Date.now() - asked > 300) clean = Date.now() + 12e3;
    missed = 0;
    clearInterval(pulse);
    clearTimeout(slow);
    removeEventListener('message', shout);
    stage.replaceChildren();
    net.hidden = true;
    crowd.textContent = '';
  }
  function close() {
    if (closed) return;
    closed = true;
    shut = null;
    stop();
    watcher?.destroy();
    removeEventListener('keydown', esc);
    host.remove();
    back?.focus?.();
  }
  function fail(words, again = true) {
    if (closed) return;
    stop();
    stage.replaceChildren(h('div', { id: 'note' }, h('p', {}, words), h('button', { className: 'main', onclick: again ? () => open(app, setup, room) : close }, again ? '重新打开' : '关掉')));
  }
  let hush;
  function tell(words, stay) {
    clearTimeout(hush);
    say.textContent = words;
    say.hidden = !words;
    if (!stay) hush = setTimeout(() => { say.hidden = true; }, 6000);
  }
  // 两台设备都存了，让人选一份。选之前两份都在：一份在服务器上，一份在小程序的内存里
  function pick(frame, sizes, at, mine) {
    if (frame.inert) return;
    const size = i => `${Math.ceil(sizes[i] / 1024)} KB`;
    const box = h('div', { id: 'pick', role: 'alertdialog', ariaLabel: '选一份进度', tabIndex: -1 },
      h('p', {}, '另一台设备也在玩，两边的进度接不上了。选一份接着玩，另一份就没有了。不选就关掉，留下的是另一台的。'),
      h('button', { className: 'ghost', onclick() { box.remove(); frame.inert = false; frame.focus(); mine(); } }, `用这台的，${size(0)}，现在`),
      h('button', { className: 'ghost', onclick: () => open(app, setup, room) }, `用另一台的，${size(1)}，${new Date(at).toLocaleString('zh-CN')} 存的`));
    say.hidden = frame.inert = true;
    stage.append(box);
    box.focus();
  }
  // 小程序直接喊父页面。拦不住，但 Fluxer 只听自己来源的话，它的来源是 null，喊了没用。喊得太多会拖慢网页，就关掉
  let shouts = 0;
  function shout(e) {
    if (e.source && e.source === stage.querySelector('iframe')?.contentWindow && ++shouts > 200) fail(BAD);
  }
  const esc = e => { if (e.key === 'Escape') close(); };
  shut = close;
  const watcher = globalThis.CloseWatcher && new CloseWatcher(); // 手机上的返回键和 Esc
  watcher ? watcher.onclose = close : addEventListener('keydown', esc);

  try {
    const token = await savedToken();
    if (!token) throw Object.assign(Error(), { status: 401 });
    const auth = { headers: { Authorization: token } };
    const frame = h('iframe', { src: HERE + 'frame.html', title: '小程序', referrerPolicy: 'no-referrer' });
    frame.setAttribute('sandbox', 'allow-scripts');
    // 再加载一次，就是它想跳去别处。放进来的网页游戏会重新加载自己，说过的就重开；刚打开就跳的不算，免得没完没了
    const moved = () => reopen && Date.now() - since > 3000 ? open(app, setup, room) : fail(BAD);
    const loaded = new Promise(ok => { frame.onload = () => { frame.onload = moved; ok(); }; });
    const pack = get(`${HERE}${app}/manifest.json`, NOW, 'json').then(async m => {
      if (!Object.hasOwn(m.choices, setup)) throw Object.assign(Error(), { status: 404 });
      return [m, Object.fromEntries(await Promise.all(Object.entries(m.files).map(([name, hash]) => file(app, name, hash))))];
    });
    const rest = Promise.all([pack, get('/api/v1/users/@me', { ...auth, cache: 'no-store' }, 'json'), get(HERE + 'sdk.js', NOW, 'blob'), loaded]);
    rest.catch(() => {});
    const [tokens, parts, own] = await looks();
    if (closed) return;
    root.adoptedStyleSheets = [sheet(tokens.replaceAll(':root', ':host')), sheet(parts), sheet(own)];
    document.body.append(host);
    addEventListener('message', shout);
    if (clean > Date.now()) {
      stage.replaceChildren(h('div', { id: 'note' }, h('p', {}, '刚才的小程序卡住了，等几秒就能打开')));
      await new Promise(done => setTimeout(done, clean - Date.now()));
      if (closed) return;
    }
    stage.replaceChildren(frame);
    slow = setTimeout(() => fail('没读到，网可能太慢'), 20e3);

    const [[m, files], me, sdk] = await rest;
    if (closed || !frame.isConnected) return;
    title.textContent = m.choices[setup];
    if (m.kind !== 'solo' && !room) return fail('这个链接没写是哪一间，请从聊天里的卡片进去', false);
    const style = m.style ? await files[m.style].text() : '', { port1, port2 } = new MessageChannel();
    end = serve(port1, { room: m.kind !== 'solo' && room && `/easy/play/room/${app}/${setup}/${room}`, save: `/easy/play/save/${app}`, token }, said => {
      if (said.lines) for (const l of said.lines) {
        if ((l.room ?? l).rules > m.rules) return fail(NEWER);
        if (l.here) { crowd.textContent = l.here.length > 1 ? `${l.here.length} 人` : ''; crowd.title = l.here.map(p => p.name).join('，'); }
        if ('online' in l) net.hidden = l.online;
        if (l.refused) return fail(WHY[l.refused] || '打不开', false);
        if (l.lost) tell(WHY[l.status] || '这一步没记下来');
      }
      else if (said.pong) missed = 0;
      else if (said.ready) { since = Date.now(); clearTimeout(slow); frame.classList.add('ready'); frame.focus(); }
      else if (said.failed) fail('小程序出错了，打不开');
      else if (said.flood) fail(BAD);
      else if (said.esc) close();
      else if (said.split) tell('大家的局面不一样了，请都关掉再打开');
      else if (said.reopen) { reopen = true; frame.classList.add('web'); }
      else if (said.pick) pick(frame, said.pick, said.at, () => port1.postMessage({ picked: true }));
      else if ('unsaved' in said) tell(said.unsaved === undefined ? '' : UNSAVED[said.unsaved] || '进度还没存上。先别关，会自己再试', true);
    });
    // 每 2 秒问一声。连着 4 次不答，就是卡死了
    pulse = setInterval(() => {
      if (document.hidden) return;
      if (missed++ >= 4) return fail('小程序卡住了，已经关掉');
      asked = Date.now();
      port1.postMessage({ ping: true });
    }, 2000);
    const css = [tokens, parts, `html { font-size: ${big ? 20 : 14.5}px }`, style].join('\n');
    frame.contentWindow.postMessage({ files: { ...files, sdk }, entry: m.entry, css, me: { id: me.id, name: me.global_name || me.username }, kind: m.kind, setup, old: m.old }, '*', [port2]);
  } catch (e) {
    if (closed) return;
    if (!host.isConnected) { root.adoptedStyleSheets = [sheet(':host { position: fixed; z-index: 2400; inset: 0; padding: 24px; background: #090A0C; color: #F3F4F6 }')]; document.body.append(host); }
    console.error('小程序打不开', e);
    fail(WHY[e.status] || '没读到，请看看网通不通', !e.status);
  }
}
