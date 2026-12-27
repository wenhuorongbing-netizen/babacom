'use strict';
/* 聊天主界面样板：你是阿哲，消息和人都是假的，声音是真的。
   只有你自己的头像框、声纹和列表置顶跟着声音走，别人的头像框不动。 */
const ME = '阿哲';

/* ---------- 频道和消息：[谁, 几分钟前, 内容…] ---------- */
const chats = {
  公告: { about: '重要的事放这里', list: [['小满', 2900, '周六晚上打排位，缺一个人，想来的说一声。'], ['老王', 1500, '新的音效板可以用了。每个人能存 8 个声音，30 秒里放 3 次。']] },
  闲聊: {
    about: '想到什么说什么', pinned: ['小满', '录像都放在“剪辑”频道，别发这里，会被聊天冲掉。'],
    list: [
      ['小雨', 192, '圣诞市场今天最后一天，人多到走不动', '给你们带了热红酒的杯子，一人一个'],
      ['Kevin', 187, '我要蓝色的'],
      ['老王', 96, '刚下班，外面在下雨，地铁里全是伞'],
      ['小满', 41, '昨晚那局我剪好了，三分钟，重点是老王掉进坑里那段', { video: '3:04' }],
      ['老王', 38, '那是战术'],
      ['阿哲', 37, { quote: ['老王', '那是战术'] }, '战术性掉坑'],
      ['Kevin', 12, '我先开着麦写作业，你们来了直接说话就行'],
      ['小雨', 3, '来了，等我拿个耳机'],
    ],
  },
  开黑: { about: '约人、报房间号', fresh: true, list: [['Kevin', 64, '今晚几个人？'], ['小雨', 60, '我可以，十分钟后上'], ['老王', 22, '我只看，不打']] },
  剪辑: { about: '录像和片段', list: [['小满', 43, '昨晚那局，完整版', { video: '3:04' }]] },
};
const clock = minutes => new Date(Date.now() - minutes * 60000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// 录像封面：一层层的山，灰度
function cover() {
  const c = el('canvas'), g = c.getContext('2d'), W = c.width = 720, H = c.height = 405;
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#9a9da3'); sky.addColorStop(1, '#c3c5c9'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let k = 5; k > 0; k--) {
    g.fillStyle = `hsl(220 4% ${8 + k * 10}%)`; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) g.lineTo(x, H * (.9 - k * .11 + .07 * Math.sin(x / W * (3 + k) * 1.7 + k * 1.9) + .015 * Math.sin(x / 23 + k)));
    g.lineTo(W, H); g.fill();
  }
  return c;
}
function piece(x) {
  if (typeof x === 'string') { const p = el('p'); p.textContent = x; return p; }
  if (x.quote) { const q = el('q'); q.textContent = `${x.quote[0]}：${x.quote[1]}`; return q; }
  const d = el('div', 'shot');
  if (x.video) d.append(cover(), el('i', '', icon('播放')), el('span', '', x.video)); else d.append(Object.assign(new Image(), { src: x.image, alt: '你放的图' }));
  return d;
}
function message([who, ago, ...body], last, fresh) {
  const more = last && last[0] === who && last[1] - ago < 5;
  const li = el('li', 'msg' + (more ? ' more' : '') + (fresh ? ' new-msg' : '')), d = el('div');
  li.append(avatar(who), d); d.append(el('b', '', who), el('time', '', clock(ago)), ...body.map(piece));
  return li;
}

let now = '闲聊';
const stream = $('#stream'), end = () => { stream.scrollTop = stream.scrollHeight; };
const go = (name, glyph, extra = '') => { const b = el('button', 'go', `${icon(glyph)}<span>${name}</span>${extra}`); b.type = 'button'; return b; };
function open(name) {
  now = name; const c = chats[name]; c.fresh = false;
  $('#texts').replaceChildren(...Object.keys(chats).map(n => {
    const b = go(n, '文字频道'); if (n === name) b.setAttribute('aria-current', 'page'); b.classList.toggle('new', !!chats[n].fresh);
    b.onclick = () => open(n); return b;
  }));
  $('h2').textContent = name; $('#top .cap').textContent = c.about; $('#text').placeholder = `发到 #${name}`;
  stream.replaceChildren(...c.list.map((m, i, all) => message(m, all[i - 1]))); end();
  pin(false); shut();
}
function say(...body) {
  const m = [ME, 0, ...body], { list } = chats[now]; stream.append(message(m, list.at(-1), true)); list.push(m); end();
}
$('#dock').onsubmit = e => { e.preventDefault(); const v = $('#text').value.trim(); if (v) { say(v); $('#text').value = ''; } };
$('#add').innerHTML = icon('加'); $('#add').onclick = () => $('#file').click();
$('#file').onchange = () => { const [f] = $('#file').files; if (f) say({ image: URL.createObjectURL(f) }); $('#file').value = ''; };

