// 小程序页：选一个，选个频道，开一盘。单人的不用选频道，点了就开。网址带着 #小程序/玩法/房间 时直接打开那一间。
let list = {}, chosen, alone = []; // alone：单人的有哪些
const NO_CARD = 1 << 2; // 这条消息不要网址预览
const link = () => location.hash.slice(1).split('/');
const play = async (...at) => (await import('./shell.js')).open(...at);

function draw() {
  $('#games').replaceChildren(...Object.entries(list).flatMap(([app, choices]) => Object.entries(choices).map(([setup, name]) => {
    const it = `${app}/${setup}`;
    return h('button', { type: 'button', ariaPressed: String(it === chosen), onclick() { chosen = it; draw(); } }, name);
  })));
  const where = $('#where'), was = where.value;
  const group = (label, all) => all.length && Object.assign(h('optgroup', { label }, ...all.map(([id, name]) => h('option', { value: id }, name))));
  const place = c => c.position ?? 0;
  where.replaceChildren(...[...[...guilds.values()].map(g => group(g.name, [...g.channels.values()].filter(c => c.type === 0).sort(by(place)).map(c => [c.id, c.name]))),
    group('私聊', [...direct.channels.values()].filter(c => c.type === 1 || c.type === 3).map(c => [c.id, c.name || (c.recipients || []).map(u => nameOf(u.id)).join('、') || '私聊']))].filter(Boolean));
  if (was) where.value = was;
  const solo = alone.includes(chosen?.split('/')[0]);
  for (const e of document.querySelectorAll('.room')) e.hidden = solo;
  $('#begin').textContent = solo ? '打开' : '开一盘';
  $('#begin').disabled = !!busy || !chosen || !solo && !where.value;
}
$('#begin').onclick = () => {
  const [app, setup] = chosen.split('/');
  if (alone.includes(app)) return play(app, setup);
  const channel = $('#where').value, room = `${channel}-${crypto.randomUUID().slice(0, 8)}`;
  act(async () => {
    await api('POST', `/channels/${channel}/messages`, { content: `来玩${list[app][setup]}：${location.origin}/easy/apps/#${app}/${setup}/${room}`, flags: NO_CARD });
    await play(app, setup, room);
  });
};
function follow() {
  const [app, setup, room] = link();
  if (!Object.hasOwn(list, app) || !Object.hasOwn(list[app], setup)) return;
  chosen = `${app}/${setup}`;
  if (room || alone.includes(app)) play(app, setup, room);
}
addEventListener('hashchange', () => { follow(); draw(); });

Object.assign(page, { signedOut: start, GUILD_CREATE: draw, CHANNEL_CREATE: draw, CHANNEL_DELETE: draw, async READY() {
  clearTimeout(slow);
  if (!chosen) {
    const read = async url => (await fetch(url, { cache: 'no-cache' })).json();
    try {
      list = await read('list.json');
      const kinds = await Promise.all(Object.keys(list).map(async app => [app, (await read(app + '/manifest.json')).kind]));
      alone = kinds.filter(([, kind]) => kind === 'solo').map(([app]) => app);
    } catch { return broken(); }
    chosen = Object.entries(list).map(([app, choices]) => `${app}/${Object.keys(choices)[0]}`)[0];
    follow();
  }
  draw();
} });
async function start(rejected) {
  await signIn(rejected, () => { clearTimeout(slow); note('小程序', '登录', openLogin); });
  note();
  connect();
}
start();
