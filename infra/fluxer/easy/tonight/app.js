// 今晚这桌：谁在开黑、谁说了几点来、还差几个。登录、接口和实时连接在 ../fluxer.js。
// 报名就是“约游戏”里的一条普通消息，在客户端里也能看到。服务器不另外存东西。
const PLAY = '约游戏', VOICE = '开黑'; // 频道名，改名时这里一起改
const SEATS = 5, SIGN = /^我 <t:(\d{10}):t> 能来$/;
const HOUR = 3600, now = () => Math.floor(Date.now() / 1000);
const notes = new Map(); // 消息 ID → { id, who, at }
let guild, play, voice, loaded, busy;

page.presence = { status: 'idle', afk: true, since: Date.now(), mobile: false }; // 开着这页不算在线

// ---------- 谁坐在桌上 ----------
function keepNote(m) {
  if (m.channel_id !== play?.id) return;
  keepUser(m.author);
  if (m.member) guild.members.set(m.author.id, m.member);
  const at = SIGN.exec(m.content ?? '')?.[1];
  const who = m.author?.id ?? notes.get(m.id)?.who;
  at && who ? notes.set(m.id, { id: m.id, who, at: Number(at) }) : notes.delete(m.id);
}
// 过了两小时还没来就不算。时间超过一天的不是今晚。
const valid = n => n.at > now() - 2 * HOUR && n.at < now() + 24 * HOUR;
const mine = () => [...notes.values()].filter(n => n.who === me.id && valid(n));
function guests() {
  const here = new Set([...voices.values()].filter(v => v.channel_id === voice?.id).map(v => v.user_id));
  const signed = new Map();
  for (const n of [...notes.values()].sort((a, b) => (later(a.id, b.id) ? 1 : -1))) signed.set(n.who, n); // 每人只看最新一条
  const coming = [...signed.values()].filter(n => valid(n) && !here.has(n.who)).sort((a, b) => a.at - b.at);
  return [...[...here].map(who => ({ who })), ...coming];
}

// ---------- 画面 ----------
const clock = (at, timeZone) => new Date(at * 1000).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
const comes = at => `${new Date(at * 1000).getDate() === new Date().getDate() ? '' : at > now() ? '明天 ' : '昨天 '}${clock(at)}`;
const late = g => (g.at ? Math.max(0, Math.floor((now() - g.at) / 60)) : 0);
const called = () => JSON.parse(localStorage.getItem('tonight.called') || '{}');
const recent = g => now() - (called()[g.who] || 0) < 600; // 同一个人十分钟内只叫一次
const text = (label, onclick, off) => h('button', { className: 'text', disabled: !!(busy || off), onclick }, label);

function seat(g) {
  if (!g) return h('li', { className: 'free', ariaLabel: '空位' }, h('span', { className: 'face' }));
  return h('li', { className: g.at ? '' : 'here' }, g.at ? userFace(g.who, guild) : marked(userFace(g.who, guild), '在开黑'), h('b', {}, nameOf(g.who, guild)),
    g.at && h('small', {}, late(g) ? `晚 ${late(g)} 分钟` : comes(g.at)),
    late(g) > 0 && g.who !== me.id && text('叫一声', () => call(g.who), recent(g)));
}
let last;
function draw() {
  // 只写对面的时间，自己这边的手机上有
  $('#clocks').textContent = [['中国', 'Asia/Shanghai'], ['德国', 'Europe/Berlin']].map(([name, zone]) => [name, clock(now(), zone)])
    .filter(([, time]) => time !== clock(now())).map(t => t.join(' ')).join('　');
  if (!loaded) return;
  const all = guests(), left = SEATS - all.length, my = mine(), here = all.some(g => !g.at && g.who === me.id);
  // 没有变化就不重画，免得按钮丢掉焦点
  const state = JSON.stringify([all.map(g => [g, nameOf(g.who, guild), users.get(g.who)?.avatar, late(g), recent(g)]), my, here, busy, new Date().getDate()]);
  if (state === last) return;
  last = state;
  $('#lead').textContent = !all.length ? '还没人' : left > 0 ? `还差${'一两三四'[left - 1]}个` : '人齐了';
  $('#seats').replaceChildren(...Array.from({ length: SEATS }, (_, i) => seat(all[i])));
  $('#spare').textContent = left < 0 ? '候补：' + all.slice(SEATS).map(g => nameOf(g.who, guild) + (g.at ? ' ' + comes(g.at) : '')).join('，') : '';
  $('#acts').replaceChildren(...(here ? [] : [
    h('button', { className: 'gold', onclick: () => (location.href = `/channels/${guild.id}/${voice.id}`) }, '现在来'),
    ...(my.length ? [text('改时间', pick), text('不来了', leave)]
      : [text('半小时后', () => sit(soon(30))), text('一小时后', () => sit(soon(60))), text('选时间', pick)])]));
}
setInterval(draw, 5000);
function note(words, label, onclick) {
  $('#table').hidden = !!words;
  $('#note').hidden = !words;
  if (!words) return;
  $('#note h1').textContent = words;
  Object.assign($('#note button'), { textContent: label, onclick });
}
const broken = () => note('没读到', '再试', () => location.reload());

