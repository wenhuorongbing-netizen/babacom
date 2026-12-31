// 打扮。上面试声音，下面挑。登录在 ../fluxer.js，提示和重试在 ../wide.js，头像框和试声台在 ../style/。
// 选项和 Fluxer 里的样式规则在 looks.js，服务器用同一份给所有人生成样式。名字和说明在 names.js，铃声在 rings.js。
import { badges, effects, borders, styles, fonts, icons, packs, sets, add, sheen, tint, has, chosen, clean, cleanGuild, css } from './looks.js';
import * as names from './names.js';
import * as face from '../font.js';
import { family, sheet as fetchFace, use } from '../letters.js';

const NAME = { style: 'solid', font: 'sans', a: '#e2b36a', b: '#7fc4b4' }, CARD = { a: '#c8a96e', b: '#4f6fae' }, TAG = { text: '', mark: 'star', color: '#c8a96e' };
let look, saved, clubs = [], tab; // clubs 是我在的社区，带着它们的标签和渐变身份组。tab 是现在翻到的那套
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

async function ours(path, method = 'GET', body) {
  const r = await fetch(path, { method, body: body && JSON.stringify(body), headers: { Authorization: token }, signal: AbortSignal.timeout?.(20000) });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return method === 'GET' ? r.json() : null;
}

// ---------- 预览 ----------
// 和 Fluxer 里同样的记号，所以同一份规则直接生效。每款用一个假的用户号，几张才能各穿各的
const hook = (e, flx, data) => { Object.assign(e.dataset, { flx, ...data }); return e; };
const bold = words => h('b', {}, words), mine = () => nameOf(me.id);
function round(className, size, id) {
  const e = h('span', { className }, userFace(me.id));
  if (id) e.dataset.flxUserId = id;
  if (size) e.style.setProperty('--s', size + 'px');
  return e;
}
const picture = (size, id = me.id) => round('pic', size, id);
// 跟着声音动的头像。套系的框是图，画在样式里，认用户号
function ava(kind, size) {
  const e = round('ava', size, sets[kind] && me.id);
  e.firstChild.classList.add('face');
  return kind && !sets[kind] ? frame(e, kind, size) : e;
}
const badge = (k, e = h('span')) => { if (k) e.innerHTML = `<svg class="badge" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" stroke="none" d="${badges[k]}"/></svg>`; return e; };
const called = (id, words = mine()) => hook(h('b', { className: 'name' }, words), 'channel.message-username.preview', { userId: id });
const member = id => hook(h('button', { className: 'row', tabIndex: -1 }, picture(32, id), hook(h('span', { className: 'names' }, hook(bold(mine()), 'channel.member-list-item.name')), 'channel.member-list-item.name-container')), 'channel.member-list-item.button.context-menu');
function card(id) {
  const top = hook(h('span', { className: 'banner' }), 'preview.banner-wrapper.');
  if (me.banner) { const img = h('img', { alt: '', src: `/media/banners/${me.id}/${me.banner}.webp?size=300` }); img.onerror = () => img.remove(); top.append(img); }
  return hook(h('span', { className: 'card' }, h('header', {}, top, picture(0, id)), h('i', {}, hook(h('span', {}, mine()), 'preview.name-button.display-name-click'))), 'preview.profile-card-layout.profile-card');
}
function show() {
  $('#big').replaceChildren(ava(look.frame, 96));
  const mark = badge(look.badge, h('span', { className: 'mark' }));
  const row = h('li', { className: 'talking' }, ava(look.frame, 40), hook(h('span', { className: 'names' }, called(me.id)), 'channel.member-list-item.name'), mark);
  if (look.plate) { row.style.cssText = sheen(look.plate); mark.style.color = `rgb(${tint(look.plate)})`; }
  $('#list ul').replaceChildren(row);
}
function chat() {
  $('#look').classList.toggle('long', [...mine()].length > 8);
  $('#chat').replaceChildren(h('div', { className: 'said' }, picture(40), h('p', {}, called(me.id), h('br'), '这张拍得真好')), card(me.id));
  $('#rest').replaceChildren(member(me.id));
}
live.push(() => { for (const e of document.querySelectorAll('#chat .said .pic, #big .ava, #list .talking .ava')) speak(e, voice.level); });

