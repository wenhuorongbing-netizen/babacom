// A Dark Room 的文件在 game/，一个字不改，取法见 docs/apps.md。它在沙箱里走不通的几处，在这里换掉。
import { run } from 'app/vendor/webgame.js';

// 'stores["cured meat"]' → 装着它的那一层，和它在里面的名字。拆法和游戏自己的 createState 一样
const find = name => {
  const keys = name.split(/[.[\]'"]+/).filter(Boolean), key = keys.pop();
  return [keys.reduce((box, k) => box?.[k], State), key];
};

// 原来的版面定宽 920 像素，手机上仓库和村民都在屏幕外。窄屏改成左边按钮、右边仓库，消息在最上面。
// 它的脚本按 700 像素一格左右移动面板，这个不动，只把每格里的东西收进左边一屏
const narrow = `@media (max-width: 719px) {
  #wrapper { width: auto !important; padding: 100px 10px 0 !important; }
  #notifications { top: 8px !important; left: 10px !important; width: auto !important; right: 10px; height: 84px !important; }
  #content, #outerSlider > #main { height: auto !important; min-height: 500px; }
  #outerSlider, #locationSlider { position: relative !important; }
  #main { display: flow-root; }
  #header { width: calc(100vw - 20px); height: auto !important; display: flow-root; }
  #storesContainer, #village, #perks { transform: translateX(calc(100vw - 720px)); }
  #stores, #weapons, #village, #perks { width: 150px !important; }
  #buildBtns, #craftBtns, #buyBtns, #workers, #blueprints { position: relative !important; inset: auto !important; margin-top: 20px; }
  #workers { width: 125px !important; }
  #pathScroller { width: 175px !important; max-height: none !important; }
  #outfitting, #blueprints { width: 130px !important; }
  .outfitRow { margin-right: 0 !important; }
  #bagspace { left: 0; right: auto !important; font-size: 14px; white-space: nowrap; }
  #map { font-size: 9px; line-height: 6px !important; letter-spacing: .3px !important; touch-action: none; }
  .eventPanel { position: fixed !important; left: 10px !important; top: 70px !important; width: calc(100vw - 64px) !important; }
  .customSelect { position: relative; width: 120px; }
  .menu, .logo { position: relative !important; inset: auto !important; float: right; margin: 10px; }
  #ship { font-size: 32px; margin: -20px 0 0 -15px; }
  #hullRemaining { font-size: 28px; width: 170px; }
}
:root:has(.noMask) { touch-action: none; }
.eventPanel .sound { background: #D8B574; border-color: #D8B574 !important; color: #19150E; }
.eventPanel .sound:hover { background: #E6C68D; text-decoration: none; }`; // noMask 是它在太空时给 body 加的
// 关灯以后它的弹窗还是白底，盖一层灰，白字看不清
const night = `body:not(.noMask) .eventPanel { background: #101114; }
body:not(.noMask) .eventPanel:after { border-color: #90939B; box-shadow: none; }
body:not(.noMask) .eventPanel .button.disabled { color: #7E828B; border-color: #7E828B; }
body:not(.noMask) .eventPanel .cooldown { background-color: #33363D; }`;

const mine = {
  'Sound Available!': '有声音了',
  'ears flooded with new sensations.': '耳边涌来从没听过的动静。',
  'perhaps silence is safer?': '也许安静更安全？',
  'enable audio': '打开声音',
  'disable audio': '不要声音',
  'sound on.': '打开声音',
  'sound off.': '关掉声音',
};

// 脚本都跑完了，游戏还没开始。比游戏先登记，所以先轮到
document.addEventListener('DOMContentLoaded', () => {
  // 原来用 eval 存取，沙箱不让。别的行为照旧
  $SM.get = (name, zero) => {
    const [box, key] = find(name), value = box?.[key];
    return !value && zero ? 0 : value;
  };
  $SM.set = (name, value, quiet) => {
    if (typeof value === 'number' && value > $SM.MAX_STORE) value = $SM.MAX_STORE;
    if (name.startsWith('stores') && value < 0) value = 0;
    $SM.createState(name, value);
    if (!quiet) { Engine.saveGame(); $SM.fireUpdate(name); }
  };
  $SM.setget = (name, value, quiet) => { $SM.set(name, value, quiet); return $SM.get(name); };
  $SM.remove = (name, quiet) => {
    const [box, key] = find(name);
    if (box) delete box[key];
    if (!quiet) { Engine.saveGame(); $SM.fireUpdate(name); }
  };

  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = narrow;
  const dark = document.head.appendChild(document.createElement('style'));
  dark.textContent = night;
  dark.disabled = true;
  const { turnLightsOff } = Engine; // 开灯、关灯都是它
  Engine.turnLightsOff = () => { turnLightsOff.call(Engine); dark.disabled = !$SM.get('config.lightsOff'); };
  // 问要不要声音的弹窗，“打开声音”是主按钮
  const { startEvent } = Events;
  Events.startEvent = (event, options) => {
    startEvent.call(Events, event, options);
    if (event?.title === _('Sound Available!')) document.querySelector('#event #yes')?.classList.add('sound');
  };
  // 新开的一局先关灯，和别的页面一样是黑的。它自己的“开灯”照样能换回来
  const { loadGame } = Engine;
  Engine.loadGame = () => {
    const fresh = !localStorage.gameState;
    loadGame.call(Engine);
    if (fresh) $SM.set('config.lightsOff', true, true);
  };
  // 它的中文里缺这几句
  if (localStorage.lang === 'zh_cn') _.setDynamicTranslator(words => mine[words] ?? words);
  // “出发”在长长的行李下面，不滚回去看不到地图
  const { onArrival } = World;
  World.onArrival = () => { scrollTo(0, 0); onArrival.call(World); };
  // 太空那关只认键盘，场地定宽 700。放不下就整个缩小，飞船往手指上方一点飞，不会被手指挡住
  const { onArrival: launch, moveShip } = Space, field = 700;
  let finger;
  const steer = (dx, dy) => {
    const near = 2 * Space.getSpeed(); // 离得这么近就算到了，不来回抖
    Object.assign(Space, { left: dx < -near, right: dx > near, up: dy < -near, down: dy > near });
  };
  Space.onArrival = () => {
    launch.call(Space);
    finger = null;
    scrollTo(0, 0);
    Space.panel.css({ transformOrigin: '0 0', transform: `scale(${Math.min(1, (innerWidth - 20) / field)})` });
  };
  Space.moveShip = () => {
    if (finger) {
      const { left, top, width } = Space.panel[0].getBoundingClientRect(), k = field / width;
      steer((finger.clientX - left) * k - Space.shipX, (finger.clientY - 60 - top) * k - Space.shipY);
    }
    moveShip();
  };
  for (const type of ['pointerdown', 'pointermove']) addEventListener(type, e => { if (e.pointerType === 'touch' && e.isPrimary) finger = e; });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (finger && e.isPrimary) { steer(0, 0); finger = null; } });
  Engine.isMobile = () => false; // 不然手机上会跳去 mobileWarning.html
  // 原来靠改网址换语言，那会把小程序的框带走。没放进包的语言不列出来
  Engine.switchLanguage = ({ dataset }) => { localStorage.lang = dataset.language; location.reload(); };
  for (const l in langs) if (l !== 'en' && !boot.urls[`game/lang/${l}/strings.js`]) delete langs[l];
  // 原来拿 location.pathname 拼网址，在框里会拼错
  const { loadAudioFile } = AudioEngine;
  AudioEngine.loadAudioFile = src => loadAudioFile(new URL(src, location).href);
});

await run('game/index.html', {
  first: { lang: 'zh_cn' },
  note({ gameState }) {
    const { stores, game } = JSON.parse(gameState);
    return `木头 ${stores.wood ?? 0}，小屋 ${game.buildings?.hut ?? 0}`;
  },
});
