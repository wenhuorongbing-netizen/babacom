'use strict';
/* 声音管线，和用它驱动的声纹、头像框。
   真实麦克风 ─┐
               ├→ gate（闭麦时为 0）→ AnalyserNode → level、bands → 声纹和头像框
   测试声 → 滑块 ┘
   画面只读 AnalyserNode，不知道声音从哪来。声音不外放、不上传、不保存。 */
const FLOOR = -50, SPAN = 35; // -50 dB 以下算没说话，-15 dB 算最响
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches; // 系统里关了动效

const voice = {
  level: 0,                     // 现在有多响，0 到 1
  trail: 0,                     // 慢半拍的 level，给外圈涟漪用
  db: -Infinity,
  bands: new Float32Array(16),  // 180 Hz 到 5 kHz
  muted: false, mic: null, kind: 'speech', amount: 0,

  // 浏览器要求先有点击才能开声音，所以第一次操作时才建
  open() {
    if (this.ctx) return this.ctx.resume();
    const c = this.ctx = new AudioContext();
    this.gate = new GainNode(c, { gain: this.muted ? 0 : 1 });
    this.meter = new AnalyserNode(c, { fftSize: 2048, smoothingTimeConstant: .55 });
    this.test = new GainNode(c, { gain: 0 });
    this.test.connect(this.gate).connect(this.meter).connect(new GainNode(c, { gain: 0 })).connect(c.destination);
    this.wave = new Float32Array(2048); this.freq = new Float32Array(1024);
    this.source(this.kind);
    return c.resume();
  },
  // 测试声：speech 是合成的说话声，tone 是音量不变的正弦波
  source(kind) {
    this.kind = kind;
    if (!this.ctx) return;
    this.playing?.stop();
    this.playing = kind === 'tone' ? new OscillatorNode(this.ctx, { frequency: 440 }) : new AudioBufferSourceNode(this.ctx, { buffer: speech(), loop: true });
    // 正弦波的有效值是 0.707，补到 1，滑块读数才等于 level
    this.playing.connect(new GainNode(this.ctx, { gain: kind === 'tone' ? Math.SQRT2 : 1 })).connect(this.test);
    this.playing.start();
  },
  slide(v) {
    this.amount = v; this.open();
    this.test.gain.setTargetAtTime(v ? 10 ** ((FLOOR + SPAN * v) / 20) : 0, this.ctx.currentTime, .015);
  },
  mute(on) {
    this.muted = on;
    this.gate?.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, .01);
  },
  async listen(on) {
    if (!on) { this.mic?.getTracks().forEach(t => t.stop()); this.input?.disconnect(); this.mic = this.input = null; return; }
    this.open();
    this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.input = new MediaStreamAudioSourceNode(this.ctx, { mediaStream: this.mic });
    this.input.connect(this.gate);
  },
  // 每帧读一次
  read(dt) {
    let want = 0;
    if (this.meter) {
      this.meter.getFloatTimeDomainData(this.wave);
      let sum = 0; for (const x of this.wave) sum += x * x;
      this.db = 10 * Math.log10(sum / this.wave.length);
      want = clamp((this.db - FLOOR) / SPAN);
      this.meter.getFloatFrequencyData(this.freq);
      const hz = this.ctx.sampleRate / 2048, n = this.bands.length;
      for (let i = 0; i < n; i++) {
        const lo = 180 * 28 ** ((i - .5) / n), hi = 180 * 28 ** ((i + 1.5) / n);
        let top = -200; for (let k = Math.floor(lo / hz); k <= hi / hz; k++) top = Math.max(top, this.freq[k]);
        // 高频天生弱，每高一个八度补 5 dB
        this.bands[i] = clamp((top + 5 * Math.log2(Math.max(1, lo / 300)) + 74) / 60) * clamp(want * 4) * (1 - .4 * i / n);
      }
    }
    const ease = (from, to, s) => from + (to - from) * (1 - Math.exp(-dt / s));
    this.level = ease(this.level, want, want > this.level ? .025 : .09);
    this.trail = ease(this.trail, this.level, .16);
    if (!want && this.level < .004) this.level = 0;
    if (!this.level && this.trail < .004) this.trail = 0;
  },
};

