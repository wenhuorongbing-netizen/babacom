// 老人版：三个页面（聊天列表、聊天、通话），直接用 Fluxer 官方接口。没有自己的后端。
// 账号沿用同一网址上 Fluxer 的登录。别人发来的内容只当纯文字显示，不拼 HTML。
const $ = s => document.querySelector(s);
const by = f => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);
const later = (a, b) => BigInt(a || 0) > BigInt(b || 0);
function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
}
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), u = document.createElementNS(ns, 'use');
  u.setAttribute('href', '#' + id);
  s.append(u);
  return s;
}

let token, me, open, call, view = 'list';
const guilds = new Map(), users = new Map(), read = new Map(), chats = new Map(), voices = new Map();

// ---------- 登录 ----------
// Fluxer 把登录存在 IndexedDB。这里只读，数据库还不存在时不创建它。
function savedToken() {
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
        const here = a => !a.instance?.apiEndpoint || new URL(a.instance.apiEndpoint, location.href).origin === location.origin;
        done(q.result.filter(a => a.token && a.isValid !== false && here(a)).sort((a, b) => b.lastActive - a.lastActive)[0]?.token);
      };
    };
  });
}
// Fluxer 的登录页不能嵌进别的页面。浏览器里另开一页，登录好就自动关掉。
// 从桌面图标打开时，另开的页面不共用登录，所以在原窗口里登录。
let loginTab;
$('#login button').onclick = () => {
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) location.href = '/login';
  else loginTab = window.open('/login');
};
async function start(rejected) {
  token = await savedToken();
  if (!token || token === rejected) {
    show('login');
    while (!token || token === rejected) {
      await new Promise(r => setTimeout(r, 700));
      token = await savedToken();
    }
    loginTab?.close();
  }
  history.replaceState('list', '');
  show('list');
  connect();
}

