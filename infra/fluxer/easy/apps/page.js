// 小程序页：选一个，选个频道，开一盘。单人的不用选频道，点了就开。网址带着 #小程序/玩法/房间 时直接打开那一间。
let list = {}, chosen;
const alone = app => list[app]?.kind === 'solo'; // 单人的
const NO_CARD = 1 << 2; // 这条消息不要网址预览
const link = () => location.hash.slice(1).split('/');
const play = async (...at) => parent === window ? (await import('./shell.js')).open(...at) : parent.dispatchEvent(new CustomEvent('bb-play', { detail: at })); // 在 Fluxer 的设置里，就让 ../settings.js 去开

let picked = ''; // 只有人自己选过的才留着，不然社区一个个到的时候，会停在先到的那个
$('#where').onchange = e => { picked = e.target.value; };
function draw() {
  $('#games').replaceChildren(...Object.entries(list).flatMap(([app, { choices }]) => Object.entries(choices).map(([setup, name]) => {
    const it = `${app}/${setup}`;
    return h('button', { type: 'button', ariaPressed: String(it === chosen), onclick() { chosen = it; draw(); } }, name);
  })));
  const where = $('#where');
  const group = (label, all) => all.length && Object.assign(h('optgroup', { label }, ...all.map(([id, name]) => h('option', { value: id }, name))));
  const place = c => c.position ?? 0;
  // 默认发到第一个，所以 BabaCom 排最前，朋友自己开的社区在后面。社区不止一个时，频道前面写上是哪个社区的
  const all = [...guilds.values()].sort(by(g => g.name !== 'BabaCom'));
  where.replaceChildren(...[...all.map(g => group(g.name, [...g.channels.values()].filter(c => c.type === 0).sort(by(place)).map(c => [c.id, all.length > 1 ? `${g.name}：${c.name}` : c.name]))),
    group('私聊', [...direct.channels.values()].filter(c => c.type === 1 || c.type === 3).map(c => [c.id, c.name || (c.recipients || []).map(u => nameOf(u.id)).join('、') || '私聊']))].filter(Boolean));
  if (picked) where.value = picked;
  const solo = alone(chosen?.split('/')[0]);
  for (const e of document.querySelectorAll('.room')) e.hidden = solo;
  $('#begin').textContent = solo ? '打开' : '开一盘';
  $('#begin').disabled = !!busy || !chosen || !solo && !where.value;
}
$('#begin').onclick = () => {
  const [app, setup] = chosen.split('/');
  if (alone(app)) return play(app, setup);
  const channel = $('#where').value, room = `${channel}-${crypto.randomUUID().slice(0, 8)}`;
  act(async () => {
    await openRoom(`${app}/${setup}/${room}`);
    await api('POST', `/channels/${channel}/messages`, { content: `来玩${list[app].choices[setup]}：${globalThis.bbSite || location.origin}/easy/apps/#${app}/${setup}/${room}`, flags: NO_CARD });
    await play(app, setup, room, true);
  });
};
function follow() {
  const [app, setup, room] = link();
  if (!Object.hasOwn(list, app) || !Object.hasOwn(list[app].choices, setup)) return;
  chosen = `${app}/${setup}`;
  if (room || alone(app)) play(app, setup, room);
}
addEventListener('hashchange', () => { follow(); draw(); });

