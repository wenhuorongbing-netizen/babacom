// 音效板：点一下名字，同一个语音频道里的人都听到。登录和接口在 ../fluxer.js，提示和重试在 ../wide.js。
// 用的是 Fluxer 的“进场音效”：声音存在自己的账号里，官方设置页里也看得到，别人用官方客户端就能听见。
const MOST = 8, SECONDS = 5, TIMES = 3, PER = 30000; // Fluxer 的限制：每人 8 个，每个约 5 秒，30 秒放 3 次
const HEAVY = 30e6, LOUD = .6;
let sounds = [], joins = {}, sent = [], loaded, editing, sure, hint = '';

// ---------- 听 ----------
const peak = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), .01); // 都调到差不多响
let speaker, playing;
const heard = new Map(); // 声音的 hash → 解码好的声音
const ear = () => { speaker ??= new AudioContext(); speaker.resume(); return speaker; };
function hear(buffer, from = 0) {
  playing?.stop();
  playing = new AudioBufferSourceNode(ear(), { buffer });
  playing.connect(new GainNode(speaker, { gain: LOUD / peak(buffer.getChannelData(0)) })).connect(speaker.destination);
  playing.start(0, from, SECONDS);
}
async function fetched(s) {
  if (!heard.has(s.hash)) heard.set(s.hash, await ear().decodeAudioData(await (await fetch(new URL(s.url).pathname)).arrayBuffer()));
  return heard.get(s.hash);
}

// ---------- 放给大家 ----------
function room() {
  const mine = [...voices.values()].find(v => v.user_id === me.id), guild = guilds.get(mine?.guild_id);
  if (!guild) return;
  const others = new Set([...voices.values()].filter(v => v.channel_id === mine.channel_id && v.user_id !== me.id).map(v => v.user_id));
  return { id: mine.channel_id, name: guild.channels.get(mine.channel_id)?.name, others: [...others].map(id => nameOf(id, guild)) };
}
const rest = () => { sent = sent.filter(t => t > Date.now() - PER); return sent.length < TIMES ? 0 : Math.ceil((sent[0] + PER - Date.now()) / 1000); };
async function play(s, button) {
  const at = room();
  const send = async () => {
    try { await api('POST', `/voice/channels/${at.id}/entrance-sound`, { sound_id: s.id }); } catch (e) {
      if (e.status !== 429) throw e;
      sent = Array(TIMES).fill(Date.now());
    }
  };
  if (at?.others.length) {
    sent.push(Date.now());
    draw();
    send().catch(() => failed(send));
  }
  try { hear(await fetched(s)); } catch { return failed(async () => hear(await fetched(s))); }
  button.animate({ backgroundSize: ['0 100%', '100% 100%'] }, s.duration_ms);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) $('#art').animate({ rotate: ['0deg', '-6deg', '4deg', '0deg'], scale: [1, 1.08, 1] }, { duration: 260, iterations: Math.ceil(s.duration_ms / 260) }); // 鹅跟着叫
}

// ---------- 画面 ----------
// 进场音效可以只给一个社区设，也可以给全部。越具体的越优先，和官方一样。
const scope = () => [...[...guilds.keys()].map(id => 'guild:' + id), 'guilds', 'global'].find(s => joins[s]) || 'global';
let last;
function draw() {
  if (!loaded) return;
  const at = room(), wait = rest();
  $('#room').textContent = wait && at?.others.length ? `歇 ${wait} 秒` : (editing && hint) || (!at ? '你不在语音里，只有自己听得到' : at.others.length ? `${at.name}：${at.others.join('，')}` : `${at.name}里只有你`);
  $('#board').disabled = !!(wait && at?.others.length && !editing);
  const join = joins[scope()], state = JSON.stringify([sounds, join, editing, sure, busy]);
  if (state === last) return; // 没有变化就不重画，免得按钮丢掉焦点
  last = state;
  $('#board').className = editing ? 'editing' : '';
  $('#board').replaceChildren(...sounds.map(s => {
    const word = h('button', { className: 'word own' }, s.name);
    word.onclick = () => (editing ? fetched(s).then(b => hear(b), () => failed(async () => hear(await fetched(s)))) : play(s, word));
    return h('div', {}, word, ...(editing ? [
      text(join === s.id ? '进场不放了' : '进场时放', () => choose(join === s.id ? null : s)),
      text('改名', () => rename(s)),
      text(sure === s.id ? '真的删掉' : '删掉', () => (sure === s.id ? drop(s) : (sure = s.id, draw()))),
    ] : [join === s.id && h('small', {}, '进场')]));
  }));
  const full = sounds.length >= MOST;
  $('#acts').replaceChildren(...(editing ? [text('好了', () => { editing = sure = undefined; draw(); })] : [
    h('button', { className: 'gold', disabled: !!(busy || full), onclick: more }, full ? `满 ${MOST} 个了` : '加声音'),
    sounds.length > 0 && text('整理', () => { editing = true; draw(); })].filter(Boolean)));
}
setInterval(draw, 1000);

