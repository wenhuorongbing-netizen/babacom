// 外壳：在当前网页上盖一层，把小程序关进沙箱里打开。小程序的代码不可信，登录令牌只留在这一侧。
// 用法：open('chess', 'xiangqi', '频道号-房间名')。没有房间的小程序不写最后一个。
export const HERE = '/easy/apps/', NOW = { cache: 'no-cache' };
const ICONS = { side: 'M3 3h10v10H3zM9 3v10', close: 'M4 4l8 8M12 4l-8 8' };
const WHY = { 401: '登录过期了，请重新登录', 402: '你开过的占满了，这一步没记下来', 403: '你看不到这个聊天，所以进不去', 404: '没有这一个', 409: '这里记满了，请开一个新的', 410: '这个已经被删掉了', 413: '这一步太大，没记下来', 423: '这个位子坐不了', 428: '先坐下才能动', 507: '服务器存不下了，这一步没记下来' };
const NEWER = '刚更新过，重新打开就能接着玩', BAD = '出错了，已经关掉';

// 和 fluxer.js 的 savedToken 一样只读不写。那个文件会往网页上放很多全局的名字，不能放进 Fluxer 的网页。
// Fluxer 启动后把 indexedDB 从它的网页上拿掉了，所以借一个空白的同源框来读，读完就扔。
export async function savedToken() {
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
      const here = a => !a.instance?.apiEndpoint || new URL(a.instance.apiEndpoint, location.href).origin === (globalThis.bbSite || location.origin);
      done(q.result.filter(a => a.token && a.isValid !== false && here(a)).sort((a, b) => b.lastActive - a.lastActive)[0]?.token);
    };
  };
});

