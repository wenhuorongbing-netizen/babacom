// 星轨。银河、弯月和香槟金的轨道，划过一颗流星。
export default ({ art, a }) => {
  const gold = '#E8D5B5', titan = '#C8A96E', violet = '#8F7BFF', blue = '#0B1324', night = '#04071C';
  return {
    name: '星轨', note: '银河、弯月和香槟金的轨道',
    colors: { [gold]: '香槟金', [titan]: '钛金', [violet]: '星云紫', [blue]: '藏蓝', [night]: '夜空' },
    ease: 'cubic-bezier(.3,.6,.2,1)', time: 1.8, move: '一颗流星从右上划下来，后面的星星跟着亮',
    frame: { inset: 28.8, rest: .2, glow: titan, other: violet, spots: [[78, 75.5, 13, gold], [17, 29, 9, gold], [51, 8.5, 6, gold]] },
    plate: { wide: 1.75, badge: gold, rim: a(gold, .24), layers: [[art('plate-astral'), '100%', 'tall'], [`linear-gradient(90deg,${a(blue, .96)},${a('#030d2c', .96)} 60%)`]] },
    effect: {
      far: { css: `background:${art('scene-astral')} 0 0/100% auto no-repeat`, from: 'opacity:0', time: 1.2, ease: 'ease-out' },
      near: { css: `background:${art('front-astral')} 0 0/100% auto no-repeat;mask:linear-gradient(to bottom left,#000 45%,transparent 55%) 100% 0/300% 300%`, from: 'mask-position:0 100%;translate:9% -5%' },
    },
    title: {
      font: 'Inter,"PingFang SC","Microsoft YaHei",system-ui,sans-serif', css: 'font-weight:600;letter-spacing:.04em;', say: '字距略宽，从白渐到香槟金',
      dark: `linear-gradient(${a('#ffffff', 1)} 20%,${gold})`, light: `linear-gradient(${blue},${a('#7a5f2c', 1)})`, hot: `drop-shadow(0 0 5px ${a(titan, .55)})`,
    },
  };
};
