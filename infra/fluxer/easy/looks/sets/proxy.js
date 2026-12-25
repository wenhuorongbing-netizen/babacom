// 绳匠机能。黑色机壳，青和品红两道霓虹，条码和扫描线。
export default ({ svg, a }) => {
  const shell = '#1F242D', cyan = '#00F0FF', pink = '#FF2A85', hazard = '#F5D000', cold = '#F2F7FF';
  const bars = (x, y, h, widths) => { let at = x; return widths.map((w, i) => { const s = i % 2 ? '' : `M${+at.toFixed(1)} ${y}h${w}v${h}h-${w}z`; at += w; return s; }).join(''); };
  const code = [.8, .5, .4, .4, 1.2, .6, .4, .4, .4, .7, 1, .5, .4, .5, .8, .4, 1.2, .6, .4, .5, .8, .5, .4, .4, 1, .6, .4, .4, .8, .5, 1.2];
  const lines = 'repeating-linear-gradient(transparent 0 2px,' + a(cold, .05) + ' 2px 3px)';
  const plate = svg(120, 40, `<defs><linearGradient id='c' gradientUnits='userSpaceOnUse' x1='62' y1='0' x2='92' y2='0'><stop stop-color='${cyan}' stop-opacity='.35'/><stop offset='1' stop-color='${cyan}'/></linearGradient></defs><path d='M68 40L70 37.800H110.200L117.800 30.200V2L120 0V31.200L111.200 40z' fill='url(#c)'/><path d='M70 37.800H110.200L117.800 30.200V2' stroke='${cold}' stroke-opacity='.4' stroke-width='.35'/><path d='${bars(86, 28, 5.2, code)}' fill='${cold}' fill-opacity='.5'/><path d='M90 6.500h9M90 8.700h5.500M97 8.700h9M101 6.500h2' stroke='${cold}' stroke-opacity='.34' stroke-width='.9'/><path d='M84.500 5.800h2.800v2.800h-2.800z' stroke='${cold}' stroke-opacity='.34' stroke-width='.7'/><circle cx='112' cy='7.300' r='3.600' fill='${cyan}' fill-opacity='.2'/><circle cx='112' cy='7.300' r='1.700' fill='${cyan}'/>`);
  // 横幅上的两道光刃，边是硬的，里面往一边淡下去
  const blades = svg(100, 100, `<defs><linearGradient id='c' x1='0' x2='1'><stop stop-color='${cyan}' stop-opacity='.05'/><stop offset='.75' stop-color='${cyan}' stop-opacity='.62'/><stop offset='1' stop-color='${cyan}' stop-opacity='.95'/></linearGradient><linearGradient id='m' x1='0' x2='1'><stop stop-color='${pink}' stop-opacity='.9'/><stop offset='.35' stop-color='${pink}' stop-opacity='.5'/><stop offset='1' stop-color='${pink}' stop-opacity='.06'/></linearGradient></defs><path d='M20 44L62-4H80L42 44z' fill='url(#c)'/><path d='M66 44L102 0V20L84 44z' fill='url(#m)'/><path d='M52 44L90-4H92.500L55.500 44z' fill='${cold}' fill-opacity='.65'/><path d='M59 44L97-4H98L60.500 44z' fill='${pink}' fill-opacity='.8'/><path d='M14 44L56-4H56.700L15 44z' fill='${cyan}' fill-opacity='.5'/>`);
  const marks = `<path d='M97 27.500v5.500h-5.500M3 7.500V3h4.500' stroke='${cold}' stroke-opacity='.8' stroke-width='.45'/><path d='M70 33h7M79 33h5M86 33h3.500' stroke='${cold}' stroke-opacity='.55' stroke-width='.35'/><path d='${bars(70, 29.6, 2, code.slice(0, 19).map(w => w * .7))}' fill='${cold}' fill-opacity='.6'/><path d='M9.500 3.600h6M9.500 5.200h3.500' stroke='${cold}' stroke-opacity='.4' stroke-width='.5'/>`;
  const wipe = 'linear-gradient(130deg,#000 45%,transparent 50%)', snap = 'cubic-bezier(.2,.9,.25,1)';
  return {
    name: '绳匠机能', note: '黑色机壳上，青和品红两道霓虹',
    colors: { [shell]: '机壳', [cyan]: '青', [pink]: '品红', [hazard]: '警示黄', [cold]: '冷白' },
    ease: snap, time: .45, move: '光刃一下扫过去，信号抖一抖就稳住',
    frame: { inset: 29, rest: .45, glow: cyan, other: pink, spots: [[86.3, 50, 9, pink]] },
    plate: {
      wide: 1.75, badge: cyan, rim: '',
      layers: [[`linear-gradient(${pink},${pink})`, '0', '3px 54%'], [plate, '100%', 'tall'], [`linear-gradient(135deg,transparent 4px,${a('#5d6675', .75)} 4.5px calc(100% - 4.5px),transparent calc(100% - 4px))`, '26% 0', '34px 3px'], [lines], [`linear-gradient(-45deg,transparent 5.5px,${a('#0d0f13', .95)} 6px 55%,${a(shell, .95)})`]],
    },
    effect: {
      far: { css: `background:${lines},${blades} 0 0/100% no-repeat,linear-gradient(${a('#0d0f13', .8)} 0 0);mask:${wipe} 0 0/320% 320%`, from: 'mask-position:100% 100%;translate:-2px' },
      near: { css: `background:${svg(100, 100, marks)} 0 0/100% no-repeat`, from: `opacity:0;translate:-3px;filter:drop-shadow(2px 0 ${cyan}) drop-shadow(-2px 0 ${pink})`, then: `55%{opacity:1;translate:2px;filter:drop-shadow(-2px 0 ${cyan}) drop-shadow(2px 0 ${pink})}75%{translate:-1px}`, time: .7 },
      base: { css: `opacity:.5;background:linear-gradient(130deg,${a(cyan, .1)},transparent 35% 62%,${a(pink, .13)}),${lines}`, from: 'opacity:0' },
    },
    title: {
      font: 'Inter,"PingFang SC","Microsoft YaHei",system-ui,sans-serif', css: 'font-weight:700;', say: '粗体，冷白；说话时边上错开一丝青和品红',
      dark: `linear-gradient(${cold},${cold})`, light: `linear-gradient(${shell},${shell})`, hot: `drop-shadow(.8px 0 ${a(cyan, .75)}) drop-shadow(-.8px 0 ${a(pink, .75)})`,
    },
  };
};
