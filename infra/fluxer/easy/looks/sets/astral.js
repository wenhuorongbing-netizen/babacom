// 星穹流光。藏蓝的夜空，香槟金的星盘和星轨。
export default ({ svg, a, on }) => {
  const gold = '#E8D5B5', titan = '#C8A96E', blue = '#0B1324', deep = '#16223A', night = '#101114';
  // 四角星：每个角一半亮一半暗，像磨出来的
  const star = (x, y, r, w = .17) => { const q = r * w, turn = [0, 90, 180, 270]; return `<g transform='translate(${x} ${y})'>${turn.map(t => `<g transform='rotate(${t})'><path d='M0 0L0-${r}L${q}-${q}z' fill='${gold}'/><path d='M0 0L0-${r}L-${q}-${q}z' fill='${titan}'/></g>`).join('')}</g>`; };
  const ticks = (x, y, r, len, step, from = 0) => `<path d='${Array.from({ length: 360 / step }, (_, i) => `M${on(r, i * step + from, x, y)}L${on(r + len, i * step + from, x, y)}`).join('')}'/>`;
  const X = 84, compass = `<circle cx='${X}' cy='20' r='17.500' fill='${night}' fill-opacity='.75'/><g stroke='${titan}' stroke-width='.45'><circle cx='${X}' cy='20' r='9.500'/><circle cx='${X}' cy='20' r='17.500' stroke-opacity='.8'/><circle cx='${X}' cy='20' r='15.800' stroke-dasharray='.5 1.200' stroke-opacity='.7'/><g stroke-opacity='.8'>${ticks(X, 20, 9.5, 1.5, 15)}</g></g><g transform='rotate(45 ${X} 20)'>${star(X, 20, 8.5, .11)}</g>${star(X, 20, 13.5)}`;
  const plate = svg(120, 40, `<defs><linearGradient id='n' gradientUnits='userSpaceOnUse' x1='38' y1='0' x2='76' y2='0'><stop stop-color='${night}' stop-opacity='0'/><stop offset='.4' stop-color='${night}' stop-opacity='.85'/></linearGradient><linearGradient id='l' gradientUnits='userSpaceOnUse' x1='40' y1='0' x2='74' y2='0'><stop stop-color='${titan}' stop-opacity='0'/><stop offset='1' stop-color='${titan}'/></linearGradient></defs><path d='M70 0H120V40H46z' fill='url(#n)'/><path d='M70 0L46 40' stroke='${gold}' stroke-opacity='.16' stroke-width='.5'/><g stroke='url(#l)' stroke-width='.55'><path d='M71 0A26 26 0 0 0 71 40'/><path d='M61.500 0A33 33 0 0 0 61.500 40' stroke-opacity='.45' stroke-dasharray='.6 1.200'/><path d='M34 40C48 29 60 23 72 20' stroke-dasharray='.6 1.200'/><path d='M97 0A26 26 0 0 1 97 40'/><path d='M106 0A33 33 0 0 1 106 40' stroke-opacity='.6'/></g><path d='M55.500 24.500l1.800 1.800-1.800 1.800-1.800-1.800z' fill='${gold}' transform='translate(2.700 -6.300)'/>${star(66.5, 21.8, 3.4)}${compass}`);
  // 星座：横幅右边五颗连起来的星，和散着的小星
  const lit = [[44, 24], [55, 23.5], [63, 11.5], [75, 7], [73.500, 15], [84, 19.5]];
  const dust = [[8, 5], [15, 11], [22, 4], [30, 9], [37, 5], [49, 8], [52, 15], [58, 4], [69, 3], [81, 11], [87, 5], [92, 13], [96, 7], [67, 25], [78, 27], [90, 25], [35, 17], [28, 15], [95, 21], [47, 30]];
  const sky = `<path d='M${lit.slice(0, 5).map(p => p.join(' ')).join('L')}L84 19.5M75 7L73.500 15' stroke='${gold}' stroke-opacity='.75' stroke-width='.22'/><path d='M${lit[4].join(' ')}L67 21' stroke='${gold}' stroke-opacity='.5' stroke-width='.22'/><path d='${dust.map(p => `M${p.join(' ')}h0`).join('')}' stroke='${gold}' stroke-opacity='.65' stroke-width='.45' stroke-linecap='round'/>${[...lit, [67, 21]].map(([x, y], i) => `<circle cx='${x}' cy='${y}' r='2.400' fill='url(#h)'/>${star(x, y, [2, 1.5, 1.9, 2.6, 1.5, 1.7, 1.3][i], .14)}`).join('')}${star(18, 7.5, 1.6, .12)}${star(90, 9, 1.3, .12)}`;
  const halo = `<defs><radialGradient id='h'><stop stop-color='${gold}' stop-opacity='.55'/><stop offset='.4' stop-color='${titan}' stop-opacity='.18'/><stop offset='1' stop-color='${titan}' stop-opacity='0'/></radialGradient></defs>`;
  // 星云：从左下到右上的一条金色光带
  const nebula = svg(100, 100, `${halo}<g transform='rotate(-21 58 18)'><ellipse cx='58' cy='19' rx='52' ry='8' fill='url(#h)'/><ellipse cx='66' cy='18' rx='34' ry='4' fill='url(#h)'/><ellipse cx='48' cy='21.500' rx='26' ry='2.200' fill='url(#h)'/></g>`);
  const wipe = 'linear-gradient(118deg,#000 42%,transparent 54%)';
  return {
    name: '星穹流光', note: '藏蓝的夜空里，香槟金的星盘和星轨',
    colors: { [gold]: '香槟金', [titan]: '钛金', [blue]: '藏蓝', [deep]: '夜空', [night]: '黑曜石' },
    ease: 'cubic-bezier(.3,.6,.2,1)', time: 2.4, move: '一颗流星划过去，星座一颗一颗亮起来',
    frame: { inset: 34.5, rest: .25, glow: titan, spots: [[22, 22.5, 13, gold], [77.7, 78.5, 8, gold]] },
    plate: {
      wide: 1.75, badge: gold, rim: a(gold, .42),
      layers: [[plate, '100%', 'tall'], [`linear-gradient(100deg,${a(blue, .94)},${a(deep, .94)} 48%,${a(night, .94)} 80%)`]],
    },
    effect: {
      far: { css: `background:linear-gradient(90deg,transparent,${a(gold, .7)} 55%,transparent) 0 0/100% 1px no-repeat,${nebula} 0 0/100% no-repeat,linear-gradient(100deg,${a(blue, .82)},${a(blue, .6)} 60%,${a(night, .7)})`, from: 'opacity:0', time: 1.2, ease: 'ease-out' },
      near: { css: `background:radial-gradient(closest-side,${a('#ffffff', .9)},${a(gold, .5)} 12%,${a(titan, .16)} 40%,transparent) 130% -12%/34% 34% no-repeat,${svg(100, 100, halo + sky)} 0 0/100% no-repeat;mask:${wipe} 0 0/300% 300%`, from: `background-position:-40% 62%,0 0;mask-position:100% 100%` },
      base: { css: `opacity:.35;background:${svg(100, 100, `<path d='M12 44h0M30 58h0M88 47h0M70 62h0M93 78h0M54 90h0M20 84h0M80 95h0' stroke='${gold}' stroke-width='.6' stroke-linecap='round'/>`)} 0 0/100% no-repeat,radial-gradient(90% 40% at 70% 30%,${a(deep, .9)},transparent)`, from: 'opacity:0' },
    },
    title: {
      font: 'Inter,"PingFang SC","Microsoft YaHei",system-ui,sans-serif', css: 'font-weight:600;letter-spacing:.04em;', say: '字距略宽，从白渐到香槟金',
      dark: `linear-gradient(${a('#ffffff', 1)} 20%,${gold})`, light: `linear-gradient(${blue},${a('#7a5f2c', 1)})`, hot: `drop-shadow(0 0 5px ${a(titan, .55)})`,
    },
  };
};
