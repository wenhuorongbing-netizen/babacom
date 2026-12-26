'use strict';
/* 元素库这一页。图标、试声台在 parts.js，头像、时钟、成员行在 demo.js。 */
const token = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* 1、2 对比度从 tokens.css 现算 */
const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
$$('[data-on]').forEach(d => { d.textContent = ((lum(token(d.dataset.on)) + .05) / (lum(token('--bg-canvas')) + .05)).toFixed(1) + ':1'; });

seconds.push(now => { $('#lasted').textContent = lasted(now); });

/* 3 图标状态 */
for (const [name, glyph, state, note] of [['默认', '麦克风', '', '冷灰描边'], ['悬停', '麦克风', 'is-hover', '150ms 变亮'], ['激活', '麦克风', 'is-on', '钛金描边，填 15%'], ['闭麦', '闭麦', 'is-off', '红色斜杠，淡红底']])
  $('.states').append(el('div', '', `<span class="ib ${state}">${icon(glyph)}</span><h3>${name}</h3><p>${note}</p>`));
for (const [title, dock, set] of [['18px，语音控制栏', 'dock', ['麦克风', '耳机', '共享屏幕', '挂断']], ['16px，频道和成员列表', '', ['文字频道', '语音频道', '麦克风', '耳机']]]) {
  const off = { 麦克风: '闭麦', 耳机: '拒听', 挂断: '挂断' };
  $('.matrix').append(el('div', '', `<h3>${title}</h3><ul>` + [['默认', ''], ['悬停', 'is-hover'], ['激活', 'is-on'], ['警示', 'is-off']].map(([name, state]) =>
    `<li>${name}</li>` + set.map(g => { const s = state === 'is-off' ? off[g] : g === '挂断' && state === 'is-on' ? '' : g; return `<li>${s ? `<span class="ib ${dock} ${state}" title="${s}">${icon(s)}</span>` : ''}</li>`; }).join('')).join('') + '</ul>'));
}

controls($('#bar'));

/* 音效键：再点一次就停 */
const pads = Object.entries(starters).map(([name, make]) => {
  const b = el('button', 'pad', `${icon(name)}<span>${name}</span><small></small>`), pad = { b };
  make().then(buffer => { pad.buffer = buffer; $('small', b).textContent = buffer.duration.toFixed(1) + ' 秒'; });
  b.onclick = async () => {
    if (pad.node) return pad.node.stop();
    if (!pad.buffer) return;
    await voice.open(); if (pad.node) return;
    const node = pad.node = new AudioBufferSourceNode(voice.ctx, { buffer: pad.buffer });
    pad.at = voice.ctx.currentTime; b.classList.add('playing');
    node.connect(voice.ctx.destination); node.start();
    node.onended = () => { pad.node = null; b.classList.remove('playing'); b.style.removeProperty('--p'); };
  };
  $('#pads').append(b); return pad;
});

/* 4 试声台和头像框 */
bench($('.console'), $('#say'));
for (const [who, kind] of [['阿哲', 'pulse'], ['Kevin', 'orbit'], ['小雨', 'prism'], ['小满', 'dots']]) {
  const [name, latin, note] = frameNames[kind];
  const d = el('div'), s = el('div', 'small');
  s.append(avatar(who, 40, kind), avatar(who, 32, kind), el('span', '', '40px'), el('span', '', '32px'));
  d.append(avatar(who, 112, kind), el('h3', '', `${name} · ${latin}`), el('p', '', note), s); $('.four').append(d);
}

/* 5 铭牌 */
for (const [who, o] of [['Kevin', { cls: 'talking', kind: 'pulse', tint: gold, mark: '声波' }], ['阿哲', { tint: cold, mark: '星标' }], ['小雨', { tint: cold, mark: '半圆' }], ['小满'], ['老王', { cls: 'away' }], ['大刘', { cls: 'away' }]])
  $('.people').append(person(who, o));
const wave = el('canvas'); $('.talking .who').after(wave);
for (const name in badges) $('.badges').append(el('li', '', badge(name) + badge(name) + name));
live.push(() => {
  drawWave(wave, 8);
  for (const p of pads) if (p.node) p.b.style.setProperty('--p', Math.min(1, (voice.ctx.currentTime - p.at) / p.buffer.duration));
});
