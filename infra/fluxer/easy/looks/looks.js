// 打扮的选项，和把一份打扮变成 CSS 的规则。网页的预览和服务器（../../looks-server.js）用的是同一份。
// Fluxer 里只有 CSS，不知道音量，所以那里的头像框是静止的，说话时亮起来。跟着声音动的在 ../style/voice.js。
// 每一款是下面某张表里的一行，删掉那一行，穿着它的人就等于没穿。加和删要改哪几处见 docs/looks.md，漏了测试会说。
const gold = '200,169,110', T = a => `rgba(${gold},${a})`, L = a => `rgb(255 246 232/${a})`;
const light = 'html.theme-light', dark = 'html:not(.theme-light)', still = 'html.reduced-motion';
// 小图形写成 SVG，放进 url("…")。< 和 # 要转义
const svg = (w, h, body) => `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' fill='none'>${body}</svg>`.replace(/[<#]/g, c => '%' + c.charCodeAt().toString(16).toUpperCase())}")`;
const triple = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(', '); // #RRGGBB 换成浏览器写在页面上的样子

// ---------- 套系 ----------
// 一套四样：头像框、铭牌、资料卡特效、名字样式。画法在 sets/<名字>.js，插画在 art/，这里只认名字。
// 服务器四套都装，网页翻到哪套才取哪套。没装进来的，css() 当它没有。
export const packs = ['sakura', 'astral', 'neon', 'dossier'];
export const sets = {};
export const add = (k, make) => { sets[k] = make(tools); };
const tools = {
  a: (hex, o) => `rgba(${triple(hex)}, ${o})`,
  art: name => `url("/easy/looks/art/${name}.webp")`,
  cover: name => `background:${tools.art(name)} 0 0/100% auto no-repeat`, // 和卡片一样宽，贴着上沿
};

// ---------- 在 Fluxer 页面上找位置 ----------
// 记号是 Fluxer 自己写在页面上的。after-upgrade.mjs 从这份源码里抄出每个 data-flx 去查，所以要整个写出来，不能拼。
const member = 'button[data-flx^="channel.member-list-item"]', pocket = '[data-flx$="mobile-member-list-item.member-list-item"]'; // 成员名单，宽的和手机宽度的
const tile = '[data-flx$="cursor-pointer.tile-click"]', spoken = '[data-flx^="app.voice-participant-item.participant-name"]';
const dm = '[data-flx*="dm-list-item"][data-flx$="navigate-to"]', friend = '[data-flx="ui.status-aware-avatar.avatar"]';
const card = ':is([data-flx$=".profile-card-layout.profile-card"],[data-flx="user.user-profile-modal.div"],[data-flx$="mobile-sheet-content.container"])';
const banner = ':is([data-flx*=".banner-wrapper."],[data-flx$="profile-media-header.button.image-key-down"],[data-flx$="sheet-content.banner-container"])';
const portrait = '[data-flx$="sheet-content.avatar-container"]', heading = ':is([data-flx$="name-button.display-name-click"],[data-flx$="profile-modal.user-info.span"],[data-flx$="sheet-content.username"])';
const each = (ids, f) => `:is(${ids.map(f)})`;
const who = ids => each(ids, id => `[data-flx-user-id="${id}"]`);
const row = ids => `${member}:has(${who(ids)})`;
// 语音列表那行没有用户号，只能认头像网址，所以用默认头像的人那行不变
const voice = ids => `[data-flx$="participant-row.click"]:has(${each(ids, id => `[src*="/${id}/"]`)})`;
const profile = ids => `${card}:has(:is(header,${portrait}) ${who(ids)})`;
const said = ids => `${each(ids, id => `[data-user-id="${id}"]`)}[data-flx^="channel.message-username"]`;
// 铺铭牌的行：两种成员名单、私聊列表、语音列表
const bars = ids => `:is(:is(${member},${pocket},${dm}):has(${who(ids)}:is(${member} *,${friend})),${voice(ids)})`;
// 名字出现的地方：聊天、成员名单、通话画面、私聊列表、资料卡、语音列表
const named = ids => `:is(${said(ids)},:is(${member},${tile},${dm},${card}):has(${who(ids)}:is(${member} *,${tile} *,${dm} ${friend},header *,${portrait} *)) :is([data-flx="channel.member-list-item.name"],[data-flx$="participant-name-text"],[data-flx*="dm-item-name-text"],${heading}),${voice(ids)} ${spoken})`;
// 通话里每个格子都一直挂着 liveKitSpeakingRing，没人说话也在，所以不算。:where 不改变规则的先后
const talking = '[class*="Speaking"]:where(:not([class*="SpeakingRing"]))';

// ---------- 头像框 ----------
// 头像外面 3px 宽的一圈。画成 46 格：头像占中间 40 格，圆心在 23。
const ring = 'mask:radial-gradient(farthest-side,transparent calc(100% - 2px),#000 calc(100% - 1.5px));';
const arc = (r, width, color, dash = '', turn = 0) => `<circle cx='23' cy='23' r='${r}' stroke='${color}' stroke-width='${width}'${dash && ` pathLength='360' stroke-dasharray='${dash}' transform='rotate(${turn} 23 23)'`}/>`;
const drawn = (...parts) => `background:${svg(46, 46, parts.join(''))};`;
export const frames = {
  pulse: `border:1px solid ${T(.8)};`,
  orbit: `transform:rotate(40deg);background:radial-gradient(circle at 50% 2px,#fff 1.5px,transparent 2px),conic-gradient(transparent 22deg,${T(1)} 23deg 337deg,transparent 338deg);mask:radial-gradient(circle at 50% 2px,#000 2px,transparent 2.5px),radial-gradient(farthest-side,transparent calc(100% - 1.5px),#000 calc(100% - 1px));`,
  prism: `background:conic-gradient(from 200deg,rgb(255 255 255/.22),oklch(.86 .05 20) 24deg,oklch(.91 .05 90) 46deg,oklch(.9 .05 165) 66deg,oklch(.86 .05 245) 88deg,oklch(.82 .045 310) 108deg,rgb(255 255 255/.22) 144deg 190deg,oklch(.86 .04 245) 232deg,oklch(.9 .04 165) 252deg,rgb(255 255 255/.22) 292deg);${ring}`,
  dots: `background:repeating-conic-gradient(from -2.5deg,${T(1)} 0 5deg,transparent 5deg 15deg);${ring}`,
  ticks: drawn(arc(22.2, 1.2, '#8b909a', '2 8', -91), arc(21.5, 2.6, '#f3f4f6', '3 87', -91.5)),
  gauge: drawn(arc(22, 1, '#636a76', '270 90', 135), arc(22, 2, '#c8a96e', '168 192', 135)),
  eclipse: drawn(`<path d='M23 0a23 23 0 1 0 0 46a23 23 0 1 0 0-46zM24 .5a21.5 21.5 0 1 1 0 43a21.5 21.5 0 1 1 0-43z' fill='#fff6e8' fill-rule='evenodd'/>`),
  twin: drawn(arc(20.8, .7, '#c8a96e'), arc(22.6, .7, '#c8a96e', '96 24', -48)),
  gmt: drawn(arc(21.9, 2, '#e2b36a', '176 184', 182), arc(21.9, 2, '#4f6fae', '176 184', 2)),
};
// 小到 16px 的头像不画框。--bb-frame 给 ../app.js 的通话页读
const big = '&:not([data-flx-size="16"])::after', loud = `&${talking}::after,${talking} &::after`;
const framed = ids => `${who(ids)}{${big}{content:"";position:absolute;inset:-3px;box-sizing:border-box;border-radius:50%;pointer-events:none;opacity:.7;transition:opacity .15s ease-out,box-shadow .15s ease-out}${loud}{opacity:1}}`;
const frame = (ids, k) => `${who(ids)}{--bb-frame:${k};${big}{${frames[k]}}${k === 'pulse' ? `${loud}{box-shadow:0 0 10px 2px ${T(.35)}}` : ''}}`;
// 套系的框是两层：::after 是圆孔正好套住头像的插画；::before 是叠在上面的光，围着头像一圈，加上插画里会亮的几处（spots）。
// 光平时只有 rest 那么亮。知道音量的页面写 --bb-level（0 到 1），光跟着真声音走；Fluxer 只知道“在说话”，光就一呼一吸。
// 顶栏里的头像只有 4px 的余地，不画。有在线圆点时，插画在右下角挖个洞，圆点提到最上面。
const dot = '[data-flx="ui.base-avatar.status-container"]';
const hot = `:is(:hover,${talking},:is(button,${dm}):hover *,${talking} *)`; // 鼠标放上去，或者这个人在说话
const setFrame = (ids, k) => {
  const { inset, rest, glow, other = glow, spots } = sets[k].frame, whole = 1 + inset / 50, part = n => (n / whole).toFixed(1) + '%';
  const at = fill => spots.map(([x, y, r, c]) => `radial-gradient(${r}% ${r}% at ${x}% ${y}%,${fill(c)},transparent)`);
  const stop = (o, d) => `rgb(0 0 0/${o}) ${Math.min(100 / whole + d, 100).toFixed(1)}%`;
  const hole = (middle, r) => `{mask:radial-gradient(${part(r)} ${part(r)} at ${part(inset + middle)} ${part(inset + middle)},transparent 96%,#000)}`;
  return `${who(ids)}{--bb-frame:${k};isolation:isolate;&:not([data-flx-size="16"],[data-flx^="channel.channel-header"] *){&::before,&::after{content:"";position:absolute;inset:-${inset}%;pointer-events:none}
&::after{z-index:1;background:${tools.art('frame-' + k)} center/100% no-repeat}${light} &::after{filter:drop-shadow(0 0 1px rgb(0 0 0/.5))}&:has(${dot})::after${hole(86, 22)}${card} &:has(${dot})::after${hole(84.5, 14)}& ${dot}{z-index:3}
&::before{z-index:2;mix-blend-mode:screen;opacity:calc(${rest} + ${+(1 - rest).toFixed(2)}*var(--bb-level,0));background:${at(c => c + ' 40%')},linear-gradient(90deg,${glow} 40%,${other} 60%);mask:${at(() => '#000 12%,rgb(0 0 0/.4) 45%')},radial-gradient(closest-side,${[stop(0, -7), stop(.9, 0), stop(.42, 7), stop(.14, 16), stop(0, 29)]})}
&${hot}:not([style*="--bb-level"])::before{opacity:1}
@media(prefers-reduced-motion:no-preference){html:not(.reduced-motion) &{&::before{transition:opacity .16s ease-out}&:is(${talking},${talking} *):not([style*="--bb-level"])::before{animation:bb-breath .9s ease-in-out infinite alternate}}}}}
@keyframes bb-breath{0%{opacity:${+(rest + (1 - rest) * .3).toFixed(2)}}}`;
};

// ---------- 铭牌 ----------
// 整行一层底色，往右亮起来，上沿一条细光。每款是 [颜色, 叠在上面的画, 画多宽]。画和行一样高，贴在行的右边。
// 宽是行高的几倍，从画的第一笔量到行的右边，改了画要重新量。长名字到那里就截断，规则在 looks.css。
const lines = (c, body) => svg(120, 40, `<linearGradient id='g' gradientUnits='userSpaceOnUse' x1='30' x2='120'><stop stop-color='rgb(${c})' stop-opacity='0'/><stop offset='1' stop-color='rgb(${c})' stop-opacity='.55'/></linearGradient><g stroke='url(#g)'>${body}</g>`);
export const plates = {
  titanium: [gold], grey: ['166,172,184'], mist: ['104,142,190'], moss: ['116,160,124'],
  contour: ['168,182,150', tools.art('plate-contour'), 1.2],
  bars: [gold, lines(gold, `<path d='${[2, 4, 3, 7, 11, 6, 9, 14, 8, 12, 5, 9, 4].map((r, i) => `M${64 + i * 4} ${20 - r}v${2 * r}`).join('')}' stroke-width='1.6' stroke-linecap='round'/>`), 1.45],
  beam: ['214,220,230', tools.art('plate-beam'), 1.3],
};
// --bb-max 是一行里的画最多做到行高的几倍（looks.css），更宽的画由 --bb-z 按比例缩小
const tall = 'auto calc(100%*var(--bb-z,1))', reach = wide => `--bb-z:min(1,var(--bb-max,9)/${wide});--bb-w:${wide}*var(--bb-z)*var(--bb-h);`;
export const sheen = k => {
  if (sets[k]) { // 画，垫在一层深色玻璃上
    const { wide, rim, glass: [left, right] } = sets[k].plate;
    return `${reach(wide)}background-image:${tools.art('plate-' + k)},linear-gradient(90deg,${left},${right} 60%);background-position:100%,0 0;background-size:${tall},auto;background-repeat:no-repeat;box-shadow:inset 0 0 0 1px ${rim};`;
  }
  const [c, art, wide] = plates[k], base = `linear-gradient(rgba(${c},.22) 1px,transparent 1px),linear-gradient(90deg,rgba(${c},.07),rgba(${c},.24));`;
  return art ? `${reach(wide)}background-image:${art},${base}background-size:${tall};background-position:100%;background-repeat:no-repeat;` : `background-image:${base}`;
};
export const tint = k => (sets[k] ? triple(sets[k].plate.badge) : plates[k][0]); // 徽章跟着铭牌的颜色
const plate = (ids, k) => `${bars(ids)}{--bb-c:${tint(k)};${dark} &{${sheen(k)}}}`;
// 套系的铭牌在浅色界面里也是深色玻璃，所以那一行的字换成浅的。--bb-glass 告诉名字样式：这里用深色界面的那份颜色
const setPlate = (ids, k) => `${bars(ids)}{--bb-s:80%;--bb-c:${tint(k)};${sheen(k)}${light} &{--text-primary:#f3f4f6;--text-secondary:#c3c7ce;--text-tertiary:#a4a9b2;--text-primary-muted:#c3c7ce;--text-tertiary-muted:#a4a9b2;--surface-interactive-selected-color:#f3f4f6;--background-secondary-lighter:#17181c;color:var(--text-secondary);--bb-l:max(l,.62);--bb-glass: ;}}`;
// 成员名单的状态和私聊右边的时间，字下面垫一层底色，只有字那么宽
const under = () => `:is(${member} [data-flx="channel.compact-member-custom-status.text"],${dm} [data-flx*="dm-item-timestamp"]){border-radius:3px;background:color-mix(in srgb,var(--background-secondary-lighter) var(--bb-s,0%),transparent)}`;

// ---------- 徽章 ----------
// 12 格的形状。成员名单里的徽章和社区标签上的小图形都用它
export const badges = {
  wave: 'M.75 5h1.5v2H.75zM3.75 2.75h1.5v6.5h-1.5zM6.75 1.25h1.5v9.5h-1.5zM9.75 4.25h1.5v3.5h-1.5z',
  star: 'M6 .5c.5 3.4 2.1 5 5.5 5.5C8.1 6.5 6.5 8.1 6 11.5 5.5 8.1 3.9 6.5.5 6 3.9 5.5 5.5 3.9 6 .5z',
  half: 'M6 .5a5.5 5.5 0 0 1 0 11zM6 .5a5.5 5.5 0 0 0 0 11V10a4 4 0 0 1 0-8z',
  slash: 'M.72 10.22l9.5-9.5 1.06 1.06-9.5 9.5zM.72 4.72l4-4 1.06 1.06-4 4zM6.22 10.22l4-4 1.06 1.06-4 4z',
  moon: 'M7.4.7a5.4 5.4 0 1 0 3.9 7.5A4.7 4.7 0 0 1 7.4.7z',
  peak: 'M4.4 2.2l2.7 4.5 1.2-1.9 3.2 5.7H.5z',
  target: 'M6 .5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11zM6 2a4 4 0 1 1 0 8a4 4 0 0 1 0-8zM6 4.4a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 0 0 0-3.2z',
  cross: 'M5.1.75h1.8V5.1h4.35v1.8H6.9v4.35H5.1V6.9H.75V5.1H5.1z',
};
const badge = (ids, k) => `${row(ids)}{position:relative;&::after{content:"";position:absolute;top:calc(50% - 6px);right:12px;width:12px;height:12px;background:rgb(var(--bb-c,166,172,184));clip-path:path("${badges[k]}")}}`;

// ---------- 资料卡 ----------
// 特效画在两处：横幅上面（::before、::after），卡片底色和文字之间（卡片的 ::before），所以盖不住字。
// 每层都是和卡片一样宽的正方形，坐标用百分比，小卡和完整资料用同一套数。--x --y 是头像的圆心，--g 是唱片纹的间距。
// 打开时动一次，1.1 秒停住。横幅是各人自己的图，所以光都用暖白。
const limb = 'radial-gradient(220% 220% at 62% 247.5%,', wedge = (...stops) => `conic-gradient(from var(--bb-turn) at var(--x) var(--y),${stops.join()})`;
const both = (move, dim, css) => `&::before,& ${banner}::after{${css};animation-name:bb-${move}}&::before{opacity:${dim}}`; // 横幅和卡片底上画同样的，底上淡一些
const disc = (x, y, r, a) => `radial-gradient(circle at ${x}% ${y}%,${L(a * .55)} ${r * .8}%,${L(a)} ${r - .5}%,transparent ${r}%)`;
// 光是一张透明底的画。光是白的，浅色界面里横幅也常常是浅的，所以先在横幅上垫一层暗
const scene = (move, k, more = '') => `${both(move, .5, tools.cover('effect-' + k) + more)}${light} & ${banner}::before{background:rgb(0 0 0/.3)}`;
export const effects = {
  // 卡片的底色从横幅下沿升起来，成一道地平线，光沿着它走到右边停下
  dawn: `& ${banner}::before{background:${limb}#fff 100%,${T(.7)} calc(100% + 1px),${L(.28)} calc(100% + 2px),${L(.1)} 102.5%,transparent 109%);mask:radial-gradient(33% 24% at 67% 27.5%,#000,rgb(0 0 0/.5) 45%,transparent);transform-origin:62% 247.5%;animation-name:bb-dawn}
& ${banner}::after{background:${limb}var(--background-primary) calc(100% - .5px),transparent calc(100% + .5px)),linear-gradient(rgb(0 0 0/.42),transparent 32%)}`,
  vinyl: both('turn', .16, `background:repeating-radial-gradient(circle at var(--x) var(--y),transparent 0 calc(var(--g)*.35),${L(.28)} calc(var(--g)*.62),transparent calc(var(--g)*.9) var(--g)),${L(.1)};mask:${wedge('transparent 26deg', 'rgb(0 0 0/.35) 44deg', '#000 57deg', 'rgb(0 0 0/.35) 70deg', 'transparent 92deg', 'rgb(0 0 0/.55) 124deg', 'transparent 152deg')},radial-gradient(circle at var(--x) var(--y),#000 24%,transparent 62%),repeating-radial-gradient(circle at var(--x) var(--y),#000 0 calc(var(--g)*6.6),rgb(0 0 0/.25) calc(var(--g)*6.9) calc(var(--g)*7.2),#000 calc(var(--g)*7.5));mask-composite:intersect`),
  window: scene('window', 'window'),
  rain: scene('fall', 'rain'),
  ripple: scene('spread', 'ripple', ';transform-origin:72% 20%'),
  stars: scene('in', 'stars'),
  bokeh: both('spread', .3, `background:${[[64, 6, 9, .16], [82, 20, 13, .13], [49, 24, 6, .2], [95, 3, 7, .2], [30, 5, 5, .13], [72, 50, 10, .1]].map(d => disc(...d))};transform-origin:74% 17%`),
  dial: both('turn', .4, `background:repeating-conic-gradient(from calc(var(--bb-turn) - .3deg) at var(--x) var(--y),${L(.8)} 0 .6deg,transparent .6deg 3deg);mask:linear-gradient(#000 38%,transparent 62%),radial-gradient(circle at var(--x) var(--y),transparent 39.8%,#000 40% 41.6%,transparent 41.8%),repeating-conic-gradient(from calc(var(--bb-turn) - .5deg) at var(--x) var(--y),#000 0 1deg,transparent 1deg 15deg),radial-gradient(circle at var(--x) var(--y),transparent 37.300%,#000 37.500% 44%,transparent 44.200%);mask-composite:intersect,add,intersect`),
};
const from = (name, css) => `@keyframes bb-${name}{0%{opacity:0;${css}}}`;
const moves = ['@property --bb-turn{syntax:"<angle>";inherits:false;initial-value:0deg}', from('dawn', 'transform:rotate(-13deg)'), from('turn', '--bb-turn:-70deg'), from('window', 'translate:-14%'), from('fall', 'translate:3% -14%'), from('spread', 'scale:.55'), from('in', '')].join('');
const layers = ['&::before', `& ${banner}::before`, `& ${banner}::after`];
// Fluxer 给卡片描的彩色粗边换成淡边。深色界面里卡片底色固定成 #101114，不跟各人自选的主题色走
const stage = ids => `${moves}
${profile(ids)}{isolation:isolate;${dark} &{--background-primary:#101114}border-color:rgb(255 255 255/.16) rgb(255 255 255/.06) rgb(255 255 255/.06)!important;--x:17.7%;--y:32.7%;--g:4px;
&[data-flx="user.user-profile-modal.div"]{--x:13.4%;--y:35%;--g:6px}&[data-flx$="mobile-sheet-content.container"]{--x:3.75rem;--y:11.75rem}
${layers}{content:"";position:absolute;z-index:1;inset:0 0 auto;aspect-ratio:1;pointer-events:none;animation:1.1s cubic-bezier(.16,1,.3,1) backwards}
&::before{z-index:-1}& :is([data-flx="user.user-profile-modal.profile-body.div--4"],[data-flx$="sheet-content.profile-content"]){background:none}
@media(prefers-reduced-motion:reduce){${layers}{animation:none!important}}
${layers.map(x => `${still} ${x}`)}{animation:none!important}}`;
const effect = (ids, k) => `${profile(ids)}{${effects[k]}}`;
// 套系的是三层：far 是横幅上的景，near 是景前面动的东西，base 是同一张景铺在卡片底上，往下淡出去，横幅下面就没有硬边。
// 浅色卡片底上不铺，横幅自己淡出去。from 是动之前的样子，then 是半路上的
const setEffect = (ids, k) => {
  const { effect: { far, near }, ease, time } = sets[k], parts = { base: { css: tools.cover('scene-' + k), from: 'opacity:0', time: far.time }, far, near };
  const coat = name => { const p = parts[name]; return `{${p.css};animation:bb-${k}-${name} ${p.time || time}s ${p.ease || ease} backwards}`; };
  return `${Object.entries(parts).map(([name, p]) => `@keyframes bb-${k}-${name}{0%{${p.from}}${p.then || ''}}`).join('')}
${profile(ids)}{&::before${coat('base')}&::before{mask:linear-gradient(#000 38%,transparent 66%)}& ${banner}{mask:linear-gradient(#000 calc(100% - 3px),transparent calc(100% - 1px))}& ${banner}::before${coat('far')}& ${banner}::after${coat('near')}${light} &{&::before{display:none}& ${banner}{mask:linear-gradient(#000 45%,transparent)}}}`;
};
// 边框沿着卡片的边画。选了资料卡配色就用那两个颜色
const P = 'var(--bb-p,#c8a96e)', solid = 'linear-gradient(#000 0 0)', ruler = (step, high) => `repeating-linear-gradient(90deg,${P} 0 1px,transparent 1px ${step}px) 0 0/100% ${high}px no-repeat`;
export const borders = {
  line: `inset:5px;border:1px solid ${P};opacity:.6`,
  double: `border:3px double ${P}`,
  blend: `padding:2px;background:linear-gradient(135deg,${P},var(--bb-q,#f4efe6));mask:${solid} content-box,${solid};mask-composite:exclude`,
  ruler: `background:${ruler(40, 8)},${ruler(8, 4)}`,
};
const edge = ids => `${profile(ids)}::after{content:"";position:absolute;z-index:2;inset:0;border-radius:inherit;pointer-events:none}`;
const border = (ids, k) => `${profile(ids)}::after{${borders[k]}}`;
// 颜色只在最上面的一条，卡片别的地方是各主题自己的底，所以换什么颜色字都看得清
const colors = (id, { a, b }) => `${profile([id])}{--bb-p:${a};--bb-q:${b};& ${banner}{border-top:5px solid;border-image:linear-gradient(90deg,${a},${b}) 1}}`;

// ---------- 名字 ----------
// 文件在我们自己的服务器上，所以谁看都一样，取的办法见 ../letters.js。后面跟着的是字还没到时先用的。
// 只有英文的几款，中文配一款气质近的。官方 Windows 应用取不到我们的文件，宋体、楷体、等宽在那里用电脑自带的。加一款见 ../../fonts.mjs。
const face = (...ks) => [...ks.map(k => `"BabaCom ${k}"`), '"Fluxer Sans"', '"Fluxer Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'sans-serif'].join();
export const fonts = {
  sans: '',
  serif: '"BabaCom songti","Songti SC",SimSun,serif', kai: '"BabaCom wenkai","Kaiti SC",KaiTi,serif', kaishu: face('kaishu'), xingshu: face('xingshu'), smiley: face('smiley'), marker: face('marker'),
  huangyou: face('huangyou'), kuaile: face('kuaile'), xiaowei: face('xiaowei'), pixel: face('pixel'),
  orbitron: face('orbitron', 'huangyou'), arcade: face('arcade', 'pixel'), bebas: face('bebas', 'huangyou'), pacifico: face('pacifico', 'kuaile'), mono: '"BabaCom mono",Consolas,Menlo,' + face(),
};
// 这些字只有一种粗细，浏览器描粗了会糊，所以关掉（font-synthesis）
// 字的颜色只由 --bb-fill 和 --bb-text 说了算，不动 color：那里还是身份组的颜色。社区要身份组优先，把这两个换掉就行，见 over
const A = 'var(--bb-a)', B = 'var(--bb-b)';
const paint = (image, text = 'transparent', more = '') => `background-image:var(--bb-fill,${image})!important;background-clip:text!important;-webkit-text-fill-color:var(--bb-text,${text})!important;${more}`;
export const styles = {
  solid: paint('none', A),
  blend: paint(`linear-gradient(90deg,${A},${B})`),
  split: paint(`linear-gradient(${A} 52%,${B} 0)`),
  prism: paint(`linear-gradient(90deg in oklch longer hue,${A},${B})`),
  // 平时停在一头，鼠标放上去光走一遍
  flow: paint(`linear-gradient(100deg,${A} 40%,${B} 50%,${A} 60%)`, 'transparent', `background-size:300% 100%!important;background-position:60% 0!important;transition:background-position .9s ease-out;&:hover{background-position:0 0!important}@media(prefers-reduced-motion:reduce){&{transition:none}}${still} &{transition:none}`),
  outline: paint('none', A, '-webkit-text-stroke:2px var(--bb-under);paint-order:stroke fill;'),
};
// 颜色由本人随便选，明度由这里保证：深色界面里不低于 .62，浅色界面里不高于 .55
const ink = c => `oklch(from ${c} var(--bb-l,max(l,.62)) c h)`;
// 资料卡的名字，行高装不下 y、g 的尾巴，加高一点
const legible = `${light}{--bb-l:min(l,.55)}${card} ${heading}{max-height:none;line-height:1.5;margin-block:-3px}`;
const name = (id, { style, font, a, b }) => `${named([id])}{--bb-a:${ink(a)};--bb-b:${ink(b)};--bb-under:${b};${fonts[font] && `font-family:${fonts[font]}!important;font-synthesis:none;`}${styles[style]}}`;
const setName = (ids, k) => {
  const { font = face(), css, night, day, glow } = sets[k].title;
  return `${named(ids)}{font-family:${font}!important;${css}--bb-f:${night};${paint('var(--bb-f)')}${light} &{--bb-d:var(--bb-glass) ${night};--bb-f:var(--bb-d,${day})}&${hot}{filter:var(--bb-cast,${glow})}}`;
};

// ---------- 社区 ----------
// 标签跟在名字后面。--bb-tag 是它最多占多宽，looks.css 里用
const tag = (ids, { text, mark, color }) => `:is(${[said(ids), `${row(ids)} [data-flx="channel.member-list-item.name-container"]`, `${voice(ids)} ${spoken}`, `${dm}:has(${friend}${who(ids)}) [data-flx^="channel.direct-message.dm-list-item.dm-item-name"]:not([data-flx*="name-text"])`, `${profile(ids)} ${heading}`]}){--bb-tag:${28 + 12 * text.length}px;&::after{content:"${text}";display:inline-block;flex:none;margin-inline-start:6px;padding:0 5px 0 17px;border-radius:4px;background:${svg(12, 12, `<path d='${badges[mark]}' fill='${color}'/>`)} 4px 50%/10px 10px no-repeat,rgb(128 132 142/.22);color:var(--text-tertiary,#a9aeb8);font:600 11px/16px Inter,system-ui,sans-serif;vertical-align:.1em;text-shadow:none;-webkit-text-stroke:0;-webkit-text-fill-color:currentColor}}`;
// 渐变身份组：按社区和身份组现在的颜色认。没有 !important，所以有名字样式的人，用自己的
const spot = (guild, q) => `:is([data-guild-id="${guild}"][data-flx^="channel.message-username"]${q},${member}:has([data-flx-guild-id="${guild}"]) [data-flx="channel.member-list-item.name"]${q})`;
const tinted = (guild, r) => spot(guild, `[style*="rgb(${triple(r.a)})"]`), shade = ({ a, b, c }) => `linear-gradient(90deg,${[a, b, c].filter(Boolean).map(ink)})`;
const role = (guild, r) => `${tinted(guild, r)}{background-image:${shade(r)};background-clip:text;-webkit-text-fill-color:transparent}`;
// 身份组优先的社区：字的颜色换回身份组的，字体和描边留着，颜色跟着身份组走。没有身份组颜色的人不变
const over = (guild, roles = []) => [`${spot(guild, '[style*="color"]')}{--bb-fill:none!important;--bb-text:currentColor!important;${['a', 'b', 'under'].map(k => `--bb-${k}:color-mix(in srgb,currentColor 45%,transparent)!important`).join(';')}}`,
  ...roles.map(r => `${tinted(guild, r)}{--bb-fill:${shade(r)}!important;--bb-text:transparent!important;--bb-cast:none!important}`)];

// 应用图标，图片在 icons/。只对自己的设备有效，见 icon.js
export const icons = ['night', 'paper', 'mist', 'moss', 'line', 'flame', 'grid', 'aurora'];

// ---------- 收进来的东西 ----------
// 只留下认识的选项，别的内容进不了大家共用的样式表。颜色只收 #RRGGBB。
export const has = (list, v) => typeof v === 'string' && Object.hasOwn(list, v);
const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), pair = v => hex(v?.a) && hex(v.b);
export const number = v => typeof v === 'string' && /^\d{10,20}$/.test(v);
const when = (ok, make = v => v) => v => (ok(v) ? make(v) : undefined);
const one = list => when(v => has(list, v)), any = list => when(v => packs.includes(v) || has(list, v)); // any：也可以挑一套里的
const kinds = {
  frame: any(frames), plate: any(plates), badge: one(badges), effect: any(effects), border: one(borders),
  // 套系的名字样式，字体和颜色都是配好的，只存名字
  name: v => (packs.includes(v?.style) ? { style: v.style } : has(styles, v?.style) && has(fonts, v.font) && pair(v) ? { style: v.style, font: v.font, a: v.a, b: v.b } : undefined),
  card: when(pair, ({ a, b }) => ({ a, b })),
  tag: when(number), // 戴哪个社区的标签，存社区号
};
// 社区那一份：标签、渐变身份组（a 是身份组在 Fluxer 里的颜色，靠它认），名字样式跟身份组颜色谁优先（role 是身份组，没写就是名字样式）
const guildKinds = {
  tag: when(v => typeof v?.text === 'string' && /^[0-9A-Za-z\u4e00-\u9fff]{1,4}$/.test(v.text) && has(badges, v.mark) && hex(v.color), ({ text, mark, color }) => ({ text, mark, color })),
  roles: when(v => Array.isArray(v) && v.length <= 12 && v.every(r => pair(r) && (r.c === undefined || hex(r.c))), v => v.map(({ a, b, c }) => ({ a, b, c }))),
  over: when(v => v === 'role'),
};
const sift = list => x => Object.fromEntries(Object.keys(list).map(k => [k, list[k](x?.[k])]).filter(([, v]) => v !== undefined));
export const known = Object.keys(kinds), guildKnown = Object.keys(guildKinds);
export const clean = sift(kinds), cleanGuild = sift(guildKinds);

// ---------- 所有人的打扮 ----------
export const chosen = (look, kind) => (kind === 'name' ? look.name?.style : look[kind]);
// people 是 [用户号, 选项] 一对一对，guilds 是 [社区号, 标签和身份组] 一对一对。一款只写一遍，后面列出用它的人。没有人用的不写。
export function css(people, guilds = []) {
  const wearers = (kind, ok, f) => { const ids = people.filter(([, look]) => ok(chosen(look, kind))).map(([id]) => id); return ids.length && f(ids); };
  const worn = (kind, list, f) => Object.keys(list).map(k => wearers(kind, v => v === k, ids => f(ids, k)));
  const shared = (kind, list, f) => wearers(kind, v => has(list, v), f); // 同一类里各款都一样的那部分
  const lettered = people.some(([, look]) => look.name);
  return [
    shared('frame', frames, framed), worn('frame', frames, frame), worn('frame', sets, setFrame),
    worn('plate', plates, plate), shared('plate', sets, under), worn('plate', sets, setPlate),
    worn('badge', badges, badge),
    shared('effect', { ...effects, ...sets }, stage), worn('effect', effects, effect), worn('effect', sets, setEffect),
    shared('border', borders, edge), worn('border', borders, border),
    guilds.map(([id, g]) => [(g.roles || []).map(r => role(id, r)), g.over && lettered && over(id, g.roles)]),
    lettered && legible, worn('name', sets, setName),
    people.map(([id, look]) => [has(styles, chosen(look, 'name')) && name(id, look.name), look.card && colors(id, look.card)]),
    guilds.map(([id, g]) => g.tag && wearers('tag', v => v === id, ids => tag(ids, g.tag))),
  ].flat(3).filter(Boolean).join('\n');
}
