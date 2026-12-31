// 音效板：点一下名字，同一个语音频道里的人都听到。登录和接口在 ../fluxer.js，提示和重试在 ../wide.js，图标和声纹在 ../style/。
// 用的是 Fluxer 的“入场音效”：声音存在自己的账号里，官方设置页里也看得到，别人用官方客户端就能听见。
// 平时在通话里直接送，不限次数，见 line.js。送不了的时候（比如直连的私聊通话）才走 Fluxer 的接口。
const MOST = 8, SECONDS = 5, TIMES = 3, PER = 30000; // Fluxer 的限制：每人 8 个，每个约 5 秒，接口 30 秒放 3 次
const HEAVY = 30e6;
let sounds = [], joins = {}, sent = [], limited = true, loaded, editing, sure, hint = '';

// ---------- 听 ----------
let playing;
const heard = new Map(); // 声音的 hash → 解码好的声音
const ear = () => { voice.open(); return voice.ctx; };
// 一路放出来，一路进 voice 的 AnalyserNode，上面的声纹读的就是正在放的这个声音
function hear(buffer, from = 0) {
  playing?.stop();
  playing = new AudioBufferSourceNode(ear(), { buffer });
  const loud = playing.connect(new GainNode(voice.ctx, { gain: LOUD / peak(buffer.getChannelData(0)) }));
  loud.connect(voice.ctx.destination);
  loud.connect(voice.gate);
  playing.start(0, from, SECONDS);
  const now = playing;
  now.addEventListener('ended', () => { if (playing === now) playing = undefined; });
  return now;
}
// 中间是现在，越往两边越早、越矮，半秒走到头
const past = new Float32Array(32);
live.push(() => {
  past.copyWithin(1, 0); past[0] = voice.level && peak(voice.wave);
  const c = $('#heard canvas');
  drawWave(c, c.clientWidth > 600 ? 127 : 63, t => past[Math.round(t * 31)] * (1 - t));
});
async function fetched(s) {
  if (!s.id) return starters[s.name]();
  if (!heard.has(s.hash)) heard.set(s.hash, await ear().decodeAudioData(await (await fetch(new URL(s.url).pathname)).arrayBuffer()));
  return heard.get(s.hash);
}

// ---------- 放给大家 ----------
let wire, dm; // dm：正在通话的私聊。服务器只在打来的那一刻告诉这一页，所以问开着通话的那个标签页
import('./line.js').then(l => {
  wire = l;
  const look = async () => { const at = await l.where(); if (at?.channel !== dm || limited !== !at?.sends) { dm = at?.channel; limited = !at?.sends; draw(); } };
  look(); setInterval(look, 2000);
}).catch(() => {});
function room() {
  const mine = [...voices.values()].find(v => v.user_id === me.id && v.guild_id), guild = guilds.get(mine?.guild_id);
  if (!guild) {
    const chat = direct.channels.get(dm);
    return chat && { id: dm, name: '私聊通话', others: (chat.recipients || []).filter(u => u.id !== me.id).map(u => nameOf(u.id)) };
  }
  const others = new Set([...voices.values()].filter(v => v.channel_id === mine.channel_id && v.user_id !== me.id).map(v => v.user_id));
  return { id: mine.channel_id, name: guild.channels.get(mine.channel_id)?.name, others: [...others].map(id => nameOf(id, guild)) };
}
const few = at => limited || dm !== at?.id; // 只剩接口那条路：直连、别的设备上的通话、没刷新的网页
const rest = () => { sent = sent.filter(t => t > Date.now() - PER); return sent.length < TIMES ? 0 : Math.ceil((sent[0] + PER - Date.now()) / 1000); };
async function play(s, button) {
  const at = room();
  // 现成的声音要先存进自己的账号，别人才听得到。只有自己听就不用存
  if (!s.id && at?.others.length) {
    ear(); // 手机上要在点下去的这一刻打开声音
    const saved = () => sounds.find(x => x.name === s.name);
    return act(async () => {
      await read(); // 上次可能存上了，只是没收到回复，先看一眼，免得存两份
      if (!saved() && room()?.others.length) await store(s.name, await fetched(s));
      // 等 act 重画完再放。存的时候可能换了频道，所以重新走一遍 play。没存成时点“再试”也会走到这里
      setTimeout(() => { const pad = $(`.pad[data-name="${CSS.escape(s.name)}"]`); if (pad) play(saved() || s, pad); });
    });
  }
  const send = async () => {
    const heard = !few(at) && await wire.hand(at.id, s);
    if (heard && rest()) return; // 大家已经听到了，接口那边歇着
    sent.push(Date.now());
    draw();
    try { await api('POST', `/voice/channels/${at.id}/entrance-sound`, { sound_id: s.id }); } catch (e) {
      if (e.status === 429) { sent = Array(TIMES).fill(Date.now()); e.words = '放得太勤，别人没听到'; }
      if (!heard) throw e;
    }
  };
  let sound, missed;
  if (at?.others.length) {
    $('#toast').hidden = true;
    // 别人没听到，自己这边也停下，免得以为放出去了
    send().catch(e => { missed = true; sound?.stop(); draw(); failed(send, e.words); });
  }
  try {
    const buffer = await fetched(s);
    if (missed) return;
    sound = hear(buffer);
  } catch { return failed(async () => hear(await fetched(s))); }
  // 键底下 2px 的进度条，声音多长走多久
  button.classList.add('playing');
  button.now = sound;
  const bar = button.animate({ transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: sound.buffer.duration * 1000, pseudoElement: '::after' });
  sound.onended = () => {
    bar.cancel();
    if (button.now === sound) button.classList.remove('playing'); // 同一个键连点时，旧的停了，新的还在放
  };
}

