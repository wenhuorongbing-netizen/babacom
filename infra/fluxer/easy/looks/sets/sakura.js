// 樱花日式。夜里的一枝樱：枝和笔触在深色界面里是和纸白，在浅色界面里是墨。花、印章和月亮各是各的颜色。
export default ({ svg, line, n, on, at }) => {
  const ink = '#1d1814', paper = '#efe5d2', red = '#b8382c', pink = '#efb3bf', rose = '#c4566f';
  // 花瓣：顶上有个缺口。瓣尖发白，越往花心越深
  const petal = 'M0 0C-5-2.5-5.5-8-2-10.5L0-9L2-10.5C5.5-8 5-2.5 0 0z', five = [0, 72, 144, 216, 288];
  const defs = `<radialGradient id='g' gradientUnits='userSpaceOnUse' cx='0' cy='0' r='11'><stop stop-color='${rose}'/><stop offset='.38' stop-color='${pink}'/><stop offset='1' stop-color='${paper}'/></radialGradient><path id='p' d='${petal}'/><g id='f'><g fill='url(#g)' stroke='${rose}' stroke-opacity='.45' stroke-width='.35'>${five.map(a => `<use href='#p' transform='rotate(${a})'/>`).join('')}</g><path d='${five.map(a => `M0 0L${on(4.4, a - 74)}M0 0L${on(5.6, a - 100)}`).join('')}' stroke='${rose}' stroke-width='.5'/><path d='${five.map(a => `M${on(4.4, a - 74)}h0M${on(5.6, a - 100)}h0`).join('')}' stroke='${rose}' stroke-width='1.3' stroke-linecap='round'/></g>`;
  const flower = (x, y, s, turn = 0) => `<use href='#f' transform='translate(${x} ${y}) rotate(${turn}) scale(${s})'/>`;
  const fallen = (x, y, s, turn, c = pink) => `<use href='#p' fill='${c}' transform='translate(${x} ${y}) rotate(${turn}) scale(${s})'/>`;
  // 圆相：一笔画的圆。一整笔，收笔的地方分成几根，露出飞白
  const brush = (r, c) => `<g stroke='${c}' stroke-linecap='round'>${[[r, 3, 200, 175], [r - 1.6, 1.1, 190, 235], [r + 1.7, 1, 212, 205], [r + .3, .9, 370, 38], [r - 1.3, .8, 380, 58], [r + 1.8, .7, 392, 24]].map(([q, w, from, len]) => `<path d='M${on(q, from)}A${q} ${q} 0 ${+(len > 180)} 1 ${on(q, from + len)}' stroke-width='${w}'/>`).join('')}</g>`;
  // 有粗细的一笔。每个点是 [x, y, 半宽]
  const limb = pts => {
    const side = s => pts.map(([x, y, w], i) => { const [ax, ay] = pts[i - 1] || pts[i], [bx, by] = pts[i + 1] || pts[i], len = Math.hypot(bx - ax, by - ay); return [x - s * w * (by - ay) / len, y + s * w * (bx - ax) / len]; });
    const run = p => p.slice(1, -1).map(([x, y], i) => `Q${n(x)} ${n(y)} ${n((x + p[i + 2][0]) / 2)} ${n((y + p[i + 2][1]) / 2)}`).join('') + `L${p.at(-1).map(n).join(' ')}`;
    const a = side(1), b = side(-1).reverse();
    return `M${a[0].map(n).join(' ')}${run(a)}L${b[0].map(n).join(' ')}${run(b)}z`;
  };
  const twig = limb([[-31, 18, 1.2], [-27, 10, 1.4], [-26, 0, 1.1], [-22, -9, 1.3], [-17, -17, 1.1], [-9, -22, .8], [-1, -26.5, .2]]) + limb([[-19, -14, .8], [-19.5, -22, .6], [-17, -30, .2]]);
  const seal = (x, y, s) => `<g transform='translate(${x} ${y}) scale(${s})'><path d='M.6.3L13.5 0L14 13.6L.2 14z' fill='${red}'/><path d='M4.5 11.6V3H9.7V11.4M4.5 5.7H9.7M4.5 8.3H9.7' stroke='${paper}' stroke-width='1.5'/></g>`;
  // 青海波：一格里画两排半圆，铺开
  const sea = (r, c, w) => `<pattern id='w' width='${2 * r}' height='${n(r * 1.1)}' patternUnits='userSpaceOnUse'><path d='${[[r, 1.1], [0, .55], [2 * r, .55], [0, 1.65], [2 * r, 1.65]].map(([x, y]) => [r, r * .68, r * .36].map(q => `M${n(x - q)} ${n(y * r)}a${n(q)} ${n(q)} 0 0 1 ${n(2 * q)} 0`).join('')).join('')}' stroke='${c}' stroke-width='${w}'/></pattern>`;
  const bough = limb([[122, 1, 2.4], [112, 5, 2], [101, 5.5, 1.6], [90, 9, 1.4], [79, 9, 1], [68, 14, .7], [55, 14, .2]]) + limb([[93, 8, 1], [88, 3, .7], [81, 0, .3]]) + limb([[82, 9, .8], [76, 16, .6], [73, 24, .2]]);
  // 铭牌：月亮正好在徽章的位置，戴了徽章就像印在月亮上
  const plate = (c, moon) => svg(120, 40, `<circle cx='102' cy='20' r='14' fill='${moon}'/><path d='${bough}' fill='${c}'/>`);
  const bloom = svg(120, 40, `<defs>${defs}${sea(6, rose, .7)}<linearGradient id='h'><stop stop-color='#fff' stop-opacity='0'/><stop offset='1' stop-color='#fff' stop-opacity='.55'/></linearGradient><mask id='m'><path d='M36 28H120V40H36z' fill='url(#h)'/></mask></defs><path d='M36 28H120V40H36z' fill='url(#w)' mask='url(#m)'/>${flower(82, 10, .72, 12)}${flower(70.5, 16, .5, -20)}${flower(113, 32, .62, 40)}${fallen(57, 27, .5, 70)}${fallen(44, 15, .4, -40, rose)}`);
  const branch = limb([[104, -2, 2.8], [92, 6, 2.2], [80, 7, 1.7], [68, 12, 1.4], [57, 11, .9], [46, 15, .6], [36, 13, .15]]) + limb([[84, 7, 1.2], [78, 0, .8], [72, -4, .3]]) + limb([[62, 11, 1], [55, 19, .7], [52, 27, .15]]);
  return {
    name: '樱花日式', note: '夜里的一枝樱', ink, paper,
    colors: { [ink]: '墨', [paper]: '和纸', [red]: '朱', [pink]: '樱', [rose]: '花蕊' },
    motifs: {
      花: svg(64, 64, `<defs>${defs}</defs>` + at(flower(0, 0, 2.5))),
      花瓣: svg(64, 64, `<defs>${defs}</defs>` + at(fallen(-12, 16, 1.7, 40) + fallen(12, 2, 1.2, -50, rose) + fallen(-8, -8, .9, 100))),
      枝: svg(64, 64, `<path d='${branch}' fill='${paper}' transform='translate(-37 20)'/>`),
      圆相: svg(64, 64, at(brush(22, paper))),
      印: svg(64, 64, at(seal(-17.5, -17.5, 2.5))),
      月: svg(64, 64, `<circle cx='32' cy='32' r='22' fill='${paper}'/><path d='M8 40H40M18 45H56' stroke='${ink}' stroke-width='3' stroke-linecap='round'/>`),
      青海波: svg(64, 64, sea(9, paper, 1) + "<path d='M0 0H64V64H0z' fill='url(#w)'/>"),
    },
    ease: 'cubic-bezier(.22,.7,.2,1)', time: 1.6, move: '像风停下来：起得快，收得很慢',
    frame: {
      back: svg(64, 64, at(brush(23, '#000') + `<path d='${twig}' fill='#000'/>`)),
      front: svg(64, 64, `<defs>${defs}</defs>` + at(flower(-20.5, -14.5, .92, -20) + flower(-10.5, -23.5, .66, 25) + fallen(-26, 3, .5, -60) + fallen(27, -14, .52, 70) + fallen(22, -25, .4, 20, rose) + seal(-24, 14, .62))),
      from: ['rotate:-50deg;opacity:0', 'rotate:14deg;translate:4% -6%'],
    },
    plate: { wide: 2, top: bloom, dark: plate(paper, paper), light: plate(ink, pink), badge: ink },
    effect: {
      far: svg(100, 100, `<circle cx='80' cy='20.5' r='12.5' fill='${paper}'/><g fill='${ink}' font-family='KaiTi,Kaiti SC,STKaiti,serif' font-size='8.5' text-anchor='middle'><text x='80' y='20.3'>夜</text><text x='80' y='29'>樱</text></g>${seal(88, 25.5, .36)}`),
      near: svg(100, 100, `<defs>${defs}</defs><path d='${branch}' fill='${ink}' stroke='${paper}' stroke-width='.35'/>${flower(65, 10.5, .78, 10)}${flower(56, 14.5, .55, -30)}${flower(90, 5, .85, 30)}${flower(47, 14, .38, 50)}${fallen(44, 24, .36, 70)}${fallen(35, 20, .28, 10, rose)}${fallen(60, 29, .32, 130)}${fallen(97, 25, .4, -50)}`),
      base: svg(100, 100, `<defs><path id='p' d='${petal}'/></defs>${fallen(90, 46, .34, 40)}${fallen(80, 58, .26, 100)}${fallen(94, 70, .3, -30)}${fallen(70, 42, .22, 0)}${fallen(86, 88, .24, 150)}`),
      from: ['translate:0 9%;opacity:0', 'translate:7% -7%;rotate:5deg;opacity:0', 'translate:9% -16%;opacity:0'],
    },
    title: {
      font: 'Georgia,"Kaiti SC",STKaiti,KaiTi,serif', css: 'letter-spacing:.06em;font-weight:700;', say: '楷体，底下压一道朱红的飞白',
      dark: `linear-gradient(90deg,${paper},${pink})`, light: `linear-gradient(90deg,${ink},${red})`,
      line: [red, line(`<path d='M1 4C20 1 60 1 99 3.5C70 3.5 50 5 30 6.5C18 7 6 6.8 1 4z' fill='#000'/><path d='M44 6.3C62 5.4 80 5 93 5.3' stroke='#000' stroke-width='.7'/>`), '.22em'],
    },
  };
};
