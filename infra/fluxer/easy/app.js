// 老人版：三个页面（聊天列表、聊天、通话）。登录、接口和实时连接在 fluxer.js。
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), u = document.createElementNS(ns, 'use');
  u.setAttribute('href', '#' + id);
  s.append(u);
  return s;
}

const pic = (id, label) => h('i', { role: 'img', ariaLabel: label }, icon(id));

let open, call, view = 'list';
const read = new Map(), chats = new Map();

// ---------- 登录 ----------
$('#login button').onclick = openLogin;
async function start(rejected) {
  // 微信里存不住登录，也放不到桌面，所以请人换到浏览器。
  if (/MicroMessenger/i.test(navigator.userAgent)) return show('wechat');
  await signIn(rejected, again => {
    // 苹果手机上，桌面图标和浏览器不共用登录。从桌面打开时，登录完会停在完整版。
    $('#login p').textContent = asApp() ? '登录好后，关掉再打开。' : again || matchMedia('(pointer: fine)').matches ? '' : '先把这页添加到主屏幕，再从桌面打开。';
    if (again) $('#login h1').textContent = '请重新登录';
    show('login');
    $('#toast').hidden = true;
  });
  subscribe();
  navigator.storage?.persist?.().catch(() => {}); // 请浏览器别清掉登录
  history.replaceState('list', '');
  show('list');
  connect();
}

// ---------- 实时消息 ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (view === 'chat') { seen(); glance(); }
  if (call) stayAwake();
});
function ready() {
  if (left && voices.has(left.connection_id)) tell(4, left); // 断网时挂断的，现在补告诉服务器
  left = null;
  if (failed.length) resend();
}
Object.assign(page, {
  signedOut(old) { hangUp(); rings.clear(); drawRing(); unsubscribe(); start(old); },
  async READY(d) {
    chats.clear();
    mood = d.user_settings?.status || mood;
    away();
    subscribe();
    noticeCalls(true);
    drawRing();
    for (const r of d.read_states || []) read.set(r.id, r.last_message_id);
    ready();
    if (call) hangUp('通话断了');
    await load();
    jump(location.hash.slice(1)); // 从提醒点进来的
  },
  RESUMED: () => { ready(); away(); },
  USER_SETTINGS_UPDATE(d) { mood = d.status || mood; },
  GUILD_CREATE: () => load(),
  GUILD_UPDATE: draw,
  GUILD_DELETE: draw,
  CHANNEL_CREATE: () => load(),
  CHANNEL_UPDATE: draw,
  CHANNEL_DELETE: draw,
  MESSAGE_CREATE(d) {
    keepUser(d.author);
    const list = chats.get(d.channel_id), own = direct.channels.get(d.channel_id);
    if (own) own.last_message_id = d.id;
    const c = visible().find(c => c.id === d.channel_id);
    if (c && isNormal(d) && d.author.id !== me.id) remind(c, preview(d, c).map(x => x.ariaLabel ? `[${x.ariaLabel}]` : x || '').join(''), d.id);
    if (c && !list) return load(); // 刚开始的私聊
    if (!list || list.some(m => m.id === d.id)) return;
    list.push(d);
    if (d.author.id === me.id) read.set(d.channel_id, d.id);
    drawList();
    if (open?.id === d.channel_id && view === 'chat') { addMessage(d, list.at(-2)); seen(); }
  },
  MESSAGE_UPDATE(d) {
    const m = chats.get(d.channel_id)?.find(m => m.id === d.id);
    if (!m) return;
    const c = !missed(m) && visible().find(c => c.id === d.channel_id);
    Object.assign(m, d);
    if (c && missed(m)) remind(c, '没接到的通话', m.id);
    draw();
  },
  MESSAGE_DELETE(d) {
    const list = chats.get(d.channel_id), i = list?.findIndex(m => m.id === d.id);
    if (i >= 0) { list.splice(i, 1); draw(); }
  },
  MESSAGE_ACK(d) { read.set(d.channel_id, d.message_id); drawList(); },
  VOICE_STATE_UPDATE() { noticeCalls(); drawList(); drawCalls(); drawCall(); },
  CALL_CREATE: ringing,
  CALL_UPDATE: ringing,
  CALL_DELETE: ringing,
  refused,
  VOICE_SERVER_UPDATE: d => call && joinRoom(d),
  // 音效板和入场音效。服务器按账号发，同一账号的别的页面也收得到，所以只有正在那个频道里的这一页放。挂断时 hangUp 会拿掉它
  ENTRANCE_SOUND_PLAY(d) {
    if (call?.from && d.channel_id === call.channel && (!line || line.first('api', d.user_id, d.hash))) chime(d);
  },
});
function chime({ url }) {
  if (voices.get(call.id)?.deaf || !hearing()) return;
  const gone = () => sound.remove(), sound = h('audio', { src: new URL(url).pathname, autoplay: true, onended: gone, onerror: gone });
  $('#call').append(sound);
}
// 在通话里直接送来的音效，不限次数，见 sounds/line.js
let line;
const lined = import('./sounds/line.js').then(l => { line = l; l.carry(() => call?.from && { channel: call.channel, room: call.room }); }).catch(() => {});

// ---------- 要显示的聊天 ----------
// 分类按自己的位置排，分类里的频道按频道位置排，没有分类的在最前。
function channelsOf(g, type) {
  const spot = c => (g.channels.get(c.parent_id)?.position ?? -1) * 1e4 + (c.position ?? 0);
  return [...g.channels.values()].filter(c => c.type === type && c.id !== g.afk_channel_id).sort(by(spot));
}
let picked = JSON.parse(localStorage.getItem('easy.chats') || 'null');
let hidden = JSON.parse(localStorage.getItem('easy.hidden') || '[]'); // 不看的私聊。新来的私聊不在里面，所以会自己出现
function privateChat(c) {
  const ids = (c.recipients || []).map(u => u.id);
  return { id: c.id, guild: direct, one: c.type === 1 && ids[0], name: c.name || people(ids, direct) || '私聊' };
}
// 只列已经聊过的，最近的 20 个：每个都要去取消息，太多会被服务器限速
const privates = () => [...direct.channels.values()].filter(c => (c.type === 1 || c.type === 3) && c.last_message_id)
  .sort((a, b) => (later(b.last_message_id, a.last_message_id) ? 1 : -1)).slice(0, 20).map(privateChat);