// ---------- 单件 ----------
const pick = (is, set, ...inside) => Object.assign(h('button', { type: 'button', className: 'pick', onclick() { set(); draw(); } }, ...inside), { is });
const titled = (title, e) => Object.assign(e, { title });
const one = (k, v, ...inside) => pick(() => look[k] === v, () => { look[k] = v; }, ...inside);
const none = (k, ...inside) => one(k, undefined, ...inside, bold('不要'));
// 一类的每一款排成一排，第一格是“不要”。inside 画那一款的样子
const row = (k, list, inside = () => null) => $('#' + k).replaceChildren(none(k, inside()), ...Object.entries(list).map(([v, [name, note]]) => titled(note, one(k, v, inside(v), bold(name)))));
const swatch = (label, value, set) => h('label', { className: 'swatch' }, h('input', { type: 'color', value, oninput(e) { set(e.target.value); draw(); } }), label);
const swatches = (labels, now, set) => ['a', 'b'].map((k, i) => swatch(labels[i], now[k], v => set({ [k]: v })));
// 套系的名字样式只有一个名字，没有字体和颜色可以接着改
let sampled; // 滚到“名字的字体”那一行，才下载每一款的样子
const plainName = () => (has(styles, chosen(look, 'name')) ? look.name : NAME);
const named = part => { look.name = { ...plainName(), ...part }; }, painted = part => { look.card = { ...CARD, ...look.card, ...part }; };
// 画法和字体都存在 name 里，预览用的假号是 s- 和 f- 开头
const lettering = (k, list) => Object.entries(list).map(([v, [name, note]]) => titled(note, pick(() => has(styles, chosen(look, 'name')) && look.name[k] === v, () => named({ [k]: v }), called(`${k[0]}-${v}`), h('small', {}, name))));
function choices() {
  row('frame', frameNames, k => ava(k, 40));
  row('plate', names.plates);
  Object.keys(names.plates).forEach((k, i) => { $('#plate').children[i + 1].style.cssText = sheen(k); });
  row('badge', names.badges, k => k && badge(k));
  row('effect', names.effects, (k = 'none') => card('e-' + k));
  row('border', names.borders, (k = 'none') => card('b-' + k));
  $('#style').replaceChildren(none('name'), ...lettering('style', names.styles));
  $('#font').replaceChildren(...lettering('font', names.fonts));
  $('#ink').replaceChildren(...swatches(['第一个颜色', '第二个颜色'], { ...NAME, ...look.name }, named));
  $('#card').replaceChildren(none('card'), ...swatches(['左边', '右边'], { ...CARD, ...look.card }, painted));
  const tagged = clubs.filter(g => g.tag);
  $('#tag').parentNode.hidden = !tagged.length;
  $('#tag').replaceChildren(none('tag'), ...tagged.map(g => one('tag', g.id, called('t-' + g.id, g.name))));
}

