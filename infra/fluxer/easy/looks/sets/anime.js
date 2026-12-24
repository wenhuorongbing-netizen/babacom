// 动漫。黑白线稿，点上红：猫耳从头像后面竖起来，背后是集中线。动作一格一格地跳，像逐帧画的。
export default ({ svg, line, n, on, at }) => {
  const ink = '#15121b', white = '#ffffff', red = '#ff3d5e', yellow = '#ffd23e', tone = '#9db4ff';
  const wild = i => (Math.sin(i * 127.1) * 43758.5 % 1 + 1) % 1; // 不齐，但每次一样
  // 集中线：外面宽，往里收成一点
  const focus = (a, b, step, r, far, x = 0, y = 0) => {
    let d = '';
    for (let i = 0, t = a; t < b; i++, t += step * (.7 + wild(i) * .6)) { const w = step * (.16 + wild(i + 50) * .2), out = r + far * (.6 + wild(i + 20) * .4); d += `M${on(r + wild(i + 9) * far * .35, t, x, y)}L${on(out, t - w, x, y)}L${on(out, t + w, x, y)}z`; }
    return d;
  };
  const spark = (x, y, s, c = yellow) => `<path transform='translate(${x} ${y}) scale(${s})' d='M0-10C1.2-3 3-1.2 10 0C3 1.2 1.2 3 0 10C-1.2 3-3 1.2-10 0C-3-1.2-1.2-3 0-10z' fill='${c}' stroke='${ink}' stroke-width='${n(2.4 / s)}' stroke-linejoin='round' paint-order='stroke'/>`;
  const ear = `<path d='M-20.5-4C-24-13-24.5-23-22.5-30.5C-14.5-28.5-7.5-23.5-3-16.5z' fill='${white}' stroke='${ink}' stroke-width='1.6' stroke-linejoin='round'/><path d='M-19-10C-21-16-21.2-21-20.3-25.5C-15.5-23.8-11-20.5-8-16.5z' fill='${red}'/><path d='M-19-10C-20.2-13.5-20.7-16.5-20.8-19.5L-10.5-13z' fill='${ink}'/>`;
  // 网点：从底边往上，一排比一排小
  const dots = (x, y, cols, rows, gap, big, c = tone) => `<g stroke='${c}' stroke-linecap='round' stroke-dasharray='0 ${gap}'>${Array.from({ length: rows }, (_, j) => `<path d='M${n(x + (j % 2) / 2 * gap)} ${n(y - j * gap * .55)}h${n(cols * gap)}' stroke-width='${n(big * (1 - j / rows))}'/>`).join('')}</g>`;
  // 眼神：睫毛一笔、眼珠两层、两点高光、眉毛
  const eye = `<path d='M-15 1C-11-7 5-10 14-2C11 6-4 9-12 5z' fill='${white}'/><path d='M-7-5.5C-1-8 7-7 9.5-4.5C10 3 6 8 1.5 8C-4 8-7.5 1-7-5.5z' fill='${red}'/><path d='M-7-5.5C-1-8 7-7 9.5-4.5C9.7-2 9.3 0 8.5 2H-6.3C-7-1-7.2-3-7-5.5z' fill='${ink}'/><path d='M-3.5-4.5h4.5v5h-4.5zM4.5 3h2.5v2.5h-2.5z' fill='${white}'/><path d='M-17 4C-14-7 3-13 16-3L18.5-5L16.5 2C6-7-8-6-13.5 1.5z' fill='${ink}'/><path d='M-9 9C-3 11.5 5 11 10 6.5' stroke='${ink}' stroke-width='1.2'/><path d='M-15-10L14-14.5L15-11.5z' fill='${ink}'/>`;
  // 拟声字“ドン”，每一笔都是一块斜角的多边形
  const boom = 'M4 0H9L8 9L16 12L14.5 17L7.5 14.5L6.5 25H1.5zM12 1L15 .5L16 5L13 5.5zM17 0L20-.5L21 4L18 4.5zM24 3L32 7L29.5 11.5L22 7.5zM43 2L48 4C45 16 37 24 25 26L23 21C33 19 40 13 43 2zM54-3L60-2.5L57 15H53zM52.5 19H57.5L56.5 24.5H51.5z';
  const word = (x, y, s) => `<g transform='translate(${x} ${y}) rotate(-8) scale(${s})' stroke-linejoin='round'><g fill='${ink}' stroke='${ink}' stroke-width='6' transform='translate(1.5 1.5)'><path id='z' d='${boom}'/></g><use href='#z' fill='${red}' stroke='${white}' stroke-width='3' paint-order='stroke'/></g>`;
  const drop = 'M0-11C4-4 6 0 6 4A6 6 0 0 1-6 4C-6 0-4-4 0-11z';
  // 一格斜的分格，墨线描边
  const cut = (id, d, w, body) => `<clipPath id='${id}'><path d='${d}'/></clipPath><g clip-path='url(#${id})'>${body}</g><path d='${d}' stroke='${ink}' stroke-width='${w}' stroke-linejoin='round'/>`;
  const ears = `${ear}<g transform='scale(-1 1)'>${ear}</g>`;
  return {
    name: '动漫', note: '黑白线稿，点上红', ink, paper: white,
    colors: { [ink]: '墨线', [white]: '留白', [red]: '热', [yellow]: '闪光', [tone]: '网点' },
    motifs: {
      猫耳: svg(64, 64, `<g transform='translate(32 60) scale(1.25)'>${ears}</g>`),
      眼神: svg(64, 64, `<path d='M4 18L60 8V46L4 56z' fill='${white}' stroke='${ink}' stroke-width='2'/><g transform='translate(31 33) scale(1.4)'>${eye}</g>`),
      集中线: svg(64, 64, `<path d='M0 0H64V64H0z' fill='${white}'/><path d='${focus(0, 360, 9, 13, 38, 32, 32)}' fill='${ink}'/>`),
      网点: svg(64, 64, dots(4, 61, 9, 14, 7, 7)),
      拟声字: svg(64, 64, word(5, 24, .85)),
      闪光: svg(64, 64, spark(28, 36, 2.2) + spark(52, 14, .8)),
      汗滴: svg(64, 64, `<g transform='translate(26 36) rotate(14) scale(1.7)'><path d='${drop}' fill='${tone}' stroke='${ink}' stroke-width='1.3'/><path d='M-3 4A3 3 0 0 0-.5 7' stroke='${white}' stroke-width='1.3' stroke-linecap='round'/></g><path d='M46 12l6-6M50 22l9-3M39 8l1-7' stroke='${red}' stroke-width='3' stroke-linecap='round'/>`),
    },
    ease: 'steps(4,end)', time: .4, move: '一共四格，每格停一下，像逐帧画的',
    frame: {
      under: true, // 头像正下方的集中线短一点，资料卡上名字就在那里
      back: svg(64, 64, at(`<path d='${focus(48, 132, 9, 21, 6.4)}${focus(134, 230, 9, 21, 10.5)}${focus(-60, 30, 9, 21, 10.5)}' fill='${red}'/>${ears}`)),
      front: svg(64, 64, at(spark(-21, 17, .8) + spark(-28, 5, .35))),
      from: ['scale:.84;translate:0 8%', 'scale:.4;rotate:-40deg'],
    },
    plate: {
      dark: svg(120, 40, `<path d='M50 4L20 5.5L52 6zM54 11L4 13L53 13.5zM48 20L28 21L48 22zM52 28L8 30L50 31zM46 36L24 37L46 37.8z' fill='${tone}'/>${cut('a', 'M58-2H92L84 42H48z', 1.5, `<path d='M40-2H100V42H40z' fill='${white}'/>${dots(46, 40, 14, 6, 3.6, 3.4)}<g transform='translate(70 22)'>${eye}</g>`)}${cut('b', 'M96-2H122V42H88z', 1.5, `<path d='M80-2H122V42H80z' fill='${red}'/><path d='${focus(0, 360, 16, 13, 20, 102, 20)}' fill='${ink}'/>`)}${spark(102, 20, 1.5, white)}`),
      badge: ink,
    },
    effect: {
      far: svg(100, 100, `<path d='${focus(-95, 22, 6.5, 26, 95, 17, 33)}' fill='${white}'/><path d='${focus(-92, 22, 13, 34, 85, 17, 33)}' fill='${ink}'/>`),
      near: svg(100, 100, `${cut('a', 'M52 4L102-3V21L49 27z', .9, `<path d='M40-5H105V30H40z' fill='${white}'/>${dots(46, 25, 22, 6, 3, 2.8)}<g transform='translate(77 12.5) rotate(-7) scale(.85)'>${eye}</g>`)}${word(39, 22, .4)}${spark(94, 27, .55)}${spark(87, 31, .25)}`),
      base: svg(100, 100, `<linearGradient id='t' gradientUnits='userSpaceOnUse' x1='102' x2='150'><stop stop-color='${tone}' stop-opacity='0'/><stop offset='1' stop-color='${tone}'/></linearGradient><g transform='rotate(-90 100 100)'>${dots(100, 99, 19, 9, 3.4, 2.8, 'url(#t)')}</g>`),
      from: ['scale:1.3;opacity:0', 'translate:40% -4%', 'translate:12% 0;opacity:0'],
    },
    title: {
      font: '"Arial Black","Microsoft YaHei UI","PingFang SC",sans-serif', css: 'font-weight:900;font-style:italic;padding-right:.16em;', say: '加粗斜体，右下一层硬边的红影',
      dark: white, light: ink, shadow: [`1.5px 1.5px ${red}`, `1.5px 1.5px ${red}`],
      line: [red, line("<path d='M100 2L0 4L100 5zM100 6L30 7L100 7.8z' fill='#000'/>"), '.24em'],
    },
  };
};
