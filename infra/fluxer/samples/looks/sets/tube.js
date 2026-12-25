// 霓虹 A 灯管。一根真的霓虹灯管，手弯的，绕头像一圈半；氖气本来的橙红，里面烧得发白。
export default ({ svg, n, at }) => {
  const ink = '#17110f', paper = '#fff1e6', neon = '#ff4b2b', deep = '#c42a14';
  const line = pts => 'M' + pts.map(p => p.map(n).join(' ')).join('L');
  const blur = `<filter id='b' x='-30%' y='-30%' width='160%' height='160%'><feGaussianBlur stdDeviation='1.2'/></filter>`;
  // 一根管子：墙上的影子、散在空气里的光、玻璃、烧着的气、最亮的芯，玻璃上再反一条窄光。dark 是涂黑的几段
  const tube = (pts, w, dark, clips) => {
    const d = line(pts), side = (p, i, k) => { const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay); return [p[0] + k * (by - ay) / l, p[1] - k * (bx - ax) / l]; };
    const shine = line(pts.map((p, i) => side(p, i, w * .3)));
    const ends = dark.map(([a, b]) => { const q = pts.slice(a, b), e = q.map((p, i) => side(p, a + i, w * .26)); return `<path d='${line(q)}' stroke='#1c1b1e' stroke-width='${n(w * 1.12)}'/><path d='${line(e)}' stroke='#6d6a70' stroke-width='${n(w * .16)}'/>`; }).join('');
    const hold = clips.map(i => { const [x, y] = side(pts[i], i, w * .95), [X, Y] = side(pts[i], i, -w * .95); return `<path d='M${n(x)} ${n(y)}L${n(X)} ${n(Y)}' stroke='#8d9096' stroke-width='${n(w * .42)}'/><path d='M${n(x)} ${n(y)}L${n(X)} ${n(Y)}' stroke='#e9ebee' stroke-width='${n(w * .12)}'/>`; }).join('');
    return `<defs>${blur}</defs><g stroke-linecap='round' stroke-linejoin='round'><path d='${d}' stroke='#000' stroke-width='${w}' opacity='.35' filter='url(#b)' transform='translate(.6 1.3)'/><path d='${d}' stroke='${neon}' stroke-width='${n(w * 2.5)}' opacity='.4' filter='url(#b)'/><path d='${d}' stroke='${deep}' stroke-width='${w}'/><path d='${d}' stroke='${neon}' stroke-width='${n(w * .78)}'/><path d='${d}' stroke='#ff9a6c' stroke-width='${n(w * .5)}'/><path d='${d}' stroke='#fff4e2' stroke-width='${n(w * .24)}'/><path d='${shine}' stroke='#fff' stroke-width='${n(w * .1)}' opacity='.75'/>${ends}${hold}</g>`;
  };
  const N = 130, coil = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = (-68 + 520 * t) * Math.PI / 180, r = 26.6 - 4.6 * t ** .9 + .4 * Math.sin(t * 9); return [r * Math.cos(a), r * Math.sin(a)]; });
  const word = [...Array.from({ length: 40 }, (_, i) => { const t = i / 40; return [56 + 47 * t, 33 - 11 * (1 - t) ** 1.2 * (1 + .55 * Math.sin(t * 9))]; }), ...Array.from({ length: 61 }, (_, i) => { const a = (90 - i * 6) * Math.PI / 180, r = 13 + i * .024; return [103 + r * Math.cos(a), 20 + r * Math.sin(a)]; }), [112, 34.6], [124, 34.6]];
  return {
    name: '灯管', note: '一根手弯的霓虹灯管，绕头像一圈半', ink, paper,
    colors: { [ink]: '涂黑的管头', [paper]: '灯芯', [neon]: '氖橙红' }, motifs: {},
    ease: 'cubic-bezier(.5,0,.3,1)', time: 2, move: '像真的灯管：暗着的管子慢慢烧亮，不闪',
    frame: { under: true, back: svg(64, 64, at(tube(coil, 2.3, [[0, 6], [N - 5, N + 1]], [28, 62, 97]))), front: svg(64, 64, ''), from: ['opacity:.15', 'opacity:0'] },
    plate: { wide: 1.75, dark: svg(120, 40, tube(word, 2.4, [[0, 5]], [22, 72])), badge: neon },
  };
};
