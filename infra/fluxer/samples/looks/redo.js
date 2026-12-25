// 三套重做的方向：每套两个，画在 sets/ 里。选定一个以后，那一套搬进 easy/looks/sets/，这一页删掉。
// refs 是 [作品, 链接, 从里面学了什么画法]。只学画法，图都是自己画的。
const cite = {
  storybook: ['My Little Storybook，Lusion（Awwwards SOTD）', 'https://www.awwwards.com/sites/my-little-storybook'],
  nomadic: ['Nomadic Tribe，makemepulse（Awwwards SOTM）', 'https://www.awwwards.com/sites/nomadic-tribe'],
  dracarys: ['Dracarys（Awwwards SOTD）', 'https://www.awwwards.com/sites/dracarys'],
  silk: ['The Art of Silk，STUDIOGUSTO（Awwwards SOTD）', 'https://www.awwwards.com/sites/the-art-of-silk'],
  bird: ['The Power of Storytelling，Noomo Agency（Awwwards 收录，没查到奖级）', 'https://www.awwwards.com/inspiration/bird-fly-through-animation-the-power-of-storytelling'],
  pieces: ['In Pieces，Bryan James（Awwwards SOTM）', 'https://www.awwwards.com/sites/in-pieces'],
  prometheus: ['Prometheus Fuels，Active Theory（Awwwards SOTD）', 'https://www.awwwards.com/sites/prometheus-fuels'],
  igloo: ['Igloo Inc，abeto（Awwwards SOTD）', 'https://www.awwwards.com/sites/igloo-inc'],
  shell: ['Interstellar Lab（Awwwards SOTD）', 'https://www.awwwards.com/sites/interstellar-lab'],
  theory: ['Active Theory v4（Awwwards SOTM）', 'https://www.awwwards.com/sites/active-theory-v4'],
  sea: ['The Sea We Breathe，Unseen Studio（Awwwards SOTD）', 'https://www.awwwards.com/sites/the-sea-we-breathe'],
  medusae: ['Medusae，Cristina Tarquini、Robert Borghesi（Awwwards 荣誉提名）', 'https://www.awwwards.com/sites/medusae'],
  sakura: ['Jack 给的樱花参考', 'https://oneshot-sakura.vercel.app/'],
  discord: ['Discord 商店，我的英雄学院系列（质量标杆）', 'https://discord.com/blog/go-beyond-plus-ultra-with-the-my-hero-academia-collection'],
};
const from = (k, took) => [...cite[k], took];
export default [
  { of: 'anime', title: '动漫', who: '小雨 Rain', ways: [
    { k: 'fox', motif: '一条大狐尾。从右下绕到左上，把头像抱在中间，尾尖翘出去。',
      light: '几十绺两头尖的毛一层压一层，靠外受光，贴着头像的一侧最暗。狐火底下亮，往上散掉。',
      refs: [from('storybook', '同一个色相分出受光面和背光面，暗面不用黑'), from('nomadic', '赛璐璐的硬边色阶，几个色块就把体积交代清楚'), from('discord', '只用一样一眼认得出的东西，不挡头像')] },
    { k: 'ribbon', motif: '一条长绸。绕头像一圈，翻四次面，两头剪成燕尾。',
      light: '每一面中间一道宽的柔光，两头翻折的地方压暗，像缎子。边上一条细的缝线。',
      refs: [from('silk', '绸面的高光宽而软，翻折处迅速变暗'), from('bird', '拖尾由宽到细，顺着一条弧线走'), from('sakura', '笔触有粗细，四周留白')] },
  ] },
  { of: 'cool', title: '帅气', who: 'Kevin 凯', ways: [
    { k: 'feather', motif: '一翼黑羽。羽根贴着头像的圆，越往上羽毛越长，顶上三片扫过去。',
      light: '羽根近黑，往尖上转成冷钢蓝，迎光的一边只有一线白。羽枝一根根画，边上有裂口。',
      refs: [from('bird', '羽毛分长短两层，根深尖浅'), from('pieces', '近黑的碎片只靠明度差分开'), from('dracarys', '深色的弧面只留一线浅色的边光')] },
    { k: 'crescent', motif: '一把弯成残月的刀。刀背贴着头像，刃口朝外。',
      light: '刀背、刀身、刃口各反各的光，刃纹像一层雾，刀背上嵌一线金。',
      refs: [from('prometheus', '金属靠明暗突变的反射显得硬，颜色极少'), from('igloo', '几乎只用冷灰，亮的地方很窄'), from('shell', '用一圈圈深浅不同的细线推出弧面')] },
  ] },
  { of: 'neon', title: '霓虹', who: '阿哲 Zhe', ways: [
    { k: 'tube', motif: '一根手弯的霓虹灯管。绕头像一圈半，两头涂黑，三个卡子固定在墙上。',
      light: '芯烧得发白，往外是氖气本来的橙红，再散成一圈光。玻璃上另有一条窄的反光，墙上有影子。',
      refs: [from('theory', '灯管的芯接近白色，只有散出去的光带颜色'), from('dracarys', '一个暖色的光源，其余全暗'), from('igloo', '光从窄缝里出来，往外慢慢淡掉')] },
    { k: 'jelly', motif: '一只夜光水母。伞停在左上角，十几根触手顺着头像的圆漂到右下。',
      light: '伞是半透明的，边上最亮，里面一点粉。触手越远越细、越暗。',
      refs: [from('medusae', '只用青色，靠疏密和透明度堆出伞的体积'), from('sea', '同向的细线聚成一股，只在一头发亮'), from('bird', '细长的拖尾一路变细')] },
  ] },
];
