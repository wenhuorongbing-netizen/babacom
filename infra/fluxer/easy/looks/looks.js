// 打扮的选项，和把一份打扮变成 CSS 的规则。网页的预览和服务器（../../looks-server.js）用的是同一份。
// Fluxer 里只有 CSS，不知道音量。所以那里的头像框是静止的，说话时亮起来。跟着声音动的在 ../style/voice.js。
const T = a => `rgba(200,169,110,${a})`;
const ring = 'mask:radial-gradient(farthest-side,transparent calc(100% - 2px),#000 calc(100% - 1.5px));';
export const frames = {
  pulse: `border:1px solid ${T(.8)};`,
  orbit: `transform:rotate(40deg);background:radial-gradient(circle at 50% 2px,#fff 1.5px,transparent 2px),conic-gradient(transparent 22deg,${T(1)} 23deg 337deg,transparent 338deg);mask:radial-gradient(circle at 50% 2px,#000 2px,transparent 2.5px),radial-gradient(farthest-side,transparent calc(100% - 1.5px),#000 calc(100% - 1px));`,
  prism: `background:conic-gradient(from 200deg,rgb(255 255 255/.22),oklch(.86 .05 20) 24deg,oklch(.91 .05 90) 46deg,oklch(.9 .05 165) 66deg,oklch(.86 .05 245) 88deg,oklch(.82 .045 310) 108deg,rgb(255 255 255/.22) 144deg 190deg,oklch(.86 .04 245) 232deg,oklch(.9 .04 165) 252deg,rgb(255 255 255/.22) 292deg);${ring}`,
  dots: `background:repeating-conic-gradient(from -2.5deg,${T(1)} 0 5deg,transparent 5deg 15deg);${ring}`,
};
export const plates = { titanium: '200,169,110', grey: '166,172,184', mist: '104,142,190', moss: '116,160,124' };
// 铭牌的料子：整行一层底色，往右亮起来，上沿一条细光
export const sheen = c => `linear-gradient(rgba(${c},.22) 1px,transparent 1px),linear-gradient(90deg,rgba(${c},.07),rgba(${c},.24))`;
// 12 格的形状，和 ../style/parts.js 里画的是同一套
export const badges = {
  wave: 'M.75 5h1.5v2H.75zM3.75 2.75h1.5v6.5h-1.5zM6.75 1.25h1.5v9.5h-1.5zM9.75 4.25h1.5v3.5h-1.5z',
  star: 'M6 .5c.5 3.4 2.1 5 5.5 5.5C8.1 6.5 6.5 8.1 6 11.5 5.5 8.1 3.9 6.5.5 6 3.9 5.5 5.5 3.9 6 .5z',
  half: 'M6 .5a5.5 5.5 0 0 1 0 11zM6 .5a5.5 5.5 0 0 0 0 11V10a4 4 0 0 1 0-8z',
  slash: 'M.72 10.22l9.5-9.5 1.06 1.06-9.5 9.5zM.72 4.72l4-4 1.06 1.06-4 4zM6.22 10.22l4-4 1.06 1.06-4 4z',
};