// ---------- 接口 ----------
async function api(method, path, body) {
  const form = body instanceof FormData;
  const r = await fetch('/api/v1' + path, {
    method,
    headers: { Authorization: token, ...(body && !form && { 'Content-Type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  });
  if (!r.ok) throw Object.assign(new Error(path + ' ' + r.status), { code: (await r.json().catch(() => ({}))).code });
  return r.status === 204 ? null : r.json();
}

// ---------- 实时连接 ----------
let ws, seq = null, session, beat, alive, wait = 1000, retry;
const tell = (op, d) => ws?.readyState === 1 && ws.send(JSON.stringify({ op, d }));
function connect() {
  clearTimeout(retry);
  const s = ws = new WebSocket(`${location.protocol.replace('http', 'ws')}//${location.host}/gateway?v=1&encoding=json`);
  const identify = () => {
    seq = null;
    tell(2, { token, properties: { os: navigator.platform || 'web', browser: 'easy', device: 'easy' } });
  };
  s.onmessage = ({ data }) => {
    if (s !== ws) return;
    const { op, d, s: n, t } = JSON.parse(data);
    if (n) seq = n;
    if (op === 0) on[t]?.(d);
    else if (op === 1) tell(1, seq);
    else if (op === 7) s.close(4000);
    else if (op === 9) { session = null; identify(); }
    else if (op === 11) alive = true;
    else if (op === 10) {
      alive = true;
      clearInterval(beat);
      beat = setInterval(() => {
        if (!alive) return s.close(4000);
        alive = false;
        tell(1, seq);
      }, d.heartbeat_interval);
      session ? tell(6, { token, session_id: session, seq }) : identify();
    }
  };
  s.onclose = e => {
    if (s !== ws) return;
    clearInterval(beat);
    if (e.code === 4004) { session = null; return start(token); }
    $('#net').hidden = false;
    retry = setTimeout(connect, wait);
    wait = Math.min(wait * 2, 20000);
  };
}
const wake = () => { if (ws && ws.readyState > 1) { wait = 1000; connect(); } };
addEventListener('online', wake);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  wake();
  if (view === 'chat') seen();
  if (call) stayAwake();
});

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
const ready = () => { $('#net').hidden = true; wait = 1000; };
const on = {
  READY(d) {
    session = d.session_id;
    me = d.user;
    keepUser(me);
    guilds.clear(); voices.clear(); chats.clear();
    d.users?.forEach(keepUser);
    d.guilds.forEach(keepGuild);
    for (const r of d.read_states || []) read.set(r.id, r.last_message_id);
    ready();
    load();
    if (call) hangUp('通话断了，请再点一次加入。');
  },
  RESUMED: ready,
  GUILD_CREATE(d) { keepGuild(d); load(); },
  GUILD_UPDATE(d) { const g = guilds.get(d.id); if (g) { Object.assign(g, d.properties || d); draw(); } },
  GUILD_DELETE(d) { if (!d.unavailable) { guilds.delete(d.id); draw(); } },
  CHANNEL_CREATE(d) { guilds.get(d.guild_id)?.channels.set(d.id, d); load(); },
  CHANNEL_UPDATE(d) { guilds.get(d.guild_id)?.channels.set(d.id, d); draw(); },
  CHANNEL_DELETE(d) { guilds.get(d.guild_id)?.channels.delete(d.id); draw(); },
  MESSAGE_CREATE(d) {
    keepUser(d.author);
    const list = chats.get(d.channel_id);
    if (!list || list.some(m => m.id === d.id)) return;
    list.push(d);
    if (d.author.id === me.id) read.set(d.channel_id, d.id);
    drawList();
    if (open?.id === d.channel_id && view === 'chat') { addMessage(d, list.at(-2)); seen(); }
  },
  MESSAGE_UPDATE(d) {
    const m = chats.get(d.channel_id)?.find(m => m.id === d.id);
    if (m) { Object.assign(m, d); draw(); }
  },
  MESSAGE_DELETE(d) {
    const list = chats.get(d.channel_id), i = list?.findIndex(m => m.id === d.id);
    if (i >= 0) { list.splice(i, 1); draw(); }
  },
  MESSAGE_ACK(d) { read.set(d.channel_id, d.message_id); drawList(); },
  VOICE_STATE_UPDATE(d) { keepVoice(d); drawList(); drawCalls(); drawCall(); },
  VOICE_SERVER_UPDATE: d => call && joinRoom(d),
};

// ---------- 名字、头像、要显示的聊天 ----------
const nameOf = (id, guild) => {
  const u = users.get(id);
  return guild?.members.get(id)?.nick || u?.global_name || u?.username || '朋友';
};
const colors = ['#8a5d00', '#2f6b4f', '#3f73a6', '#9c4a2f', '#a83e5c', '#5d4c8f', '#1f6573'];
function face(id, name, path) {
  const tile = () => {
    const e = h('span', { className: 'face', ariaHidden: 'true' }, [...name.trim()][0] || '？');
    e.style.background = colors[Number((BigInt(id) >> 22n) % BigInt(colors.length))];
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
// 分类按自己的位置排，分类里的频道按频道位置排，没有分类的在最前。
function channelsOf(g, type) {
  const spot = c => (g.channels.get(c.parent_id)?.position ?? -1) * 1e4 + (c.position ?? 0);
  return [...g.channels.values()].filter(c => c.type === type && c.id !== g.afk_channel_id).sort(by(spot));
}
let picked = JSON.parse(localStorage.getItem('easy.chats') || 'null');
function visible() {
  const out = [];
  for (const g of guilds.values()) {
    // 社区的第一个聊天用社区的名字和图标，其余用频道名。
    channelsOf(g, 0).forEach((c, i) => {
      if (picked ? picked.includes(c.id) : i === 0) out.push({ id: c.id, guild: g, first: i === 0, name: i ? c.name : g.name });
    });
  }
  return out;
}
const chatFace = c => face(c.id, c.name, c.first && c.guild.icon && `icons/${c.guild.id}/${c.guild.icon}`);
function inCall(g) {
  const rooms = new Map();
  for (const v of voices.values()) if (v.guild_id === g.id) rooms.set(v.channel_id, new Set(rooms.get(v.channel_id)).add(v.user_id));
  return rooms;
}
const people = (ids, g) => {
  const n = [...ids].map(id => (id === me.id ? '我' : nameOf(id, g)));
  return n.length > 3 ? `${n.slice(0, 2).join('、')}等 ${n.length} 人` : n.join('、');
};

// ---------- 时间和一句话预览 ----------
const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function when(iso, full) {
  const d = new Date(iso), ago = Math.round((day(new Date()) - day(d)) / 864e5);
  const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (ago === 0) return time;
  const label = ago === 1 ? '昨天' : ago < 7 ? d.toLocaleDateString('zh-CN', { weekday: 'long' }) : d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
  return full ? `${label} ${time}` : label;
}
const JOINED = 7, VOICE = 1 << 13;
const plain = (m, g) => m.content
  .replace(/<@!?(\d+)>/g, (_, id) => '@' + nameOf(id, g))
  .replace(/<#(\d+)>/g, (_, id) => '#' + ([...guilds.values()].map(g => g.channels.get(id)?.name).find(Boolean) || '聊天'))
  .replace(/<@&\d+>/g, '@大家')
  .replace(/<a?:(\w+):\d+>/g, '[$1]');
const isNormal = m => m.type === 0 || m.type === 19;
function preview(m, g) {
  if (m.type === JOINED) return `${nameOf(m.author.id, g)}来了`;
  const type = m.attachments?.[0]?.content_type || '';
  const what = m.flags & VOICE ? '[语音]' : type.startsWith('image/') ? '[照片]' : type.startsWith('video/') ? '[视频]' : m.attachments?.length ? '[文件]' : m.content ? '' : '[表情]';
  return `${m.author.id === me.id ? '我' : nameOf(m.author.id, g)}：${what}${plain(m, g).replace(/\s+/g, ' ')}`;
}

// ---------- 页面 ----------
function show(v) {
  view = v;
  for (const id of ['list', 'chat', 'call', 'login']) $('#' + id).hidden = id !== v;
}
function go(v) { history.pushState(v, ''); show(v); }
addEventListener('popstate', e => {
  if (call) hangUp();
  show(e.state === 'chat' && open ? 'chat' : 'list');
  draw();
});
function draw() { drawList(); if (view === 'chat') drawChat(); }

async function load() {
  await Promise.all(visible().filter(c => !chats.has(c.id)).map(async c => {
    chats.set(c.id, []);
    try {
      const got = await api('GET', `/channels/${c.id}/messages?limit=50`);
      const have = new Set(got.map(m => m.id));
      got.forEach(m => keepUser(m.author));
      chats.set(c.id, [...got.reverse(), ...(chats.get(c.id) || []).filter(m => !have.has(m.id))]);
    } catch { chats.delete(c.id); }
  }));
  draw();
}

function drawList() {
  $('#today').textContent = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
  const rows = visible().map(c => {
    const list = chats.get(c.id) || [], last = list.findLast(m => isNormal(m) || m.type === JOINED);
    const unread = list.filter(m => isNormal(m) && m.author.id !== me.id && later(m.id, read.get(c.id))).length;
    const busy = new Set(c.first ? [...inCall(c.guild).values()].flatMap(s => [...s]) : []);
    return { at: last?.id, row: h('button', { className: 'row', onclick: () => openChat(c) },
      chatFace(c),
      h('span', { className: 'text' },
        h('span', { className: 'line' }, h('b', {}, c.name), last && h('time', {}, when(last.timestamp))),
        h('span', { className: 'line' },
          busy.size ? h('span', { className: 'live' }, icon('wave'), `${people(busy, c.guild)}在通话`) : h('span', { className: 'last' }, last ? preview(last, c.guild) : '还没有消息'),
          unread > 0 && h('span', { className: 'badge', ariaLabel: `${unread} 条没看` }, unread > 49 ? '50+' : unread)))) };
  });
  rows.sort((a, b) => (later(b.at, a.at) ? 1 : later(a.at, b.at) ? -1 : 0));
  $('#rows').replaceChildren(...(rows.length ? rows.map(r => r.row) : [h('p', { className: 'empty' }, '还没有聊天，请家人帮忙加入一个社区。')]));
}

function openChat(c) {
  open = c;
  typing(false);
  go('chat');
  $('#messages').replaceChildren();
  drawChat();
  seen();
}
function seen() {
  const last = chats.get(open.id)?.at(-1);
  if (document.hidden || !last || !later(last.id, read.get(open.id))) return;
  read.set(open.id, last.id);
  api('POST', `/channels/${open.id}/messages/${last.id}/ack`, {}).catch(() => {});
  drawList();
}
function drawCalls() {
  if (!open) return;
  const g = guilds.get(open.guild.id) || open.guild, busy = [...inCall(g)], free = channelsOf(g, 2)[0];
  const bar = (id, title, hint) => h('div', { className: 'bar' }, h('p', {}, title, h('small', {}, hint)), h('button', { onclick: () => join(g, id) }, '加入'));
  $('#calls').replaceChildren(...(busy.length
    ? busy.map(([id, who]) => bar(id, `${people(who, g)}在通话`, '点加入就能说话'))
    : free ? [bar(free.id, '现在没有人通话', '点加入，等家人来')] : []));
  $('#calls').className = busy.length ? 'busy' : '';
}
const nearEnd = box => box.scrollHeight - box.scrollTop - box.clientHeight < 120;
function drawChat() {
  const box = $('#messages'), list = chats.get(open.id) || [];
  const low = !box.childElementCount || nearEnd(box), fromEnd = box.scrollHeight - box.scrollTop;
  $('#chat h1').textContent = open.name;
  drawCalls();
  box.replaceChildren(...list.flatMap((m, i) => message(m, list[i - 1])));
  box.scrollTop = box.scrollHeight - (low ? 0 : fromEnd);
}
function addMessage(m, before) {
  const box = $('#messages'), low = nearEnd(box) || m.author.id === me.id;
  box.append(...message(m, before));
  if (low) box.scrollTop = box.scrollHeight;
}
let older = false;
$('#messages').onscroll = async e => {
  const id = open?.id, list = chats.get(id);
  if (older || e.target.scrollTop > 200 || !list?.length || list.done) return;
  older = true;
  try {
    const more = await api('GET', `/channels/${id}/messages?limit=50&before=${list[0].id}`);
    more.forEach(m => keepUser(m.author));
    list.done = !more.length;
    list.unshift(...more.reverse());
    if (more.length && open.id === id && view === 'chat') drawChat();
  } catch {} finally { older = false; }
};

// ---------- 一条消息 ----------
function message(m, before) {
  const out = [], g = open.guild;
  if (!before || new Date(m.timestamp) - new Date(before.timestamp) > 3e5) out.push(h('time', {}, when(m.timestamp, true)));
  if (m.type === JOINED) return [...out, h('p', { className: 'note' }, `${nameOf(m.author.id, g)}来了`)];
  if (!isNormal(m)) return out;
  const mine = m.author.id === me.id, parts = [];
  if (m.content) parts.push(h('div', { className: 'bubble' }, ...links(plain(m, g))));
  for (const a of m.attachments || []) parts.push(attachment(a, m));
  for (const s of m.stickers || []) parts.push(h('div', { className: 'bubble' }, `[${s.name}]`));
  if (!parts.length) parts.push(h('div', { className: 'bubble' }, '[这条内容要在完整版里看]'));
  return [...out, h('article', { className: mine ? 'mine' : '' }, userFace(m.author.id, g), h('div', {}, !mine && h('small', {}, nameOf(m.author.id, g)), ...parts))];
}
const links = text => text.split(/(https?:\/\/[^\s<>，。！？、）]+)/).map((s, i) => (i % 2 ? h('a', { href: s, target: '_blank', rel: 'noopener noreferrer' }, s) : s));
function attachment(a, m) {
  const type = a.content_type || '';
  if (!a.url) return h('div', { className: 'bubble' }, '[已经过期]');
  if (m.flags & VOICE || type.startsWith('audio/')) {
    const b = h('button', { className: 'bubble voice', onclick: () => play(a.url, b) }, icon('play'), a.duration ? `${a.duration} 秒` : '播放');
    b.style.minWidth = `${Math.min(130 + (a.duration || 0) * 3, 250)}px`;
    return b;
  }
  if (type.startsWith('video/')) return h('video', { src: a.url, controls: true, preload: 'metadata', playsInline: true });
  if (type.startsWith('image/')) {
    const img = h('img', { src: a.url, alt: a.description || '照片', loading: 'lazy' });
    if (a.width && a.height) { // 先占好位置，照片加载时页面不跳
      const fit = Math.min(1, 260 / a.width, 340 / a.height);
      img.width = a.width * fit;
      img.height = a.height * fit;
    }
    return h('button', { className: 'photo', onclick() { $('#viewer img').src = a.url; $('#viewer').showModal(); } }, img);
  }
  return h('a', { className: 'bubble', href: a.url, target: '_blank', rel: 'noopener' }, a.filename);
}
$('#viewer').onclick = () => $('#viewer').close();
const player = new Audio();
let playing;
const still = () => { playing?.classList.remove('on'); playing = null; };
player.onended = player.onpause = still;
function play(url, button) {
  if (playing === button) return player.pause();
  still();
  player.src = url;
  player.play().then(() => { playing = button; button.classList.add('on'); }, () => toast('这条语音放不出来。'));
}

// ---------- 发送 ----------
let hide;
function toast(text, again) {
  clearTimeout(hide);
  const box = $('#toast'), b = $('#toast button');
  $('#toast span').textContent = text;
  b.hidden = !again;
  b.onclick = () => { box.hidden = true; again(); };
  box.hidden = false;
  if (!again) hide = setTimeout(() => (box.hidden = true), 6000);
}
async function send(channel, body, file, nonce = crypto.randomUUID().slice(0, 32)) {
  let data = { ...body, nonce };
  if (file) {
    data = new FormData();
    const attachments = [{ id: 0, filename: file.name, content_type: file.type, ...body.meta }];
    data.append('payload_json', JSON.stringify({ nonce, flags: body.flags, attachments }));
    data.append('files[0]', file);
  }
  try {
    on.MESSAGE_CREATE(await api('POST', `/channels/${channel}/messages`, data));
    $('#toast').hidden = true;
  } catch (e) {
    if (e.code === 'FILE_SIZE_TOO_LARGE') toast('这个文件太大了，发不出去。');
    else toast('没有发出去。', () => send(channel, body, file, nonce));
  }
}
function typing(yes) { $('#say').hidden = yes; $('#write').hidden = !yes; if (yes) $('textarea').focus(); }
$('#type').onclick = () => typing(true);
$('#speak').onclick = () => typing(false);
$('#write').onsubmit = e => {
  e.preventDefault();
  const content = $('textarea').value.trim();
  if (content) send(open.id, { content });
  $('textarea').value = '';
};
$('textarea').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#write').requestSubmit(); }
};
$('#pick').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const files = [...e.target.files], to = open.id;
  e.target.value = '';
  for (const f of files) { toast('正在发送…'); await send(to, {}, f); }
};

// ---------- 按住说话 ----------
const MIC = '麦克风没有打开。请在弹出的提示里点“允许”。如果您在微信里，请点右上角，选择用浏览器打开。';
const talk = $('#talk'), label = $('#talk span');
let rec;
const rest = () => { rec = null; talk.className = ''; label.textContent = '按住说话'; };
talk.oncontextmenu = e => e.preventDefault();
talk.onpointerdown = async e => {
  if (rec || e.button) return;
  talk.setPointerCapture(e.pointerId);
  player.pause();
  const r = rec = { to: open.id, held: true };
  label.textContent = '请稍等…';
  talk.className = 'on';
  try { r.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { rest(); return toast(MIC); }
  const quiet = () => r.stream.getTracks().forEach(t => t.stop());
  if (!r.held) { // 第一次按会弹出授权，这时手指已经松开
    quiet();
    rest();
    return toast('可以说话了，请再按住一次。');
  }
  const mimeType = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
  const chunks = [];
  r.media = new MediaRecorder(r.stream, { mimeType, audioBitsPerSecond: 48000 });
  r.media.ondataavailable = e => chunks.push(e.data);
  r.media.onstop = () => {
    quiet();
    clearInterval(r.clock);
    rest();
    const ms = Date.now() - r.from;
    if (r.cancel) return;
    if (ms < 700) return toast('按住不要松开，说完再松开。');
    sendVoice(r.to, new Blob(chunks, { type: r.media.mimeType }), ms);
  };
  r.media.start();
  r.from = Date.now();
  r.tick = () => { label.textContent = r.cancel ? '松开就不发' : `松开发送 ${clock(Date.now() - r.from)}`; };
  r.tick();
  r.clock = setInterval(r.tick, 250);
};
talk.onpointermove = e => {
  if (!rec?.tick) return;
  rec.cancel = e.clientY < talk.getBoundingClientRect().top - 80;
  talk.className = rec.cancel ? 'on off' : 'on';
  rec.tick();
};
talk.onpointerup = () => { if (rec) { rec.held = false; if (rec.media?.state === 'recording') rec.media.stop(); } };
talk.onpointercancel = () => { if (rec) rec.cancel = true; talk.onpointerup(); };
const clock = ms => `${Math.floor(ms / 6e4)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
async function sendVoice(to, blob, ms) {
  let bars = new Uint8Array(24).fill(90);
  try {
    const pcm = (await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
    const step = Math.ceil(pcm.length / 24);
    bars = bars.map((_, i) => Math.min(255, 380 * pcm.subarray(i * step, (i + 1) * step).reduce((a, b) => Math.max(a, Math.abs(b)), 0)));
  } catch {} // 算不出波形不影响播放
  const file = new File([blob], `voice-message.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`, { type: blob.type.split(';')[0] });
  send(to, { flags: VOICE, meta: { duration: Math.max(1, Math.round(ms / 1000)), waveform: btoa(String.fromCharCode(...bars)) } }, file);
}

// ---------- 通话 ----------
let lock;
const stayAwake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
const voiceState = extra => tell(4, { guild_id: call.guild.id, channel_id: call.channel, connection_id: call.id, self_mute: call.muted, self_deaf: false, self_video: false, self_stream: false, is_mobile: innerWidth < 700, ...extra });
function join(guild, channel) {
  if (call) return;
  if (ws?.readyState !== 1) return toast('网络还没连上，请等一下再点。');
  player.pause();
  call = { guild, channel, muted: false };
  voiceState();
  stayAwake();
  go('call');
  drawCall();
  call.slow = setTimeout(() => leave('没有接通，请再点一次加入。'), 20000);
}
async function joinRoom({ token: pass, endpoint, connection_id, e2ee_key }) {
  const c = call;
  c.id = connection_id;
  if (!pass || e2ee_key) return leave('这个通话要在完整版里打开。');
  c.room?.removeAllListeners();
  c.room?.disconnect();
  const { Room, RoomEvent: E } = LivekitClient, room = c.room = new Room();
  const current = () => call === c && c.room === room;
  const listen = p => { if (p.kind === 'audio') p.setSubscribed(true); }; // 只收声音，不收画面，省流量
  room.on(E.TrackPublished, listen)
    .on(E.TrackSubscribed, t => $('#call').append(t.attach()))
    .on(E.TrackUnsubscribed, t => t.detach().forEach(e => e.remove()))
    .on(E.ActiveSpeakersChanged, drawCall)
    .on(E.AudioPlaybackStatusChanged, () => ($('#sound').hidden = room.canPlaybackAudio))
    .on(E.Disconnected, () => current() && leave('通话断了，请再点一次加入。'));
  try {
    await room.connect(endpoint, pass, { autoSubscribe: false });
  } catch { if (current()) leave('没有接通，请再点一次加入。'); return; }
  if (!current()) return room.disconnect();
  for (const p of room.remoteParticipants.values()) p.trackPublications.forEach(listen);
  clearTimeout(c.slow);
  c.from ??= Date.now();
  c.timer ??= setInterval(drawTime, 1000);
  drawCall();
  if (!c.muted) microphone();
}
async function microphone() {
  const c = call;
  try { await c.room.localParticipant.setMicrophoneEnabled(!c.muted); } catch { c.muted = true; toast(MIC); }
  if (call !== c) return;
  voiceState();
  drawCall();
}
function hangUp(why) {
  const c = call;
  if (!c) return;
  voiceState({ channel_id: null });
  call = null;
  clearTimeout(c.slow);
  clearInterval(c.timer);
  c.room?.disconnect();
  document.querySelectorAll('#call audio').forEach(e => e.remove());
  $('#sound').hidden = true;
  lock?.release().catch(() => {});
  if (why) { toast(why); if (view === 'call') history.back(); }
}
const leave = why => { hangUp(why); if (!why) history.back(); };
$('#leave').onclick = () => call && leave();
$('#sound').onclick = () => call?.room?.startAudio();
$('#mute').onclick = () => {
  if (!call?.from) return;
  call.muted = !call.muted;
  drawCall();
  microphone();
};
addEventListener('pagehide', () => hangUp());
const drawTime = () => { $('#status').textContent = call?.from ? `通话中 ${clock(Date.now() - call.from)}` : '正在接通…'; };
function drawCall() {
  if (!call) return;
  const { guild: g, channel, room, muted } = call;
  $('#call h1').textContent = g.name;
  drawTime();
  const loud = new Set((room?.activeSpeakers || []).map(p => p.identity.split('_')[1]));
  const here = new Map([[me.id, muted]]);
  for (const v of voices.values()) if (v.channel_id === channel && v.user_id !== me.id) here.set(v.user_id, v.self_mute || v.mute);
  $('#people').className = here.size > 6 ? 'many' : '';
  $('#people').replaceChildren(...[...here].map(([id, quiet]) => h('div', { className: loud.has(id) && !quiet ? 'loud' : '' },
    userFace(id, g), h('b', {}, id === me.id ? '我' : nameOf(id, g)), h('small', {}, quiet ? '静音' : loud.has(id) ? '在说话' : ''))));
  $('#mute').className = muted ? 'on' : '';
  $('#mute span').textContent = muted ? '打开声音' : '静音';
  $('#mute use').setAttribute('href', muted ? '#mic-off' : '#mic');
}

// ---------- 家人设置 ----------
$('#family').onclick = () => {
  const now = new Set(visible().map(c => c.id));
  $('#settings div').replaceChildren(...[...guilds.values()].flatMap(g => channelsOf(g, 0).map(c =>
    h('label', {}, h('input', { type: 'checkbox', value: c.id, checked: now.has(c.id) }), guilds.size > 1 ? `${g.name}：${c.name}` : c.name))));
  $('#settings').showModal();
};
$('#settings button').onclick = () => {
  const chosen = [...document.querySelectorAll('#settings input:checked')].map(i => i.value);
  picked = chosen.length ? chosen : null; // 一个都不勾就回到默认
  localStorage.setItem('easy.chats', JSON.stringify(picked));
  $('#settings').close();
  load();
};
$('.back').onclick = () => history.back();

start();