const ask = async (url, how) => {
  const r = await fetch(url, how);
  if (!r.ok) throw Object.assign(Error(url), { status: r.status });
  return r;
};
export const get = async (url, how, as = 'text') => (await ask(url, how))[as]();
const hex = buffer => Array.from(new Uint8Array(buffer), x => x.toString(16).padStart(2, '0')).join('');
// 取一个文件，每来一段就报多了几个字节。网址里带着哈希，下过的直接用浏览器里存的；内容和清单对不上就重新下一次，再不对就不用。
export async function file(app, name, hash, signal, more) {
  const url = `${name.startsWith('vendor/') ? '/easy/' : `${HERE}${app}/`}${name}?v=${hash.slice(0, 16)}`;
  for (const cache of ['force-cache', 'reload']) {
    const r = await ask(url, { cache, signal }), reader = r.body.getReader(), parts = [];
    for (let p; !(p = await reader.read()).done; more(p.value.length)) parts.push(p.value);
    const blob = new Blob(parts, { type: r.headers.get('Content-Type') ?? '' });
    if (hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())) === hash) return blob;
    more(-blob.size);
  }
  throw Error(`${name} 和清单对不上`);
}
export function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
function button(icon, label, onclick) {
  const b = h('button', { className: 'ib', title: label, ariaLabel: label, onclick });
  b.innerHTML = `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
  return b;
}

// 房间所在的社区里，正在语音里的人。我们的网页上看 fluxer.js 记着的，Fluxer 的网页上问它自己
function talking(room) {
  const at = room.split('-')[0], ours = typeof voices === 'object';
  const all = ours ? [...voices.values()].filter(v => v.channel_id === at || guilds.get(v.guild_id)?.channels.has(at))
    : Object.values(globalThis._mediaEngineFacade?.getAllVoiceStatesInGuild?.(location.pathname.split('/')[2]) ?? {}).flatMap(Object.values);
  const name = ({ user_id, guild_id, member: m }) => ours ? nameOf(user_id, guilds.get(guild_id)) : m?.nick || m?.user.global_name || m?.user.username;
  return [...new Map(all.map(v => [v.user_id, { id: v.user_id, name: name(v) }])).values()].filter(p => p.name);
}

let styles; // 三份样式。小程序也拿到前两份，长得和我们的网页一样
const looks = () => styles ||= Promise.all(['../style/tokens.css', '../style/parts.css', 'shell.css'].map(f => get(HERE + f, NOW)))
  .then(all => all.map(s => s.replace(/^@import.*$/m, '')), e => { styles = null; throw e; });
const BARE = ':host { position: fixed; z-index: 2400; inset: 0; padding: 24px; background: #090A0C; color: #F3F4F6 } header, main { visibility: hidden } #note { visibility: visible }'; // 样式没到以前
export const size = n => n < 2 ** 20 ? `${Math.ceil(n / 1024)} KB` : `${(n / 2 ** 20).toFixed(1)} MB`;
export const sheet = text => { const s = new CSSStyleSheet(); s.replaceSync(text); return s; };

let shut; // 关掉开着的那个
let clean = 0; // 卡死的小程序占着一个进程，新开的会被塞进同一个。Chrome 实测要 9 到 12 秒才收走，到这个时刻再开
export async function open(app, setup, room, opener = false) { // opener：这间是我刚开的
  shut?.();
  const back = document.activeElement, big = parseFloat(getComputedStyle(document.body).fontSize) >= 20; // 老人版
  const host = h('babacom-app'), root = host.attachShadow({ mode: 'open' });
  const title = h('h1'), net = h('p', { id: 'net', hidden: true, role: 'status' }, '网断了，正在重连'), crowd = h('span', { id: 'crowd' });
  const side = button('side', '缩到一边', () => { side.classList.toggle('is-on', host.classList.toggle('side')); });
  const stage = h('main'), say = h('p', { id: 'say', hidden: true, role: 'alert' });
  root.append(h('header', {}, title, net, h('slot', { name: 'call' }), crowd, side, button('close', '关掉', close)), stage, say); // 老人版把正在通话的那一条放进 slot。断网的话写在标题栏里，棋盘不能挪，不然会点错格子
  host.className = big ? 'big' : '';
  if (globalThis.bbSite) host.style.top = 'var(--native-titlebar-height, 0px)'; // 桌面版顶上是它自己的标题栏，盖在所有东西上面
  for (const e of ['keydown', 'keyup', 'keypress', 'paste']) host.addEventListener(e, x => x.stopPropagation()); // 别让 Fluxer 当成在打字
  const cut = new AbortController(); // 关掉就不接着下了
  let end, pulse, slow = 0, closed = false, missed = 0, asked, since, reopen = false;

  function stop() { // 小程序没了，外壳还在
    cut.abort();
    end?.();
    end = null;
    if (missed > 1 || missed && Date.now() - asked > 300) clean = Date.now() + 12e3;
    missed = 0;
    clearInterval(pulse);
    clearTimeout(slow);
    slow = 0;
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
  const again = () => open(app, setup, room, opener);
  function fail(words, retry = true) {
    if (closed) return;
    stop();
    stage.replaceChildren(h('div', { id: 'note' }, h('p', {}, words), h('button', { className: 'main', onclick: retry ? again : close }, retry ? '重新打开' : '关掉')));
  }
  // 打开的时候，20 秒没有一点进展才算失败。有进展就重新数
  const alive = () => { clearTimeout(slow); slow = setTimeout(() => fail('没读到，网可能太慢'), 20e3); };
  let hush;
  function tell(words, stay, status) { // 占满了的，给一个去删房间的链接，另开一页，这里不断
    clearTimeout(hush);
    say.replaceChildren(words, ...status === 402 ? ['　', h('a', { href: (globalThis.bbSite || '') + HERE + '#rooms', target: '_blank' }, '去腾地方')] : []);
    say.hidden = !words;
    if (!stay) hush = setTimeout(() => { say.hidden = true; }, status === 402 ? 20e3 : 6000);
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

  import(room ? './room.js' : './solo.js').catch(() => {}); // 一会儿要用，先去取
  root.adoptedStyleSheets = [sheet(BARE)];
  document.body.append(host);
  addEventListener('message', shout);
  try {
    const token = await savedToken();
    if (!token) throw Object.assign(Error(), { status: 401 });
    const auth = { headers: { Authorization: token } };
    const frame = h('iframe', { src: HERE + 'frame.html', referrerPolicy: 'no-referrer' });
    frame.setAttribute('sandbox', 'allow-scripts');
    // 再加载一次，就是它想跳去别处。放进来的网页游戏会重新加载自己，说过的就重开；刚打开就跳的不算，免得没完没了
    const moved = () => reopen && Date.now() - since > 3000 ? again() : fail(BAD);
    const loaded = new Promise(ok => { frame.onload = () => { frame.onload = moved; ok(); }; });
    const had = h('p'), bar = h('progress', { ariaLabel: '下载' }), load = h('div', { id: 'load' }, had, bar);
    const pack = get(`${HERE}${app}/manifest.json`, NOW, 'json').then(async m => {
      if (!Object.hasOwn(m.choices, setup)) throw Object.assign(Error(), { status: 404 });
      const names = Object.keys(m.files), part = (name, i) => m.files[name].split(' ')[i]; // 哈希，字节数，是不是以后才下
      const first = names.filter(n => !part(n, 2)), later = names.filter(n => part(n, 2)), sum = list => list.reduce((all, n) => all + +part(n, 1), 0), all = sum(first);
      let got = 0;
      const more = n => { if (slow) alive(); bar.value = (got += n) / all; had.textContent = `正在下载，已下 ${size(got)}，共 ${size(all)}`; };
      if (later.length) load.append(h('p', {}, `还有 ${size(sum(later))} 边玩边下`));
      more(0);
      const extra = m.kind === 'solo' && import('./solo.js').then(s => s.solo({ app, root, frame, tell, again, names: later, signal: cut.signal, load: (name, signal, more) => file(app, name, part(name, 0), signal, () => { more(); if (slow) alive(); }) }));
      const files = Object.fromEntries(await Promise.all(first.map(async name => [name, await file(app, name, part(name, 0), cut.signal, more)])));
      return [m, files, await extra, later];
    });
    const dressed = looks().then(all => { root.adoptedStyleSheets = all.map(s => sheet(s.replaceAll(':root', ':host'))); return all; });
    const rest = Promise.all([pack, get('/api/v1/users/@me', { ...auth, cache: 'no-store' }, 'json'), get(HERE + 'sdk.js', NOW, 'blob'), dressed, import('./link.js'), loaded]);
    rest.catch(() => {});
    if (clean > Date.now()) {
      stage.replaceChildren(h('div', { id: 'note' }, h('p', {}, '刚才的卡住了，等几秒就能打开')));
      await new Promise(done => setTimeout(done, clean - Date.now()));
      if (closed) return;
    }
    stage.replaceChildren(frame, load);
    alive();

    const [[m, files, extra, later], me, sdk, [tokens, parts], { serve }] = await rest;
    if (closed || !frame.isConnected) return;
    alive();
    frame.title = title.textContent = m.choices[setup];
    if (!extra && !room) return fail('这个链接不全，请从聊天里的卡片进去', false);
    const style = m.style ? await files[m.style].text() : '', { port1, port2 } = new MessageChannel();
    let heard = '[]';
    const listen = () => { // 清单里写了 voice 的才给，变了才说
      const voice = m.voice && room ? talking(room) : [], now = JSON.stringify(voice);
      if (now !== heard) port1.postMessage([{ voice }]);
      heard = now;
    };
    end = serve(port1, { room: !extra && `/easy/play/room/${app}/${setup}/${room}`, save: `/easy/play/save/${app}`, token, later, shelf: extra ? extra.shelf(me.id) : undefined, ask: extra ? extra.answer : undefined }, said => {
      if (said.lines) for (const l of said.lines) {
        if ((l.room ?? l).rules > m.rules) return fail(NEWER);
        if (l.here) { crowd.textContent = l.here.length > 1 ? `${l.here.length} 人` : ''; crowd.title = l.here.map(p => p.name).join('，'); }
        if ('online' in l) net.hidden = l.online;
        if (l.refused) return fail(WHY[l.refused] || '打不开', false);
        if (l.lost) tell(WHY[l.status] || '这一步没记下来', false, l.status);
      }
      else if (said.pong) missed = 0;
      else if (said.ready) { since = Date.now(); clearTimeout(slow); slow = 0; load.remove(); frame.classList.add('ready'); frame.focus(); if (extra) extra.rest(); listen(); }
      else if (said.failed) fail('出错了，打不开');
      else if (said.flood) fail(BAD);
      else if (said.esc) close();
      else if (said.split) tell('大家的局面不一样了，请都关掉再打开');
      else if (!extra) return;
      else if (said.reopen) { reopen = true; frame.classList.add('web'); }
      else if ('unsaved' in said) extra.unsaved(said.unsaved);
    });
    // 每 2 秒问一声。连着 4 次不答，就是卡死了
    pulse = setInterval(() => {
      if (document.hidden) return;
      if (missed++ >= 4) return fail('卡住了，已经关掉');
      asked = Date.now();
      port1.postMessage({ ping: true });
      if (since) listen();
    }, 2000);
    const css = [tokens, parts, `html { font-size: ${big ? 20 : 14.5}px }`, style].join('\n');
    frame.contentWindow.postMessage({ files: { ...files, sdk }, entry: m.entry, css, me: { id: me.id, name: me.global_name || me.username }, kind: m.kind, setup, opener, old: m.old, later }, '*', [port2]);
  } catch (e) {
    if (closed) return;
    console.error('小程序打不开', e);
    fail(WHY[e.status] || '没读到，请看看网通不通', !e.status);
  }
}