// ---------- 整理 ----------
const choose = s => act(async () => {
  const where = scope();
  await api('PUT', '/users/@me/entrance-sound-selections', { scope_id: where, sound_id: s?.id ?? null });
  s ? (joins[where] = s.id) : delete joins[where];
  hint = 'BabaCom 开着的话，刷新一次才换'; // 官方客户端只在打开时读一次
});
const drop = s => act(async () => { await api('DELETE', '/users/@me/entrance-sounds/' + s.id); sure = undefined; await read(); });
async function rename(s) {
  const name = await ask(s.name);
  if (name && name !== s.name) act(async () => Object.assign(s, await api('PATCH', '/users/@me/entrance-sounds/' + s.id, { name })));
}

// ---------- 加声音 ----------
function more() {
  $('#ready').replaceChildren(...Object.keys(starters).filter(n => !sounds.some(s => s.name === n)).map(name => h('li', {},
    h('button', { className: 'word', onclick: async () => hear(await starters[name]()) }, name),
    text('放进来', async () => { $('#more').close(); add(name, await starters[name]()); }))));
  $('#more').showModal();
}
$('#close').onclick = () => $('#more').close();
$('#file').onclick = () => $('#pick').click();
$('#pick').onchange = async () => {
  const [file] = $('#pick').files;
  $('#pick').value = '';
  if (file) use(file, file.name.replace(/\.[^.]*$/, ''));
};
let recorder;
$('#mic').onclick = async () => {
  if (recorder) return recorder.stop();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return void ($('#mic').textContent = '麦克风没开'); }
  const parts = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = e => parts.push(e.data);
  recorder.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    recorder = undefined;
    $('#mic').textContent = '录一句';
    if ($('#more').open) use(new Blob(parts), '');
  };
  recorder.start();
  $('#mic').textContent = '停';
  setTimeout(r => r === recorder && r.stop(), SECONDS * 1000, recorder);
};
$('#more').onclose = () => { recorder?.stop(); playing?.stop(); say('选文件'); $('#mic').textContent = '录一句'; };
const say = words => { $('#file').textContent = words; };
async function use(blob, name) {
  let buffer;
  if (blob.size > HEAVY) return say('文件太大');
  try { buffer = await ear().decodeAudioData(await blob.arrayBuffer()); } catch { return say('打不开'); }
  if (buffer.duration < .2) return say('太短了');
  $('#more').close();
  const called = await ask(name.slice(0, 12), buffer);
  if (called) add(called, buffer, Number($('#from').value));
}
// 问名字。给了声音就能试听，长的还能选从哪开始
function ask(name, buffer) {
  const spare = buffer ? Math.max(0, buffer.duration - SECONDS) : 0;
  $('#name').value = name;
  $('#cut').hidden = spare < .1;
  $('#from').max = spare;
  $('#from').value = 0;
  $('#try').hidden = !buffer;
  $('#try').onclick = $('#from').onchange = () => hear(buffer, Number($('#from').value));
  $('#edit').returnValue = '';
  $('#edit').showModal();
  return new Promise(done => ($('#edit').onclose = () => { playing?.stop(); done($('#edit').returnValue === 'ok' && $('#name').value.trim()); }));
}
const add = (name, buffer, from = 0) => act(async () => {
  await api('POST', '/users/@me/entrance-sounds', { name, audio: await wav(buffer, from) });
  await read();
});
// 剪到 5 秒，单声道，音量调到差不多大，存成 WAV
async function wav(buffer, from) {
  const o = new OfflineAudioContext(1, Math.floor(Math.min(SECONDS, buffer.duration - from) * RATE), RATE), source = new AudioBufferSourceNode(o, { buffer });
  source.connect(o.destination);
  source.start(0, from);
  const d = (await o.startRendering()).getChannelData(0), top = peak(d), end = RATE / 50;
  const v = new DataView(new ArrayBuffer(44 + d.length * 2)), word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt()));
  word(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, d.length * 2, true);
  d.forEach((x, i) => v.setInt16(44 + i * 2, x / top * LOUD * 32767 * Math.min(1, (d.length - i) / end), true));
  return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(new Blob([v])); });
}

// ---------- 读数据 ----------
async function read() {
  const got = await api('GET', '/users/@me/entrance-sounds');
  sounds = got.sounds.sort(by(s => s.created_at));
  joins = Object.fromEntries(got.selections.map(s => [s.scope_id, s.sound_id]));
}
async function load() {
  try { await read(); } catch { return broken(); }
  clearTimeout(slow);
  loaded = true;
  note();
  draw();
}
Object.assign(page, { signedOut: start, READY: load, GUILD_CREATE: draw, VOICE_STATE_UPDATE() { hint = ''; draw(); } });
async function start(rejected) {
  await signIn(rejected, () => { clearTimeout(slow); note('你是谁？', '登录', openLogin); });
  note();
  connect();
}
start();
