// 打扮的选项，和把一份打扮变成 CSS 的规则。网页的预览和服务器（../../looks-server.js）用的是同一份。
export const frames = { boar: '小猪', sakura: '樱花', koi: '锦鲤', hotpot: '火锅', pretzel: '麦穗', headset: '耳机', stars: '星空', winter: '冬天' };
export const plates = { night: '夜空', bamboo: '竹林', wave: '海浪', sakura: '樱花', neon: '霓虹', wheat: '麦田' };
export const effects = { snow: '下雪', petals: '花瓣', stars: '星光', bubbles: '气泡', confetti: '彩纸' };
export const fonts = { sans: '黑体', serif: '宋体', kai: '楷体' };
export const styles = { solid: '纯色', blend: '渐变', flow: '流光', neon: '霓虹', outline: '描边', pop: '立体' };

const stacks = {
  sans: '',
  serif: 'font-family:"Songti SC","Noto Serif SC","Noto Serif CJK SC",SimSun,serif!important;',
  kai: 'font-family:"Kaiti SC",STKaiti,KaiTi,"Noto Serif SC",serif!important;',
};
const clip = '-webkit-background-clip:text!important;background-clip:text!important;-webkit-text-fill-color:transparent;';
const paint = {
  solid: a => `color:${a}!important;`,
  blend: (a, b) => `background:linear-gradient(90deg,${a},${b})!important;${clip}`,
  flow: (a, b) => `background-image:linear-gradient(90deg,${a},${b},${a})!important;background-size:200% 100%;${clip}animation:bb-flow 4s linear infinite;`,
  neon: (a, b) => `color:color-mix(in srgb,${a} 35%,var(--bb-lit,#fff))!important;text-shadow:0 0 3px ${a},0 0 8px ${b};`,
  outline: (a, b) => `color:${a}!important;-webkit-text-stroke:3px ${b};paint-order:stroke fill;`,
  pop: (a, b) => `color:${a}!important;text-shadow:1px 1px 0 ${b},2px 2px 0 ${b};`,
};

// 只留下认识的选项。别的内容进不了大家共用的样式表。
const one = (list, v) => (typeof v === 'string' && Object.hasOwn(list, v) ? v : undefined);
const color = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
export function clean(x) {
  const out = {}, n = x?.name, c = x?.card;
  for (const [k, list] of [['frame', frames], ['plate', plates], ['effect', effects]]) if (one(list, x?.[k])) out[k] = x[k];
  if (one(styles, n?.style) && one(fonts, n.font) && color(n.a) && color(n.b)) out.name = { style: n.style, font: n.font, a: n.a, b: n.b };
  if (color(c?.a) && color(c.b)) out.card = { a: c.a, b: c.b };
  return out;
}

export function rules(id, look) {
  // 记号是 Fluxer 自己写在页面上的。语音列表那行没有用户号，只能认头像网址，所以用默认头像的人那行不变。
  const who = `[data-flx-user-id="${id}"]`;
  const row = `button[data-flx^="channel.member-list-item"]:has(${who})`, voice = `[data-flx="app.voice-participant-item.participant-row.click"]:has([src*="/${id}/"])`;
  const card = `[data-flx="user.profile.profile-card.profile-card-layout.profile-card"]:has([data-flx="user.profile.profile-card.profile-card-banner.header-section"] ${who})`;
  const { frame, name, plate, effect, card: tint } = look, out = [];
  if (frame) out.push(`${who}:not([data-flx-size="16"])::after{content:"";position:absolute;inset:-12.5%;background:url(f/${frame}.webp) center/contain no-repeat;pointer-events:none}`);
  if (name) out.push(`[data-user-id="${id}"][data-flx^="channel.message-username"],${row} [data-flx="channel.member-list-item.name"],${voice} [data-flx^="app.voice-participant-item.participant-name"],[data-flx$="cursor-pointer.tile-click"]:has(${who}) [data-flx$="participant-name-text"],${card} [data-flx$="name-button.display-name-click"]{${stacks[name.font]}${paint[name.style](name.a, name.b)}}`);
  if (plate) out.push(`html:not(.theme-light) :is(${row},${voice}){background:url(p/${plate}.webp) right center/cover no-repeat}`);
  if (tint) out.push(`${card}{border-color:${tint.a}!important;background:linear-gradient(${[tint.a, tint.b].map(c => `color-mix(in srgb,${c} 45%,var(--background-primary))`)})}`);
  if (effect) out.push(`${card}::after{content:"";position:absolute;inset:0;border-radius:inherit;background:url(fx/${effect}.svg) 0 0/300px 400px;pointer-events:none;animation:bb-${{ stars: 'twinkle 3s ease-in-out', bubbles: 'rise 16s linear' }[effect] || 'fall 16s linear'} infinite}`);
  return out.join('\n');
}