function visible() {
  const all = [], own = privates().filter(c => !hidden.includes(c.id));
  for (const g of guilds.values()) {
    // 社区的第一个聊天用社区的名字和图标，其余用频道名。
    channelsOf(g, 0).forEach((c, i) => {
      all.push({ id: c.id, guild: g, first: i === 0, name: i ? c.name : g.name });
    });
  }
  const out = all.filter(c => picked?.includes(c.id));
  // 没选过，或选的频道都不在了，就显示每个社区的第一个聊天。只留私聊也可以。
  return [...own, ...(out.length || (own.length && picked?.length === 0) ? out : all.filter(c => c.first))];
}
const chatFace = c => c.one ? userFace(c.one) : face(c.id, c.name, c.first && c.guild.icon && `icons/${c.guild.id}/${c.guild.icon}`);
function inCall(g) {
  const rooms = new Map();
  for (const v of voices.values()) if ((v.guild_id ?? '@me') === g.id && v.user_id !== me.id) rooms.set(v.channel_id, new Set(rooms.get(v.channel_id)).add(v.user_id));
  return rooms;
}
const people = (ids, g) => {
  const n = [...ids].map(id => nameOf(id, g));
  return n.length > 3 ? `${n.slice(0, 2).join('、')}等 ${n.length} 人` : n.join('、');
};

