'use strict';
/* 公用零件：图标、徽章、按钮状态、试声台、每帧循环。样式在 parts.css，声音在 voice.js。 */
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

/* 图标：24 格。duo 是激活时填 15% 的那一块 */
const both = shape => shape.replace('/>', ' class="duo"/>') + shape;
const cut = (id, d) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><path d="M0 0h24v24H0z" fill="#fff" stroke="none"/><path d="M4.5 4.5l15 15" stroke="#000" stroke-width="5"/></mask><g mask="url(#${id})">${d}</g><path d="M4.5 4.5l15 15"/>`;
const MIC = both('<rect x="8.75" y="2.75" width="6.5" height="11.5" rx="3.25"/>') + '<path d="M5.25 11.5a6.75 6.75 0 0 0 13.5 0M12 18.25v3"/>';
const EAR = '<path d="M4.25 14.5v-2.75a7.75 7.75 0 0 1 15.5 0v2.75"/>' + both('<rect x="4.25" y="13" width="4" height="7.25" rx="1.75"/>') + both('<rect x="15.75" y="13" width="4" height="7.25" rx="1.75"/>');
const icons = {
  麦克风: MIC, 闭麦: cut('cut-mic', MIC),
  耳机: EAR, 拒听: cut('cut-ear', EAR),
  共享屏幕: both('<rect x="3" y="4.25" width="18" height="12.5" rx="2.25"/>') + '<path d="M8.5 20.25h7M12 13.25V8M9.5 10.25L12 7.75l2.5 2.5"/>',
  挂断: both('<path d="M3.4 14.6c-1-1.1-.9-2.8.2-3.8C5.9 8.8 8.8 7.75 12 7.75s6.1 1.05 8.4 3.05c1.1 1 1.2 2.7.2 3.8l-.9 1c-.5.5-1.3.7-1.9.3l-2.2-1.1c-.5-.3-.9-.8-.9-1.4v-1.5a9 9 0 0 0-5.4 0v1.5c0 .6-.4 1.1-.9 1.4l-2.2 1.1c-.6.4-1.4.2-1.9-.3z"/>'),
  文字频道: '<path class="duo" d="M9 9h6.4l-1 6H8z"/><path d="M9.75 4l-2 16M16.25 4l-2 16M4.75 9h15.5M3.75 15h15.5"/>',
  置顶: both('<path d="M9.5 3.75h5l-.75 6 3 2.75v1.75h-9.5V12.5l3-2.75z"/>') + '<path d="M12 14.25v6"/>',
  加: '<path d="M12 5v14M5 12h14"/>',
  搜索: both('<circle cx="10.75" cy="10.75" r="6.5"/>') + '<path d="M15.5 15.5l4.75 4.75"/>',
  频道: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  播放: both('<path d="M8 5.25v13.5a.75.75 0 0 0 1.15.63l10.4-6.75a.75.75 0 0 0 0-1.26L9.15 4.62A.75.75 0 0 0 8 5.25z"/>'),
  进场: both('<path d="M13.25 3.75h4.5a2 2 0 0 1 2 2v12.5a2 2 0 0 1-2 2h-4.5z"/>') + '<path d="M3.75 12h9M9.25 8.25L13 12l-3.75 3.75"/>',
  改名: both('<path d="M4.25 19.75l.9-4.1L16.1 4.7a1.8 1.8 0 0 1 2.55 0l.65.65a1.8 1.8 0 0 1 0 2.55L8.35 18.85z"/>') + '<path d="M14 6.8l3.2 3.2"/>',
  删掉: both('<path d="M6 7.25l.9 11.2a2 2 0 0 0 2 1.8h6.2a2 2 0 0 0 2-1.8L18 7.25z"/>') + '<path d="M4 7.25h16M9.25 7V5.25a1.5 1.5 0 0 1 1.5-1.5h2.5a1.5 1.5 0 0 1 1.5 1.5V7"/>',
  // 音效
  声音: both('<rect x="9.75" y="4" width="4.5" height="16" rx="2.25"/>') + '<path d="M5 9.5v5M19 9.5v5"/>',
  登场: both('<path d="M4 9.75h4l8.75-4.5v13.5L8 14.25H4z"/>') + '<path d="M7.5 14.5l1.25 5h2.5l-1-4.25M19.75 10v4"/>',
  漂亮: both('<path d="M12 3.75l2.45 5.2 5.55.75-4.05 3.9 1 5.65L12 16.5l-4.95 2.75 1-5.65L4 9.7l5.55-.75z"/>'),
  完了: both('<circle cx="12" cy="12" r="8.25"/>') + '<path d="M8.5 16.25c1.9-2.2 5.1-2.2 7 0M8.75 9.5v.5M15.25 9.5v.5"/>',
  冷场: '<path d="M12 3.5v17M4.65 7.75l14.7 8.5M19.35 7.75l-14.7 8.5M9.75 4.75L12 7l2.25-2.25M9.75 19.25L12 17l2.25 2.25"/>',
  鼓掌: both('<path d="M7.6 12.2l4.9-4.9a1.35 1.35 0 0 1 1.9 1.9l4.1-.1a1.4 1.4 0 0 1 1 2.35l-5.9 6.4a5 5 0 0 1-7.1.2 4.6 4.6 0 0 1 1.1-5.85z"/>') + '<path d="M6.75 3.75l.9 2.4M3.5 7.25l2.4.9M11.5 3.25l-.4 2"/>',
  倒数: both('<circle cx="12" cy="13.25" r="7"/>') + '<path d="M12 9.5v3.75l2.25 1.5M9.75 3.25h4.5M12 3.25v3"/>',
  语音频道: both('<path d="M3.75 9.25h3.5L12 5v14l-4.75-4.25h-3.5z"/>') + '<path d="M15.5 9.25a4 4 0 0 1 0 5.5M18.25 6.5a7.75 7.75 0 0 1 0 11"/>',
};
const icon = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;


/* 徽章：12 格 */
const badges = {
  声波: '<path d="M1.5 5v2M4.5 2.75v6.5M7.5 1.25v9.5M10.5 4.25v3.5"/>',
  星标: '<path d="M6 .5c.5 3.4 2.1 5 5.5 5.5C8.1 6.5 6.5 8.1 6 11.5 5.5 8.1 3.9 6.5.5 6 3.9 5.5 5.5 3.9 6 .5z" fill="currentColor" stroke="none"/>',
  半圆: '<path d="M6 1.25a4.75 4.75 0 0 1 0 9.5z" fill="currentColor"/><circle cx="6" cy="6" r="4.75"/>',
  斜线: '<path d="M1.25 10.75l9.5-9.5M1.25 5.25l4-4M6.75 10.75l4-4"/>',
};
const badge = name => `<svg class="badge" viewBox="0 0 12 12" aria-hidden="true">${badges[name]}</svg>`;

/* 按钮：开关时换图标和颜色 */
const key = (name, cls = '') => { const b = el('button', 'ib dock ' + cls, icon(name)); b.type = 'button'; b.setAttribute('aria-label', name); return b; };
const flip = (b, on, state, glyph) => { b.classList.toggle(state, on); b.setAttribute('aria-pressed', on); b.innerHTML = icon(glyph); };
const micKeys = []; // 一页上可以有几个麦克风按钮，都是同一个开关
function micKey() {
  const b = key('闭麦'); micKeys.push(b); b.onclick = () => mute(!voice.muted); flip(b, voice.muted, 'is-off', voice.muted ? '闭麦' : '麦克风');
  return b;
}
function mute(on) { voice.mute(on); for (const b of micKeys) flip(b, on, 'is-off', on ? '闭麦' : '麦克风'); document.dispatchEvent(new Event('mute')); }

/* 几选一。改 aria-pressed 之前记住底色在哪，改完让它从那里弹到新的位置 */
function slide(box, on) {
  const lit = () => box.querySelector('[aria-pressed=true]'), a = lit()?.getBoundingClientRect();
  for (const b of box.children) b.setAttribute('aria-pressed', on(b));
  const b = lit()?.getBoundingClientRect();
  if (still || !a || !b || (a.x === b.x && a.y === b.y)) return;
  lit().animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)`, width: a.width + 'px', height: a.height + 'px' }, { transform: 'none', width: b.width + 'px', height: b.height + 'px' }],
    { duration: 320, easing: 'cubic-bezier(.3, 1.35, .5, 1)', pseudoElement: '::before' });
}