// ---------- 成套的 ----------
const FOUR = { frame: ['头像框', id => picture(80, id)], effect: ['资料卡特效', card], plate: ['铭牌', member], name: ['名字', called] }, kinds = Object.keys(FOUR);
const part = (k, kind) => (kind === 'name' ? { style: k } : k); // 存成什么样
const wearing = (k, kind) => chosen(look, kind) === k;
const put = (k, kind, on) => { look[kind] = on ? part(k, kind) : undefined; };
const fetched = list => Promise.all([...new Set(list)].filter(k => packs.includes(k) && !sets[k]).map(async k => add(k, (await import(`./sets/${k}.js`)).default)));
async function turn(k) {
  tab = k;
  slide($('#tabs'), b => b.is());
  try { await fetched([k]); } catch { return failed(() => turn(k)); }
  if (tab !== k) return; // 取的时候又翻走了
  $('#plain').hidden = k !== 'plain';
  $('#pack').hidden = k === 'plain';
  if (sets[k]) {
    $('#about').textContent = `${sets[k].note}。${sets[k].move}。`;
    $('#four').replaceChildren(...kinds.map(kind => { const [label, draw] = FOUR[kind]; return pick(() => wearing(k, kind), () => put(k, kind, !wearing(k, kind)), h('span', { className: 'stand' }, draw('x-' + kind)), bold(label)); }));
  }
  draw();
}
const same = () => JSON.stringify(clean(look)) === JSON.stringify(saved);
const worn = () => Object.keys(saved).length > 0;
function draw() {
  if (!look) return;
  const now = clean(look), name = plainName(), each = (kind, list, more) => Object.keys(list).map(k => [kind + '-' + k, more(k)]);
  const all = css([
    [me.id, now], ...(sets[tab] ? kinds.map(kind => ['x-' + kind, { [kind]: part(tab, kind), badge: kind === 'plate' ? now.badge : undefined }]) : []), ['o', { name: now.name || { ...NAME, style: 'blend' } }],
    ...each('e', effects, effect => ({ effect })), ...each('b', borders, border => ({ border, card: now.card })),
    ...each('s', styles, style => ({ name: { ...name, style } })), ...each('f', fonts, font => ({ name: { ...name, font } })), ...clubs.map(g => ['t-' + g.id, { tag: g.id }]),
  ], [...clubs.map(g => [g.id, cleanGuild(g === club ? { ...g, ...draft() } : g)]), ['o-role', { over: 'role' }]]);
  sheet.replaceSync(all);
  use(sampled ? all : all.split('\n').filter(line => !line.includes('"f-')).join('\n')).catch(() => {});
  show();
  for (const box of document.querySelectorAll('#look .picks[id]')) slide(box, b => !!b.is?.());
  if (sets[tab]) {
    const all = kinds.every(kind => wearing(tab, kind));
    $('#whole').textContent = all ? '整套脱下' : '整套试穿';
    $('#whole').onclick = () => { for (const kind of kinds) put(tab, kind, !all); draw(); };
  }
  $('#acts').replaceChildren(
    h('button', { className: 'main', disabled: !!busy || same(), onclick: save }, same() && worn() ? '已保存' : '保存'),
    ...(same() ? [worn() && h('small', {}, '别人五分钟内看到')].filter(Boolean) : [text('不换了', () => { look = { ...saved }; choices(); draw(); })]));
  // 没保存就去看别的设置，回来还在
  same() ? sessionStorage.removeItem('look') : sessionStorage.setItem('look', JSON.stringify([me.id, look]));
  drawClub();
}
const save = () => act(async () => { const now = clean(look); await ours('mine', 'PUT', now); saved = now; });
window.draw = draw; // wide.js 在出错和重试之后调用