// 我开的房间，新的在前，先列 3 间。带着 #rooms 来的是存满了要腾地方，全列出来，大的在前。
// 删之前在那一行里再问一次。小程序关掉后重新读，刚开的也就在里面
const FEW = 3, tight = location.hash === '#rooms';
let mine, asking, full = tight;
const where = at => [list[at[0]]?.choices[at[1]] ?? at[0], $('#where').querySelector(`[value="${at[2].split('-')[0]}"]`)?.text].filter(Boolean).join('，');
async function rooms() {
  const [r, { size }] = await Promise.all([fetch('/easy/play/rooms', { headers: { Authorization: token }, cache: 'no-store' }), import('./shell.js')]);
  if (!r.ok) throw Error(r.status);
  mine = { size, ...await r.json() };
  mine.rooms.sort((a, b) => (tight ? b.size - a.size : b.moved - a.moved));
  drawRooms();
}
const key = (at, className, label, onclick, more) => { const e = h('button', { type: 'button', className, onclick, ...more }, label); e.dataset.at = at; return e; };
function ask(at, yes) {
  asking = yes && at;
  drawRooms();
  $(`[data-at="${yes ? 'no' : 'del'} ${at}"]`).focus();
}
function line({ at, size, moved }) {
  const name = where(at.split('/')), big = mine.size(size);
  if (at === asking) return h('li', { className: 'ask' }, h('p', {}, `删掉“${name}”？删了找不回来，在玩的人也会退出。备份只有管理员能用。`),
    key('no ' + at, 'word', '留着', () => ask(at)), key('yes ' + at, 'main', '删掉', () => remove(at)));
  const when = new Date(moved).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
  return h('li', {}, key('open ' + at, 'word', h('span', {}, name, h('small', {}, `${full ? big + '，' : ''}上次有人动 ${when}`)), () => play(...at.split('/')), { title: '打开看看' }),
    key('del ' + at, 'word', '删除', () => ask(at, true), { ariaLabel: `删除${name}，${big}` }));
}
function drawRooms() {
  const { size, used, most, rooms: all } = mine, saves = used - all.reduce((n, r) => n + r.size, 0);
  const had = document.activeElement.dataset.at; // 重画会丢焦点，画完还给它
  $('#used').textContent = `已用 ${size(used)}，最多 ${size(most)}${saves ? `。其中存档 ${size(saves)}，不能在这里删` : ''}`;
  $('#used').hidden = !full;
  const shown = full ? 100 : FEW, rest = all.length - shown;
  const more = !all.length ? '还没有。谁点“开一盘”，房间就算谁的。' : rest > 0 && (full ? `还有 ${rest} 间，删掉上面的就会列出来` : key('all', 'word', `全部 ${all.length} 间`, unfold));
  $('#rooms ul').replaceChildren(...all.slice(0, shown).map(line), ...more ? [h('li', {}, more)] : []);
  $('#rooms').hidden = false;
  if (had) $(`[data-at="${had}"]`)?.focus();
}
function unfold() {
  full = true;
  drawRooms();
  $(`#rooms li:nth-child(${FEW + 1}) button`).focus();
}
const remove = at => act(async () => {
  const r = await fetch('/easy/play/room/' + at, { method: 'DELETE', headers: { Authorization: token } });
  if (!r.ok && r.status !== 410) throw Error(r.status); // 410 是已经删掉了
  asking = null;
  await rooms();
  $('#rooms h2').focus();
});
const reread = () => { if (me && !document.hidden && !$('babacom-app')) rooms().catch(() => {}); };
new MutationObserver(reread).observe(document.body, { childList: true });
document.addEventListener('visibilitychange', reread);

Object.assign(page, { signedOut: start, GUILD_CREATE: draw, CHANNEL_CREATE: draw, CHANNEL_DELETE: draw, async READY() {
  clearTimeout(slow);
  const first = !chosen;
  if (first) {
    try { list = await (await fetch('list.json', { cache: 'no-cache' })).json(); } catch { return broken(); }
    list = Object.fromEntries(Object.entries(list).sort(by(([app]) => alone(app)))); // 这一页叫“一起玩”，单人的放最后
    chosen = Object.entries(list).map(([app, { choices }]) => `${app}/${Object.keys(choices)[0]}`)[0];
    follow();
  }
  draw();
  await rooms().catch(() => failed(rooms));
  if (first && location.hash === '#rooms') $('#rooms').scrollIntoView();
} });
async function start(rejected) {
  await signIn(rejected, () => { clearTimeout(slow); note('小程序', '登录', openLogin); });
  note();
  connect();
}
start();