/* 合成 7 秒说话声：基频会起伏的谐波，套两个共振峰，按音节断开 */
let spoken;
function speech() {
  if (spoken) return spoken;
  const rate = 16000, d = new Float32Array(rate * 7);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let at = .1, left = 5; at < 6.6;) {
    const len = .11 + rnd() * .15, f0 = 125 + rnd() * 60, a = 350 + rnd() * 500, b = 1100 + rnd() * 1200, loud = .45 + rnd() * .55;
    const amp = Array.from({ length: 22 }, (_, h) => { const f = f0 * (h + 1); return Math.exp(-(((f - a) / 220) ** 2)) + .5 * Math.exp(-(((f - b) / 320) ** 2)) + .06; });
    for (let i = 0, n = Math.floor(len * rate), p = 0, s = Math.floor(at * rate); i < n && s + i < d.length; i++) {
      p += 2 * Math.PI * f0 * (1 - .12 * i / n) / rate;
      let v = 0; for (let h = 0; h < 22; h++) v += amp[h] * Math.sin(p * (h + 1));
      d[s + i] += v * loud * Math.sin(Math.PI * i / n) ** .6;
    }
    at += len + .02 + rnd() * .05;
    if (!--left) { at += .3 + rnd() * .4; left = 4 + Math.floor(rnd() * 5); }
  }
  let top = 0; const win = 640;
  for (let i = 0; i + win < d.length; i += win / 2) { let s = 0; for (let k = 0; k < win; k++) s += d[i + k] ** 2; top = Math.max(top, Math.sqrt(s / win)); }
  for (let i = 0; i < d.length; i++) d[i] /= top;
  spoken = new AudioBuffer({ length: d.length, sampleRate: rate }); spoken.copyToChannel(d, 0);
  return spoken;
}

/* 声纹条：2px 圆头细条，低频在中间。没声音时收成一排小点。
   每根上面有一颗峰值点：声音冲高时马上顶上去，停 120 ms，再带阻尼落回来，并进那排小点里 */
