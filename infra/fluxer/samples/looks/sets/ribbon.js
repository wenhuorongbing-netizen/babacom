// 动漫 B 红绫。一条长绸绕着头像飘，正面绯红，反面米白，两头剪成燕尾。
export default ({ svg, n, at }) => {
  const ink = '#2b1016', paper = '#fbf1e8', red = '#d8334f', deep = '#7d1230', light = '#ff9a98';
  // 绸子：中线上每个点是 [x, y, 半宽, 扭到哪]，扭过半圈就翻面。每一面一片，两头暗中间亮，像缎子上的一道光
  const silk = (spine, id, N = 180) => {
    const e = i => { const [x, y, w, a] = spine(i / N), [X, Y] = spine(i / N + .001), d = Math.hypot(X - x, Y - y), k = w * (Math.cos(Math.PI * a) + .3); return { k, p: s => [x - s * k * (Y - y) / d, y + s * k * (X - x) / d] }; };
    const cuts = [0]; for (let i = 1; i <= N; i++) if (e(i).k * e(i - 1).k < 0) cuts.push(i - .5); cuts.push(N);
    const run = l => l.map(p => p.map(n).join(' ')).join('L');
    let defs = '', art = '';
    cuts.slice(1).forEach((b, c) => {
      const a = cuts[c], M = Math.max(6, Math.round((b - a) / 3)), pts = Array.from({ length: M + 1 }, (_, i) => e(a + (b - a) * i / M)), front = pts[M >> 1].k > 0;
      const row = s => pts.map(p => p.p(s)), seam = s => run(row(s).slice(c ? 0 : 2, b === N ? -2 : undefined)), [[x1, y1], [x2, y2]] = [pts[0].p(0), pts[M].p(0)], tone = front ? [deep, '#b01f40', red, light, red, deep] : ['#9b8480', '#d9c6bb', '#f3e7dc', '#fff', '#eadbd0', '#a5918b'];
      const from = c ? [] : [e(7).p(0)], to = b === N ? [e(N - 7).p(0)] : []; // 燕尾的缺口
      defs += `<linearGradient id='${id}${c}' gradientUnits='userSpaceOnUse' x1='${n(x1)}' y1='${n(y1)}' x2='${n(x2)}' y2='${n(y2)}'>${tone.map((q, i) => `<stop offset='${[0, .2, .4, .54, .72, 1][i]}' stop-color='${q}'/>`).join('')}</linearGradient>`;
      art += `<path d='M${run([...from, ...row(1), ...to, ...row(-1).reverse()])}z' fill='url(#${id}${c})'/><path d='M${seam(.8)}M${seam(-.8)}' stroke='${front ? deep : '#8f7672'}' stroke-width='.22' opacity='.6'/><path d='M${seam(.35)}' stroke='#fff' stroke-width='.3' opacity='.28'/>`;
    });
    return `<defs>${defs}</defs>${art}`;
  };
  const S = Math.sin, P = Math.PI;
  const around = u => { const a = (-70 + 385 * u) * P / 180, r = 22.9 + .9 * S(u * 11) + 4.6 * u ** 6 - 5 * (1 - u) ** 14; return [r * Math.cos(a), r * S(a), 1.6 + 2.1 * S(P * u ** .8) + 1.3 * u ** 8, .05 + 4.1 * u + .12 * S(u * 9)]; };
  const blown = u => [54 + 84 * u, 20 - 7.5 * S(u * 5.2 + .1) * (1 - u * .3), 4.4 + 6.2 * u, 4 - 2.6 * (.66 - u) * (u < .66 ? 1.15 : .7)];
  return {
    name: '红绫', note: '一条长绸绕着头像飘，燕尾翘在右上角', ink, paper,
    colors: { [ink]: '墨', [paper]: '反面', [red]: '绯红' }, motifs: {},
    ease: 'cubic-bezier(.25,.6,.2,1)', time: 2.6, move: '绸子顺着圆绕上来，到头缓缓停住',
    frame: { under: true, back: svg(64, 64, at(silk(around, 'a'))), front: svg(64, 64, ''), from: ['rotate:-60deg;opacity:0', 'opacity:0'] },
    plate: { wide: 1.75, dark: svg(120, 40, silk(blown, 'a', 120)), badge: ink },
  };
};
