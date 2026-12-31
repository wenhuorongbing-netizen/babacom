// 夜樱。月夜的樱花，水墨画的圈，几片花瓣飘下来。
export default ({ a, cover }) => {
  const ink = '#181A1F', pink = '#F4A6BA', petal = '#FFD6E0', red = '#C93B2B', paper = '#F7EFEA';
  return {
    note: '月亮底下的樱花，飘几片花瓣',
    colors: { [ink]: '墨', [petal]: '花瓣', [pink]: '樱粉', [red]: '朱红', [paper]: '月白' },
    ease: 'cubic-bezier(.22,1,.36,1)', time: 3.2, move: '花瓣从月亮那边飘下来，越来越慢，停在那里',
    frame: { inset: 27.6, rest: .2, glow: pink, spots: [[82, 15, 12, pink], [86, 37, 10, pink], [58, 11, 9, pink], [21, 72, 8, red]] },
    plate: { wide: 1.85, badge: petal, rim: a(petal, .16), glass: [a(ink, .96), a('#0b0c10', .96)] },
    effect: {
      far: { css: cover('scene-sakura'), from: 'opacity:0', time: 1.2, ease: 'ease-out' },
      near: { css: cover('front-sakura'), from: 'opacity:0;translate:16% -24%;rotate:14deg;scale:1.2' },
    },
    title: {
      font: '"BabaCom songti","Songti SC",SimSun,serif', css: 'font-weight:600;font-synthesis:none;letter-spacing:.02em;',
      night: `linear-gradient(${paper},${paper})`, day: `linear-gradient(90deg,${ink} 40%,${red})`, glow: `drop-shadow(0 0 6px ${a(pink, .5)})`,
    },
  };
};
