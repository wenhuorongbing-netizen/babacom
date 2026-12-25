import { limb } from '../brush.js';
// 帅气 A 黑羽。一翼黑羽贴着头像的圆展开，羽根压着羽根，边上一线冷光。
export default ({ svg, n, at }) => {
  const ink = '#0d1016', paper = '#e9edf2', steel = '#7f9bb8';
  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // 一片羽毛：根在原点，朝 +x 长 l，往下弯 b，半宽 w。上半片窄而亮，下半片宽而暗，中间一根羽轴。短羽看不见羽枝，就不画
  const plume = (l, w, b, fine = true) => {
    const N = 14, mid = t => [l * t, b * t * t], width = t => w * Math.min(1, t * 5) ** .7 * (1 - t ** 5) ** .6;
    const side = (s, k, gaps) => { // 羽枝朝尖上斜，边上裂几道口子
      const edge = []; for (let i = 0; i <= N; i++) { const t = i / N, [x, y] = mid(t), d = width(t) * k; edge.push([x + d * .5, y + s * d]); if (gaps.includes(i)) { const e = d * .25; edge.push([x + e * .2 + .2, y + s * e], [x + d * .5 + .5, y + s * d * .97]); } }
      return edge.map(p => p.map(n).join(' ')).join('L');
    };
    const spine = Array.from({ length: N + 1 }, (_, i) => mid(1 - i / N).map(n).join(' ')).join('L');
    const cut = [3 + (rnd() * 4 | 0), 8 + (rnd() * 4 | 0)];
    const barbs = !fine ? '' : Array.from({ length: 16 }, (_, i) => { const t = .16 + i * .05, [x, y] = mid(t), d = width(t); return `M${n(x)} ${n(y)}l${n(d * .75)} ${n(d * .85)}M${n(x)} ${n(y)}l${n(d * .5)} ${n(-d * .5)}`; }).join('');
    return `<path d='M${side(1, 1, cut)}L${spine}z' fill='url(#d)'/><path d='M${side(-1, .62, [cut[1] - 2])}L${spine}z' fill='url(#e)'/>${barbs && `<path d='${barbs}' stroke='#9fb4c9' stroke-width='.12' opacity='.45'/>`}<path d='M${side(-1, .62, [])}' stroke='url(#r)' stroke-width='.34'/><path d='${limb([[0, 0, .34], [l * .4, b * .16, .24], [l * .75, b * .5625, .14], [l * .97, b * .94, .04]])}' fill='#aebccb'/>`;
  };
  const defs = l => `<linearGradient id='d' gradientUnits='userSpaceOnUse' x1='0' x2='${l}'><stop stop-color='#07090d'/><stop offset='.6' stop-color='#1b222d'/><stop offset='1' stop-color='#384659'/></linearGradient><linearGradient id='e' gradientUnits='userSpaceOnUse' x1='0' x2='${l}'><stop stop-color='#10151d'/><stop offset='.55' stop-color='#334256'/><stop offset='1' stop-color='#7f97b0'/></linearGradient><linearGradient id='r' gradientUnits='userSpaceOnUse' x1='0' x2='${l}'><stop stop-color='${steel}' stop-opacity='0'/><stop offset='.5' stop-color='${steel}'/><stop offset='1' stop-color='#fff'/></linearGradient>`;
  // 从右下顺着圆往上排，越往上越长、越顺着圆；根上再压一排短的
  const put = (a, r, turn, art) => { const p = a * Math.PI / 180; return `<g transform='translate(${n(r * Math.cos(p))} ${n(r * Math.sin(p))}) rotate(${n(a + turn)})'>${art}</g>`; };
  const row = (count, from, span, make) => Array.from({ length: count }, (_, i) => make(1 - i / (count - 1), from + span * (1 - i / (count - 1)))).join('');
  const wing = row(13, 48, 187, (t, a) => { const l = 8 + 17 * t ** 1.3; return put(a, 20.6, 62 + 15 * t + rnd() * 3, plume(l, 1.7 + 1.5 * t, l * (.1 + .24 * t))); })
    + row(17, 40, 196, (t, a) => put(a, 19.4, 58 + 8 * t + rnd() * 6, plume(5 + 3.4 * t, 1.3 + .5 * t, .9, false)));
  // 铭牌：翅膀收在右边，几片长羽朝名字伸过去
  const fan = [[62, 22, 3.2], [48, 25, 3.4], [35, 28, 3.6], [23, 31, 3.7], [12, 34, 3.6], [2, 37, 3.2]].map(([turn, l, w]) => `<g transform='translate(126 35) scale(-2 2) rotate(${-turn})'>${plume(l, w, l * .16)}</g>`).join('');
  return {
    name: '黑羽', note: '一翼黑羽贴着头像的圆展开', ink, paper,
    colors: { [ink]: '羽黑', [paper]: '边光', [steel]: '冷钢蓝' }, motifs: {},
    ease: 'cubic-bezier(.2,.6,.15,1)', time: 2.2, move: '翅膀从下往上展开，到顶收住',
    frame: { under: true, back: svg(64, 64, `<defs>${defs(17)}</defs>` + at(wing)), front: svg(64, 64, ''), from: ['rotate:-40deg;scale:.94;opacity:0', 'opacity:0'] },
    plate: { wide: 1.75, dark: svg(120, 40, `<defs>${defs(32)}</defs>${fan}`), badge: paper },
  };
};