// ---------- 报名 ----------
// 出错时重试同一件事。nonce 不变，不会发出两条。
async function act(job) {
  if (busy || ws?.readyState !== 1) return;
  busy = true;
  $('#toast').hidden = true;
  draw();
  try { await job(); } catch {
    $('#toast').hidden = false;
    $('#toast button').onclick = () => act(job);
  }
  busy = false;
  draw();
}
const messages = () => `/channels/${play.id}/messages`;
const soon = min => Math.ceil((now() / 60 + min) / 5) * 300; // 凑到整 5 分钟
function sit(at) {
  const nonce = crypto.randomUUID().slice(0, 32), content = `我 <t:${at}:t> 能来`, [old] = mine().slice(-1);
  return act(async () => keepNote(old ? await api('PATCH', `${messages()}/${old.id}`, { content }) : await api('POST', messages(), { content, nonce })));
}
const leave = () => act(async () => { for (const n of mine()) { await api('DELETE', `${messages()}/${n.id}`); notes.delete(n.id); } });
function call(who) {
  const nonce = crypto.randomUUID().slice(0, 32);
  return act(async () => {
    await api('POST', messages(), { content: `<@${who}> 就差你了`, nonce, allowed_mentions: { parse: ['users'] } });
    localStorage.setItem('tonight.called', JSON.stringify({ ...called(), [who]: now() }));
  });
}
function pick() {
  const [old] = mine().slice(-1);
  $('#at').value = clock(old?.at ?? soon(60));
  $('#clock').returnValue = '';
  $('#clock').showModal();
}
$('#clock').onclose = () => {
  if ($('#clock').returnValue !== 'ok') return;
  const d = new Date(), [hour, minute] = $('#at').value.split(':');
  d.setHours(hour, minute, 0, 0);
  if (d < Date.now() - 6e4) d.setDate(d.getDate() + 1);
  sit(d.getTime() / 1000);
};

// ---------- 读数据 ----------
async function load() {
  const named = (g, type, name) => [...g.channels.values()].find(c => c.type === type && c.name === name);
  guild = [...guilds.values()].find(g => named(g, 0, PLAY) && named(g, 2, VOICE));
  if (!guild) return note(`你看不到“${PLAY}”`, '再试', () => location.reload());
  play = named(guild, 0, PLAY);
  voice = named(guild, 2, VOICE);
  try {
    const got = await api('GET', messages() + '?limit=100');
    notes.clear();
    got.forEach(keepNote);
  } catch { return broken(); }
  clearTimeout(slow);
  loaded = true;
  note();
  draw();
  // 消息里不带昵称，单独取一次。取不到就显示账号名
  const strangers = guests().map(g => g.who).filter(id => !guild.members.has(id));
  await Promise.all(strangers.map(async id => guild.members.set(id, await api('GET', `/guilds/${guild.id}/members/${id}`))).map(p => p.catch(() => {})));
  draw();
}
const slow = setTimeout(broken, 20000);
Object.assign(page, {
  signedOut: start,
  READY: d => d.guilds.some(g => g.unavailable) || load(),
  GUILD_CREATE: load, CHANNEL_CREATE: load, CHANNEL_UPDATE: load, CHANNEL_DELETE: load, GUILD_DELETE: load,
  MESSAGE_CREATE(d) { keepNote(d); draw(); },
  MESSAGE_UPDATE(d) { if ('content' in d) { keepNote(d); draw(); } },
  MESSAGE_DELETE(d) { notes.delete(d.id); draw(); },
  VOICE_STATE_UPDATE: draw,
});
async function start(rejected) {
  await signIn(rejected, () => { clearTimeout(slow); note('今晚这桌', '登录', openLogin); });
  note();
  connect();
}
$('#seats').replaceChildren(...Array.from({ length: SEATS }, () => h('li', { className: 'free' }, h('span', { className: 'face' }))));
draw();
start();