/* 置顶 */
function pin(on) {
  const p = chats[now].pinned; flip($('#pin'), on, 'is-on', '置顶'); $('#pinned').hidden = !on;
  if (on) { $('#pinned').innerHTML = `<small>${p ? p[0] + '说' : ''}</small><p>${p ? p[1] : '这个频道还没有置顶消息。'}</p>`; }
}
$('#pin').onclick = () => pin($('#pinned').hidden);

/* Ctrl K：打几个字，上下键选，回车就跳过去 */
const find = $('#find'), hits = $('#hits');
let picked = 0;
function pick(i) {
  const all = $$('.go', hits); picked = (i + all.length) % all.length || 0;
  all.forEach((b, k) => b.setAttribute('aria-selected', k === picked));
}
function list() {
  const q = $('#query').value.trim();
  hits.replaceChildren(...Object.keys(chats).filter(n => n.includes(q)).map((n, i) => {
    const b = go(n, '文字频道', `<small>${chats[n].about}</small><kbd>↵</kbd>`); b.tabIndex = -1; b.setAttribute('role', 'option');
    b.onclick = () => { find.close(); open(n); }; b.onmousemove = () => { if (picked !== i) pick(i); }; return b;
  }));
  if (hits.children.length) pick(0); else hits.append(el('li', 'cap', '没有这个频道'));
}
$('label', find).insertAdjacentHTML('afterbegin', icon('搜索'));
const jump = () => { pin(false); shut(); $('#query').value = ''; list(); find.showModal(); };
$('#query').oninput = list;
$('#query').onkeydown = e => {
  if (e.isComposing) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step) { e.preventDefault(); pick(picked + step); }
  if (e.key === 'Enter') $$('.go', hits)[picked]?.click();
};
$('#jump').onclick = jump;
find.onclick = e => { if (e.target === find) find.close(); };
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); find.open ? find.close() : jump(); } });

/* 手机上左右两栏是抽屉 */
const app = $('#app'), shut = () => app.classList.remove('show-left', 'show-right');
$('#menu').innerHTML = icon('频道'); $('#menu').onclick = () => app.classList.add('show-left');
$('#who').onclick = () => app.classList.add('show-right'); $('#shade').onclick = shut;

/* ---------- 语音 ---------- */
bench($('#bench'), $('#say'));
const wave = () => { const c = el('canvas'); c.setAttribute('aria-hidden', 'true'); return c; };
const room = go('开黑', '语音频道', '<small>3</small>'); room.setAttribute('aria-current', 'true');
$('#rooms').append(room, go('挂机', '语音频道'));
$('.self').append(avatar(ME, 40, 'pulse'), el('div', '', `<b>${ME}</b><small></small>`));
controls($('.keys'));
$('#who').append(avatar(ME, 32, 'pulse'), wave());

const talk = $('#talk'), me = person(ME, { kind: 'pulse', tint: gold, mark: '声波' });
$('.who', me).after(wave());
const order = [person('Kevin', { kind: 'orbit', hears: false, tint: cold, mark: '星标' }), person('小雨', { kind: 'prism', hears: false, tint: cold, mark: '半圆' }), me];
talk.append(...order);
$('#here').append(person('小满', { kind: 'dots', hears: false }));
$('#away').append(person('老王', { cls: 'away' }), person('大刘', { cls: 'away' }));
seconds.push(t => { $('#lasted').textContent = lasted(t); });

// 开口就排到最上面，停 1.2 秒后回到原位。位置变化用 150ms 滑过去
let heard = -Infinity, speaking = false;
function arrange(on) {
  speaking = on;
  const from = new Map(order.map(li => [li, li.offsetTop]));
  me.classList.toggle('talking', on);
  talk.append(...(on ? [me, ...order.filter(li => li !== me)] : order));
  if (!still) for (const li of order) li.animate({ transform: [`translateY(${from.get(li) - li.offsetTop}px)`, 'none'] }, { duration: 150, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
}
const status = $('.self small');
function mic() {
  $('#cabin').classList.toggle('muted', voice.muted); status.textContent = voice.muted ? '已闭麦' : '开黑，18 ms';
  me.classList.toggle('mute', voice.muted); $('.ico', me)?.remove(); if (voice.muted) me.insertAdjacentHTML('beforeend', icon('闭麦'));
}
document.addEventListener('mute', mic); mic();
const waves = [[$('#cabin > canvas'), 40], [$(':scope > canvas', me), 8], [$('#who > canvas'), 8]];
live.push(() => {
  if (voice.level > .06) heard = performance.now();
  const on = !voice.muted && performance.now() - heard < 1200;
  if (on !== speaking) arrange(on);
  for (const [c, bars] of waves) drawWave(c, bars);
});
open(now);
