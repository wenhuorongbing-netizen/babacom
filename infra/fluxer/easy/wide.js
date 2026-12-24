// 音效板和打扮共用：文字按钮、整页提示、出错重试。每个页面自己写 draw()。图标和头像框在 style/parts.js、style/voice.js。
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
const broken = () => note('没读到', '再试', () => location.reload());
const slow = setTimeout(broken, 20000);
// 出错时重试同一件事。
function failed(job) {
  $('#toast').hidden = false;
  $('#toast button').onclick = () => act(job);
}
async function act(job) {
  if (busy || ws?.readyState !== 1) return;
  busy = true;
  $('#toast').hidden = true;
  draw();
  try { await job(); } catch { failed(job); }
  busy = false;
  draw();
}
