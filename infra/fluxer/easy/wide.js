// 音效板和打扮共用：文字按钮、整页提示、出错重试。每个页面自己写 draw()。图标和头像框在 style/parts.js、style/voice.js。
import('./font.js').catch(() => {}); // 自己挑的界面字体，和聊天里一样
page.presence = { status: 'idle', afk: true, since: Date.now(), mobile: false }; // 开着这页不算在线
let busy;
const text = (label, onclick, off) => h('button', { type: 'button', className: 'word', disabled: !!(busy || off), onclick }, label);
function note(words, label, onclick) {
  $('main').hidden = !!words;
  $('#note').hidden = !words;
  if (!words) return;
  $('#note h1').textContent = words;
  Object.assign($('#note button'), { textContent: label, onclick });
}
// 按键声：12 毫秒的一下“咔”，像微动开关。只有自己听得到，默认关，开关在音效板最下面。
// 不经过 voice.gate，所以声纹不会跟着跳。
let clicky = localStorage.getItem('click') === 'on';
function click() {
  if (!clicky) return;
  voice.open();
  const c = voice.ctx, buffer = new AudioBuffer({ length: Math.round(c.sampleRate * .012), sampleRate: c.sampleRate }), d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-7 * i / d.length);
  const tap = new AudioBufferSourceNode(c, { buffer });
  tap.connect(new BiquadFilterNode(c, { type: 'bandpass', frequency: 4500, Q: .9 })).connect(new GainNode(c, { gain: .12 })).connect(c.destination);
  tap.start();
}
addEventListener('pointerdown', e => e.target.closest?.('button') && click());
addEventListener('click', e => e.detail === 0 && e.target.closest?.('button') && click(), true); // 用键盘按的
const broken = () => note('没读到', '再试', () => location.reload());
const slow = setTimeout(broken, 20000);
// 出错时重试同一件事。
function failed(job, words = '没成功') {
  $('#toast span').textContent = words;
  $('#toast').hidden = false;
  $('#toast button').onclick = () => act(job);
}
async function act(job) {
  if (busy || ws?.readyState !== 1) return;
  busy = true;
  $('#toast').hidden = true;
  draw();
  try { await job(); } catch (e) { e.status || console.error(e); failed(job, e.words); }
  busy = false;
  draw();
}
