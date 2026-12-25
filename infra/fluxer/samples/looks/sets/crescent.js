// 帅气 B 月刃。一把弯成残月的刀，刀背贴着头像的圆，刃口朝外；刃纹像一层雾，刀背上嵌一线金。
export default ({ svg, n, at }) => {
  const ink = '#0f1216', paper = '#eef1f4', gold = '#d9a441';
  // 刀的横截面从刀背 0 到刃口 1。p(t, f) 给出刀身上一点，t 从刀尾到刀尖
  const blade = (p, id, [x1, y1, x2, y2], fog = .72, N = 60) => {
    const row = (f, from = 0, to = N) => Array.from({ length: to - from + 1 }, (_, i) => p((from + i) / N, typeof f === 'function' ? f((from + i) / N) : f).map(n).join(' '));
    const face = (a, b) => `M${[...row(a), ...row(b).reverse()].join('L')}z`;
    const metal = (k, stops) => `<linearGradient id='${id}${k}' gradientUnits='userSpaceOnUse' x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}'>${stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')}</linearGradient>`;
    if (id === 'gold') return `<path d='M${[...row(.15, 8, N - 12), ...row(t => .15 + .055 * Math.sin(Math.PI * (t * N - 8) / (N - 20)), 8, N - 12).reverse()].join('L')}z' fill='${gold}'/>`; // 嵌的那一线金，单独一层
    // 刃纹：几个快慢不同的波叠起来，再错开三层，边就化开了。铭牌上往刃口挪，徽章才落在暗的刀身上
    const mist = d => t => fog + d + .035 * Math.sin(t * 61) + .03 * Math.sin(t * 97 + 1) + .02 * Math.sin(t * 23);
    return `<defs>${metal('a', [[0, '#0c0f13'], [.2, '#4a5563'], [.3, '#11151a'], [.52, '#1c222a'], [.62, '#7d8a98'], [.68, '#1a2028'], [1, '#0c0f13']])}${metal('b', [[0, '#39434f'], [.18, '#8a97a5'], [.3, '#2c353f'], [.55, '#4b5764'], [.66, '#aab5c0'], [.74, '#3a444f'], [1, '#2a323b']])}${metal('c', [[0, '#9fabb7'], [.2, '#fff'], [.34, '#a3afbb'], [.55, '#c9d1d9'], [.68, '#fff'], [.8, '#b2bdc8'], [1, '#8f9ca9']])}</defs>`
      + `<path d='${face(0, 1)}' fill='url(#${id}b)'/><path d='${face(0, .36)}' fill='url(#${id}a)'/>${[-.1, -.05, 0].map((d, i) => `<path d='${face(mist(d), 1)}' fill='url(#${id}c)' opacity='${[.25, .4, .9][i]}'/>`).join('')}`
      + `<path d='${face(.345, .385)}' fill='url(#${id}c)'/><path d='${face(.94, 1)}' fill='#fff'/><path d='M${row(1).join('L')}' stroke='#7f8c99' stroke-width='.2'/><path d='${face(-.02, .02)}' fill='url(#${id}b)'/>`;
  };
  const moon = (t, f) => { const a = (12 + 283 * t) * Math.PI / 180, r = 20.3 + f * 10.4 * Math.sin(Math.PI * t ** 1.05) ** .85 + 1.6 * t ** 12; return [r * Math.cos(a), r * Math.sin(a)]; };
  const sweep = (t, f) => { const a = (-60 - 77 * t) * Math.PI / 180, r = 80 - (1 - f) * 27 * (1 - t ** 2.2) ** .8; return [112 + r * Math.cos(a), 89 + r * Math.sin(a)]; };
  return {
    name: '月刃', note: '一把弯成残月的刀，刃口朝外', ink, paper,
    colors: { [ink]: '刀背', [paper]: '刃光', '#8a97a5': '钢', [gold]: '嵌金' }, motifs: {},
    ease: 'cubic-bezier(.2,.7,.15,1)', time: 2, move: '刀身先转进来，金线随后走完一圈',
    frame: { under: true, back: svg(64, 64, at(blade(moon, 'a', [-26, -22, 20, 26]))), front: svg(64, 64, at(blade(moon, 'gold', []))), from: ['rotate:-50deg;opacity:0', 'rotate:-120deg;opacity:0'] },
    plate: { wide: 1.75, dark: svg(120, 40, blade(sweep, 'a', [56, 40, 122, 0], .87) + blade(sweep, 'gold', [])), badge: paper },
  };
};
