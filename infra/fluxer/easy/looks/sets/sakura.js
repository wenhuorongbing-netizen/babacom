// 绯樱水墨。夜里的水墨云，月光斜着照下来，落几片樱花，角上一方朱红印。
// 花瓣、墨云和印章是切好的图，在 ../art/。
export default ({ art, a }) => {
  const ink = '#181A1F', pink = '#F4A6BA', petal = '#FFD6E0', red = '#C93B2B', paper = '#F7EFEA';
  const soft = 'cubic-bezier(.22,1,.36,1)';
  // 月光：从右上斜着下来的两道，边是虚的
  const moon = `linear-gradient(125deg,transparent 40%,${a(paper, .05)} 46%,${a(paper, .22)} 52%,${a(paper, .06)} 57%,${a(paper, .14)} 61%,transparent 68%)`;
  return {
    name: '绯樱水墨', note: '月光照着水墨云，落几片樱花',
    colors: { [ink]: '墨', [petal]: '花瓣', [pink]: '绯樱', [red]: '朱印', [paper]: '月白' },
    ease: soft, time: 3.2, move: '花瓣顺着月光飘下来，越来越慢，停在那里',
    frame: { inset: 30, rest: .2, glow: pink, spots: [[77, 21.5, 11, pink], [84, 66, 10, pink], [21, 78, 12, pink], [76, 83.5, 9, red]] },
    plate: {
      wide: 1.75, badge: petal, rim: a(petal, .16),
      layers: [[art('plate-sakura'), '100%', 'tall'], [`linear-gradient(90deg,${a(ink, .94)} 45%,${a('#3a3c41', .94)} 82%)`]],
    },
    effect: {
      far: { css: `background:${art('ink')} 0 0/100% auto no-repeat,radial-gradient(70% 40% at 78% 4%,${a(paper, .16)},transparent),linear-gradient(${a(ink, .72)},${a(ink, .5)} 36%)`, from: 'opacity:0', time: 1.4, ease: 'ease-out' },
      near: { css: `background:${art('petals')} 0 0/100% auto no-repeat,${art('petals-soft')} 0 -16px/100% auto no-repeat,${moon} 50% 0/160% 100% no-repeat`, from: 'opacity:0;background-position:46px -58px,96px -120px,100% 0' },
      base: { css: `opacity:.3;background:${art('petals-soft')} 0 70%/100% auto no-repeat,linear-gradient(125deg,transparent 30%,${a(paper, .12)} 50%,transparent 66%)`, from: 'opacity:0;background-position:60px 40%,0 0' },
    },
    title: {
      font: '"Noto Serif SC","Songti SC",Georgia,serif', css: 'font-weight:600;letter-spacing:.02em;', say: '宋体，月白色',
      dark: `linear-gradient(${paper},${paper})`, light: `linear-gradient(90deg,${ink} 40%,${red})`, hot: `drop-shadow(0 0 6px ${a(pink, .5)})`,
    },
  };
};