// ---------- 画面 ----------
// 入场音效可以只给一个社区设，也可以给全部。越具体的越优先，和官方一样。
const scope = () => [...[...guilds.keys()].map(id => 'guild:' + id), 'guilds', 'global'].find(s => joins[s]) || 'global';
let last;
function draw() {
  if (!loaded) return;
  if (!sounds.length) editing = undefined; // 删光了就没有可整理的
  const at = room(), short = few(at), wait = short && rest();
  $('#left').textContent = !short || !at?.others.length ? '' : wait ? `歇 ${wait} 秒` : `还能放 ${TIMES - sent.length} 次`;
  $('#left').classList.toggle('wait', !!wait);
  $('#room').textContent = (editing && hint) || (!at ? '不在语音里，只有自己听得到' : at.others.length ? `放给${at.others.join('、')} · ${at.name}` : `${at.name}里只有你，进来的人才听得到`);
  $('#board').disabled = !!(wait && at?.others.length && !editing);
  const join = joins[scope()], state = JSON.stringify([sounds, join, editing, sure, busy]);
  if (state === last) return; // 没有变化就不重画，免得按钮丢掉焦点
  last = state;
  $('#board').className = editing ? 'editing' : '';
  const full = sounds.length >= MOST, glyph = s => icon(starters[s.name] ? s.name : '声音');
  $('#board').replaceChildren(...(editing ? sounds : pads(full)).map((s, i) => {
    if (!editing) {
      const pad = h('button', { className: 'pad', disabled: !!busy && !s.id });
      pad.innerHTML = glyph(s);
      pad.dataset.name = s.name;
      pad.append(h('span', {}, s.name), h('small', {}, s.id ? (s.duration_ms / 1000).toFixed(1) + ' 秒' : '现成的'));
      const corner = h('span', { className: 'corner' });
      if (s.id && join === s.id) { corner.innerHTML = icon('进场'); corner.firstChild.classList.add('join'); pad.title = '进语音时放这个'; }
      if (i < 8) corner.append(h('kbd', { ariaHidden: 'true' }, i + 1));
      pad.append(corner);
      pad.onclick = () => play(s, pad);
      return pad;
    }
    const again = text(join === s.id ? '进场不放了' : '进场时放', () => choose(join === s.id ? null : s)), gone = text(sure === s.id ? '真的删掉' : '删掉', () => (sure === s.id ? drop(s) : (sure = s.id, draw())));
    again.classList.toggle('on', join === s.id);
    gone.classList.toggle('sure', sure === s.id);
    return h('div', {}, line(glyph(s), s.name, () => fetched(s).then(b => hear(b), () => failed(async () => hear(await fetched(s))))), again, text('改名', () => rename(s)), gone);
  }), ...(editing || full ? [] : [free()]));
  $('#acts').replaceChildren(...(editing ? [h('button', { className: 'main', onclick() { editing = sure = undefined; draw(); } }, '好了')] : [
    sounds.length > 0 && tidy()].filter(Boolean)));
  $('#foot').hidden = !!editing;
}
// 自己加的在前面，数字键先给它们。后面是现成的，存没存位置都不变。存满了就只剩存着的
function pads(full) {
  const ready = Object.keys(starters).map(name => sounds.find(s => s.name === name) || { name });
  return [...sounds.filter(s => !ready.includes(s)), ...ready.filter(s => s.id || !full)];
}
function tidy() {
  const b = h('button', { className: 'ghost', disabled: !!busy, onclick() { editing = true; draw(); } });
  b.innerHTML = icon('改名');
  b.append('整理');
  return b;
}
// 一行：图标和名字，点了就听
function line(glyph, name, onclick) {
  const b = h('button', { type: 'button', className: 'line', onclick });
  b.innerHTML = glyph;
  b.append(h('span', {}, name));
  return b;
}
function free() {
  const b = h('button', { className: 'pad free', disabled: !!busy, onclick: () => $('#more').showModal() });
  b.innerHTML = icon('加');
  b.append(h('span', {}, '加自己的声音'), h('small', {}, `${sounds.length} / ${MOST}`));
  return b;
}
setInterval(draw, 1000);
// 键盘 1 到 8 就是放第几个，Esc 停
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (playing) { if (!$('dialog[open]')) e.preventDefault(); playing.stop(); playing = undefined; } return; } // 没在放的时候，留给外面关设置
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]') || $('#board').disabled || !$('#net').hidden) return;
  const pad = /^[1-8]$/.test(e.key) && document.querySelectorAll('.pad:not(.free)')[e.key - 1];
  if (!pad) return;
  if (!still) pad.animate({ transform: ['scale(.96)', 'none'] }, { duration: 320, easing: 'cubic-bezier(.3, 1.6, .5, 1)' });
  pad.click();
});
// 最下面的两个开关：听不听别人放的，按键响不响
const lamp = (id, on) => { $(id).setAttribute('aria-checked', on); $(id + ' b').textContent = on ? '开' : '关'; };
const lamps = () => { lamp('#hearing', hearing()); lamp('#click', clicky); };
$('#hearing').onclick = () => { hearSounds(!hearing()); lamps(); };
$('#click').onclick = () => { clicky = !clicky; localStorage.setItem('click', clicky ? 'on' : ''); lamps(); click(); };
lamps();
addEventListener('focus', lamps); // 可能刚在聊天那边关了

