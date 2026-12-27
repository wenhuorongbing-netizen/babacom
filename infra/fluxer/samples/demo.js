'use strict';
/* 样板用的内容：灰度头像、双时区时钟、控制栏、成员行。元素库和聊天样板共用，正式页面不用。 */
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const wrap = x => x - Math.floor(x);

/* 徽章：12 格 */
const badges = {
  声波: '<path d="M1.5 5v2M4.5 2.75v6.5M7.5 1.25v9.5M10.5 4.25v3.5"/>',
  星标: '<path d="M6 .5c.5 3.4 2.1 5 5.5 5.5C8.1 6.5 6.5 8.1 6 11.5 5.5 8.1 3.9 6.5.5 6 3.9 5.5 5.5 3.9 6 .5z" fill="currentColor" stroke="none"/>',
  半圆: '<path d="M6 1.25a4.75 4.75 0 0 1 0 9.5z" fill="currentColor"/><circle cx="6" cy="6" r="4.75"/>',
  斜线: '<path d="M1.25 10.75l9.5-9.5M1.25 5.25l4-4M6.75 10.75l4-4"/>',
};
const badge = name => `<svg class="badge" viewBox="0 0 12 12" aria-hidden="true">${badges[name]}</svg>`;

/* 头像：灰度图，只用来看框的效果 */
const hill = (x, k) => .75 - k * .24 + .13 * Math.sin(x * (2.2 + k * .5) + k * 1.9);
const looks = {
  阿哲(x, y) { const d = Math.hypot(x, y - .1), z = Math.sqrt(Math.max(0, .3 - d * d)); return d < .548 ? .05 + .95 * Math.max(0, (-x * .62 - (y - .1) * .55 + z * .35) / .55) : .24 + .06 * y; },
  Kevin(x, y) { let v = .80 - (y + 1) * .12; for (let k = 5; k > 0; k--) if (y > hill(x, k)) v = .06 + k * .11 - (y - hill(x, k)) * .12; return v; },
  小雨(x, y) { const d = Math.hypot(x + .25, y + .3); return .40 + .30 * Math.sin(d * 17) * Math.exp(-d * .7) - d * .1; },
  小满(x, y) { return .16 + .62 * wrap(x * 2.1 + .55 * Math.sin(y * 2.3 + .6)) ** 1.7 * (1 - .3 * y); },
  老王(x, y) { if (y > .16) return .10 + .16 * Math.exp(-Math.abs(x) * 3) * (1.1 - y); return Math.hypot(x, y + .02) < .42 ? .83 - y * .25 : .36 + .16 * y; },
  大刘(x, y) { const d = Math.hypot(x, y); return .18 + .55 * (.5 + .5 * Math.cos(Math.atan2(y, x) * 2 + d * 3.2)) ** 2 * (1 - d * .4); },
};
const made = {}, SIZE = 224;
function face(who) {
  if (!made[who]) {
    const c = made[who] = el('canvas'), g = c.getContext('2d'), im = (c.width = c.height = SIZE, g.createImageData(SIZE, SIZE));
    for (let i = 0; i < SIZE * SIZE; i++) {
      let v = 0;
      for (const [a, b] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) v += clamp(looks[who]((i % SIZE + a) / SIZE * 2 - 1, (Math.floor(i / SIZE) + b) / SIZE * 2 - 1)) / 4;
      const n = v * 216 + (Math.random() - .5) * 5;
      im.data.set([n, n + 1, n + 4, 255], i * 4);
    }
    g.putImageData(im, 0, 0);
  }
  const c = el('canvas'); c.width = c.height = SIZE; c.setAttribute('aria-hidden', 'true');
  c.getContext('2d').drawImage(made[who], 0, 0);
  return c;
}
function avatar(who, size = 32, kind, hears = true) {
  const a = el('div', 'ava'); a.style.setProperty('--s', size + 'px'); a.append(face(who));
  return kind ? frame(a, kind, size, hears && voice) : a;
}

/* 双时区时钟，整秒刷新 */
const zones = [['中国', 'Asia/Shanghai'], ['德国', 'Europe/Berlin']];
$$('[data-clocks]').forEach(c => { c.innerHTML = zones.map(([name]) => `<div><span><i></i>${name}<small></small></span><b></b></div>`).join(''); });
const seconds = [now => $$('[data-clocks]').forEach(c => zones.forEach(([, timeZone], i) => {
  const d = c.children[i], time = now.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }), h = parseInt(time);
  d.classList.toggle('night', h < 7 || h >= 19);
  $('b', d).textContent = time; $('small', d).textContent = now.toLocaleDateString('zh-CN', { timeZone, weekday: 'short' });
}))];
const began = Date.now() - (3600 + 24 * 60 + 7) * 1000;
const lasted = now => [0, 1, 2].map(i => String(Math.floor((now - began) / 1000 / 60 ** (2 - i)) % (i ? 60 : 100)).padStart(2, '0')).join(':');
(function second() {
  const now = new Date(); for (const f of seconds) f(now);
  setTimeout(second, 1000 - now % 1000);
})();

/* 四个能点的控制键 */
function controls(bar) {
  const ear = key('耳机'), share = key('共享屏幕');
  ear.onclick = () => { const on = !ear.classList.contains('is-off'); flip(ear, on, 'is-off', on ? '拒听' : '耳机'); };
  share.onclick = () => flip(share, !share.classList.contains('is-on'), 'is-on', '共享屏幕');
  flip(ear, false, 'is-off', '耳机'); flip(share, false, 'is-on', '共享屏幕');
  bar.append(micKey(), ear, share, key('挂断', 'end'));
}

/* 成员行：头像、名字、右边的微光和徽章 */
const gold = 'var(--accent-titanium)', cold = 'var(--text-secondary)';
function person(who, { cls = '', kind, tint, mark, hears } = {}) {
  const li = el('li', cls); li.append(avatar(who, 32, kind, hears), el('span', 'who', who));
  if (mark) { li.style.setProperty('--c', tint); li.insertAdjacentHTML('beforeend', badge(mark)); }
  return li;
}
