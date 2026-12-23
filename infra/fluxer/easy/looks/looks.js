// 打扮的选项，和把一份打扮变成 CSS 的规则。网页的预览和服务器（../../looks-server.js）用的是同一份。
export const frames = { goose: '鹅抱抱', cat: '猫值班', chilli: '红油上头', noodle: '捞一把', egg: '加个蛋', beer: '满上', crab: '横着走', mushroom: '串门' };
export const plates = { goose: '开嗓', noodle: '面到头', pepper: '微辣', cheers: '碰一个', shutter: '收摊', moon: '月亮饼' };
export const effects = { steam: '热气', oil: '滚油', neon: '跳闸', skewer: '飞签', dumpling: '漏馅' };
export const fonts = { sans: '黑体', serif: '宋体', kai: '楷体' };
export const styles = { sign: '招牌', print: '套印', swipe: '油刷', tube: '灯管', ticket: '撕票', wok: '爆炒' };

// 站在资料卡底边的效果要多高的地方，免得挡住卡片最下面的按钮。飞签扎在上面的横幅上，不占地方
const foot = { steam: 116, oil: 72, neon: 72 };
const stacks = {
  sans: '',
  serif: 'font-family:"Songti SC","Noto Serif SC","Noto Serif CJK SC",SimSun,serif!important;',
  kai: 'font-family:"Kaiti SC",STKaiti,KaiTi,"Noto Serif SC",serif!important;',
};
const clip = '-webkit-background-clip:text!important;background-clip:text!important;-webkit-text-fill-color:transparent;';
// 压在颜色上的字：底色亮就用深色字，底色暗就用米色字
const on = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 120 ? '#101522' : '#fff4d8'; };
const paint = {
  sign: (a, b) => `color:${a}!important;text-shadow:max(1px,.04em) max(1px,.04em) 0 #101522,max(2px,.1em) max(2px,.1em) 0 ${b};`,
  print: (a, b) => `background:linear-gradient(${a} 35%,transparent 75%),radial-gradient(${b} 45%,transparent 55%) 0 0/3px 3px,${a}!important;${clip}`,
  swipe: (a, b) => `color:${on(a)}!important;background:linear-gradient(178deg,transparent 78%,${b} 79%,${b} 86%,transparent 87%),${a}!important;display:inline-block!important;max-width:100%;padding:0 .5em!important;clip-path:polygon(2% 14%,9% 4%,40% 8%,70% 0,99% 9%,96% 26%,100% 38%,97% 55%,99% 72%,94% 92%,62% 96%,30% 100%,3% 91%,5% 74%,0 62%,3% 44%,0 30%);`,
  tube: (a, b) => `color:color-mix(in srgb,${a} 12%,#fff)!important;-webkit-text-stroke:.07em ${a};paint-order:stroke fill;text-shadow:0 0 .4em ${b},0 0 .8em ${b};`,
  ticket: (a, b) => `display:inline-block!important;max-width:100%;padding:0 10px 0 8px!important;color:${on(a)}!important;background:linear-gradient(90deg,${b} 4px,${a} 4px)!important;clip-path:polygon(0 0,100% 0,calc(100% - 4px) 17%,100% 33%,calc(100% - 4px) 50%,100% 67%,calc(100% - 4px) 83%,100% 100%,0 100%);`,
  wok: (a, b) => `font-style:italic!important;background-image:linear-gradient(90deg,${a},${b},${a})!important;background-size:200% 100%;${clip}animation:bb-flow 3s linear infinite;`,
};
export const lettering = n => `font-weight:800!important;${stacks[n.font]}${paint[n.style](n.a, n.b)}`;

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

// base 是图片地址的开头。样式表里用相对地址就行，直接写进 Fluxer 的样式要用完整网址
export function rules(id, look, base = '') {
  // 记号是 Fluxer 自己写在页面上的。语音列表那行没有用户号，只能认头像网址，所以用默认头像的人那行不变。
  const who = `[data-flx-user-id="${id}"]`;
  const row = `button[data-flx^="channel.member-list-item"]:has(${who})`, voice = `[data-flx="app.voice-participant-item.participant-row.click"]:has([src*="/${id}/"])`;
  const card = `[data-flx="user.profile.profile-card.profile-card-layout.profile-card"]:has([data-flx="user.profile.profile-card.profile-card-banner.header-section"] ${who})`;
  const { frame, name, plate, effect, card: tint } = look, out = [];
  // 图中间的圆占图宽的一半，比头像小一点点，正好盖住头像的边
  if (frame) out.push(`${who}:not([data-flx-size="16"])::after{content:"";position:absolute;inset:-47%;background:url(${base}f/${frame}.webp) center/contain no-repeat;pointer-events:none}`);
  if (name) out.push(`[data-user-id="${id}"][data-flx^="channel.message-username"],${row} [data-flx="channel.member-list-item.name"],${voice} [data-flx^="app.voice-participant-item.participant-name"],[data-flx$="cursor-pointer.tile-click"]:has(${who}) [data-flx$="participant-name-text"],${card} [data-flx$="name-button.display-name-click"]{${lettering(name)}}`);
  if (plate) out.push(`html:not(.theme-light) :is(${row},${voice}){background:url(${base}p/${plate}.webp) right center/cover no-repeat}`);
  if (tint) out.push(`${card}{border-color:${tint.a}!important;background:linear-gradient(${[tint.a, tint.b].map(c => `color-mix(in srgb,${c} 45%,var(--background-primary))`)})}`);
  if (foot[effect]) out.push(`${card}{padding-bottom:${foot[effect]}px!important}`);
  if (effect) out.push(`${card}::after{content:"";position:absolute;inset:0;${effect === 'skewer' ? 'bottom:auto;height:148px;' : ''}border-radius:inherit;background:url(${base}fx/${effect}.svg) 0 0/100% 100% no-repeat;pointer-events:none}`);
  return out.join('\n');
}