// ---------- 整理 ----------
const choose = s => act(async () => {
  const where = scope();
  await api('PUT', '/users/@me/entrance-sound-selections', { scope_id: where, sound_id: s?.id ?? null });
  s ? (joins[where] = s.id) : delete joins[where];
  hint = 'BabaCom 开着的话，刷新一次才换'; // 官方客户端只在打开时读一次
});
const drop = s => act(async () => { await api('DELETE', '/users/@me/entrance-sounds/' + s.id); sure = undefined; await read().catch(broken); });
async function rename(s) {
  const name = await ask(s.name);
  if (name && name !== s.name) act(async () => Object.assign(s, await api('PATCH', '/users/@me/entrance-sounds/' + s.id, { name })));
}

// ---------- 加声音 ----------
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
  $('#mic').disabled = true; // 等授权时再点一下，会录两份
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return void ($('#mic').textContent = '麦克风没开'); } finally { $('#mic').disabled = false; }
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
  const called = await ask(name.slice(0, 12), buffer), from = Number($('#from').value);
  if (called) act(() => store(called, buffer, from));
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
  ($('#from').oninput = () => { const v = Number($('#from').value); $('#at').textContent = v.toFixed(1) + ' 秒'; $('#from').style.setProperty('--v', spare ? v / spare * 100 : 0); })();
  $('#edit').returnValue = '';
  $('#edit').showModal();
  return new Promise(done => ($('#edit').onclose = () => { playing?.stop(); done($('#edit').returnValue === 'ok' && $('#name').value.trim()); }));
}
async function store(name, buffer, from = 0) {
  await api('POST', '/users/@me/entrance-sounds', { name, audio: await wav(buffer, from) });
  await read().catch(broken); // 已经存好了，只重读，不重存
}
// 剪到 5 秒，单声道，存成 WAV
async function wav(buffer, from) {
  const o = new OfflineAudioContext(1, Math.floor(Math.min(SECONDS, buffer.duration - from) * RATE), RATE), source = new AudioBufferSourceNode(o, { buffer });
  source.connect(o.destination);
  source.start(0, from);
  const v = asWav((await o.startRendering()).getChannelData(0));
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
  await signIn(rejected, () => { clearTimeout(slow); note('音效板', '登录', openLogin); });
  note();
  connect();
}
start();
