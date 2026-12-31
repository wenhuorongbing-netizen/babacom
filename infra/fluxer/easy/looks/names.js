// 打扮每一款的名字，和它跟别的款有什么不同。打扮页和样例页用。款式本身在 looks.js，头像框的名字在 ../style/parts.js。
export const packs = { sakura: '夜樱', astral: '星轨', neon: '霓虹', dossier: '代号', plain: '素色' };
export const plates = {
  titanium: ['钛金', '只有底色，暖'],
  grey: ['冷灰', '只有底色，没有色相'],
  mist: ['雾蓝', '只有底色，冷'],
  moss: ['灰绿', '只有底色，带绿'],
  contour: ['等高线', '右边一座山的等高线'],
  bars: ['频谱', '一排高低不同的竖条'],
  beam: ['侧光', '一道斜着切进来的光'],
};
export const badges = {
  wave: ['声波', '四根高低不同的竖条'], star: ['星标', '四角星'], half: ['半圆', '半边实心，半边空心'], slash: ['斜线', '三道斜线'],
  moon: ['月牙', '缺了一块的圆'], peak: ['山峰', '一高一低两个尖'], target: ['靶心', '圆环套着一个点'], cross: ['十字', '横竖一样长的十字'],
};
export const effects = {
  dawn: ['晨线', '卡片升成一道地平线，光沿着它走'],
  vinyl: ['唱片', '以头像为圆心的细纹，照到光才看得见'],
  window: ['窗光', '一扇窗的光斜着落下来'],
  rain: ['雨丝', '长短不一的斜线，落一截停住'],
  ripple: ['涟漪', '横幅右边散开四圈水纹'],
  stars: ['星点', '疏密不一的点，三颗带十字光'],
  bokeh: ['散景', '几团失了焦的大光斑'],
  dial: ['表盘', '以头像为圆心的一圈刻度，转到位停下'],
};
export const borders = {
  line: ['细线', '往里收一点的单线'],
  double: ['双线', '贴着边的两道线'],
  blend: ['渐变', '从一个颜色走到另一个'],
  ruler: ['标尺', '只在上沿，一排刻度'],
};
export const styles = {
  solid: ['纯色', '一个颜色'],
  blend: ['渐变', '从左到右，两个颜色'],
  split: ['上下', '上半一个颜色，下半一个，中间不过渡'],
  prism: ['棱镜', '两个颜色中间走完整圈色相'],
  flow: ['流光', '鼠标放上去，第二个颜色扫过一遍'],
  outline: ['描边', '第二个颜色描在字外面'],
};
export const icons = {
  night: ['夜', '黑底，钛金字'], paper: ['纸', '米白底，黑字'], mist: ['雾', '雾蓝底，白字'], moss: ['苔', '灰绿底，白字'],
  line: ['线', '只有轮廓'], flame: ['火苗', '不要字母，只留里面的火苗'], grid: ['图纸', '画在方格纸上'], aurora: ['极光', '三色的光打在字上'],
};
// 界面字体，文件由 fonts.mjs 取
export const faces = {
  wenkai: ['文楷', '霞鹜文楷，像印在书上的楷体'], smiley: ['得意黑', '斜的，窄，有力气'], marker: ['漫黑', '霞鹜漫黑，像记号笔写的'],
  kuaile: ['快乐体', '站酷快乐体，圆胖活泼'], xiaowei: ['小薇体', '站酷小薇体，细，有点复古'], huangyou: ['黄油体', '站酷庆科黄油体，粗，像招牌'],
  songti: ['宋体', '思源宋体，横细竖粗，像报纸'],
};
// 名字的字体。和界面字体是同一款的，名字和说明也用同一份
export const fonts = {
  sans: ['黑体', '界面本来的字'], serif: faces.songti, kai: faces.wenkai,
  kaishu: ['毛笔楷书', '马善政楷书，像写春联'], xingshu: ['行书', '志莽行书，连笔，快'],
  smiley: faces.smiley, marker: faces.marker, huangyou: faces.huangyou, kuaile: faces.kuaile, xiaowei: faces.xiaowei,
  pixel: ['像素', '缝合像素，老游戏机里的字，中文也有'],
  orbitron: ['科幻', 'Orbitron，英文像飞船仪表，中文是黄油体'], arcade: ['街机', 'Press Start 2P，英文又宽又方，中文是像素'],
  bebas: ['海报', 'Bebas Neue，英文又高又窄，全是大写，中文是黄油体'], pacifico: ['花体', 'Pacifico，英文是连笔的，中文是快乐体'],
  mono: ['等宽', 'JetBrains Mono，英文和数字一样宽，中文不变'],
};
export const tunes = {
  两声: '一低一高，响两下', 上行: '三个音往上走', 琴键: '一小段八个音的分解和弦',
  电话: '老式电话机的长铃', 水滴: '往下滑的短音，一滴一滴', 远处: '一个音，后面跟着越来越轻的回声',
};
