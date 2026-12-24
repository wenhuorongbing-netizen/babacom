// 霓虹。近黑上一个荧光色：弯成三角的灯管套在头像上，角上错开一截。品红和青只出现在错位的地方。
export default ({ svg, line, n, at }) => {
  const black = '#0b0c10', acid = '#ccff33', white = '#f6ffdc', pink = '#ff2f92', cyan = '#2fe4ff';
  const glow = "<filter id='b' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='1.8'/></filter>";
  // 灯管：一圈光、黑色的座、有颜色的玻璃、中间一根白
  const tube = (d, w = 2.6) => `<g stroke-linecap='round' stroke-linejoin='round'><path d='${d}' stroke='${acid}' stroke-width='${n(w * 2.2)}' filter='url(#b)' opacity='.8'/><path d='${d}' stroke='${black}' stroke-width='${n(w * 1.6)}'/><path d='${d}' stroke='${acid}' stroke-width='${w}'/><path d='${d}' stroke='${white}' stroke-width='${n(w * .38)}'/></g>`;
  const bolt = 'M6-13L-7 2H0L-4 13L8-3H1z';
  // 错位：同一个形状往两边各错一点
  const split = (d, by, edge = 1) => `<path d='${d}' fill='${pink}' transform='translate(${-by} 0)'/><path d='${d}' fill='${cyan}' transform='translate(${by} 0)'/><path d='${d}' fill='${white}' stroke='${black}' stroke-width='${edge}' stroke-linejoin='round'/>`;
  // 地面：横线越近越疏，竖线都从地平线上的一点散开
  const floor = (x, y, w, h, c, s) => `<path d='${[0, .07, .18, .34, .58, .95].map(t => `M${x - w} ${n(y + t * h)}h${2 * w}`).join('')}${[-9, -6.5, -4.5, -3, -1.8, -.8, 0, .8, 1.8, 3, 4.5, 6.5, 9].map(k => `M${n(x + k * w * .07)} ${y}L${n(x + k * w * .42)} ${y + h}`).join('')}' stroke='${c}' stroke-width='${s}'/>`;
  // 太阳：下半截被切成一条一条
  const sun = (x, y, r, c) => {
    const half = t => r * Math.sqrt(1 - t * t);
    return `<path d='${[[-1, .1], [.2, .42], [.52, .68], [.79, .9]].map(([a, b]) => `M${n(x - half(a))} ${n(y + a * r)}A${r} ${r} 0 0 0 ${n(x - half(b))} ${n(y + b * r)}H${n(x + half(b))}A${r} ${r} 0 0 0 ${n(x + half(a))} ${n(y + a * r)}z`).join('')}' fill='${c}'/>`;
  };
  const town = (x, y, s) => `M${x} ${y}${[[3, 7], [2, 4], [4, 11], [1, 13], [3, 9], [3, 5], [5, 8], [2, 14], [3, 6], [4, 3]].map(([w, h]) => `V${n(y - h * s)}h${n(w * s)}`).join('')}V${y}z`;
  const hud = (x, y, w, h, k) => `M${x} ${y + k}V${y}H${x + k}M${x + w - k} ${y}H${x + w}V${y + k}M${x + w} ${y + h - k}V${y + h}H${x + w - k}M${x + k} ${y + h}H${x}V${y + h - k}`;
  const night = `<path d='M0 0H64V64H0z' fill='${black}'/>`;
  const plate = (c, sky) => svg(120, 40, `<linearGradient id='g' gradientUnits='userSpaceOnUse' x1='34' x2='96'><stop stop-color='${c}' stop-opacity='0'/><stop offset='1' stop-color='${c}'/></linearGradient><linearGradient id='h' gradientUnits='userSpaceOnUse' x1='30' x2='84'><stop stop-color='${sky}' stop-opacity='0'/><stop offset='1' stop-color='${sky}'/></linearGradient><path d='M0 0H120V40H0z' fill='url(#h)'/>${floor(102, 29, 80, 11, 'url(#g)', .7)}`);
  const sign = svg(120, 40, `${glow}<circle cx='102' cy='20' r='13.5' fill='${acid}' filter='url(#b)' opacity='.45'/>${sun(102, 20, 13, acid)}${tube('M44 23L62 23L68 11L75 30L80 18H84', 1.6)}<path d='M57 7h9v2h-9z' fill='${pink}'/><path d='M61 10h9v1.5h-9z' fill='${cyan}'/>`);
  const place = "transform='translate(0 .2) rotate(-9) scale(.87)'";
  return {
    name: '霓虹', note: '一根灯管，一个荧光色', ink: black, paper: white,
    colors: { [black]: '夜', [acid]: '荧光', [white]: '灯芯', [pink]: '错位红', [cyan]: '错位青' },
    motifs: {
      灯管: svg(64, 64, glow + night + at(tube('M0-20L19 14H-19z'))),
      错位: svg(64, 64, night + at(`<g transform='scale(1.9)'>${split(bolt, 1.8, .7)}</g>`)),
      日落: svg(64, 64, night + sun(32, 34, 23, acid)),
      网格: svg(64, 64, night + floor(32, 22, 60, 42, acid, .9)),
      街区: svg(64, 64, `${night}<path d='${town(2, 54, 2)}' stroke='${acid}' stroke-width='1.2'/>`),
      角标: svg(64, 64, `${night}<path d='${hud(12, 12, 40, 40, 9)}' stroke='${acid}' stroke-width='2'/><path d='M29 32h6M32 29v6' stroke='${white}'/>`),
      断带: svg(64, 64, `${night}<path d='M8 18h30v5H8zM20 44h22v3H20z' fill='${pink}'/><path d='M26 26h30v4H26zM30 50h26v2H30z' fill='${cyan}'/><path d='M12 34h40v6H12z' fill='${white}'/>`),
    },
    ease: 'linear(0,1 8%,.2 14%,.9 22%,.15 30%,.3 46%,1 52%,.7 60%,1)', time: .6, move: '灯管点亮：闪两下才稳住',
    frame: {
      under: true,
      back: svg(64, 64, glow + at(`<g ${place}>${tube('M-4.5-27.5Q0-33 4.5-27.5L28.5 13Q31 19 25 19H-3', 2.8)}</g>`)),
      front: svg(64, 64, glow + at(`<g ${place}>${tube('M-11 19H-25Q-31 19-28.5 13L-7.5-22.5', 2.8)}</g><g transform='translate(21 -18.5) rotate(12) scale(.8)'>${split(bolt, 1.8)}</g>`)),
      from: ['opacity:.05', 'opacity:.05'],
    },
    plate: { top: sign, dark: plate(acid, black), light: plate(black, white), badge: black },
    effect: {
      far: svg(100, 100, `<linearGradient id='g' x2='0' y2='1'><stop stop-color='${black}' stop-opacity='0'/><stop offset='1' stop-color='${black}'/></linearGradient>${glow}<path d='M0 4H100V27H0z' fill='url(#g)'/><path d='M0 27H100V48H0z' fill='${black}'/><circle cx='74' cy='20' r='14' fill='${acid}' filter='url(#b)' opacity='.35'/>${sun(74, 19.5, 13, acid)}<path d='${town(29, 27, .72)}${town(86, 27, .5)}' fill='${black}' stroke='${acid}' stroke-width='.35'/>${floor(74, 27, 104, 13, acid, .35)}`),
      near: svg(100, 100, `${glow}${tube('M37 9H45L48 15L52 3L55 11H59', 1)}<path d='M80 11h17v1.8H80zM60 30h9v1h-9z' fill='${pink}'/><path d='M85 14h15v1.2H85zM55 32h11v1H55z' fill='${cyan}'/>`),
      base: svg(100, 100, `<path d='${hud(66, 42, 30, 54, 5)}' stroke='${acid}' stroke-width='.5'/><path d='M84 90h8v.8h-8z' fill='${pink}'/><path d='M87 91.5h8v.6h-8z' fill='${cyan}'/>`),
      from: ['opacity:0', 'opacity:0;translate:2% 0', 'opacity:0'],
    },
    title: {
      font: '"Cascadia Mono",Consolas,Menlo,"Microsoft YaHei UI","PingFang SC",monospace', css: 'font-weight:700;', say: '等宽字，红青各错开一像素，底下一截灯管',
      dark: acid, light: black, shadow: [`-1px 0 ${pink},1px 0 ${cyan}`, `-1px 0 ${pink},1px 0 ${cyan}`],
      line: [acid, line("<path d='M2 4H58M66 4H98' stroke='#000' stroke-width='4' stroke-linecap='round'/>"), '.2em'],
    },
  };
};
