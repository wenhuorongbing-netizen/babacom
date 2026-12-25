// 几个方向共用的一样画法。选定之后跟着那一套搬进 easy/looks/。
const n = x => +x.toFixed(1);
// 有粗细的一笔，每个点是 [x, y, 半宽]。和 sakura.js 里的 limb 是同一种画法
export const limb = pts => {
  const side = s => pts.map(([x, y, w], i) => { const [ax, ay] = pts[i - 1] || pts[i], [bx, by] = pts[i + 1] || pts[i], len = Math.hypot(bx - ax, by - ay); return [x - s * w * (by - ay) / len, y + s * w * (bx - ax) / len]; });
  const run = p => p.slice(1, -1).map(([x, y], i) => `Q${n(x)} ${n(y)} ${n((x + p[i + 2][0]) / 2)} ${n((y + p[i + 2][1]) / 2)}`).join('') + `L${p.at(-1).map(n).join(' ')}`;
  const a = side(1), b = side(-1).reverse();
  return `M${a[0].map(n).join(' ')}${run(a)}L${b[0].map(n).join(' ')}${run(b)}z`;
};
