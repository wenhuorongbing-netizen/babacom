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
  navigator.storage?.persist?.().catch(() => {}); // 请浏览器别清掉登录
  history.replaceState('list', '');
  show('list');
  connect();
}

// ---------- 实时消息 ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (view === 'chat') seen();
  if (call) stayAwake();
});
function ready() {
  if (left && voices.has(left.connection_id)) tell(4, left); // 断网时挂断的，现在补告诉服务器
  left = null;
  if (failed.length) resend();
}
Object.assign(page, {
  signedOut(old) { hangUp(); start(old); },
  READY(d) {
    chats.clear();
    for (const r of d.read_states || []) read.set(r.id, r.last_message_id);
    ready();
    load();
    if (call) hangUp('通话断了');
  },
  RESUMED: ready,
  GUILD_CREATE: () => load(),
  GUILD_UPDATE: draw,
  GUILD_DELETE: draw,
  CHANNEL_CREATE: () => load(),
  CHANNEL_UPDATE: draw,
  CHANNEL_DELETE: draw,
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
  VOICE_STATE_UPDATE() { drawList(); drawCalls(); drawCall(); },
  VOICE_SERVER_UPDATE: d => call && joinRoom(d),
});

// ---------- 要显示的聊天 ----------
// 分类按自己的位置排，分类里的频道按频道位置排，没有分类的在最前。
function channelsOf(g, type) {
  const spot = c => (g.channels.get(c.parent_id)?.position ?? -1) * 1e4 + (c.position ?? 0);
  return [...g.channels.values()].filter(c => c.type === type && c.id !== g.afk_channel_id).sort(by(spot));
}
let picked = JSON.parse(localStorage.getItem('easy.chats') || 'null');
function visible() {
  const all = [];
  for (const g of guilds.values()) {
    // 社区的第一个聊天用社区的名字和图标，其余用频道名。
    channelsOf(g, 0).forEach((c, i) => {
      all.push({ id: c.id, guild: g, first: i === 0, name: i ? c.name : g.name });
    });
  }
  const out = all.filter(c => picked?.includes(c.id));
  return out.length ? out : all.filter(c => c.first); // 没选过，或选的频道都不在了
}
const chatFace = c => face(c.id, c.name, c.first && c.guild.icon && `icons/${c.guild.id}/${c.guild.icon}`);
function inCall(g) {
  const rooms = new Map();
  for (const v of voices.values()) if (v.guild_id === g.id && v.user_id !== me.id) rooms.set(v.channel_id, new Set(rooms.get(v.channel_id)).add(v.user_id));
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
const JOINED = 7, VOICE = 1 << 13;
const plain = (m, g) => m.content
  .replace(/<@!?(\d+)>/g, (_, id) => '@' + nameOf(id, g))
  .replace(/<#(\d+)>/g, (_, id) => '#' + ([...guilds.values()].map(g => g.channels.get(id)?.name).find(Boolean) || '聊天'))
  .replace(/<@&\d+>/g, '@大家')
  .replace(/<t:(\d{1,11})(:\w)?>/g, (_, s) => when(s * 1000, true))
  .replace(/<a?:(\w+):\d+>/g, '[$1]');
const isNormal = m => m.type === 0 || m.type === 19;
function preview(m, g) {
  if (m.type === JOINED) return [`${nameOf(m.author.id, g)}来了`];
  const file = m.attachments?.[0], type = file?.content_type || '';
  const what = m.flags & VOICE ? pic('mic', '语音') : type.startsWith('image/') ? pic('photo', '照片') : type.startsWith('video/') ? pic('play', '视频') : file ? file.filename : m.content ? '' : '[表情]';
  return [m.author.id !== me.id && `${nameOf(m.author.id, g)}：`, what, plain(m, g).replace(/\s+/g, ' ')];
}

// ---------- 页面 ----------
function show(v) {
  view = v;
  if (v !== 'call') $('#mic-help').close();
  for (const id of ['list', 'chat', 'call', 'login', 'wechat']) $('#' + id).hidden = id !== v;
}
function go(v) { history.pushState(v, ''); show(v); }
addEventListener('popstate', e => {
  if (view === 'login' || view === 'wechat') return;
  if (call) hangUp();
  show(e.state === 'chat' && open ? 'chat' : 'list');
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
    const list = chats.get(c.id) || LOADING, last = list.findLast(m => isNormal(m) || m.type === JOINED);
    const unread = list.filter(m => isNormal(m) && m.author.id !== me.id && later(m.id, read.get(c.id))).length;
    const busy = new Set(c === shown.find(o => o.guild === c.guild) ? [...inCall(c.guild).values()].flatMap(s => [...s]) : []);
    return { at: last?.id, row: h('button', { className: 'row', onclick: () => openChat(c) },
      busy.size ? marked(chatFace(c), '在通话') : chatFace(c),
      h('span', { className: 'text' },
        h('span', { className: 'line' }, h('b', {}, c.name), last && h('time', {}, when(last.timestamp))),
        h('span', { className: 'line' },
          busy.size ? h('span', { className: 'live' }, people(busy, c.guild)) : h('span', { className: 'last' }, ...(last ? preview(last, c.guild) : [list.loading && '…'])),
          unread > 0 && h('span', { className: 'badge', ariaLabel: `${unread} 条没看` }, unread > 49 ? '50+' : unread)))) };
  });
  rows.sort((a, b) => (later(b.at, a.at) ? 1 : later(a.at, b.at) ? -1 : 0));
  $('#rows').replaceChildren(...(rows.length ? rows.map(r => r.row) : [h('p', { className: 'empty' }, '还没有聊天')]));
}

function openChat(c) {
  if (open?.id !== c.id) $('textarea').value = ''; // 没写完的话不带到别的聊天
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
  $('#calls').replaceChildren(...busy.map(([id, who]) => h('div', { className: 'bar' },
    h('i', { className: 'lit', role: 'img', ariaLabel: '在通话' }), h('p', {}, people(who, g)), h('button', { onclick: () => join(g, id) }, '加入'))));
  $('#dial').hidden = busy.length || !free;
  $('#dial').onclick = () => join(g, free.id);
}
const nearEnd = box => box.scrollHeight - box.scrollTop - box.clientHeight < 120;
function drawChat() {
  const box = $('#messages'), list = chats.get(open.id) || LOADING;
  const low = !box.childElementCount || nearEnd(box), fromEnd = box.scrollHeight - box.scrollTop;
  $('#chat h1').textContent = open.name;
  drawCalls();
  box.replaceChildren(...(list.length ? list.flatMap((m, i) => message(m, list[i - 1])) : list.loading ? [h('p', { className: 'note' }, '…')] : []));
  box.scrollTop = box.scrollHeight - (low ? 0 : fromEnd);
}
function addMessage(m, before) {
  if (!before) return drawChat();
  const box = $('#messages'), low = nearEnd(box) || m.author.id === me.id;
  box.append(...message(m, before));
  if (low) box.scrollTop = box.scrollHeight;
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
function message(m, before) {
  const out = [], g = open.guild;
  if (!before || new Date(m.timestamp) - new Date(before.timestamp) > 3e5) out.push(h('time', {}, when(m.timestamp, true)));
  if (m.type === JOINED) return [...out, h('p', { className: 'note' }, `${nameOf(m.author.id, g)}来了`)];
  if (!isNormal(m)) return out;
  const mine = m.author.id === me.id, parts = [];
  const more = !out.length && isNormal(before) && before.author.id === m.author.id; // 同一个人接着说，不重复头像和名字
  if (m.content) parts.push(h('div', { className: 'bubble' }, ...links(plain(m, g))));
  for (const a of m.attachments || []) parts.push(attachment(a, m));
  for (const s of m.stickers || []) parts.push(h('div', { className: 'bubble' }, `[${s.name}]`));
  if (!parts.length) parts.push(h('a', { className: 'bubble', href: `/channels/${g.id}/${m.channel_id}` }, '在完整版里看'));
  return [...out, h('article', { className: (mine ? 'mine' : '') + (more ? ' more' : '') }, userFace(m.author.id, g), h('div', {}, !mine && h('small', {}, nameOf(m.author.id, g)), ...parts))];
}
const links = text => text.split(/(https?:\/\/[^\s<>，。！？、）]+)/).map((s, i) => (i % 2 ? h('a', { href: s, target: '_blank', rel: 'noopener noreferrer' }, s) : s));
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
const talk = $('#talk');
let rec;
const rest = () => { rec = null; talk.className = ''; talk.textContent = '按住说话'; };
talk.oncontextmenu = e => e.preventDefault();
talk.onpointerdown = async e => {
  if (rec || e.button) return;
  talk.setPointerCapture(e.pointerId);
  player.pause();
  const r = rec = { to: open.id, held: true };
  talk.textContent = '…';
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
  r.tick = () => { talk.textContent = r.cancel ? '松开不发' : clock(Date.now() - r.from); };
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
const stayAwake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
const voiceState = extra => ({ guild_id: call.guild.id, channel_id: call.channel, connection_id: call.id, self_mute: call.muted, self_deaf: false, self_video: false, self_stream: false, is_mobile: innerWidth < 700, ...extra });
function join(guild, channel) {
  if (call) return;
  if (ws?.readyState !== 1) return toast('网还没连上');
  player.pause();
  call = { guild, channel, muted: false };
  tell(4, voiceState());
  stayAwake();
  go('call');
  drawCall();
  requestAnimationFrame(sway);
  call.slow = setTimeout(() => leave('没接通'), 20000);
}
async function joinRoom({ token: pass, endpoint, connection_id, e2ee_key }) {
  const c = call;
  c.id = connection_id;
  if (!pass || e2ee_key) return leave('这个通话要在完整版里打开');
  c.room?.removeAllListeners();
  c.room?.disconnect();
  const { Room, RoomEvent: E } = LivekitClient, room = c.room = new Room();
  const current = () => call === c && c.room === room;
  const listen = p => { if (p.kind === 'audio') p.setSubscribed(true); }; // 只收声音，不收画面，省流量
  const listenAll = () => { for (const p of room.remoteParticipants.values()) p.trackPublications.forEach(listen); };
  const shaky = bad => () => { c.bad = bad; drawTime(); if (!bad) listenAll(); };
  room.on(E.TrackPublished, listen)
    .on(E.TrackSubscribed, t => { $('#call').append(t.attach()); drawCall(); })
    .on(E.TrackUnsubscribed, t => t.detach().forEach(e => e.remove()))
    .on(E.ActiveSpeakersChanged, drawCall)
    .on(E.AudioPlaybackStatusChanged, () => ($('#sound').hidden = room.canPlaybackAudio))
    .on(E.Reconnecting, shaky(true)).on(E.SignalReconnecting, shaky(true)).on(E.Reconnected, shaky(false))
    .on(E.Disconnected, () => current() && leave('通话断了'));
  try {
    await room.connect(endpoint, pass, { autoSubscribe: false });
  } catch { if (current()) leave('没接通'); return; }
  if (!current()) return room.disconnect();
  listenAll();
  clearTimeout(c.slow);
  c.from ??= Date.now();
  c.timer ??= setInterval(drawTime, 1000);
  drawCall();
  if (!c.muted) microphone();
}
async function microphone() {
  const c = call;
  try { await c.room.localParticipant.setMicrophoneEnabled(!c.muted); } catch (e) { if (call !== c) return; c.muted = true; micHelp(e); }
  if (call !== c) return;
  tell(4, voiceState());
  drawCall();
}
function hangUp(why) {
  const c = call;
  if (!c) return;
  left = voiceState({ channel_id: null });
  tell(4, left);
  call = null;
  clearTimeout(c.slow);
  clearInterval(c.timer);
  c.room?.disconnect();
  worn.clear();
  ears?.close();
  ears = null;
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
const drawTime = () => { $('#status').textContent = call?.bad ? '网不好' : !call?.from ? '接通中…' : call.alone ? '等人来' : clock(Date.now() - call.from); };
function drawCall() {
  if (!call) return;
  const { guild: g, channel, room, muted } = call;
  $('#call h1').textContent = g.name;
  const loud = new Set((room?.activeSpeakers || []).map(p => p.identity.split('_')[1]));
  const here = new Map([[me.id, muted]]);
  for (const v of voices.values()) if (v.channel_id === channel && v.user_id !== me.id) here.set(v.user_id, v.self_mute || v.mute);
  call.alone = here.size === 1;
  drawTime();
  for (const id of worn.keys()) if (!here.has(id)) worn.delete(id);
  const people = room ? [room.localParticipant, ...room.remoteParticipants.values()] : [];
  const faceOf = id => wear(id, userFace(id, g), people.find(p => p.identity.split('_')[1] === id));
  $('#people').className = here.size > 6 ? 'many' : '';
  $('#people').replaceChildren(...[...here].map(([id, quiet]) => h('div', {},
    quiet ? marked(faceOf(id), '静音', icon('mic-off')) : loud.has(id) ? marked(faceOf(id), '在说话') : faceOf(id),
    h('b', {}, id === me.id ? '我' : nameOf(id, g)))));
  $('#mute').className = muted ? 'on' : '';
  $('#mute').ariaPressed = muted;
  $('#mute use').setAttribute('href', muted ? '#mic-off' : '#mic');
}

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
    if (frames[kind]) {
      w.ear = Object.assign(Object.create(voice), { bands: new Float32Array(16), wave: new Float32Array(2048), freq: new Float32Array(1024) });
      w.face = frame(h('span', { className: 'ava' }, face), kind, 60, w.ear);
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
  for (const w of worn.values()) w.ear?.read(dt);
  for (const draw of live) draw(dt);
  requestAnimationFrame(sway);
}

// ---------- 设置 ----------
$('#open-settings').onclick = () => {
  const now = new Set(visible().map(c => c.id));
  const all = [...guilds.values()].flatMap(g => channelsOf(g, 0).map(c =>
    h('label', {}, h('input', { type: 'checkbox', value: c.id, checked: now.has(c.id) }), guilds.size > 1 ? `${g.name}：${c.name}` : c.name)));
  $('#settings div').replaceChildren(...(all.length > 1 ? all : [])); // 只有一个聊天就不用选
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
