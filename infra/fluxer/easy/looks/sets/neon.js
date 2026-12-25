// 霓虹。下雨的夜街，青和品红两道光。
export default ({ art, a }) => {
  const shell = '#1F242D', cyan = '#00F0FF', pink = '#FF2A85', cold = '#F2F7FF';
  return {
    name: '霓虹', note: '下雨的夜街，青和品红两道光',
    colors: { [shell]: '机壳', [cyan]: '青', [pink]: '品红', [cold]: '冷白' },
    ease: 'cubic-bezier(.2,.9,.25,1)', time: .7, move: '光刃一下扫过去，信号抖一抖就稳住',
    frame: { inset: 26.8, rest: .3, glow: cyan, other: pink, spots: [[82, 14, 8, pink], [91, 54, 6, pink], [8.5, 55, 6, cyan]] },
    plate: { wide: 1.75, badge: cyan, rim: a(cyan, .16), layers: [[art('plate-neon'), '100%', 'tall'], [`linear-gradient(90deg,${a('#14171d', .96)},${a('#000000', .96)} 60%)`]] },
    effect: {
      far: { css: `background:${art('scene-neon')} 0 0/100% auto no-repeat`, from: 'opacity:0', time: .6, ease: 'ease-out' },
      near: { css: `background:${art('front-neon')} 0 0/100% auto no-repeat`, from: `opacity:0;translate:-34% 14%;filter:drop-shadow(3px 0 ${cyan}) drop-shadow(-3px 0 ${pink})`, then: `50%{opacity:1;translate:3px;filter:drop-shadow(-3px 0 ${cyan}) drop-shadow(3px 0 ${pink})}72%{translate:-2px}` },
    },
    title: {
      font: 'Inter,"PingFang SC","Microsoft YaHei",system-ui,sans-serif', css: 'font-weight:700;', say: '粗体，冷白；说话时边上错开一丝青和品红',
      dark: `linear-gradient(${cold},${cold})`, light: `linear-gradient(${shell},${shell})`, hot: `drop-shadow(.8px 0 ${a(cyan, .75)}) drop-shadow(-.8px 0 ${a(pink, .75)})`,
    },
  };
};
