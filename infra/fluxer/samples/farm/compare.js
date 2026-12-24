/* 只给最上面的对比用：没选中的两种画法。形状和光都和 art.js 一样，只换上色 */
export const flat = {
  area(g, shade, k) { g.fillStyle = shade(k < .4 ? .2 : k < .75 ? .55 : .9); g.fill(); },
  ball(g, shade, x, y, r) {
    g.fillStyle = shade(.35); g.fill();
    g.save(); g.clip(); g.beginPath(); g.arc(x - r * .35, y - r * .35, r * .95, 0, 7); g.fillStyle = shade(.9); g.fill(); g.restore();
  },
  edge() {},
};
const dark = getComputedStyle(document.documentElement).getPropertyValue('--bg-surface-1');
export const wire = {
  area(g, shade, k) { g.fillStyle = dark; g.fill(); g.strokeStyle = shade(.35 + k * .65); g.lineWidth = .9; g.stroke(); },
  ball(g, shade) { this.area(g, shade, .9); },
  edge() {},
};
