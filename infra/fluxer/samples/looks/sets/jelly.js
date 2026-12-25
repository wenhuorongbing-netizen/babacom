import { limb } from '../brush.js';
// 霓虹 B 夜光水母。一只水母停在左上角，长长的触手顺着头像的圆漂开；光从身体里透出来。
export default ({ svg, n, at }) => {
  const ink = '#062430', paper = '#e4fbf8', teal = '#35c3c8', deep = '#0d6f8a', coral = '#ff8fa8';
  let seed = 3;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // 伞：半透明的一层套一层，边上最亮；里面三个小环是唯一的粉，铭牌上那里要放徽章，就不画。朝上画，中心在伞口
  const bell = `<g><path d='M-9 1.4C-9.6-6.4-5.2-11 0-11S9.6-6.4 9 1.4C7.4.2 6.4 2.8 4.8 1.6C3.4.6 2 3 0 1.9C-2 3-3.4.6-4.8 1.6C-6.4 2.8-7.4.2-9 1.4z' fill='url(#u)' stroke='url(#v)' stroke-width='.5'/><path d='M-6.4-.4C-6.6-5.4-3.8-8.4 0-8.4S6.6-5.4 6.4-.4C4 .8-4 .8-6.4-.4z' fill='url(#w)'/><path d='${[-6.8, -4.2, -1.5, 1.5, 4.2, 6.8].map(x => `M${n(x * .22)}-10.4Q${n(x * 1.1)}-7 ${x} .8`).join('')}' stroke='${paper}' stroke-width='.22' opacity='.6'/><ellipse cy='-4.2' rx='5' ry='3' fill='url(#q)'/><path d='M-6.2-4.6C-5.6-7.2-4-9-1.8-9.7' stroke='#fff' stroke-width='.8' stroke-linecap='round' opacity='.85'/></g>`;
  const rings = `<path d='M-3.9-3.1C-4.6-5.3-2-5.6-2-3.7M-1.2-4.3C-1.4-6.7 1.4-6.7 1.2-4.3M3.9-3.1C4.6-5.3 2-5.6 2-3.7' stroke='${coral}' stroke-width='.7' stroke-linecap='round'/>`;
  const light = `<radialGradient id='u' gradientUnits='userSpaceOnUse' cx='0' cy='-2' r='11'><stop stop-color='${paper}' stop-opacity='.75'/><stop offset='.55' stop-color='${teal}' stop-opacity='.6'/><stop offset='1' stop-color='${deep}' stop-opacity='.95'/></radialGradient><linearGradient id='v' x2='0' y2='1'><stop stop-color='${teal}'/><stop offset='1' stop-color='${paper}'/></linearGradient><radialGradient id='w' gradientUnits='userSpaceOnUse' cx='0' cy='1' r='9'><stop stop-color='#fff' stop-opacity='.7'/><stop offset='1' stop-color='${teal}' stop-opacity='.15'/></radialGradient><radialGradient id='q'><stop stop-color='${coral}' stop-opacity='.7'/><stop offset='1' stop-color='${coral}' stop-opacity='0'/></radialGradient><radialGradient id='o'><stop stop-color='${teal}' stop-opacity='.55'/><stop offset='1' stop-color='${teal}' stop-opacity='0'/></radialGradient>`;
  // 一根触手：从伞口出发，贴着圆漂 len 度，一路变细，轻轻地摆
  const drift = (a0, len, r0, r1, w, wave) => { const M = Math.max(8, Math.abs(len) / 9 | 0), f = rnd() * 6; return limb(Array.from({ length: M + 1 }, (_, i) => { const t = i / M, a = (a0 + len * t) * Math.PI / 180, r = r0 + (r1 - r0) * Math.min(1, t * 3.2) ** .7 + wave * Math.sin(t * Math.abs(len) / 15 + f) * Math.min(1, t * 3); return [r * Math.cos(a), r * Math.sin(a), w * (1 - t) ** .7 + .06]; })); };
  const many = (count, make) => Array.from({ length: count }, (_, i) => make(i / (count - 1))).join('');
  const long = `<path d='${many(9, t => drift(-137 + rnd() * 5, -(120 + 110 * rnd()), 29.5, 21.6 + 7.4 * t, .34, .7))}${many(6, t => drift(-133 - rnd() * 5, 60 + 62 * rnd(), 29.5, 21.8 + 6 * t, .3, .6))}' fill='url(#t)'/>`;
  const arms = `<path d='${drift(-138, -118, 29, 23, 1.3, .9)}${drift(-140, -92, 29, 25.6, 1.1, 1)}${drift(-132, 52, 29, 23.4, 1, .8)}' fill='url(#t)' opacity='.6'/><path d='${drift(-138, -100, 29, 23.6, .35, .9)}' fill='${paper}' opacity='.7'/>`;
  const flow = (x1, y1, x2, y2) => `<linearGradient id='t' gradientUnits='userSpaceOnUse' x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}'><stop stop-color='#7fe3df'/><stop offset='.4' stop-color='${teal}'/><stop offset='1' stop-color='${deep}' stop-opacity='.5'/></linearGradient>`;
  // 铭牌：横着漂，触手拖向名字
  const strand = (y0, y1, len, w, wave) => { const f = rnd() * 6; return limb(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [101 - len * t, y0 + (y1 - y0) * t + wave * Math.sin(t * 6 + f) * Math.min(1, t * 2), w * (1 - t) ** .7 + .06]; })); };
  const trail = `<path d='${many(11, t => strand(12 + 16 * t, 9 + 24 * t, 30 + 18 * rnd(), .42, 1.6))}' fill='url(#t)'/><path d='${strand(17, 15, 34, 1.7, 1.8)}${strand(23, 27, 38, 1.8, 2)}${strand(20, 21, 28, 1.4, 1.6)}' fill='url(#t)' opacity='.6'/>`;
  return {
    name: '夜光水母', note: '一只水母停在左上角，触手顺着头像的圆漂开', ink, paper,
    colors: { [ink]: '深海', [paper]: '透光', [teal]: '夜光青', [coral]: '一点粉' }, motifs: {},
    ease: 'cubic-bezier(.35,0,.25,1)', time: 3, move: '伞先一缩一放，触手跟着漂到位',
    frame: {
      under: true, back: svg(64, 64, `<defs>${light}${flow(-22, -22, 24, 26)}</defs>` + at(`<circle cx='-21' cy='-21' r='10.5' fill='url(#o)'/>` + long + arms)),
      front: svg(64, 64, `<defs>${light}</defs>` + at(`<g transform='translate(-20 -20) rotate(-45) scale(.98)'>${bell}${rings}</g>`)),
      from: ['rotate:16deg;opacity:.2', 'translate:4% 4%;scale:.94;opacity:0'],
    },
    plate: { wide: 1.75, dark: svg(120, 40, `<defs>${light}${flow(100, 20, 52, 24)}</defs>${trail}<g transform='translate(99 20) rotate(84) scale(1.42)'>${bell}</g>`), badge: ink },
  };
};
