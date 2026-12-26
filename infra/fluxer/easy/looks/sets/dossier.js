// 代号。雪山上的哨站，冷钢，一点橙色。
export default ({ art, a }) => {
  const silver = '#9CA3AF', orange = '#FF5A1F', white = '#F3F4F6', coal = '#0E1013';
  return {
    name: '代号', note: '雪山上的哨站，冷钢和一点橙色',
    colors: { [silver]: '冷银', [orange]: '警戒橙', [white]: '白', [coal]: '炭黑' },
    ease: 'cubic-bezier(.45,.1,.5,1)', time: .6, move: '一道扫描线从上到下把景扫出来，过完橙灯闪两下',
    frame: { inset: 27.4, rest: .15, glow: silver, spots: [[74.5, 24.5, 9, orange], [80, 18, 8, orange]] },
    plate: { wide: 1.75, badge: orange, rim: a(silver, .2), layers: [[art('plate-dossier'), '100%', 'tall'], [`linear-gradient(90deg,${a('#15181d', .96)},${a(coal, .96)} 60%)`]] },
    effect: {
      far: { css: `clip-path:inset(0);background:linear-gradient(transparent,${a(orange, .1)} 60%,${a(white, .5)} 96%,${white}) 0 108%/100% 8% no-repeat,${art('scene-dossier')} 0 0/100% auto no-repeat`, from: 'clip-path:inset(0 0 100%);background-position:0 -8%,0 0' },
      near: { css: `background:${art('front-dossier')} 0 0/100% auto no-repeat`, from: 'opacity:0', then: '48%{opacity:0}54%{opacity:1}66%{opacity:.15}78%{opacity:1}88%{opacity:.15}', time: 1.2, ease: 'linear' },
    },
    title: {
      font: 'Inter,"PingFang SC","Microsoft YaHei",system-ui,sans-serif', css: 'font-weight:600;font-variant-numeric:tabular-nums;', say: '等宽数字，白色',
      dark: `linear-gradient(${white},${white})`, light: `linear-gradient(${coal},${coal})`, hot: `drop-shadow(0 0 5px ${a(orange, .5)})`,
    },
  };
};
