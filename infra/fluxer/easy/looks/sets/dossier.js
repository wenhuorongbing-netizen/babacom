// 代号。雪山上的哨站，冷钢，一点橙色。
export default ({ a, art, cover }) => {
  const silver = '#9CA3AF', orange = '#FF5A1F', white = '#F3F4F6', coal = '#0E1013';
  return {
    note: '雪山上的哨站，冷钢和一点橙色',
    colors: { [silver]: '冷银', [orange]: '警戒橙', [white]: '白', [coal]: '炭黑' },
    ease: 'cubic-bezier(.45,.1,.5,1)', time: .6, move: '一道扫描线从上到下把景扫出来，过完橙灯闪两下',
    frame: { inset: 27.4, rest: .15, glow: silver, spots: [[74.5, 24.5, 9, orange], [80, 18, 8, orange]] },
    plate: { wide: 1.75, badge: orange, rim: a(silver, .2), glass: [a('#15181d', .96), a(coal, .96)] },
    effect: {
      far: { css: `clip-path:inset(0);background:linear-gradient(transparent,${a(orange, .1)} 60%,${a(white, .5)} 96%,${white}) 0 108%/100% 8% no-repeat,${art('scene-dossier')} 0 0/100% auto no-repeat`, from: 'clip-path:inset(0 0 100%);background-position:0 -8%,0 0' },
      near: { css: cover('front-dossier'), from: 'opacity:0', then: '48%{opacity:0}54%{opacity:1}66%{opacity:.15}78%{opacity:1}88%{opacity:.15}', time: 1.2, ease: 'linear' },
    },
    title: {
      css: 'font-weight:600;font-variant-numeric:tabular-nums;',
      night: `linear-gradient(${white},${white})`, day: `linear-gradient(${coal},${coal})`, glow: `drop-shadow(0 0 5px ${a(orange, .5)})`,
    },
  };
};