const HOLD = 120, FALL = 7, DRAG = 3.5; // 毫秒；每秒加速、每秒阻尼，单位是满格
function drawWave(canvas, bars, tall = t => voice.bands[Math.round(t * (voice.bands.length - 1) * .8)]) {
  const r = devicePixelRatio, w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return;
  if (canvas.width !== Math.round(w * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  const g = canvas.getContext('2d'), step = (w - 2) / (bars - 1), mid = (bars - 1) / 2;
  const dots = !still && h >= 24, full = h / 2 - (dots ? Math.max(6, h * .12) : 1); // 矮的画布放不下峰值点
  const now = performance.now(), dt = Math.min(.1, (now - (canvas.drawn ?? now)) / 1000); canvas.drawn = now;
  if (canvas.peaks?.length !== bars) canvas.peaks = Array.from({ length: bars }, () => ({ at: 0, speed: 0, until: 0 }));
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  g.lineWidth = 2; g.lineCap = 'round';
  const css = getComputedStyle(document.documentElement), hot = css.getPropertyValue('--accent-titanium'), cold = css.getPropertyValue('--text-muted');
  for (let i = 0; i < bars; i++) {
    const high = tall(Math.abs(i - mid) / mid), y = high * full, x = 1 + i * step;
    g.strokeStyle = y > .5 ? hot : cold; g.globalAlpha = dots && y > .5 ? .6 : 1;
    g.beginPath(); g.moveTo(x, h / 2 - y); g.lineTo(x, h / 2 + y + .01); g.stroke();
    if (!dots) continue;
    const p = canvas.peaks[i];
    if (high >= p.at) Object.assign(p, { at: high, speed: 0, until: now + HOLD });
    else if (now > p.until) { p.speed = (p.speed + FALL * dt) * Math.exp(-DRAG * dt); p.at = Math.max(high, p.at - p.speed * dt); }
    const up = p.at * full; if (up < .5) continue;
    g.globalAlpha = clamp(up / 3); g.fillStyle = hot;
    g.beginPath(); g.arc(x, h / 2 - up - Math.min(4, up), 1, 0, 7); g.fill();
  }
}

/* 头像框。每款给一段 SVG 和一个 draw(元素, 每帧秒数)。线宽都不超过 2px。under：画在头像下面。没有 svg 的用 frames.css 里同名的一层 */
const soft = (id, from) => `<radialGradient id="${id}"><stop offset="${from}" stop-color="var(--accent-titanium)"/><stop offset="1" stop-color="var(--accent-titanium)" stop-opacity="0"/></radialGradient>`; // 边缘散开，没有硬边
// 圆上的一段或几段。dash 用角度写，从 turn 度开始
const part = (R, r, color, width, dash, turn = 0) => circle(R, r, `stroke="${color}" stroke-width="${width}" pathLength="360" stroke-dasharray="${dash}" transform="rotate(${turn} ${R} ${R})"`);
const circle = (R, r, rest = '') => `<circle cx="${R}" cy="${R}" r="${r}" ${rest}/>`;
const frames = {
  // 半径和透明度跟音量走，透明度 0.1 到 0.45，闭嘴归零
  pulse: {
    under: true,
    svg: R => soft('soft-wave', .55) + circle(R, R - .5, 'class="wave"') + circle(R, R - .5, 'class="wave"') + circle(R, R - .5, 'class="ring"'),
    draw(e, dt, v) {
      const [out, near] = e.querySelectorAll('.wave');
      for (const [c, x, far, thin] of [[near, v.level, .26, 1], [out, v.trail, .55, .6]]) {
        c.style.transform = `scale(${1 + x * far})`;
        c.style.opacity = (.1 + .35 * x) * thin * clamp(x / .05);
      }
    },
  },
  // 光点停在断口里，说话越响转得越快，闭嘴就停
  orbit: {
    svg(R) {
      const r = R - .5, len = 2 * Math.PI * r, gap = len * .13;
      return `${soft('soft-spot', 0)}<g class="turn">${circle(R, r, `class="ring" stroke-dasharray="${len - gap} ${gap}" transform="rotate(${-90 + 360 * .065} ${R} ${R})"`)}<circle class="aura" cx="${R}" cy=".5" r="${R > 40 ? 9 : 6}"/><circle class="spot" cx="${R}" cy=".5" r="${R > 40 ? 2 : 1.6}"/></g>`;
    },
    draw(e, dt, v) {
      if (!still) e.angle = (e.angle ?? .7) + v.level * 5.5 * dt;
      e.querySelector('.turn').style.transform = `rotate(${e.angle ?? .7}rad)`;
      e.querySelector('.aura').style.opacity = .35 + .65 * v.level;
    },
  },
  // 折射角和亮度跟音量走
  prism: {
    draw(e, dt, v) {
      const p = e.querySelector('.prism');
      p.style.opacity = .6 + .4 * v.level;
      if (!still) p.style.transform = `rotate(${v.trail * 150}deg)`;
    },
  },
  // 24 颗点，从最下面往上，左右一起亮
  dots: {
    svg: R => Array.from({ length: 24 }, (_, i) => {
      const a = i / 24 * 2 * Math.PI, rank = i <= 12 ? i * 2 : (24 - i) * 2 - 1; // 0 在最下面
      return `<circle class="dot" data-rank="${Math.min(23, rank)}" cx="${(R - Math.sin(a) * (R - 1)).toFixed(2)}" cy="${(R + Math.cos(a) * (R - 1)).toFixed(2)}" r="${R > 40 ? 1.75 : 1.1}"/>`;
    }).join(''),
    draw(e, dt, v) {
      for (const d of e.dots ??= [...e.querySelectorAll('.dot')]) {
        const x = clamp(v.level * 24 - d.dataset.rank);
        d.style.fill = x ? 'var(--accent-titanium)' : ''; d.style.opacity = x ? .3 + .7 * x : '';
      }
    },
  },
  // 刻度跟着音量变长
  ticks: {
    svg: R => part(R, R, '#8b909a', 1.2, '2 8', -91) + part(R, R, '#f3f4f6', 2.4, '3 87', -91.5),
    draw(e, dt, v) {
      const R = e.querySelector('svg').viewBox.baseVal.width / 2;
      e.querySelectorAll('circle').forEach((c, i) => { const long = (i ? 2.6 : 1.2) + v.level * R * .16; c.setAttribute('stroke-width', long); c.setAttribute('r', R - 1.5 + long / 2); });
    },
  },
  // 指针从左下走到右下
  gauge: {
    svg: R => part(R, R - 1, '#636a76', 1, '270 90', 135) + part(R, R - 1, 'var(--accent-titanium)', 2, '0 360', 135),
    draw(e, dt, v) { e.querySelectorAll('circle')[1].setAttribute('stroke-dasharray', `${Math.max(6, 270 * v.level)} 360`); },
  },
  // 四个角标往外让开
  corners: {
    svg(R) { const w = R * 2 - 1, a = R * .4, b = R * .13; return `<path class="turn" fill="none" stroke="#f3f4f6" stroke-width="1.2" d="M1 ${a}V${1 + b}a${b} ${b} 0 0 1 ${b} ${-b}H${a}M${w + 1 - a} 1H${w - b}a${b} ${b} 0 0 1 ${b} ${b}V${a}M${w} ${w + 1 - a}V${w - b}a${b} ${b} 0 0 1 ${-b} ${b}H${w + 1 - a}M${a} ${w}H${1 + b}a${b} ${b} 0 0 1 ${-b} ${-b}V${w + 1 - a}"/>`; },
    draw(e, dt, v) { e.querySelector('.turn').style.transform = `scale(${1 + v.level * .16})`; },
  },
  // 头像后面的一片光，往左下露出来
  eclipse: {
    under: true,
    svg: R => `<g>${circle(R, R - (R > 40 ? 5 : 2), 'class="disc"')}</g>`,
    draw(e, dt, v) { const k = 1.2 + v.level * 6; e.querySelector('g').setAttribute('transform', `translate(${-k} ${k})`); e.querySelector('.disc').style.opacity = .7 + .3 * v.level; },
  },
  // 外圈的三段往外散开
  twin: {
    svg: R => circle(R, R - 2, 'class="ring"') + `<g class="turn">${part(R, R, 'var(--accent-titanium)', 1, '96 24', -48)}</g>`,
    draw(e, dt, v) { e.querySelector('.turn').style.transform = `scale(${1 + v.level * .18})`; },
  },
  // 昼和夜一起转
  gmt: {
    svg: R => `<g class="turn">${part(R, R - 1, '#e2b36a', 2, '176 184', 182)}${part(R, R - 1, '#4f6fae', 2, '176 184', 2)}</g>`,
    draw(e, dt, v) { e.querySelector('.turn').style.transform = still ? '' : `rotate(${v.trail * 180}deg)`; },
  },
  // 彩色的光晕变宽变亮
  aurora: {
    draw(e, dt, v) { const a = e.querySelector('.aurora'); a.style.opacity = .65 + .35 * v.level; a.style.setProperty('--wide', `${4 + v.trail * 12}px`); },
  },
  // 三道弧一道一道亮
  signal: {
    svg: R => [25, 19, 13].map((a, i) => part(R, R - 1 + i * R * .09, '#7fc4b4', R > 40 ? 2 : 1.3, `${a * 2} ${360 - a * 2}`, -45 - a)).join(''),
    draw(e, dt, v) { e.querySelectorAll('circle').forEach((c, i) => { c.style.opacity = .3 + .7 * clamp((v.level - i * .25) * 5); }); },
  },
};
const live = [];
// by：跟着谁的声音动，要有 level 和 trail。没有就是静止的
function frame(avatar, kind, size, by = voice) {
  const gap = size > 60 ? 7 : 3, R = size / 2 + gap, { svg, under } = frames[kind];
  avatar.style.setProperty('--g', gap + 'px');
  avatar.insertAdjacentHTML(under ? 'afterbegin' : 'beforeend', svg ? `<svg viewBox="0 0 ${R * 2} ${R * 2}" aria-hidden="true">${svg(R)}</svg>` : `<i class="${kind}"></i>`);
  const draw = dt => (avatar.isConnected ? frames[kind].draw(avatar, dt, by) : live.splice(live.indexOf(draw), 1));
  if (by) live.push(draw); else frames[kind].draw(avatar, 0, { level: 0, trail: 0 });
  return avatar;
}