// ---------- 时间和一句话预览 ----------
const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
function when(iso, full) {
  const d = new Date(iso), ago = Math.round((day(new Date()) - day(d)) / 864e5);
  const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (ago === 0) return time;
  const label = ago === 1 ? '昨天' : Math.abs(ago) < 7 ? d.toLocaleDateString('zh-CN', { weekday: 'long' }) : d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
  return full ? `${label} ${time}` : label;
}
const JOINED = 7, CALLED = 3, VOICE = 1 << 13, NO_CARD = 1 << 2; // 最后一个是不要网址预览
const plain = (m, g) => m.content
  .replace(/<@!?(\d+)>/g, (_, id) => '@' + nameOf(id, g))
  .replace(/<#(\d+)>/g, (_, id) => '#' + ([...guilds.values()].map(g => g.channels.get(id)?.name).find(Boolean) || '聊天'))
  .replace(/<@&\d+>/g, '@大家')
  .replace(/<t:(\d{1,11})(:\w)?>/g, (_, s) => when(s * 1000, true))
  .replace(/<a?:(\w+):\d+>/g, '[$1]');
// 小程序的链接。列表和提醒里不显示网址，聊天里是一张卡片
const GAME = new RegExp(`：?${location.origin}/easy/apps/#([\\w-]+/[\\w-]+)(/[\\w-]+)?(?![\\w/-])`, 'g');
const ASK = new RegExp(`来玩[^\\s：]+：(?=${location.origin}/easy/apps/#)`, 'g'); // 卡片上已经写了名字
const isNormal = m => m.type === 0 || m.type === 19;
// 通话在聊天里留下的记录
const missed = m => m.type === CALLED && m.call?.ended_timestamp && m.author.id !== me.id && !m.call.participants.includes(me.id);
const note = (m, g) => m.type === JOINED ? `${nameOf(m.author.id, g)}来了`
  : m.type !== CALLED ? '' : missed(m) ? '没接到的通话' : m.call?.ended_timestamp && m.call.participants.length < 2 ? '没人接' : '通话';
function preview(m, c) {
  const g = c.guild;
  if (note(m, g)) return [note(m, g)];
  const file = m.attachments?.[0], type = file?.content_type || '';
  const what = m.flags & VOICE ? pic('mic', '语音') : type.startsWith('image/') ? pic('photo', '照片') : type.startsWith('video/') ? pic('play', '视频') : file ? file.filename : m.content ? '' : '[表情]';
  return [m.author.id !== me.id && !c.one && `${nameOf(m.author.id, g)}：`, what, plain(m, g).replace(GAME, s => s[0] === '：' ? '' : '一起玩').replace(/\s+/g, ' ')];
}

// ---------- 页面 ----------
function show(v) {
  view = v;
  if (v !== 'call') $('#mic-help').close();
  for (const id of ['list', 'chat', 'call', 'login', 'wechat']) $('#' + id).hidden = id !== v;
  placeCall();
  if (v !== 'call' && call?.lens) camera(); // 看不见自己的画面了，摄像头就关
}
function go(v) { history.pushState(v, ''); show(v); }
addEventListener('popstate', e => {
  if (view === 'login' || view === 'wechat') return;
  show(e.state === 'call' && call ? 'call' : e.state !== 'list' && open ? 'chat' : 'list'); // 离开通话页不挂断
  draw();
});
function draw() { drawList(); if (view === 'chat') drawChat(); }

let reload;
async function load() {
  clearTimeout(reload);
  const failures = await Promise.all(visible().filter(c => !chats.has(c.id)).map(async c => {
    chats.set(c.id, Object.assign([], { loading: true }));
    try {
      const got = await api('GET', `/channels/${c.id}/messages?limit=50`);
      const have = new Set(got.map(m => m.id));
      got.forEach(m => keepUser(m.author));
      chats.set(c.id, [...got.reverse(), ...(chats.get(c.id) || []).filter(m => !have.has(m.id))]);
    } catch (e) {
      if (e.status < 500 && e.status !== 429) chats.set(c.id, []); // 没有权限看，再试也没用
      else return chats.delete(c.id);
    }
  }));
  draw();
  if (view === 'chat') seen();
  if (failures.includes(true)) reload = setTimeout(load, 5000);
}

const LOADING = Object.assign([], { loading: true });
function drawList() {
  const shown = visible(), rows = shown.map(c => {
    const list = chats.get(c.id) || LOADING, last = list.findLast(m => isNormal(m) || note(m, c.guild));
    const unread = list.filter(m => (isNormal(m) || missed(m)) && m.author.id !== me.id && later(m.id, read.get(c.id))).length;
    const busy = c.guild === direct ? inCall(direct).get(c.id) || new Set() : new Set(c === shown.find(o => o.guild === c.guild) ? [...inCall(c.guild).values()].flatMap(s => [...s]) : []);
    return { at: last?.id, unread, row: h('button', { className: 'row', onclick: () => openChat(c) },
      busy.size ? marked(chatFace(c), '在通话') : chatFace(c),
      h('span', { className: 'text' },
        h('span', { className: 'line' }, h('b', {}, c.name), last && h('time', {}, when(last.timestamp))),
        h('span', { className: 'line' },
          busy.size && !c.one ? h('span', { className: 'live' }, people(busy, c.guild)) : h('span', { className: 'last' }, ...(last ? preview(last, c) : [list.loading && '…'])),
          unread > 0 && h('span', { className: 'badge', ariaLabel: `${unread} 条没看` }, unread > 49 ? '50+' : unread)))) };
  });
  rows.sort((a, b) => (later(b.at, a.at) ? 1 : later(a.at, b.at) ? -1 : 0));
  $('#rows').replaceChildren(...(rows.length ? rows.map(r => r.row) : [h('p', { className: 'empty' }, '还没有聊天')]));
  const all = rows.reduce((n, r) => n + r.unread, 0);
  document.title = all ? `(${all}) BabaCom` : 'BabaCom';
  navigator.setAppBadge?.(all).catch(() => {});
}

function openChat(c) {
  if (open?.id !== c.id) $('textarea').value = ''; // 没写完的话不带到别的聊天
  open = c;
  typing(false);
  view === 'chat' || go('chat');
  $('#messages').replaceChildren();
  drawChat();
  seen();
}
function seen() {
  const last = chats.get(open.id)?.at(-1);
  if (document.hidden || !last || !later(last.id, read.get(open.id))) return;
  read.set(open.id, last.id);
  tellWorker({ type: 'notification_clear', data: { channel_id: open.id } });
  api('POST', `/channels/${open.id}/messages/${last.id}/ack`, {}).catch(() => {});
  drawList();
}
function drawCalls() {
  if (!open) return;
  if (call) { $('#dial').hidden = true; return placeCall(); }
  const g = guilds.get(open.guild.id) || open.guild, busy = [...inCall(g)].filter(([id]) => g !== direct || id === open.id), free = g === direct ? open : channelsOf(g, 2)[0];
  $('#calls').replaceChildren(...busy.map(([id, who]) => h('div', { className: 'bar' },
    h('i', { className: 'lit', ariaHidden: 'true' }), h('p', {}, people(who, g) + ' · 正在语音'), h('button', { className: 'join', onclick: () => join(g, id) }, '加入'))));
  $('#dial').hidden = busy.length || !free;
  $('#dial').onclick = () => join(g, free.id);
}
const nearEnd = box => box.scrollHeight - box.scrollTop - box.clientHeight < 120;
// 同一种通话记录连着来，只留最后一条
const repeated = (m, next) => next?.type === CALLED && m.type === CALLED && note(m) === note(next);
function drawChat() {
  const box = $('#messages'), list = chats.get(open.id) || LOADING;
  const low = !box.childElementCount || nearEnd(box), fromEnd = box.scrollHeight - box.scrollTop;
  $('#chat h1').textContent = open.name;
  drawCalls();
  box.replaceChildren(...(list.length ? list.filter((m, i) => !repeated(m, list[i + 1])).flatMap((m, i, shown) => message(m, shown[i - 1])) : list.loading ? [h('p', { className: 'note' }, '…')] : []));
  box.scrollTop = box.scrollHeight - (low ? 0 : fromEnd);
  glance();
}
function addMessage(m, before) {
  if (!before || repeated(before, m)) return drawChat();
  const box = $('#messages'), low = nearEnd(box) || m.author.id === me.id;
  box.append(...message(m, before));
  if (low) box.scrollTop = box.scrollHeight;
  glance();
}
let older = false, atEnd = true;
// 键盘弹出、横屏或通话条变高时，最新的消息还留在眼前
new ResizeObserver(([e]) => { if (atEnd) e.target.scrollTop = e.target.scrollHeight; }).observe($('#messages'));
$('#messages').onscroll = async e => {
  atEnd = nearEnd(e.target);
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
import('./letters.js').then(async ({ use }) => use(await (await fetch('looks/all.css')).text())).catch(() => {}); // 名字的字体
// 名字带上 Fluxer 的记号，looks/all.css 里他自己的名字样式和社区标签就生效
const signed = (id, words) => { const e = h('span', {}, words); e.dataset.userId = id; e.dataset.flx = 'channel.message-username.easy'; return e; };
function message(m, before) {
  const out = [], g = open.guild;
  if (!before || new Date(m.timestamp) - new Date(before.timestamp) > 3e5) out.push(h('time', {}, when(m.timestamp, true)));
  if (note(m, g)) return [...out, h('p', { className: 'note' }, note(m, g))];
  if (!isNormal(m)) return out;
  const mine = m.author.id === me.id, parts = [];
  const more = !out.length && isNormal(before) && before.author.id === m.author.id; // 同一个人接着说，不重复头像和名字
  if (m.content) parts.push(h('div', { className: 'bubble' }, ...links(plain(m, g), m)));
  for (const a of m.attachments || []) parts.push(attachment(a, m));
  for (const s of m.stickers || []) parts.push(h('div', { className: 'bubble' }, `[${s.name}]`));
  if (!parts.length) parts.push(h('a', { className: 'bubble', href: `/channels/${g.id}/${m.channel_id}` }, '在完整版里看'));
  const box = h('article', { className: (mine ? 'mine' : '') + (more ? ' more' : '') }, userFace(m.author.id, g), h('div', {}, !mine && !open.one && h('small', {}, signed(m.author.id, nameOf(m.author.id, g))), ...parts));
  Object.assign(box.dataset, { messageId: m.id, channelId: m.channel_id }); // 小程序的链接没写房间时，拿这条消息当房间
  return [...out, box];
}
const links = (text, m) => text.replace(ASK, '').split(/(https?:\/\/[^\s<>，。！？、）]+)/).map((s, i) => (i % 2 ? gameCard(s, m) ?? h('a', { href: s, target: '_blank', rel: 'noopener noreferrer' }, s) : s));
function attachment(a, m) {
  const type = a.content_type || '';
  if (!a.url) return h('div', { className: 'bubble' }, '已过期');
  if (m.flags & VOICE || type.startsWith('audio/')) {
    const b = h('button', { className: 'bubble voice', ariaLabel: `语音 ${a.duration || ''} 秒`, onclick: () => play(a.url, b) }, icon('play'), a.duration ? `${a.duration}″` : '');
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
const hush = () => { playing?.classList.remove('on'); playing = null; };
player.onended = player.onpause = hush;
function play(url, button) {
  if (playing === button) return player.pause();
  hush();
  player.src = url;
  player.play().then(() => { playing = button; button.classList.add('on'); }, e => e.name !== 'AbortError' && toast('放不出来，再点一次'));
}

// ---------- 发送 ----------
let hide;
const failed = [];
function toast(text, again, stay) {
  clearTimeout(hide);
  const box = $('#toast'), b = $('#toast button');
  $('#toast span').textContent = text;
  b.hidden = !again;
  b.onclick = () => { box.hidden = true; again(); };
  box.hidden = false;
  if (!again && !stay) hide = setTimeout(settle, 6000);
}
// 收起提示。还有没发出去的，就一直提醒。
function settle() {
  if (failed.length) toast(failed.length > 1 ? `${failed.length} 条没发出去` : '没发出去', resend);
  else $('#toast').hidden = true;
}
async function resend() { for (const f of failed.splice(0)) await send(...f); }
async function send(channel, body, file, nonce = crypto.randomUUID().slice(0, 32)) {
  let data = { ...body, nonce };
  if (file) {
    data = new FormData();
    const attachments = [{ id: 0, filename: file.name, content_type: file.type, ...body.meta }];
    data.append('payload_json', JSON.stringify({ nonce, flags: body.flags, attachments }));
    data.append('files[0]', file);
  }
  const slow = setTimeout(() => toast('发送中…', null, true), 400);
  try {
    page.MESSAGE_CREATE(await api('POST', `/channels/${channel}/messages`, data));
    settle();
  } catch (e) {
    if (e.code === 'FILE_SIZE_TOO_LARGE') toast('文件太大，发不了');
    else if (e.code === 'MISSING_PERMISSIONS' || e.code === 'MISSING_ACCESS') toast('这里只能看，不能发');
    else { failed.push([channel, body, file, nonce]); settle(); }
  } finally { clearTimeout(slow); }
}
function typing(yes) { $('#say').hidden = yes; $('#write').hidden = !yes; if (yes) $('textarea').focus(); }
$('#type').onclick = () => typing(true);
$('#speak').onclick = () => typing(false);
$('#write').onsubmit = e => {
  e.preventDefault();
  const content = $('textarea').value.trim();
  if (content) send(open.id, { content });
  $('textarea').value = '';
  grow();
};
const grow = () => { const t = $('textarea'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
$('textarea').oninput = grow;
$('textarea').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#write').requestSubmit(); }
};
$('#pick').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const files = [...e.target.files], to = open.id;
  e.target.value = '';
  for (const f of files) await send(to, {}, f);
};

// ---------- 按住说话 ----------
function micHelp(e) {
  $('#mic-help p').textContent = e.name === 'NotFoundError' ? '这台设备上没有麦克风。'
    : e.name === 'NotReadableError' ? '先挂掉别的通话，比如微信。'
    : '点“再试一次”，再点“允许”。手机没问的话，在手机“设置”里找到浏览器，打开麦克风。';
  if (!$('#mic-help').open) $('#mic-help').showModal();
}
$('#mic-help .no').onclick = () => $('#mic-help').close();
$('#mic-help .yes').onclick = async () => {
  try {
    (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop());
  } catch (e) {
    // iPhone 上拒绝过一次后，要重新打开页面才会再问
    if (!call || /iPhone|iPad|Macintosh/.test(navigator.userAgent)) return location.reload();
    $('#mic-help').close();
    return toast('麦克风还没开');
  }
  $('#mic-help').close();
  if (!call) return toast('可以说了');
  call.muted = false;
  microphone();
};
const talk = $('#talk'), says = talk.lastElementChild;
let rec;
const rest = () => { rec = null; talk.className = ''; says.textContent = '按住说话'; };
talk.oncontextmenu = e => e.preventDefault();
talk.onpointerdown = async e => {
  if (rec || e.button) return;
  if (call) return toast('正在通话，直接说就行'); // iPhone 上再开一次麦克风，通话里就没声音了
  talk.setPointerCapture(e.pointerId);
  player.pause();
  const r = rec = { to: open.id, held: true };
  says.textContent = '…';
  talk.className = 'on';
  try { r.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { rest(); return micHelp(e); }
  const quiet = () => r.stream.getTracks().forEach(t => t.stop());
  if (!r.held) { // 第一次按会弹出授权，这时手指已经松开
    quiet();
    rest();
    return toast('再按住说');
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
    if (ms < 700) return toast('说完再松开');
    sendVoice(r.to, new Blob(chunks, { type: r.media.mimeType }), ms);
  };
  r.media.start();
  r.from = Date.now();
  r.tick = () => { says.textContent = r.cancel ? '松开不发' : clock(Date.now() - r.from); };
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
let lock, left;
// 等许可的时候可能已经挂断，或者又打了一个：只留一把，多的马上还，不然屏幕一直亮着
const stayAwake = async () => { try { const one = await navigator.wakeLock?.request('screen'); if (call && lock?.released !== false) lock = one; else one?.release(); } catch {} };
const voiceState = extra => ({ guild_id: call.guild === direct ? null : call.guild.id, viewer_stream_keys: call.shown?.key ? [call.shown.key] : [], channel_id: call.channel, connection_id: call.id, self_mute: call.muted, self_deaf: false, self_video: !!call.lens, self_stream: false, is_mobile: innerWidth < 700, ...extra });
function join(guild, channel) {
  if (call) return;
  if (ws?.readyState !== 1) return toast('网还没连上');
  player.pause();
  call = { guild, channel, muted: false, ring: guild === direct && !inCall(direct).has(channel) };
  tell(4, voiceState());
  stayAwake();
  go('call');
  drawCall();
  requestAnimationFrame(sway);
  call.slow = setTimeout(() => hangUp('没接通'), 20000);
}
// 没进成。私聊里两个人直连的通话，这个页面进不去：请服务器把它改成普通通话，再进一次。
async function refused({ code }) {
  const c = call, straight = code === 'VOICE_P2P_CONSENT_REQUIRED';
  if (!c || c.from) return;
  if (straight && c.guild === direct && !c.moved) try {
    c.moved = true;
    await api('PATCH', `/channels/${c.channel}/call`, { region: 'automatic' });
    return call === c && tell(4, voiceState());
  } catch {}
  if (call === c) hangUp(code === 'VOICE_CHANNEL_FULL' ? '人满了' : straight ? '这个通话要在完整版里打开' : '没接通');
}
async function joinRoom({ token: pass, endpoint, connection_id, e2ee_key }) {
  const c = call;
  c.id = connection_id;
  if (!pass || e2ee_key) return hangUp('这个通话要在完整版里打开');
  const lens = c.lens?.constraints.facingMode; // 换了语音服务器，摄像头重新开一次
  c.room?.removeAllListeners();
  c.room?.disconnect();
  c.lens?.stop();
  c.lens = c.shown = null;
  const { Room, RoomEvent: E } = LivekitClient, room = c.room = new Room({ adaptiveStream: true }); // 画面按屏幕大小收，切到后台就不收
  const current = () => call === c && c.room === room;
  const listen = p => { if (p.kind === 'audio') p.setSubscribed(true); }; // 声音全收，画面只收一路，见 watch
  const listenAll = () => { for (const p of room.remoteParticipants.values()) p.trackPublications.forEach(listen); };
  const shaky = bad => () => { c.bad = bad; drawTime(); if (!bad) listenAll(); };
  room.on(E.TrackPublished, p => { listen(p); drawCall(); })
    .on(E.TrackSubscribed, t => { t.kind === 'video' ? t.attach($('#screen')) : $('#call').append(t.attach()); drawCall(); })
    .on(E.TrackUnsubscribed, t => t.detach().forEach(e => e.id || e.remove()))
    .on(E.TrackUnpublished, drawCall).on(E.TrackMuted, drawCall).on(E.TrackUnmuted, drawCall).on(E.ParticipantDisconnected, drawCall)
    .on(E.ActiveSpeakersChanged, drawCall)
    .on(E.AudioPlaybackStatusChanged, () => ($('#sound').hidden = room.canPlaybackAudio))
    .on(E.Reconnecting, shaky(true)).on(E.SignalReconnecting, shaky(true)).on(E.Reconnected, shaky(false))
    .on(E.Disconnected, () => current() && hangUp('通话断了'));
  lined.then(() => line?.listen(room, d => current() && chime(d)));
  try {
    await room.connect(endpoint, pass, { autoSubscribe: false });
  } catch { if (current()) hangUp('没接通'); return; }
  if (!current()) return room.disconnect();
  listenAll();
  clearTimeout(c.slow);
  c.from ??= Date.now();
  c.timer ??= setInterval(drawTime, 1000);
  if (c.ring) api('POST', `/channels/${c.channel}/call/ring`, {}).catch(() => {});
  drawCall();
  if (!c.muted) microphone();
  if (lens) camera(lens);
}
async function microphone() {
  const c = call;
  try { await c.room.localParticipant.setMicrophoneEnabled(!c.muted); } catch (e) { if (call !== c) return; c.muted = true; micHelp(e); }
  if (call !== c) return;
  tell(4, voiceState());
  drawCall();
}
// facing：user 是前面的镜头，environment 是后面的，不给就关掉。
// 不用 LiveKit 的 setCameraEnabled：还在问权限时挂断，它会让摄像头一直开着。
async function camera(facing) {
  const c = call, own = c.room.localParticipant, { resolution, encoding } = LivekitClient.VideoPresets43.h480;
  if (c.opening) return; // 连点了两下
  c.opening = true;
  try {
    if (facing && c.lens) await c.lens.restartTrack({ facingMode: facing, resolution });
    else if (facing) {
      const lens = await LivekitClient.createLocalVideoTrack({ facingMode: facing, resolution });
      if (call?.room?.localParticipant !== own || view !== 'call') return lens.stop();
      c.lens = lens;
      lens.attach($('#self video'));
      lens.once('muted', () => { if (call === c && c.lens === lens) { toast('摄像头断了'); camera(); } }); // 被拔掉或被抢走，LiveKit 重开不了才会到这里
      drawCall();
      await own.publishTrack(lens, { simulcast: false, videoEncoding: encoding });
    }
  } catch (e) {
    if (call !== c) return;
    facing = null;
    toast({ NotAllowedError: '摄像头没开。在手机“设置”里找到浏览器，打开摄像头', NotFoundError: '这台设备上没有摄像头', NotReadableError: '摄像头正被别的程序用着，先关掉它' }[e.name] || '摄像头没打开，再点一次');
  } finally { c.opening = false; }
  if (call !== c) return;
  if (c.lens && (!facing || view !== 'call')) {
    c.lens.stop();
    own.unpublishTrack(c.lens);
    c.lens = null;
  }
  tell(4, voiceState());
  drawCall();
}
function hangUp(why) {
  const c = call;
  if (!c) return;
  left = voiceState({ channel_id: null, viewer_stream_keys: [] });
  tell(4, left);
  call = null;
  clearTimeout(c.slow);
  clearInterval(c.timer);
  c.lens?.stop(); // 马上关，不等断开连接
  c.room?.disconnect();
  worn.clear();
  ears?.close();
  ears = null;
  document.querySelectorAll('#call audio').forEach(e => e.remove());
  $('#sound').hidden = true;
  lock?.release().catch(() => {});
  lock = null;
  if (why) { toast(why); if (view === 'call') history.back(); }
  placeCall();
  drawCalls();
  drawRing();
}
$('#leave').onclick = () => { if (call) { hangUp(); history.back(); } };
$('#sound').onclick = () => call?.room?.startAudio();
const quiet = () => {
  if (!call?.from) return;
  call.muted = !call.muted;
  drawCall();
  microphone();
};
$('#camera').onclick = () => call?.from && camera(call.lens ? null : 'user');
$('#self').onclick = () => camera(call.lens.constraints.facingMode === 'user' ? 'environment' : 'user');
// 离开通话页，通话还在。这一条跟着人走：列表、聊天、棋盘上都有，能看时间、静音，点一下回到通话
const own = h('div', { className: 'bar own', slot: 'call' },
  h('button', { onclick: () => go('call') }, h('i', { className: 'lit', ariaHidden: 'true' }), h('span', {}, '通话中'), h('b', { className: 'clock' })),
  h('button', { ariaLabel: '静音' }, icon('mic')));
$('#mute').onclick = own.lastChild.onclick = quiet;
function placeCall() {
  const board = $('babacom-app'), home = call && (board || { list: $('#own'), chat: $('#calls') }[view]);
  own.firstChild.disabled = !!board;
  if (!home) own.remove();
  else if (own.parentNode !== home) board ? board.append(own) : home.replaceChildren(own);
}
addEventListener('pagehide', () => hangUp());
const drawTime = () => { $('#status').textContent = own.querySelector('.clock').textContent = call?.bad ? '网不好' : !call?.from ? '接通中…' : call.alone ? (rings.get(call.channel)?.length ? '等对方接' : '等人来') : clock(Date.now() - call.from); };
const whose = p => p.identity.split('_')[1];
// 只收一路画面，省服务器的上行：共享屏幕优先，其次是说话人的摄像头。正在看的尽量不换。
function watch() {
  const c = call, room = c.room, speakers = room?.activeSpeakers || [];
  const all = [...room?.remoteParticipants.values() || []].flatMap(p => [...p.trackPublications.values()].filter(t => t.kind === 'video' && !t.isMuted).map(t => ({ p, t })));
  const screens = all.filter(x => x.t.source === 'screen_share'), from = screens.length ? screens : all;
  const now = from.find(x => x.t === c.shown?.t), talking = !screens.length && speakers.map(p => from.find(x => x.p === p)).find(Boolean);
  const next = now && (!talking || speakers.includes(now.p) || Date.now() - c.shown.since < 4000) ? now : talking || now || from[0];
  if (next?.t !== c.shown?.t) {
    c.shown?.t.setSubscribed(false);
    next?.t.setSubscribed(true);
    const [, user, id] = next?.p.identity.split('_') || [];
    // key 告诉共享的人谁在看，他那边才会选大家都能看的格式
    c.shown = next && { t: next.t, user, since: Date.now(), key: screens.length && `${c.guild === direct ? 'dm' : c.guild.id}:${c.channel}:${id}` };
    tell(4, voiceState());
  }
  $('#call').classList.toggle('watching', !!c.shown);
}
function drawCall() {
  if (!call) return;
  watch();
  const { guild: g, channel, room, muted, shown, lens } = call;
  $('#call h1').textContent = shown ? nameOf(shown.user, g) : g === direct ? privateChat(direct.channels.get(channel) || {}).name : g.name;
  const loud = new Set((room?.activeSpeakers || []).map(whose));
  const here = new Map([[me.id, muted]]);
  for (const v of voices.values()) if (v.channel_id === channel && v.user_id !== me.id) here.set(v.user_id, v.self_mute || v.mute);
  call.alone = here.size === 1;
  call.met ||= !call.alone;
  drawTime();
  for (const id of worn.keys()) if (!here.has(id)) worn.delete(id);
  const people = room ? [room.localParticipant, ...room.remoteParticipants.values()] : [];
  const faceOf = id => wear(id, userFace(id, g), people.find(p => whose(p) === id));
  $('#people').className = here.size > 6 ? 'many' : '';
  $('#people').replaceChildren(...[...here].map(([id, quiet]) => h('div', {},
    quiet ? marked(faceOf(id), '静音', icon('mic-off')) : loud.has(id) ? marked(faceOf(id), '在说话') : faceOf(id),
    h('b', {}, signed(id, id === me.id ? '我' : nameOf(id, g))))));
  for (const b of [$('#mute'), own.lastChild]) {
    b.className = muted ? 'on' : '';
    b.ariaPressed = muted;
    b.querySelector('use').setAttribute('href', muted ? '#mic-off' : '#mic');
  }
  $('#camera').ariaPressed = !!lens;
  $('#self').hidden = !lens;
  $('#self').className = lens?.constraints.facingMode === 'user' ? 'front' : '';
}

// ---------- 来电 ----------
let bell, tone, song; // song 是打扮页里选的铃声，放的时候才合成
const ringer = () => [...rings].find(([, who]) => who.includes(me.id))?.[0];
function ringing(d) {
  const c = call;
  if (c?.channel === d.channel_id) {
    drawTime();
    // 铃停了没人来，或者人都走了，就挂断。等两秒，因为接起来时铃也会先停。
    if (rings.get(c.channel)?.length) c.rang = true;
    else if (c.rang || c.met) setTimeout(() => call === c && c.alone && hangUp(c.met ? '对方挂断了' : '没人接'), 2000);
  }
  drawList(); drawCalls(); drawRing();
}
function drawRing() {
  const id = !call && ringer(), box = $('#ring'), c = id && privateChat(direct.channels.get(id) || { id });
  if (!id) { clearInterval(bell); bell = null; song?.stop(); song = null; return box.close(); }
  $('#ring div').replaceChildren(chatFace(c), h('h2', { tabIndex: -1, autofocus: true }, c.name));
  $('#ring .yes').onclick = () => { rings.delete(id); join(direct, id); drawRing(); };
  $('#ring .no').onclick = box.oncancel = () => { rings.delete(id); drawRing(); api('POST', `/channels/${id}/call/stop-ringing`, {}).catch(() => {}); };
  if (bell) return;
  box.showModal();
  player.pause();
  tone ??= new AudioContext();
  const chosen = localStorage.getItem('ring'), own = Object.hasOwn(tunes, chosen);
  if (own) tunes[chosen]().then(buffer => {
    if (!bell || song) return; // 合成好之前已经接了
    song = new AudioBufferSourceNode(tone, { buffer, loop: true });
    song.connect(new GainNode(tone, { gain: .5 })).connect(tone.destination);
    song.start();
  });
  const once = () => {
    if (!own) [660, 880].forEach((frequency, i) => { // 两声短音，三秒一次
      const at = tone.currentTime + i * .3, o = new OscillatorNode(tone, { frequency }), v = new GainNode(tone, { gain: 0 });
      v.gain.setTargetAtTime(.25, at, .02); v.gain.setTargetAtTime(0, at + .15, .06);
      o.connect(v).connect(tone.destination); o.start(at); o.stop(at + .6);
    });
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([300, 100, 300]);
  };
  once();
  bell = setInterval(once, 3000);
}

// ---------- 提醒 ----------
// 页面在后台时由页面自己提醒，关掉以后由 Fluxer 推送。都交给 sw.js 显示，同一条不会响两次。
let mood = 'online';
const allowed = () => globalThis.Notification?.permission === 'granted';
const tellWorker = m => allowed() && navigator.serviceWorker?.ready.then(r => r.active.postMessage(m));
const remind = (c, body, id) => document.hidden && tellWorker({ title: c.name, body, data: { channel_id: c.id, message_id: id } });
// 有一个连接说自己在前台，Fluxer 就不推送。所以切到后台时要说一声。
function away() {
  page.presence = { status: mood, afk: document.hidden && allowed() };
  tell(3, page.presence);
}
document.addEventListener('visibilitychange', away);
// 通话从没人到有人，提醒一次；散了就收起来。群里一分钟内断线又回来的不算，私聊每次打来都算。
const rooms = new Map();
function noticeCalls(quiet) {
  const now = new Map([...guilds.values(), direct].flatMap(g => [...inCall(g)].map(([id, who]) => [id, { g, who }])));
  const busy = call || [...voices.values()].some(v => v.user_id === me.id); // 自己在别的设备上通话，也不用提醒
  for (const [id, room] of rooms) if (!room.end && !now.has(id)) {
    room.end = Date.now();
    tellWorker({ type: 'call_over', data: { channel_id: room.chat } });
  }
  for (const [id, { g, who }] of now) {
    const old = rooms.get(id), c = visible().find(c => (g === direct ? c.id === id : c.guild === g));
    rooms.set(id, { chat: c?.id });
    if (old && (!old.end || (g !== direct && Date.now() - old.end < 6e4)) || quiet || busy || !c) continue;
    remind(c, c.one ? '打来电话' : `${people(who, g)}在通话`);
  }
}
async function subscribe() {
  $('#remind').hidden = globalThis.Notification?.permission !== 'default' || !navigator.serviceWorker;
  if (!allowed() || !navigator.serviceWorker) return;
  try {
    const { pushManager } = await navigator.serviceWorker.register('sw.js') && await navigator.serviceWorker.ready;
    if (!me || !pushManager) return;
    const { push } = await (await fetch('/.well-known/fluxer')).json();
    if (localStorage.getItem('easy.push') !== me.id) await unsubscribe(); // 换了人，别把上一个人的消息推到这里
    const { endpoint, keys } = (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: push.public_vapid_key })).toJSON();
    await api('POST', '/users/@me/push/subscribe', { endpoint, keys, user_agent: navigator.userAgent, installed_app: asApp() });
    localStorage.setItem('easy.push', me.id);
  } catch {} // 这个浏览器收不了推送：页面开着时照样提醒
}
const unsubscribe = async () => (await (await navigator.serviceWorker?.getRegistration('/easy/'))?.pushManager?.getSubscription())?.unsubscribe();
$('#remind').onclick = async () => { await Notification.requestPermission(); subscribe(); };
function jump(id) {
  if (location.hash) history.replaceState(history.state, '', location.pathname);
  const c = view !== 'call' && visible().find(c => c.id === id);
  if (c && !(view === 'chat' && open.id === id)) openChat(c);
}
if (navigator.serviceWorker) navigator.serviceWorker.onmessage = e => jump(e.data);

// 戴了头像框的人，框跟着他在通话里的声音动。框的画法在 style/voice.js
const worn = new Map();
let ears, last = 0;
function wear(id, face, person) {
  let w = worn.get(id);
  if (!w) {
    const probe = document.body.appendChild(h('i', { hidden: true })); // 每个人戴的框写在 looks/all.css 里
    probe.setAttribute('data-flx-user-id', id);
    probe.setAttribute('data-flx-size', 16);
    const kind = getComputedStyle(probe).getPropertyValue('--bb-frame').trim();
    probe.remove();
    worn.set(id, w = {});
    if (kind) {
      w.ear = Object.assign(Object.create(voice), { bands: new Float32Array(16), wave: new Float32Array(2048), freq: new Float32Array(1024) });
      w.face = h('span', { className: 'ava' }, face);
      if (frames[kind]) frame(w.face, kind, 60, w.ear);
      else w.face.dataset.flxUserId = id; // 套系的框画在 all.css 里，认的是用户号，轮到说话时动一次
    }
  }
  if (!w.face) return face;
  const track = person?.getTrackPublication('microphone')?.track?.mediaStreamTrack;
  if (track && track !== w.track) try {
    w.track = track;
    w.source?.disconnect();
    w.ear.ctx = ears ??= new AudioContext();
    if (!w.ear.meter) (w.ear.meter = new AnalyserNode(ears, { fftSize: 2048, smoothingTimeConstant: .55 })).connect(new GainNode(ears, { gain: 0 })).connect(ears.destination);
    w.source = new MediaStreamAudioSourceNode(ears, { mediaStream: new MediaStream([track]) });
    w.source.connect(w.ear.meter);
  } catch {} // 读不到声音，框就静着
  return w.face;
}
function sway(now) {
  if (!call) return;
  const dt = Math.min(.1, (now - last) / 1000);
  last = now;
  for (const w of worn.values()) { w.ear?.read(dt); if (w.face?.dataset.flxUserId) speak(w.face, w.ear.level); }
  for (const draw of live) draw(dt);
  requestAnimationFrame(sway);
}

// ---------- 小程序 ----------
$('#open-apps').onclick = async () => {
  const list = await fetch('apps/list.json').then(r => r.json()).catch(() => null);
  if (!list) return toast('没读到，请看看网通不通');
  $('#apps-list div').replaceChildren(...Object.entries(list).flatMap(([app, { kind, choices }]) => Object.entries(choices).map(([setup, name]) => h('button', { onclick: () => playNew(app, setup, name, kind) }, name))));
  $('#apps-list').showModal();
};
$('#apps-list .no').onclick = () => $('#apps-list').close();
async function playNew(app, setup, name, kind) {
  $('#apps-list').close();
  const shell = import('./apps/shell.js'); // 等中继的时候先下载
  let room;
  if (kind !== 'solo') { // 单人的不用约人
    const to = open.id;
    room = `${to}-${crypto.randomUUID().slice(0, 8)}`;
    toast('正在打开…', null, true);
    try { await openRoom(`${app}/${setup}/${room}`); } catch (e) { return toast(e.words ?? '没打开，再点一次'); }
    settle();
    send(to, { content: `来玩${name}：${location.origin}/easy/apps/#${app}/${setup}/${room}`, flags: NO_CARD });
  }
  (await shell).open(app, setup, room, true);
}

// 聊天里的卡片：名字由 loader.js 写在上面，下面是谁和谁、轮到谁。只看屏幕上有的，每 10 秒看一次
const told = new Map(); // 每一局上次写的话，重画时先用着
function gameCard(href, m) {
  const [, game, room = `/${m.channel_id}-${m.id}`] = [...href.matchAll(GAME)][0] ?? []; // 没写房间的，用这条消息当房间
  if (!game) return null;
  const a = h('a', { href, className: 'game' }, h('span', {}, told.get(game + room) ?? '点一下打开'));
  a.dataset.at = game + room;
  return a;
}
const eye = new IntersectionObserver(all => all.forEach(async ({ isIntersecting, target: { dataset: { at } } }) => {
  if (isIntersecting) (await import('./apps/card.js')).read(at, me.id, token, words => {
    told.set(at, words);
    for (const a of document.querySelectorAll('#messages .game')) if (a.dataset.at === at) a.firstChild.textContent = words;
  }).catch(() => {}); // 没读到，过 10 秒再看
}));
function glance() {
  eye.disconnect();
  if (view === 'chat' && !document.hidden && !$('babacom-app')) document.querySelectorAll('#messages .game').forEach(a => eye.observe(a));
}
setInterval(glance, 10e3);
// 棋盘打开和关掉的时候：通话那一条搬过去、搬回来，卡片换上新的话
new MutationObserver(() => { placeCall(); glance(); }).observe(document.body, { childList: true });

// ---------- 设置 ----------
$('#open-settings').onclick = () => {
  const now = new Set(visible().map(c => c.id));
  const pick = (c, name) => h('label', {}, h('input', { type: 'checkbox', value: c.id, checked: now.has(c.id) }), name);
  const all = [...privates().map(c => pick(c, c.name)), ...[...guilds.values()].flatMap(g => channelsOf(g, 0).map(c => pick(c, guilds.size > 1 ? `${g.name}：${c.name}` : c.name)))];
  $('#settings div').replaceChildren(...(all.length > 1 ? all : [])); // 只有一个聊天就不用选
  $('#hearing').checked = hearing();
  $('#settings').showModal();
};
$('#settings button').onclick = () => {
  const boxes = [...document.querySelectorAll('#settings div input')], on = boxes.filter(i => i.checked);
  const ids = list => list.map(i => i.value), own = i => direct.channels.has(i.value);
  picked = on.length ? ids(on.filter(i => !own(i))) : null; // 一个都不勾就回到默认
  hidden = on.length ? ids(boxes.filter(i => own(i) && !i.checked)) : [];
  if (boxes.length) localStorage.setItem('easy.chats', JSON.stringify(picked));
  localStorage.setItem('easy.hidden', JSON.stringify(hidden));
  hearSounds($('#hearing').checked);
  $('#settings').close();
  load();
};
for (const b of document.querySelectorAll('main .back')) b.onclick = () => history.back();

start();