/* 头像框的名字和说明 */
const frameNames = {
  pulse: ['声脉冲', 'PULSE', '越响，圈扩得越远'],
  orbit: ['轨微光', 'ORBIT', '越响，光点转得越快'],
  prism: ['棱镜边', 'PRISM', '越响，折射转得越多'],
  dots: ['点阵环', 'DOTS', '越响，亮的点越多'],
  ticks: ['刻度', 'TICKS', '越响，刻度越长'],
  gauge: ['仪表', 'GAUGE', '越响，弧走得越高'],
  corners: ['取景框', 'CORNERS', '越响，四个角让得越开'],
  eclipse: ['日蚀', 'ECLIPSE', '越响，月牙露得越多'],
  twin: ['双环', 'TWIN', '越响，外圈散得越开'],
  gmt: ['昼夜圈', 'GMT', '越响，昼夜转得越多'],
  aurora: ['极光', 'AURORA', '越响，光晕越宽'],
  signal: ['信号', 'SIGNAL', '越响，亮的弧越多'],
};

/* 试声台：麦克风、测试声滑块、声纹、分贝。say 是下面写提示的那一行 */
function bench(box, say) {
  box.classList.add('console');
  box.innerHTML = `<button type="button" class="word" id="mic" aria-pressed="false">接入麦克风</button><span class="rule"></span>
    <label class="slide"><span>测试声</span><input type="range" id="amount" min="0" max="100" value="0"><output id="percent">0</output></label>
    <div class="swap picks" role="group" aria-label="测试声的种类"><button type="button" data-kind="speech" aria-pressed="true">说话</button><button type="button" data-kind="tone" aria-pressed="false">恒定音</button></div>
    <span class="rule"></span><canvas id="wave" aria-hidden="true"></canvas><output id="db">静音</output>`;
  const q = s => box.querySelector(s), kinds = box.querySelectorAll('[data-kind]'), m = micKey(), hint = say.textContent;
  m.id = 'mute'; box.prepend(m);
  const tell = (words, wrong) => { say.textContent = words; say.classList.toggle('wrong', !!wrong); };
  q('#amount').oninput = e => { const v = +e.target.value; e.target.style.setProperty('--v', v); q('#percent').textContent = v; voice.slide(v / 100); };
  kinds.forEach(b => { b.onclick = () => { voice.source(b.dataset.kind); slide(b.parentNode, x => x === b); }; });
  q('#mic').onclick = async e => {
    const b = e.currentTarget, on = !voice.mic; b.disabled = true;
    try { await voice.listen(on); tell(on ? '麦克风已接入。声音只在这个页面里算音量，不外放，不上传。' : hint); }
    catch (err) { tell(err.name === 'NotAllowedError' ? '浏览器没有允许使用麦克风。点地址栏左边的图标可以打开。' : '没有找到能用的麦克风。', true); }
    b.disabled = false; b.setAttribute('aria-pressed', !!voice.mic); b.textContent = voice.mic ? '断开麦克风' : '接入麦克风';
  };
  live.push(() => { drawWave(q('#wave'), 25); q('#db').textContent = voice.muted ? '已闭麦' : voice.level ? Math.round(voice.db) + ' dB' : '静音'; });
}

/* 每帧读一次声音，再画 live 里的所有东西 */
let before = performance.now();
requestAnimationFrame(function tick(now) {
  const dt = Math.min(.1, (now - before) / 1000); before = now;
  voice.read(dt);
  for (const draw of live) draw(dt);
  requestAnimationFrame(tick);
});
