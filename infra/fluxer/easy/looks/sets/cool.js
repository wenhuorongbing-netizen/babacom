// 帅气。冰和刃：一柄切面的冰剑斜穿过头像背后，前面掠过一弯月刃。冷灰蓝，只有刃尖一点亮蓝。
export default ({ svg, line, n, on, at }) => {
  const night = '#0e131b', slate = '#48566b', fog = '#a9b6c9', white = '#f4f8ff', blue = '#5aa9ff';
  const ice = `<linearGradient id='g' x1='1' y1='0' x2='0' y2='1'><stop stop-color='${white}'/><stop offset='1' stop-color='${fog}'/></linearGradient>`;
  // 冰剑：沿 x 轴画，剑尖朝右。上半面亮，下半面暗，中间一道蓝；护手是两片往后掠的刃
  const sword = from => `<g stroke='${night}' stroke-width='.7' stroke-linejoin='round'><path d='M${from} 0V-4.8L30-4.3L45.4 0z' fill='url(#g)'/><path d='M${from} 0V4.8L34 4.1L45.4 0z' fill='${slate}'/><path d='M-26-1.7H-38V1.7H-26z' fill='${slate}'/><path d='M-17 0L-17.5-6L-27-11.5L-23.5-5L-28 0z' fill='url(#g)'/><path d='M-17 0L-17.5 6L-27 11.5L-23.5 5L-28 0z' fill='${fog}'/><path d='M-36.5 0L-40-3L-44.6 0L-40 3z' fill='${white}'/></g><path d='M${from + 2}-.4H33L45.4 0L33 1.2H${from + 2}z' fill='${blue}'/><path d='M-29-1.4V1.4M-32-1.4V1.4M-35-1.4V1.4' stroke='${fog}' stroke-width='.9'/>`;
  const chip = (x, y, s) => `<path d='M${x} ${n(y - 2 * s)}L${n(x + s)} ${y}L${x} ${n(y + 2 * s)}z' fill='${slate}'/><path d='M${x} ${n(y - 2 * s)}L${n(x - s)} ${y}L${x} ${n(y + 2 * s)}z' fill='${white}'/>`;
  // 月刃：贴着头像的一弯，两头收尖
  const blade = `M${on(21.5, 158)}A20.7 20.7 0 0 1 ${on(21.5, 306)}A21.5 21.5 0 0 0 ${on(21.5, 158)}z`;
  const cross = (x, y, s) => `M${n(x - s)} ${y}h${2 * s}M${x} ${n(y - s)}v${2 * s}`;
  // 一丛冰：[左, 右, 顶 x, 顶 y, 棱的脚 x]，都长在 y 这条线上
  const crystal = (y, list) => list.map(([l, r, tx, ty, m]) => { const k = ty + (y - ty) * .3; return `<path d='M${l} ${y}L${n(l + (tx - l) * .5)} ${n(k + 1.5)}L${tx} ${ty}L${m} ${y}z' fill='url(#g)'/><path d='M${r} ${y}L${n(r + (tx - r) * .4)} ${n(k)}L${tx} ${ty}L${m} ${y}z' fill='${slate}'/>`; }).join('');
  const hex = (x, y, r) => [0, 60, 120, 180, 240, 300].map((a, i) => (i ? 'L' : 'M') + on(r, a - 90, x, y)).join('') + 'z';
  const facet = (d, c, o) => `<path d='${d}' fill='${c}' opacity='${o}'/>`;
  const facets = facet('M58 0L76 0L64 24z', white, .55) + facet('M76 0L64 24L88 40L94 12z', fog, .75) + facet('M64 24L52 40H88z', slate, .8) + facet('M76 0H120V8L94 12z', slate, 1) + facet('M94 12L120 8V40H88z', night, 1) + facet('M58 0L64 24L51 40L50 18z', slate, .45) + facet('M64 24L52 40H50z', fog, .3) + facet('M58 0L51 18L50 0z', fog, .16);
  return {
    name: '帅气', note: '冰和刃', ink: night, paper: white,
    colors: { [night]: '夜', [slate]: '岩', [fog]: '雾', [white]: '霜', [blue]: '刃尖' },
    motifs: {
      冰剑: svg(64, 64, ice + at(`<g transform='rotate(-45) scale(.95)'>${sword(-19)}</g>`)),
      冰晶: svg(64, 64, ice + crystal(58, [[34, 54, 47, 20, 45], [8, 26, 14, 26, 18], [18, 42, 31, 4, 32]])),
      月刃: svg(64, 64, `<g transform='translate(42 42) scale(1.25)'><path d='${blade}' fill='${white}'/></g>`),
      切面: svg(64, 64, `<g transform='translate(-62 7) scale(1.25)'>${facets}</g>`),
      坐标: svg(64, 64, `<path d='${cross(14, 46, 5)}${cross(32, 18, 5)}${cross(52, 34, 5)}' stroke='${white}' stroke-width='1.2'/><path d='M17 42L29 22M37 21L47 31' stroke='${fog}' stroke-width='.8'/>`),
      掠光: svg(64, 64, `<path d='M2 54L62 8L6 57z' fill='${white}'/><path d='M22 56L58 28L25 58z' fill='${blue}'/>`),
    },
    ease: 'cubic-bezier(.7,0,.15,1)', time: .9, move: '先蓄力，再一下子到位',
    frame: {
      under: true,
      back: svg(64, 64, ice + at(`<g transform='rotate(-45)'>${sword(14)}</g>`)),
      front: svg(64, 64, at(`<path d='${blade}' fill='${white}' stroke='${night}' stroke-width='.8'/><path d='M${on(20.8, 20)}A20.8 20.8 0 0 1 ${on(20.8, 88)}' stroke='${fog}' stroke-width='1.2'/>${chip(28, -9, 1.9)}${chip(9, -28.5, 1.4)}`)),
      from: ['translate:-22% 22%;opacity:0', 'rotate:-80deg;opacity:0'],
    },
    plate: { wide: 1.75, dark: svg(120, 40, facets + `<path d='${hex(102, 20, 13)}' fill='${night}' stroke='${fog}' stroke-width='.8'/><path d='M50 22L82 3L51 23.5z' fill='${white}'/><path d='${cross(56, 30, 2)}' stroke='${fog}' stroke-width='.7'/>`), badge: white },
    effect: {
      far: svg(100, 100, `${facet('M40 0L58 0L48 14z', fog, .25)}${facet('M58 0L48 14L62 26L74 0z', slate, .45)}${facet('M74 0L62 26L82 36L100 20V0z', night, .6)}<path d='M${on(15, -70, 17, 33)}A15 15 0 0 1 ${on(15, 10, 17, 33)}' stroke='${white}' stroke-width='.4'/><path d='${cross(40, 8, 1.2)}${cross(54, 20, 1.2)}${cross(33, 24, 1.2)}' stroke='${white}' stroke-width='.35'/><path d='M41.5 9.5L52.5 18.5M52 20.5L35 23.7' stroke='${fog}' stroke-width='.2'/>`),
      near: svg(100, 100, `${ice}<g transform='rotate(16 80 38)'>${crystal(44, [[90, 104, 97, 7, 96], [61, 70, 65, 20, 66], [84, 94, 90, 15, 89], [66, 78, 71, 11, 73], [74, 89, 81, -2, 82]])}<path d='M81-2L82 44L83.3 44z' fill='${blue}'/></g><path d='M22 37L99 9L24 38z' fill='${white}'/>`),
      base: svg(100, 100, `${facet('M100 36L70 36L84 62z', fog, .5)}${facet('M100 36L84 62L100 84z', slate, .7)}<path d='${cross(76, 72, 1.2)}${cross(92, 92, 1.2)}' stroke='${fog}' stroke-width='.35'/>`),
      from: ['translate:-12% 0;opacity:0', 'translate:22% 14%;opacity:0', 'translate:14% 0;opacity:0'],
    },
    title: {
      font: 'Bahnschrift,"DIN Alternate","Microsoft YaHei UI","PingFang SC",sans-serif', css: 'font-weight:700;letter-spacing:.05em;', say: '窄黑体，一刀斜切成明暗两面',
      dark: `linear-gradient(172deg,${white} 50%,${fog} 52%)`, light: `linear-gradient(172deg,${night} 50%,${slate} 52%)`,
      line: [blue, line("<path d='M0 8L100 0L6 5z' fill='#000'/>"), '.24em'],
    },
  };
};
