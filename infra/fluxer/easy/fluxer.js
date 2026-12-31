// 三个网页共用：读登录、调接口、收实时消息。直接用 Fluxer 官方接口，没有自己的后端。
// 账号沿用同一网址上 Fluxer 的登录。别人发来的内容只当纯文字显示，不拼 HTML。
// 每个页面在自己的 app.js 里往 page 上挂处理函数。名字和网关事件一样，在数据更新之后调用。
const page = {};
const $ = s => document.querySelector(s);
const by = f => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);
const later = (a, b) => BigInt(a || 0) > BigInt(b || 0);
function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
}

let token, me;
const guilds = new Map(), users = new Map(), voices = new Map();
// 私聊不属于任何社区。给它一个假的“社区”，列表、聊天和通话就能用同一套代码。
const direct = { id: '@me', name: '私聊', channels: new Map(), members: new Map() };
const rings = new Map(); // 私聊通话里，还在响铃的人：频道 → 用户

// ---------- 登录 ----------
// Fluxer 把登录存在 IndexedDB。这里只读，数据库还不存在时不创建它。
let expired;
// 桌面版带着登录重开过一次，账号就搬进主程序的账号库，IndexedDB 从此不再更新。
async function desktopAccounts() {
  try {
    const desktop = top.window.electron;
    if (await desktop.desktopStorage.getMarker('legacy_import.authority') !== 'committed.v1') return;
    return (await desktop.desktopAccounts.getAll()).map(a => a.record);
  } catch {} // 不是桌面版
}
function bestToken(accounts) {
  const here = a => !a.instance?.apiEndpoint || new URL(a.instance.apiEndpoint, location.href).origin === (globalThis.bbSite || location.origin);
  const good = accounts.filter(a => a.token && a.isValid !== false && here(a)).sort((a, b) => b.lastActive - a.lastActive)[0];
  expired = !good && accounts.some(here);
  return good?.token;
}
async function savedToken() {
  const kept = await desktopAccounts();
  if (kept) return bestToken(kept);
  return new Promise(done => {
    const r = indexedDB.open('FluxerAccounts');
    r.onupgradeneeded = () => r.transaction.abort();
    r.onerror = () => done();
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('accounts')) { db.close(); return done(); }
      const q = db.transaction('accounts').objectStore('accounts').getAll();
      q.onerror = () => { db.close(); done(); };
      q.onsuccess = () => {
        db.close();
        done(bestToken(q.result));
      };
    };
  });
}
// Fluxer 的登录页不能嵌进别的页面。浏览器里另开一页，登录好就自动关掉。
// 从桌面图标打开时，另开的页面不共用登录，所以在原窗口里登录。
const asApp = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
let loginTab;
function openLogin() {
  if (asApp() || !(loginTab = window.open('/login'))) top.location.href = '/login'; // top：这一页可能在设置里打开
}
// 没登录就让页面显示登录提示，再等到登录好为止。
async function signIn(rejected, ask) {
  token = await savedToken();
  if (token && token !== rejected) return;
  ask(!!(rejected || expired));
  while (!token || token === rejected) {
    await new Promise(r => setTimeout(r, 700));
    token = await savedToken();
  }
  loginTab?.close();
}

// ---------- 接口 ----------
async function api(method, path, body, headers) {
  const form = body instanceof FormData;
  const r = await fetch('/api/v1' + path, {
    method,
    headers: { Authorization: token, ...(body && !form && { 'Content-Type': 'application/json' }), ...headers },
    body: form ? body : body && JSON.stringify(body),
    signal: AbortSignal.timeout?.(form ? 180000 : 20000),
  });
  if (!r.ok) {
    const { code, errors } = await r.json().catch(() => ({}));
    throw Object.assign(new Error(path + ' ' + r.status), { status: r.status, code, detail: errors?.[0]?.message });
  }
  return r.status === 204 ? null : r.json();
}

// 开一间小程序的房间，发卡片以前调用：中继记下是我开的，别人拿到房间号时已经有主了。words 是给人看的原因
async function openRoom(at) {
  const r = await fetch('/easy/play/room/' + at, { method: 'POST', headers: { Authorization: token }, body: '{"open":true}', signal: AbortSignal.timeout?.(20000) });
  if (!r.ok) throw Object.assign(new Error(at + ' ' + r.status), { words: { 402: '你开过的占满了，先删掉几个旧的', 507: '服务器存不下了' }[r.status] });
}

// ---------- 实时连接 ----------
let ws, seq = null, session, beat, alive, wait = 1000, retry;
const tell = (op, d) => ws?.readyState === 1 && ws.send(JSON.stringify({ op, d }));
function connect() {
  clearTimeout(retry);
  const s = ws = new WebSocket(`${(globalThis.bbSite || location.origin).replace('http', 'ws')}/gateway?v=1&encoding=json`);
  const identify = () => {
    seq = null;
    tell(2, { token, properties: { os: navigator.platform || 'web', browser: 'babacom', device: 'babacom' }, presence: page.presence });
  };
  s.onmessage = ({ data }) => {
    if (s !== ws) return;
    const { op, d, s: n, t } = JSON.parse(data);
    if (n) seq = n;
    if (op === 0) { on[t]?.(d); page[t]?.(d); }
    else if (op === 1) tell(1, seq);
    else if (op === 7) s.close(4000);
    else if (op === 9) { session = null; identify(); }
    else if (op === 12) page.refused?.(d);
    else if (op === 11) { alive = true; $('#net').hidden = true; }
    else if (op === 10) {
      alive = true;
      clearInterval(beat);
      beat = setInterval(() => {
        if (!alive) return lost();
        alive = false;
        tell(1, seq);
      }, d.heartbeat_interval);
      session ? tell(6, { token, session_id: session, seq }) : identify();
    }
  };
  s.onclose = e => s === ws && lost(e.code);
  setTimeout(() => s === ws && s.readyState === 0 && lost(), 15000);
}
function lost(code) {
  ws.onclose = null;
  ws.close();
  clearInterval(beat);
  if (code === 4004) { ws = session = null; return page.signedOut(token); }
  $('#net').hidden = false;
  clearTimeout(retry);
  retry = setTimeout(connect, wait);
  wait = Math.min(wait * 2, 20000);
}
function wake() {
  if (!ws) return;
  if (ws.readyState > 1) { wait = 1000; return connect(); }
  // 手机睡醒或换了网络后，旧连接可能已经断了，问一声，没回应就重连
  const s = ws;
  alive = false;
  tell(1, seq);
  setTimeout(() => s === ws && s.readyState === 1 && !alive && lost(), 5000);
}
addEventListener('online', wake);
addEventListener('offline', () => ($('#net').hidden = !ws));
addEventListener('pageshow', e => e.persisted && location.reload());
document.addEventListener('visibilitychange', () => document.hidden || wake());

