import { limb } from '../brush.js';
// 动漫 A 狐尾。一条大狐尾绕着头像睡下，尾尖翘在左上角；右上两点狐火。
export default ({ svg, n, on, at }) => {
  const ink = '#2a1712', paper = '#fbeedb', rust = '#d65f28', dusk = '#8a3416', fire = '#7cc4ff';
  let seed;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // 尾巴的中线，keys 是 [t, x, y, 半宽]，t 从根到尖。返回一点、朝受光那边的方向、半宽
  const spine = keys => {
    const p = (t, j) => { const i = Math.max(1, keys.findIndex(k => k[0] >= t)), [a, b] = [keys[i - 1], keys[i]], [z, c] = [keys[i - 2] || a, keys[i + 1] || b], u = (t - a[0]) / (b[0] - a[0]); return .5 * (2 * a[j] + (b[j] - z[j]) * u + (2 * z[j] - 5 * a[j] + 4 * b[j] - c[j]) * u * u + (3 * a[j] - z[j] - 3 * b[j] + c[j]) * u ** 3); };
    return t => { const s = Math.min(t, .985), dx = p(s + .01, 1) - p(s, 1), dy = p(s + .01, 2) - p(s, 2), d = Math.hypot(dx, dy); return [p(t, 1), p(t, 2), dy / d, -dx / d, Math.max(.1, p(t, 3))]; };
  };
  // 一层层的毛。每一绺两头尖，朝尾尖倒，靠边的往外撇；从尾尖往根上盖，尾尖那撮是白的。side 是受光的一侧
  const fur = (keys, side, s, from = .62) => {
    seed = s;
    const at = spine(keys);
    const lock = (t, v, len, w) => {
      const [x, y, a, b, h] = at(t), [X, Y, A, B, g] = at(Math.min(1, t + len)), [mx, my, ma, mb, mh] = at(Math.min(1, t + len * .45)), q = v * mh * .92;
      const r = v * h * .74, e = v * g * (1.02 + .16 * rnd()), pt = (x, y, a, b, d) => `${n(x + a * d * side)} ${n(y + b * d * side)}`;
      return `M${pt(x, y, a, b, r)}Q${pt(mx, my, ma, mb, q - w * 1.7)} ${pt(X, Y, A, B, e)}Q${pt(mx, my, ma, mb, q + w * 1.7)} ${pt(x, y, a, b, r)}z`;
    };
    const coat = Array.from({ length: 19 }, (_, i) => {
      const t = .92 - i * .051, tone = t > from + .05 * rnd() ? ['#cdb3a6', '#eedcc8', paper, '#fff'] : [dusk, '#b84b1e', rust, '#ef8d4a'];
      return [-1, -.38, .3, .95].map((v, j) => `<path d='${lock(Math.max(0, t + rnd() * .03), v, .17 + rnd() * .07, at(t)[4] * .3 + .25)}' fill='${tone[j]}'/>`).join('');
    }).join('');
    const thin = (count, start, v, spread, w) => Array.from({ length: count }, (_, i) => lock(start + i * .05, v + rnd() * spread, .11, w)).join('');
    const body = Array.from({ length: 25 }, (_, i) => { const [x, y, , , h] = at(i / 24); return [x, y, h * .86 * Math.min(1, i / 5)]; });
    return `<path d='${limb(body.slice(0, 17))}' fill='#b84b1e'/><path d='${limb(body.slice(13))}' fill='#eedcc8'/>${coat}<path d='${thin(14, .14, -.7, 1.4, .13)}' fill='${ink}' opacity='.35'/><path d='${thin(9, .3, .72, .3, .16)}' fill='#ffc794'/>`;
  };
  const curl = [[0, 8, 20.8, .3], [.15, 48, 23, 1.7], [.35, 100, 25.2, 3.9], [.55, 148, 25.9, 5.2], [.72, 192, 25.9, 5.2], [.86, 228, 26, 3.7], [.94, 250, 26.6, 2], [1, 268, 29, .2]].map(([t, a, r, h]) => [t, ...on(r, a).split(' ').map(Number), h]);
  // 狐火：底下最亮，往上散进空气里
  const glow = `<linearGradient id='f' x1='0' x2='0' y1='1' y2='0'><stop stop-color='#eaf6ff'/><stop offset='.4' stop-color='${fire}'/><stop offset='1' stop-color='${fire}' stop-opacity='.25'/></linearGradient>`;
  const flame = (x, y, s) => `<path transform='translate(${x} ${y}) scale(${s})' d='M0 6C-5 6-6 1-3.6-2C-1.8-4.3-2.4-7-4.4-10C.8-8.8 3.2-5.4 2-1.4C3.6-2.4 4.2-4.2 3.8-6.4C7-2.4 6.4 6 0 6z' fill='url(#f)'/>`;
  return {
    name: '狐尾', note: '一条大狐尾绕着头像睡下，尾尖翘起来', ink, paper,
    colors: { [ink]: '墨', [paper]: '尾尖的白', [rust]: '狐毛', [fire]: '狐火' }, motifs: {},
    ease: 'cubic-bezier(.3,.1,.2,1)', time: 2.4, move: '尾巴慢慢卷上来，狐火后到',
    frame: {
      under: true,
      back: svg(64, 64, at(fur(curl, 1, 7))),
      front: svg(64, 64, `<defs>${glow}</defs>` + at(flame(23.5, -17.5, .66) + flame(12.5, -27, .34))),
      from: ['rotate:-34deg;opacity:0', 'translate:-3% 7%;opacity:0'],
    },
    plate: { wide: 1.75, dark: svg(120, 40, fur([[0, 136, 40, 6], [.3, 117, 31, 13], [.55, 100, 23, 11.5], [.75, 83, 20, 8], [.9, 67, 23, 3.8], [1, 52, 29, .2]], -1, 5, .52)), badge: ink },
  };
};
