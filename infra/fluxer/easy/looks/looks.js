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
export const plates = { titanium: '200,169,110', grey: '139,144,154' };
// 12 格的形状，和 ../style/parts.js 里画的是同一套
export const badges = {
  wave: 'M.75 5h1.5v2H.75zM3.75 2.75h1.5v6.5h-1.5zM6.75 1.25h1.5v9.5h-1.5zM9.75 4.25h1.5v3.5h-1.5z',
  star: 'M6 .5c.5 3.4 2.1 5 5.5 5.5C8.1 6.5 6.5 8.1 6 11.5 5.5 8.1 3.9 6.5.5 6 3.9 5.5 5.5 3.9 6 .5z',
  half: 'M6 .5a5.5 5.5 0 0 1 0 11zM6 .5a5.5 5.5 0 0 0 0 11V10a4 4 0 0 1 0-8z',
  slash: 'M.72 10.22l9.5-9.5 1.06 1.06-9.5 9.5zM.72 4.72l4-4 1.06 1.06-4 4zM6.22 10.22l4-4 1.06 1.06-4 4z',
};

// 只留下认识的选项。别的内容进不了大家共用的样式表。
const lists = { frame: frames, plate: plates, badge: badges };
export function clean(x) {
  const out = {};
  for (const k in lists) if (typeof x?.[k] === 'string' && Object.hasOwn(lists[k], x[k])) out[k] = x[k];
  return out;
}

export function rules(id, { frame, plate, badge }) {
  // 记号是 Fluxer 自己写在页面上的。语音列表那行没有用户号，只能认头像网址，所以用默认头像的人那行不变。
  const who = `[data-flx-user-id="${id}"]`, row = `button[data-flx^="channel.member-list-item"]:has(${who})`;
  const voice = `[data-flx="app.voice-participant-item.participant-row.click"]:has([src*="/${id}/"])`, out = [];
  // --bb-frame 给 ../app.js 的通话页读
  if (frame) out.push(`${who}{--bb-frame:${frame}}${who}:not([data-flx-size="16"])::after{content:"";position:absolute;inset:-3px;box-sizing:border-box;border-radius:50%;pointer-events:none;opacity:.7;transition:opacity .15s ease-out,box-shadow .15s ease-out;${frames[frame]}}`
    + `${who}[class*="Speaking"]::after,[class*="Speaking"] ${who}::after{opacity:1;${frame === 'pulse' ? `box-shadow:0 0 10px 2px ${T(.35)};` : ''}}`);
  if (plate) out.push(`html:not(.theme-light) :is(${row},${voice}){background-image:radial-gradient(50% 55% at 60% 50%,rgba(${plates[plate]},.14),rgba(${plates[plate]},.06) 50%,transparent);background-position:100%;background-size:55% 100%;background-repeat:no-repeat}`);
  if (badge) out.push(`${row}{position:relative}${row}::after{content:"";position:absolute;top:calc(50% - 6px);right:12px;width:12px;height:12px;background:rgb(${plates[plate] || plates.grey});clip-path:path("${badges[badge]}")}`);
  return out.join('\n');
}