// 资料卡特效。画在两层上：横幅上面一层（::before、::after），卡片底色和文字之间一层（卡片的 ::before），所以盖不住字。
// 两层都是和卡片一样宽的正方形，坐标用百分比，小卡和完整资料用同一套数。--x --y 是头像的圆心，--g 是唱片纹的间距。
// 打开时动一次，1.1 秒停住。横幅是各人自己的图，所以光用暖白，钛金只有晨线那一根细线。
// Fluxer 给卡片描的彩色粗边换成淡边，上边亮一点。卡片底色固定成 #101114，不是纯黑，也不跟各人自选的主题色走。
const L = a => `rgb(255 246 232/${a})`;
const card = ':is([data-flx$=".profile-card-layout.profile-card"],[data-flx="user.user-profile-modal.div"],[data-flx$="mobile-sheet-content.container"])';
const banner = ':is([data-flx*=".banner-wrapper."],[data-flx$="profile-media-header.button.image-key-down"],[data-flx$="sheet-content.banner-container"])';
const limb = 'radial-gradient(220% 220% at 62% 247.5%,', wedge = (...stops) => `conic-gradient(from var(--bb-turn) at var(--x) var(--y),${stops.join()})`;
export const effects = {
  // 晨线：卡片的底色从横幅下沿升起来，成一道地平线，光沿着它走到右边停下
  dawn: `& ${banner}::before{background:${limb}#fff 100%,${T(.7)} calc(100% + 1px),${L(.28)} calc(100% + 2px),${L(.1)} 102.5%,transparent 109%);mask:radial-gradient(33% 24% at 67% 27.5%,#000,rgb(0 0 0/.5) 45%,transparent);transform-origin:62% 247.5%;animation-name:bb-dawn}
& ${banner}::after{background:${limb}var(--background-primary) calc(100% - .5px),transparent calc(100% + .5px)),linear-gradient(rgb(0 0 0/.42),transparent 32%)}`,
  // 唱片：以头像为圆心的细纹，只有光照到的那一片看得见
  vinyl: `&::before,& ${banner}::after{background:repeating-radial-gradient(circle at var(--x) var(--y),transparent 0 calc(var(--g)*.35),${L(.28)} calc(var(--g)*.62),transparent calc(var(--g)*.9) var(--g)),${L(.1)};mask:${wedge('transparent 26deg', 'rgb(0 0 0/.35) 44deg', '#000 57deg', 'rgb(0 0 0/.35) 70deg', 'transparent 92deg', 'rgb(0 0 0/.55) 124deg', 'transparent 152deg')},radial-gradient(circle at var(--x) var(--y),#000 24%,transparent 62%),repeating-radial-gradient(circle at var(--x) var(--y),#000 0 calc(var(--g)*6.6),rgb(0 0 0/.25) calc(var(--g)*6.9) calc(var(--g)*7.2),#000 calc(var(--g)*7.5));mask-composite:intersect;animation-name:bb-vinyl}
&::before{opacity:.16}`,
  // 窗光：一扇窗的光斜着落下来，越往下越淡
  window: `&::before,& ${banner}::after{background:linear-gradient(${L(.16)},${L(.11)} 35%,${L(.05)} 80%);mask:linear-gradient(90deg,transparent 58%,#000 62% 75%,transparent 79%,#000 83% 87%,transparent 99%),linear-gradient(#000 13%,transparent 15% 16%,#000 18% 41%,transparent 44% 45%,#000 48%,transparent 82%);mask-composite:intersect;transform:skewX(-24deg);transform-origin:0 0;animation-name:bb-window}
&::before{opacity:.36}`,
};
const moves = `@property --bb-turn{syntax:"<angle>";inherits:false;initial-value:0deg}
@keyframes bb-dawn{0%{opacity:0;transform:rotate(-13deg)}}
@keyframes bb-vinyl{0%{opacity:0;--bb-turn:-70deg}}
@keyframes bb-window{0%{opacity:0;translate:-14%}}`;
// 一款特效只写一遍，后面列出用它的人。没有人用的不写。
function worn(name, ids) {
  return `${card}:has(:is(header,[data-flx$="sheet-content.avatar-container"]) :is(${ids.map(id => `[data-flx-user-id="${id}"]`)})){isolation:isolate;--background-primary:#101114;border-color:rgb(255 255 255/.16) rgb(255 255 255/.06) rgb(255 255 255/.06)!important;--x:17.7%;--y:32.7%;--g:4px;
&[data-flx="user.user-profile-modal.div"]{--x:13.4%;--y:35%;--g:6px}&[data-flx$="mobile-sheet-content.container"]{--x:3.75rem;--y:11.75rem}
&::before,& ${banner}::before,& ${banner}::after{content:"";position:absolute;z-index:1;inset:0 0 auto;aspect-ratio:1;pointer-events:none;animation:1.1s cubic-bezier(.16,1,.3,1) backwards}
&::before{z-index:-1}& [data-flx="user.user-profile-modal.profile-body.div--4"]{background:none}
${effects[name]}
@media(prefers-reduced-motion:reduce){&::before,& ${banner}::before,& ${banner}::after{animation:none}}
html.reduced-motion &::before,html.reduced-motion & ${banner}::before,html.reduced-motion & ${banner}::after{animation:none}}`;
}

// 只留下认识的选项。别的内容进不了大家共用的样式表。
const lists = { frame: frames, plate: plates, badge: badges, effect: effects };
export const known = Object.keys(lists);
export function clean(x) {
  const out = {};
  for (const k in lists) if (typeof x?.[k] === 'string' && Object.hasOwn(lists[k], x[k])) out[k] = x[k];
  return out;
}

// 所有人的打扮，[用户号, 选项] 一对一对地给
export function css(people) {
  const groups = Object.keys(effects).map(name => [name, people.filter(([, look]) => look.effect === name).map(([id]) => id)]).filter(([, ids]) => ids.length);
  return [...people.map(p => rules(...p)), groups.length && moves, ...groups.map(g => worn(...g))].filter(Boolean).join('\n');
}

function rules(id, { frame, plate, badge }) {
  // 记号是 Fluxer 自己写在页面上的。语音列表那行没有用户号，只能认头像网址，所以用默认头像的人那行不变。
  const who = `[data-flx-user-id="${id}"]`, row = `button[data-flx^="channel.member-list-item"]:has(${who})`;
  const voice = `[data-flx="app.voice-participant-item.participant-row.click"]:has([src*="/${id}/"])`, out = [];
  // --bb-frame 给 ../app.js 的通话页读
  if (frame) out.push(`${who}{--bb-frame:${frame}}${who}:not([data-flx-size="16"])::after{content:"";position:absolute;inset:-3px;box-sizing:border-box;border-radius:50%;pointer-events:none;opacity:.7;transition:opacity .15s ease-out,box-shadow .15s ease-out;${frames[frame]}}`
    + `${who}[class*="Speaking"]::after,[class*="Speaking"] ${who}::after{opacity:1;${frame === 'pulse' ? `box-shadow:0 0 10px 2px ${T(.35)};` : ''}}`);
  if (plate) out.push(`html:not(.theme-light) :is(${row},${voice}){background-image:${sheen(plates[plate])}}`);
  if (badge) out.push(`${row}{position:relative}${row}::after{content:"";position:absolute;top:calc(50% - 6px);right:12px;width:12px;height:12px;background:rgb(${plates[plate] || plates.grey});clip-path:path("${badges[badge]}")}`);
  return out.join('\n');
}