// ---------- 这台设备：界面字体、应用图标、来电铃声 ----------
async function lettersOf() {
  const say = words => { $('#faces').textContent = words; }, file = $('#file');
  const wear = async (k, own) => {
    if (own?.size > 3e7) return say('这个文件太大了，最大 30 MB。');
    try { if (!await face.put(k, own)) return; } catch (e) {
      return say(!own ? '这款字体没取到。检查一下网络，再点一次。' : e.message === 'font' ? '这个文件用不了。要 ttf、otf、woff 或 woff2 的字体文件。' : '这个浏览器里没存上。');
    }
    if (own) $('#swap').hidden = false;
    say(!k ? '换回原来的了。' : k === 'mine' ? '换好了。这个文件只存在这台设备上，没有上传。' : '换好了。第一次用，字会一点一点变过来。');
    draw();
  };
  const sample = k => Object.assign(bold(k === 'mine' ? '自己的字体' : names.faces[k][0]), { className: 'sample' });
  const own = titled('用自己手机或电脑里的字体文件', pick(() => face.read() === 'mine', () => ($('#swap').hidden ? file.click() : wear('mine')), sample('mine')));
  own.querySelector('b').style.fontFamily = family('mine') + ', var(--sans)';
  const list = face.fonts.map(k => titled(names.faces[k][1], pick(() => face.read() === k, () => wear(k), sample(k))));
  $('#face').replaceChildren(pick(() => !face.read(), () => wear(), bold('原来的')), ...list, own);
  // 滚到这里才下载样子，七款一共约 1.5 MB
  new IntersectionObserver(([e], eye) => {
    if (!e.isIntersecting) return;
    eye.disconnect();
    face.fonts.forEach((k, i) => { fetchFace(k).catch(() => {}); list[i].firstChild.style.fontFamily = family(k) + ', var(--sans)'; });
  }).observe($('#face'));
  $('#swap').onclick = () => file.click();
  file.onchange = () => { const [f] = file.files; file.value = ''; if (f) wear('mine', f); };
  $('#swap').hidden = !await face.hasOwn();
  if (face.read() === 'mine' && $('#swap').hidden) say('浏览器把你的字体文件清掉了，点“自己的字体”再选一次。');
}
const cookie = () => document.cookie.match(/(?:^|; )bb_icon=(\w+)/)?.[1];
function device() {
  lettersOf();
  const set = k => () => { document.cookie = `bb_icon=${k || ''}; path=/; max-age=${k ? 31536000 : 0}; secure; samesite=lax`; };
  const img = src => h('img', { src, alt: '', width: 48, height: 48 });
  $('#icon').replaceChildren(pick(() => !cookie(), set(), img('../icon.png'), bold('原来的')),
    ...icons.map(k => titled(names.icons[k][1], pick(() => cookie() === k, set(k), img(`icons/${k}.png`), bold(names.icons[k][0])))));
  $('#ring').replaceChildren(pick(() => !ring(), () => rung(), bold('原来的')),
    ...Object.entries(names.tunes).map(([k, note]) => titled(note, pick(() => ring() === k, () => rung(k), bold(k)))));
}
const ring = () => localStorage.getItem('ring');
// Fluxer 把自己换的提示音存在这个数据库里，来电那一项叫 incoming-ring。照它的版本和表名来，它才打得开
function shelf(work) {
  return new Promise((done, fail) => {
    const r = indexedDB.open('FluxerCustomSounds', 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('customSounds')) r.result.createObjectStore('customSounds', { keyPath: 'soundType' });
      if (!r.result.objectStoreNames.contains('entranceSound')) r.result.createObjectStore('entranceSound');
    };
    r.onerror = () => fail(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('customSounds', 'readwrite'), q = work(t.objectStore('customSounds'));
      t.oncomplete = () => { r.result.close(); done(q?.result); };
      t.onabort = () => { r.result.close(); fail(t.error); };
    };
  });
}
const mineRing = r => r?.fileName.startsWith('babacom-');
let ringing, sure;
async function rung(k) {
  ringing?.stop(); ringing = null;
  const say = words => { $('#rings').textContent = words; };
  $('#keep').hidden = true;
  try {
    const there = await shelf(s => s.get('incoming-ring'));
    if (there && !mineRing(there)) { // 本人在 Fluxer 里放过自己的铃声
      if (!k) return say('现在用的是你在 Fluxer 里放的铃声。');
      if (sure !== k) { sure = k; return say(`你在 Fluxer 里放过“${there.fileName}”。再点一次就换掉它。`); }
    }
    sure = null;
    if (!k) { await shelf(s => s.delete('incoming-ring')); localStorage.removeItem('ring'); say('换回原来的了。Fluxer 开着的话，刷新一次。'); return draw(); }
    const buffer = await tunes[k](), blob = new Blob([asWav(buffer.getChannelData(0))], { type: 'audio/wav' });
    await shelf(s => s.put({ soundType: 'incoming-ring', blob, fileName: `babacom-${k}.wav`, uploadedAt: Date.now() }));
    localStorage.setItem('ring', k);
    await voice.open();
    ringing = new AudioBufferSourceNode(voice.ctx, { buffer });
    ringing.connect(new GainNode(voice.ctx, { gain: .5 })).connect(voice.ctx.destination);
    ringing.start();
    say('换好了。Fluxer 开着的话，刷新一次。Windows 应用要自己放：先存成文件，再到它的设置的“通知”里换“来电”的声音。');
    $('#keep').hidden = false;
    $('#keep').onclick = () => { const a = h('a', { href: URL.createObjectURL(blob), download: `babacom-${k}.wav` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  } catch { say('这个浏览器里没存上。'); }
  draw();
}

// ---------- 社区：标签和渐变身份组，管身份组的人才看得到；谁的颜色优先，管社区的人才看得到 ----------
let club, tagging, over, roles = [];
const hexOf = n => '#' + n.toString(16).padStart(6, '0');
// 没写字就是没有标签，一个渐变都没选就是没有这一项
const draft = () => { if (!club.manage) return { over }; const list = roles.filter(r => r.b).map(({ a, b, c }) => ({ a, b, c })); return { tag: { ...tagging, text: tagging.text.trim() }, roles: list.length ? list : undefined, over }; };
async function open(g) {
  let list = [];
  if (g.manage) try { list = await api('GET', `/guilds/${g.id}/roles`); } catch { return failed(() => open(g)); }
  club = g;
  over = g.over;
  tagging = { ...TAG, ...g.tag };
  // 一样颜色的身份组分不开，放在一行里。没有颜色的认不出来
  const by = new Map();
  for (const r of list) if (r.color) { const a = hexOf(r.color); by.set(a, [...(by.get(a) || []), r.name]); }
  roles = [...by].map(([a, called]) => ({ a, called: called.join('、'), ...(g.roles || []).find(r => r.a === a) }));
  const set = part => Object.assign(tagging, part), text = $('#tagText');
  text.value = tagging.text;
  text.oninput = text.oncompositionend = e => { if (!e.isComposing) { set({ text: e.target.value }); draw(); } };
  $('#mark').replaceChildren(...Object.entries(names.badges).map(([k, [name]]) => { const b = badge(k, pick(() => tagging.mark === k, () => set({ mark: k }))); b.ariaLabel = name; return b; }));
  $('#tagInk').replaceChildren(swatch('图形颜色', tagging.color, color => set({ color })));
  $('#roles').replaceChildren(...roles.map(roleRow));
  $('#roles').parentNode.hidden = !roles.length;
  text.closest('section').hidden = !g.manage;
  $('#over').parentNode.hidden = !g.run;
  $('#over').replaceChildren(...[[undefined, '名字样式优先'], ['role', '身份组优先']].map(([v, label]) => {
    const name = called('o'); // 身份组是蓝色的人，在两种社区里的样子
    name.dataset.guildId = 'o-' + v; name.style.color = '#5f93d9';
    return pick(() => over === v, () => { over = v; }, name, h('small', {}, label));
  }));
  draw();
}
function roleRow(r) {
  const e = h('li'), name = called('', r.called), fill = () => {
    const how = [['不要', []], ['两色', ['b']], ['三色', ['b', 'c']]].map(([label, keys]) => pick(() => (r.c ? 2 : r.b ? 1 : 0) === keys.length, () => {
      r.b = keys[0] && (r.b || '#7fc4b4'); r.c = keys[1] && (r.c || '#b098d4'); fill();
    }, label));
    const box = h('div', { className: 'swap picks' }, ...how);
    slide(box, b => b.is());
    e.replaceChildren(h('span', {}, name), box, ...['b', 'c'].filter(k => r[k]).map(k => swatch(k === 'b' ? '第二个颜色' : '第三个颜色', r[k], v => { r[k] = v; })));
  };
  delete name.dataset.userId;
  name.dataset.guildId = club.id;
  name.style.color = r.a; // 浏览器会写成 rgb(…)，和 Fluxer 一样
  fill();
  return e;
}
function drawClub() {
  if (!club) return;
  const g = club, now = { ...g, ...draft() }, next = cleanGuild(now), wrong = now.tag?.text && !next.tag, changed = JSON.stringify(next) !== JSON.stringify(cleanGuild(g));
  $('#tagHint').textContent = wrong ? '只能用汉字、字母和数字，最多 4 个' : '最多 4 个字';
  $('#tagHint').classList.toggle('wrong', !!wrong);
  $('#keepClub').replaceChildren(h('button', { className: 'main', disabled: !!busy || wrong || !changed, onclick: () => act(async () => {
    await ours('guilds?id=' + g.id, 'PUT', next);
    delete g.tag; delete g.roles; delete g.over; Object.assign(g, next); // 用 g，不用 club：存的时候可能已经点到别的社区了
    choices();
  }) }, changed ? '保存' : '存好了'));
}

// 上次没保存就走开的。换了账号、款式撤了或者读不懂，就不要
function unsaved() {
  try {
    const [who, left] = JSON.parse(sessionStorage.getItem('look'));
    if (who === me.id) return clean(left);
  } catch {}
}

async function load() {
  if (look) { chat(); choices(); return draw(); }
  try { [saved, clubs] = await Promise.all([ours('mine').then(clean), ours('guilds').catch(() => [])]); } catch { return broken(); }
  const next = unsaved() ?? { ...saved };
  for (const l of [saved, next]) if (clubs.length && !clubs.some(g => g.id === l.tag && g.tag)) delete l.tag; // 退了社区，或者社区不要标签了
  try { await fetched([saved, next].flatMap(l => [l.frame, l.plate, l.effect, l.name?.style])); } catch { return broken(); }
  look = next;
  clearTimeout(slow);
  note();
  $('#look').hidden = false;
  chat();
  choices();
  device();
  const own = clubs.filter(g => g.manage || g.run);
  $('#club').replaceChildren(...own.map(g => pick(() => club === g, () => open(g), bold(g.name))));
  $('#clubs').hidden = !own.length;
  $('#club').hidden = own.length < 2;
  $('#tabs').replaceChildren(...Object.entries(names.packs).map(([k, name]) => Object.assign(h('button', { type: 'button', className: 'pick', onclick: () => turn(k) }, name), { is: () => tab === k })));
  new IntersectionObserver(([e], eye) => { if (e.isIntersecting) { eye.disconnect(); sampled = true; draw(); } }).observe($('#font'));
  const straight = location.hash === '#font'; // 从 Fluxer 的个人资料里点过来的，见 ../settings.js
  await turn(straight ? 'plain' : packs.find(k => kinds.some(kind => wearing(k, kind))) || packs[0]);
  if (straight) $('#font').closest('section').scrollIntoView();
  if (own[0]) open(own[0]);
}
Object.assign(page, { signedOut(rejected) { look = club = undefined; start(rejected); }, READY: load }); // 换了账号就重新读
async function start(rejected) {
  $('#look').hidden = true;
  await signIn(rejected, () => { clearTimeout(slow); note('打扮', '登录', openLogin); });
  note();
  $('#look').hidden = !look;
  connect();
}
bench($('#bench'), $('#say'));
$('#try').ontoggle = e => { if (!e.target.open && voice.mic) $('#mic').click(); }; // 收起来看不到“断开麦克风”，就替他断开
start();