function keepUser(u) { if (u?.username) users.set(u.id, u); }
function keepGuild(g) {
  if (g.unavailable || !g.properties) return;
  const members = new Map();
  for (const m of g.members || []) { keepUser(m.user); if (m.user) members.set(m.user.id, m); }
  guilds.set(g.id, { ...g.properties, id: g.id, channels: new Map(g.channels.map(c => [c.id, c])), members });
  for (const [k, v] of voices) if (v.guild_id === g.id) voices.delete(k);
  for (const v of g.voice_states || []) keepVoice({ ...v, guild_id: g.id });
}
function keepVoice(v) {
  if (v.member) { keepUser(v.member.user); guilds.get(v.guild_id)?.members.set(v.user_id, v.member); }
  v.channel_id ? voices.set(v.connection_id, v) : voices.delete(v.connection_id);
}
function keepChannel(c) {
  if (c.guild_id) return guilds.get(c.guild_id)?.channels.set(c.id, c);
  c.recipients?.forEach(keepUser);
  direct.channels.set(c.id, { ...direct.channels.get(c.id), ...c });
}
function keepCall(d) {
  rings.set(d.channel_id, d.ringing || []);
  d.voice_states?.forEach(keepVoice);
}
function online() { $('#net').hidden = true; wait = 1000; }
const on = {
  READY(d) {
    session = d.session_id;
    me = d.user;
    keepUser(me);
    guilds.clear(); voices.clear(); rings.clear(); direct.channels.clear();
    d.users?.forEach(keepUser);
    d.guilds.forEach(keepGuild);
    d.private_channels?.forEach(keepChannel);
    online();
  },
  RESUMED: online,
  GUILD_CREATE: keepGuild,
  GUILD_UPDATE(d) { const g = guilds.get(d.id); if (g) Object.assign(g, d.properties || d); },
  GUILD_DELETE(d) { if (!d.unavailable) guilds.delete(d.id); },
  CHANNEL_CREATE: keepChannel,
  CHANNEL_UPDATE: keepChannel,
  CHANNEL_DELETE(d) { (d.guild_id ? guilds.get(d.guild_id) : direct)?.channels.delete(d.id); },
  CALL_CREATE: keepCall,
  CALL_UPDATE: keepCall,
  CALL_DELETE(d) {
    rings.delete(d.channel_id);
    for (const [k, v] of voices) if (v.channel_id === d.channel_id) voices.delete(k);
  },
  VOICE_STATE_UPDATE: keepVoice,
};

// ---------- 名字和头像 ----------
// 听不听别人放的音效，只记在这台设备上。官方网页里是 p2p.js 和 sounds/web.js 在用同一个 cookie
const hearing = () => !/(^|; )bb_sounds=off/.test(document.cookie);
const hearSounds = on => { document.cookie = `bb_sounds=${on ? 'on' : 'off'}; path=/; max-age=31536000; secure; samesite=lax`; };
const nameOf = (id, guild) => {
  const u = users.get(id);
  return guild?.members.get(id)?.nick || u?.global_name || u?.username || '朋友';
};
// 陶土、雾蓝、鼠尾草、暖赭、灰紫。按号码选，被别人用了就往后换，前五个人不会撞色
const colors = ['#9a6350', '#58748c', '#62795f', '#8b7042', '#766884'], dyed = new Map();
function dye(id) {
  if (!dyed.has(id)) {
    const from = Number((BigInt(id) >> 22n) % 5n), used = [...dyed.values()], times = c => used.filter(x => x === c).length;
    dyed.set(id, colors.map((_, i) => colors[(from + i) % 5]).reduce((a, b) => times(b) < times(a) ? b : a));
  }
  return dyed.get(id);
}
function face(id, name, path) {
  const tile = () => {
    const e = h('span', { className: 'face', ariaHidden: 'true' }, [...name.trim()][0] || '？');
    e.style.background = dye(id);
    return e;
  };
  if (!path) return tile();
  const img = h('img', { className: 'face', alt: '', src: `/media/${path}.webp?size=160` });
  img.onerror = () => img.replaceWith(tile());
  return img;
}
const userFace = (id, guild) => {
  const a = users.get(id)?.avatar;
  return face(id, nameOf(id, guild), a && `avatars/${id}/${a}`);
};
// 头像角上的记号：默认是亮点，也可以放图标。label 给读屏软件念。
const marked = (picture, label, sign) => h('span', { className: 'marked' }, picture, h('i', { className: sign ? '' : 'lit', role: 'img', ariaLabel: label }, sign));
