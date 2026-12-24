/* 农场的美术。只管“画什么”，不知道游戏规则、存档和点击。
   draw(ctx, 种类, 阶段, 光)：调用前把 ctx 移到这一格的中心，放大多少由 ctx 决定。
   一格宽 64、高 32（2:1 等距），x 往右下，y 往左下，z 往上。光从左上来，明暗都由朝向算出来。 */
export const MS = 280;                                  // 每个动作的时长，毫秒
export const place = (x, y, z = 0) => [(x - y) * 32, (x + y) * 16 - z * 39];

/* 作物小色板。其他颜色都从 tokens.css 读，深浅是往画布色或亮字色混出来的 */
export const palette = {
  sage: '#7A9C84', pine: '#527566', olive: '#8B966B', mint: '#8FB3A3',
  rose: '#A9747C', violet: '#7D769C', wood: '#6E6259', mist: '#6C93A8',
};
const tokens = {
  bg: '--bg-canvas', plate: '--bg-surface-hover', soil: '--text-muted', iron: '--icon-idle',
  stone: '--text-secondary', white: '--text-primary', gold: '--accent-titanium',
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`;
let col;
function load() {
  const from = getComputedStyle(document.documentElement);
  col = {};
  for (const n in palette) col[n] = rgb(palette[n]);
  for (const n in tokens) {
    const v = from.getPropertyValue(tokens[n]).trim();
    if (!/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`先引用 tokens.css：读不到 ${tokens[n]}`);
    col[n] = rgb(v);
  }
  col.earth = mix(col.plate, col.soil, .5);
  col.grain = mix(col.stone, col.white, .5);
}

/* 光：0 白天，0.5 黄昏，1 夜晚，中间的值都能用 */
const keys = [
  { amb: .42, sun: .62, tint: 0, long: .3, shade: .45, lamp: 0 },
  { amb: .32, sun: .54, tint: .16, long: .8, shade: .42, lamp: .7 },
  { amb: .22, sun: .46, tint: .10, long: .45, shade: .4, lamp: 1 },
];
const envs = new Map();
function env(light) {
  const at = Math.round(Math.max(0, Math.min(1, light)) * 50) / 50;
  if (envs.has(at)) return envs.get(at);
  const i = at < .5 ? 0 : 1, t = at * 2 - i, e = { tones: new Map() };
  for (const n in keys[0]) e[n] = keys[i][n] + (keys[i + 1][n] - keys[i][n]) * t;
  e.hue = i ? mix(col.rose, col.mist, t) : col.rose;
  envs.set(at, e);
  return e;
}

let g, E, ink, px, dead;                                // 当前画布、光、画法、细线宽、是否枯了

/* 颜色 name 在亮度 k（0 背光，1 正对光）下的样子。钛金不受光影响，夜里也看得见 */
function tone(name, k) {
  if (dead) name = 'wood';
  k = Math.round(Math.max(0, Math.min(1, k)) * 40) / 40;
  const id = name + k;
  let c = E.tones.get(id);
  if (!c) {
    c = name === 'gold' ? mix(mix(col.bg, col.gold, .52 + .6 * Math.min(.8, k)), col.white, Math.max(0, k - .8))
      : mix(mix(col.bg, col[name], E.amb + E.sun * k), E.hue, E.tint);
    E.tones.set(id, c = css(c));
  }
  return c;
}
const veil = (name, a) => css(col[name], a);

/* 画法：每个面从上到下暗一点，球是一次渐变，朝光的顶边一条细线。样例页用另外两种来对比 */
export const soft = {
  area(g, shade, k, y0, y1) {
    const f = g.createLinearGradient(0, y0, 0, y1);
    f.addColorStop(0, shade(k + .1)); f.addColorStop(1, shade(k - .14));
    g.fillStyle = f; g.fill();
  },
  ball(g, shade, x, y, r) {
    const f = g.createRadialGradient(x - r * .4, y - r * .45, 0, x, y, r * 1.05);
    f.addColorStop(0, shade(1)); f.addColorStop(.45, shade(.66)); f.addColorStop(1, shade(.12));
    g.fillStyle = f; g.fill();
  },
  edge(g, white, a, b, width) {
    const f = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    f.addColorStop(0, white(.26)); f.addColorStop(1, white(.04));
    g.strokeStyle = f; g.lineWidth = width; g.stroke();
  },
};

/* ---- 基本形 ---- */
const LIGHT = [-.6, .26, .757];
const trace = (pts, close = true) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (close) g.closePath(); };

/* 平面：点按从外面看的逆时针给，背对镜头的不画 */
function face(c, ...pts) {
  const p = pts.map(q => place(...q));
  if ((p[1][0] - p[0][0]) * (p[2][1] - p[1][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[1][0]) <= 0) return;
  const [a, b] = [0, 1].map(i => pts[i + 1].map((v, j) => v - pts[i][j]));
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const k = .5 + .5 * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / Math.hypot(...n);
  const ys = p.map(q => q[1]);
  trace(p); ink.area(g, s => tone(c, s), k, Math.min(...ys), Math.max(...ys));
}
function box(c, x0, y0, z0, x1, y1, z1, top = c) {
  face(c, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);
  face(c, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  face(top, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  rim(x0, y0, x1, y1, z1);
}
function rim(x0, y0, x1, y1, z) {
  const p = [place(x0, y0, z), place(x1, y0, z), place(x1, y1, z), place(x0, y1, z)];
  trace(p); ink.edge(g, a => veil('white', a), p[3], p[1], px);
}
/* 人字坡，脊沿 y，end 是山墙的颜色。屋顶和田垄都用它 */
function gable(c, x0, y0, x1, y1, z, h, end = c) {
  const m = (x0 + x1) / 2, t = z + h;
  face(c, [x0, y1, z], [x0, y0, z], [m, y0, t], [m, y1, t]);
  face(c, [x1, y0, z], [x1, y1, z], [m, y1, t], [m, y0, t]);
  face(end, [x1, y1, z], [x0, y1, z], [m, y1, t]);
}
/* 叶子：从 a 到 b，沿中脉分成两半，朝光的一半亮。w 是半宽，sag 是拱起多少 */
function leaf(c, a, b, w, sag = 0) {
  const p = place(...a), q = place(...b), dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1;
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2 - sag, ux = dy / n, uy = -dx / n;
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(p[0], p[1]);
    g.quadraticCurveTo(mx + s * ux * w * 2, my + s * uy * w * 2, q[0], q[1]);
    g.quadraticCurveTo(mx, my, p[0], p[1]);
    ink.area(g, k => tone(c, k), .5 - .42 * s * (ux * .75 + uy * .66), Math.min(p[1], q[1]) - w, Math.max(p[1], q[1]) + w);
  }
}
function ball(c, x, y, z, r, flat = 1) {
  const p = place(x, y, z);
  g.beginPath(); g.ellipse(p[0], p[1], r, r * flat, 0, 0, 7);
  ink.ball(g, k => tone(c, k), p[0], p[1], r);
}
function stem(c, w, k, ...pts) {
  trace(pts.map(q => place(...q)), false);
  g.strokeStyle = tone(c, k); g.lineWidth = Math.max(w, px); g.stroke();
}
/* 影子落在右下。h 越高、太阳越低，影子越长 */
function shade(x, y, r, h) {
  const d = E.long * h / 2, p = place(x + d, y);
  g.beginPath(); g.ellipse(p[0], p[1], (r + d) * 36, r * 20, .4636, 0, 7);
  g.fillStyle = veil('bg', E.shade); g.fill();
}
/* 光晕。flat 是压扁多少：地上的 0.5，空中的 1 */
function halo(name, a, x, y, z, r, flat = 1) {
  const p = place(x, y, z), f = g.createRadialGradient(0, 0, 0, 0, 0, r);
  f.addColorStop(0, veil(name, a)); f.addColorStop(1, veil(name, 0));
  g.save(); g.translate(p[0], p[1]); g.scale(1, flat);
  g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore();
}

/* ---- 地 ---- */
const E0 = .47;                                         // 半格少一点，格子之间留缝
const RIDGES = [-.42, -.21, 0, .21];
function land(stage, t) {
  if (stage === 'wet' && t < 1) { land('tilled', 1); g.globalAlpha *= t; }
  box('earth', -E0, -E0, -.13, E0, E0, 0);
  if (stage === 'empty') {
    for (const [x, y] of [[-.22, -.12], [.2, -.24], [.06, .24]])
      for (const d of [-.05, 0, .05]) leaf('pine', [x, y, 0], [x + d, y - d, .1 + (d ? 0 : .05)], .9);
    return;
  }
  const wet = stage === 'wet', dry = stage === 'dry', h = dry ? .035 : .07;
  trace([place(-.44, -.44), place(.44, -.44), place(.44, .44), place(-.44, .44)]);
  g.fillStyle = veil('bg', wet ? .62 : dry ? .12 : .4); g.fill();
  for (const x of RIDGES) {
    gable(dry ? 'iron' : wet ? 'plate' : 'soil', x + .015, -.42, x + .195, .42, 0, h);
    if (wet) { trace([place(x + .105, -.4, h), place(x + .105, .4, h)], false); g.strokeStyle = tone('mist', .9); g.lineWidth = Math.max(.9, px); g.stroke(); }
  }
  if (dry) {
    g.strokeStyle = veil('bg', .55); g.lineWidth = Math.max(.8, px);
    for (const c of [[-.36, -.1, -.14, -.02, -.02, -.16, .12, -.06], [.02, .3, .12, .16, .3, .2, .4, .08], [-.3, .36, -.2, .22, -.24, .1]]) {
      const p = []; for (let i = 0; i < c.length; i += 2) p.push(place(c[i], c[i + 1], h * .7));
      trace(p, false); g.stroke();
    }
  }
}

/* ---- 作物 ---- 每种只写两样：种在哪几个点，长成和能收时的样子。种子、苗和枯了是共用的 */
const spin = (n, from, fn) => { for (let i = 0; i < n; i++) { const a = from + i / n * Math.PI * 2; fn(Math.cos(a), Math.sin(a), i); } };
const crops = {
  wheat: { spots: [[-.27, -.27], [.06, -.3], [-.3, .04], [.32, -.2], [.02, .02], [-.2, .32], [.26, .22]], leaf: 'olive', blade: 1, grown(ripe) {
    for (const [x, y] of this.spots) {
      const lean = ripe ? .12 : .02, c = ripe ? 'gold' : 'olive';
      stem('olive', 1.3, .6, [x, y, 0], [x, y, .45], [x + lean / 2, y, .72]);
      leaf('olive', [x, y, .1], [x - .1, y + .1, .48], 1.4, 2);
      // 穗：几对麦粒往上排，长成时细，能收时饱满
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const u = x + lean * (.4 + i * .2), z = .62 + i * .11, o = s * (ripe ? .075 : .035); leaf(c, [u, y, z], [u + o, y - o, z + .17], ripe ? 1.9 : 1); }
      leaf(c, [x + lean, y, .92], [x + lean * 1.2, y, 1.12], ripe ? 1.7 : 1);
    }
  } },
  radish: { spots: [[0, 0]], leaf: 'sage', grown(ripe) {
    const r = ripe ? 12.5 : 7, z = ripe ? .4 : .17, y0 = -z * 39;
    g.beginPath(); g.moveTo(0, y0 - 1); g.bezierCurveTo(-r * 1.2, y0 - 1, -r * 1.2, y0 + r, -r * .72, 1);
    g.quadraticCurveTo(0, r * .5, r * .72, 1); g.bezierCurveTo(r * 1.2, y0 + r, r * 1.2, y0 - 1, 0, y0 - 1);
    ink.ball(g, k => tone(ripe ? 'gold' : 'rose', k), 0, y0 + r * .7, r * 1.1);
    spin(7, .4, (x, y, i) => leaf(i % 2 ? 'sage' : 'pine', [x * .03, y * .03, z], [x * .3, y * .3, z + .42 + (i % 3) * .07], 4, 3));
    leaf('sage', [0, 0, z], [.02, -.02, z + .66], 4.2);
  } },
  pumpkin: { spots: [[0, 0]], leaf: 'sage', grown(ripe) {
    for (const [x, y] of [[-.28, -.2], [.05, -.34], [-.34, .14], [.34, -.1]]) leaf('pine', [x * .4, y * .4, .06], [x * 1.25, y * 1.25, .12], 7, 3);
    const r = ripe ? 17 : 9, z = ripe ? .28 : .15, p = place(.02, .02, z);
    for (const d of [-.58, .58, -.32, .32, 0]) {
      g.beginPath(); g.ellipse(p[0] + d * r, p[1] + Math.abs(d) * r * .12, r * .44, r * .72, d * .22, 0, 7);
      ink.ball(g, k => tone(ripe ? 'gold' : 'olive', k - Math.max(0, d) * .5), p[0] + d * r, p[1], r * .72);
    }
    stem('olive', 2.2, .7, [.02, .02, z + r * .7 / 39], [.0, .04, z + r * .7 / 39 + .1]);
    leaf('sage', [.2, .16, .04], [.4, .2, .06], 5, 4); leaf('sage', [.1, .26, .04], [.12, .42, .04], 5, 4);
  } },
  corn: { spots: [[-.2, -.2], [.24, -.08], [-.04, .26]], leaf: 'olive', blade: 1, grown(ripe) {
    for (const [x, y] of this.spots) {
      stem('olive', 2.2, .55, [x, y, 0], [x, y, 1.05]);
      for (const [z, d] of [[.2, 1], [.36, -1], [.68, 1], [.84, -1]]) leaf(z > .5 ? 'sage' : 'pine', [x, y, z], [x + d * .2, y - d * .2, z + .1], 1.9, 6);
      const c = [x + .05, y + .02];
      if (ripe) { leaf('gold', [...c, .4], [c[0] + .05, c[1] - .05, .86], 4.2); leaf('sage', [...c, .36], [c[0] - .06, c[1] + .08, .66], 2.2); leaf('sage', [...c, .36], [c[0] + .1, c[1] - .06, .58], 2); }
      else leaf('mint', [...c, .42], [c[0] + .03, c[1] - .03, .76], 2.4);
      for (const d of [-.07, 0, .07]) stem('olive', .9, .8, [x, y, 1.03], [x + d, y - d, 1.16]);
    }
  } },
  tomato: { spots: [[0, 0]], leaf: 'sage', grown(ripe) {
    stem('wood', 1.8, .7, [0, 0, 0], [0, 0, 1.12]);
    for (const [x, y, z] of [[-.3, .1, .3], [.1, -.32, .36], [.3, -.04, .24], [-.04, .3, .3], [-.24, -.12, .66], [.2, -.2, .7], [-.12, .2, .64], [.14, .04, .92], [-.13, .0, .95]])
      leaf(z > .6 ? 'sage' : 'pine', [0, 0, z - .06], [x, y, z], 4.4, 3);
    for (const [x, y, z] of [[-.2, .12, .62], [.21, -.08, .58], [.02, .1, .84], [-.1, .22, .28], [.24, .08, .24]])
      ball(ripe ? 'gold' : 'olive', x, y, z, ripe ? 5.4 : 3);
  } },
  cabbage: { spots: [[0, 0]], leaf: 'mint', grown(ripe) {
    const out = ripe ? .4 : .34;
    spin(8, -2.2, (x, y, i) => leaf(i % 2 ? 'pine' : 'sage', [x * .08, y * .08, .02], [x * out, y * out, .16], 7, 2));
    const r = ripe ? 13.5 : 8, z = ripe ? .28 : .18;
    ball(ripe ? 'gold' : 'mint', 0, 0, z, r, .9);
    const p = place(0, 0, z);
    g.strokeStyle = tone(ripe ? 'gold' : 'mint', .1); g.lineWidth = Math.max(.9, px);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(p[0], p[1] - r * .82); g.quadraticCurveTo(p[0] + s * r * .7, p[1] - r * .3, p[0] + s * r * .42, p[1] + r * .66); g.stroke(); }
    leaf('mint', [.1, .26, .0], [-.12, .24, .2], 4, 1); leaf('sage', [.3, .04, .0], [.24, -.12, .22], 4, 1);
  } },
  sunflower: { spots: [[0, 0]], leaf: 'sage', grown(ripe) {
    stem('sage', 2.4, .55, [0, 0, 0], [.02, .0, .5], [0, 0, .9]);
    for (const [d, z] of [[1, .22], [-1, .3], [1, .52], [-1, .58]]) leaf(d > 0 ? 'pine' : 'sage', [0, 0, z], [d * .24, -d * .24, z + .12], 4.6, 4);
    const [x, y] = place(0, 0, .95);
    const petals = (n, r, w, c, turn) => { for (let i = 0; i < n; i++) {
      const a = turn + i / n * Math.PI * 2, u = Math.cos(a), v = Math.sin(a);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + u * r * .6 - v * w, y + v * r * .6 + u * w, x + u * r, y + v * r); g.quadraticCurveTo(x + u * r * .6 + v * w, y + v * r * .6 - u * w, x, y);
      ink.area(g, k => tone(c, k), .62 - .3 * (u * .7 + v * .7), y - r, y + r);
    } };
    if (ripe) { petals(12, 15, 4, 'gold', .26); petals(12, 13, 3.6, 'gold', 0); ball('wood', 0, 0, .95, 6); }
    else { petals(8, 8, 3.4, 'sage', 0); ball('olive', 0, 0, .95, 4.6); }
  } },
  grape: { spots: [[0, -.28], [0, .28]], leaf: 'sage', grown(ripe) {
    for (const y of [-.38, .38]) stem('wood', 2, .7, [0, y, 0], [0, y, .92]);
    stem('wood', 1.6, .8, [0, -.42, .92], [0, .42, .92]);
    stem('pine', 1.5, .6, [.03, -.3, 0], [-.03, -.24, .5], [0, -.1, .92]);
    for (const y of [-.26, .02, .3])
      for (const [dx, dy, z] of [[0, 0, 0], [-.05, .05, .1], [.05, -.05, .1], [-.09, .09, .2], [.0, .0, .2], [.09, -.09, .2]].reverse())
        ball(ripe ? 'gold' : 'violet', .05 + dx, y + dy, .3 + z + (ripe ? 0 : .08), ripe ? 3.7 : 2.4);
    for (const [y, d] of [[-.36, .16], [-.2, -.18], [-.04, .18], [.12, -.16], [.26, .18], [.38, -.12]]) leaf(d > 0 ? 'sage' : 'pine', [0, y, .9], [d, y + .06, .84], 5, 4);
  } },
};
function crop(kind, stage, t) {
  const c = crops[kind], one = c.spots.length === 1, ripe = stage === 'ripe';
  if (stage === 'seed') {
    for (const [x, y] of one ? [[-.2, -.1], [.12, -.2], [.06, .16]] : c.spots) {
      const p = place(x, y, .05);
      g.beginPath(); g.ellipse(p[0], p[1], 3.6, 2, 0, 0, 7); g.fillStyle = veil('bg', .6); g.fill();
      ball('grain', x, y, .07, 2.3, .8);
    }
    return;
  }
  if (t < 1) { const e = .6 + .4 * (1 - (1 - t) ** 3); g.scale(e, e); }
  if (stage === 'sprout') {
    const h = one ? .4 : .26, w = one ? 3.6 : c.blade ? 1.3 : 2.4;
    for (const [x, y] of c.spots) {
      shade(x, y, .05, h);
      stem(c.leaf, 1.4, .6, [x, y, .02], [x, y, h * .55]);
      for (const d of [-1, 1]) leaf(c.leaf, [x, y, h * .4], [x + d * h * .45, y - d * h * .45, h * (d < 0 ? 1 : .85)], w, c.blade ? 1 : 2);
    }
    return;
  }
  if (ripe) {
    trace([place(-E0, -E0), place(E0, -E0), place(E0, E0), place(-E0, E0)]);
    g.strokeStyle = veil('gold', .55); g.lineWidth = px; g.stroke();
  }
  dead = stage === 'withered';
  shade(0, 0, .26, dead ? .4 : .8);
  if (dead) g.transform(1, 0, -.35, .7, 0, 0);         // 往右边倒，矮下去
  c.grown(ripe);
  dead = false;
}

/* ---- 物件 ---- */
const things = {
  land,
  well() {
    shade(.1, 0, .34, .8);
    box('iron', -.3, -.3, 0, .3, .3, .26, 'stone');
    trace([place(-.2, -.2, .26), place(.2, -.2, .26), place(.2, .2, .26), place(-.2, .2, .26)]); g.fillStyle = tone('mist', .1); g.fill();
    trace([place(-.2, .02, .26), place(.02, -.2, .26), place(.1, -.2, .26), place(-.2, .1, .26)]); g.fillStyle = tone('mist', .85); g.fill();
    for (const y of [-.25, .25]) box('wood', -.03, y - .03, .26, .03, y + .03, .86);
    stem('stone', .9, .8, [0, 0, .8], [0, 0, .5]); box('wood', -.06, -.06, .4, .06, .06, .52);
    gable('iron', -.26, -.36, .26, .36, .84, .16);
  },
  /* 占 2×2 格，中心在四格相交的点 */
  barn() {
    shade(.5, 0, .8, .9);
    box('iron', -.72, -.8, 0, .72, .8, .1, 'soil');
    const x = .64, y = .72, h = .78, m = 1.3;
    face('soil', [x, y, .1], [-x, y, .1], [-x, y, h], [0, y, m], [x, y, h]);
    face('soil', [x, -y, .1], [x, y, .1], [x, y, h], [x, -y, h]);
    const lit = E.lamp, pane = (...p) => { trace(p.map(q => place(...q))); g.fillStyle = tone('plate', .5); g.fill(); g.fillStyle = veil('white', lit * .32); g.fill(); };
    pane([.24, y, .1], [-.24, y, .1], [-.24, y, .7], [.24, y, .7]);
    stem('soil', 1, .3, [0, y, .1], [0, y, .7]);
    for (const v of [-.45, 0, .45]) pane([x, v - .1, .44], [x, v + .1, .44], [x, v + .1, .58], [x, v - .1, .58]);
    gable('iron', -.76, -.76, .76, .76, h - .1, .68, 'soil');
    trace([[-.76, .76, h - .1], [0, .76, h + .58], [0, -.76, h + .58]].map(p => place(...p)), false); ink.edge(g, a => veil('white', a), place(-.76, .76, h), place(0, -.76, h), px * 1.4);
    if (lit) halo('white', .14 * lit, 0, 1, 0, 44, .5);
  },
  /* 沿格子的一条边，长一格。x 往右下，y 往左下，post 是收尾的柱子 */
  fence(stage) {
    const post = () => { shade(0, 0, .04, .4); box('wood', -.035, -.035, 0, .035, .035, .42); };
    if (stage === 'post') return post();
    const rail = stage === 'x' ? z => box('wood', -.5, -.015, z, .5, .015, z + .06) : z => box('wood', -.015, -.5, z, .015, .5, z + .06);
    g.save(); g.translate(...(stage === 'x' ? place(-.5, 0) : place(0, -.5))); post(); g.restore();
    rail(.13); rail(.28);
  },
  lamp() {
    shade(0, 0, .06, 1);
    if (E.lamp) halo('white', .2 * E.lamp, .1, .1, 0, 44, .5);
    box('iron', -.07, -.07, 0, .07, .07, .06); box('iron', -.022, -.022, .06, .022, .022, 1.02);
    box('iron', -.1, -.1, 1.14, .1, .1, 1.18);
    const p = place(0, 0, 1.08);
    g.beginPath(); g.ellipse(p[0], p[1], 3.4, 3, 0, 0, 7); g.fillStyle = E.lamp ? veil('white', .4 + .25 * E.lamp) : tone('stone', .7); g.fill();
    if (E.lamp) halo('white', .3 * E.lamp, 0, 0, 1.08, 15);
  },
  /* full：里面有东西，小旗竖起来 */
  mailbox(stage) {
    shade(0, 0, .14, .7);
    box('wood', -.035, -.035, 0, .035, .035, .46);
    box('iron', -.13, -.22, .46, .13, .22, .66); gable('iron', -.13, -.22, .13, .22, .66, .1);
    trace([place(.07, .22, .58), place(-.07, .22, .58)], false); g.strokeStyle = veil('bg', .8); g.lineWidth = 1.4; g.stroke();
    const full = stage === 'full', c = full ? 'gold' : 'stone';
    if (full) { halo('gold', .22, 0, 0, .6, 22); stem(c, 1.4, .8, [.14, .05, .56], [.14, .05, .98]); face(c, [.14, .05, .82], [.14, -.17, .82], [.14, -.17, .98], [.14, .05, .98]); face(c, [.14, -.17, .82], [.14, .05, .82], [.14, .05, .98], [.14, -.17, .98]); }
    else stem(c, 1.4, .5, [.14, .1, .56], [.14, -.14, .56]);
  },
  /* 来串门的朋友：披风的颜色和头像由外面给。gift：手里抱着东西 */
  friend(stage, t, { name = '', image, color = 'stone' } = {}) {
    shade(0, 0, .15, .8);
    const w = 11, [, top] = place(0, 0, .6);
    g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * .5, top * .5, -3, top); g.lineTo(3, top); g.quadraticCurveTo(w * .5, top * .5, w, 0); g.ellipse(0, 0, w, w * .5, 0, 0, Math.PI);
    ink.ball(g, k => tone(color, k), -2, top * .3, 24);
    if (stage === 'gift') box('stone', .02, .14, .2, .24, .36, .38);
    const y = top - 7, r = 10.5;
    g.beginPath(); g.arc(0, y, r, 0, 7); g.fillStyle = css(col.plate); g.fill();
    if (image) { g.save(); g.clip(); g.drawImage(image, -r, y - r, r * 2, r * 2); g.restore(); }
    else { g.fillStyle = css(col.stone); g.font = `500 ${r}px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText([...name][0] || '', 0, y + .5); }
    g.beginPath(); g.arc(0, y, r, 0, 7); g.strokeStyle = tone(color, .9); g.lineWidth = Math.max(1.2, px); g.stroke();
  },
};

/* ---- 动作 ---- t 从 0 到 1，走完就什么都不留。结果由新的阶段来画 */
const acts = {
  sow(t) {
    [[-.2, -.1], [.12, -.2], [.06, .16]].forEach(([x, y], i) => { const u = Math.min(1, Math.max(0, t * 1.5 - i * .25)); if (u < 1) ball('grain', x, y, .07 + .9 * (1 - u * u), 2.2); });
  },
  water(t) {
    [[-.26, -.12], [.08, -.3], [.3, .02], [-.08, .06], [.1, .28], [-.24, .24]].forEach(([x, y], i) => {
      const u = t * 1.6 - i * .12, p = place(x, y, .95 * (1 - Math.min(1, u * u)));
      if (u <= 0) return;
      g.beginPath();
      if (u < 1) g.ellipse(p[0], p[1], 1.2, 4, 0, 0, 7); else { const r = (u - 1) * 14; g.ellipse(p[0], p[1], r, r / 2, 0, 0, 7); }
      g.globalAlpha = u < 1 ? 1 : Math.max(0, 1.6 - u);
      if (u < 1) { g.fillStyle = tone('mist', 1); g.fill(); } else { g.strokeStyle = tone('mist', 1); g.lineWidth = px; g.stroke(); }
    });
  },
  reap(t, kind) {
    const e = 1 - (1 - t) ** 3, s = E0 * (1 + e * .35);
    g.globalAlpha = 1 - e;
    trace([place(-s, -s), place(s, -s), place(s, s), place(-s, s)]); g.strokeStyle = veil('gold', .8); g.lineWidth = px * 1.5; g.stroke();
    g.translate(0, -16 * e); crops[kind].grown(true);
  },
  give(t) {
    const e = 1 - (1 - t) ** 3, z = e * .8;
    g.globalAlpha = 1 - t * t;
    shade(0, 0, .16, .2); box('stone', -.17, -.17, z, .17, .17, z + .26); box('white', -.035, -.17, z + .26, .035, .17, z + .28);
  },
};

/* 操作图标：24 格、1.5px 描边，和 easy/style/parts.js 的图标是同一种写法，直接用 parts.css 的 .ico 和 .duo */
const both = shape => shape.replace('/>', ' class="duo"/>') + shape;
export const icons = {
  播种: both('<path d="M12 12.5c0-4-2.4-6.25-7-6.25 0 4.1 2.4 6.25 7 6.25z"/>') + both('<path d="M12 14.75c0-3.2 2-5 6-5 0 3.4-2 5-6 5z"/>') + '<path d="M12 18v-6M3.75 20.5c2.1-1.7 4.75-2.5 8.25-2.5s6.15.8 8.25 2.5"/>',
  浇水: both('<path d="M9 9.75h8v8.5a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"/>') + '<path d="M9 16L4.75 8.75M3 9.75l3.5-2M17 11.5h.75a2.9 2.9 0 0 1 0 5.8H17M10.25 9.75c0-4 5.5-4 5.5 0M2.75 12.75v1M5 14.25v1"/>',
  收: both('<path d="M18.25 11.5c.9-4.6-2.3-8-6.75-8C6.9 3.5 3.75 6.9 3.75 11.5c1.7-2.9 4.1-4.4 6.9-4.4 2.9 0 4.6 1.7 4.6 4.4z"/>') + '<path d="M16.75 11.5l1.5 8.75"/>',
  送: both('<rect x="4.75" y="11" width="14.5" height="9.25" rx="1.5"/>') + '<path d="M3.5 7.75h17V11h-17zM12 7.75v12.5M12 7.75C10.75 4.5 7 3.25 7 5.75c0 1.6 2.25 2 5 2 2.75 0 5-.4 5-2 0-2.5-3.75-1.25-5 2z"/>',
};

/* ---- 对外 ---- */
export const kinds = Object.keys(crops);
export const stages = ['seed', 'sprout', 'grown', 'ripe', 'withered'];
/* t：刚变成这个阶段多久，0 到 1，只有状态变化时才传。who 只给 friend 用 */
export function draw(ctx, kind, stage, light = 0, { t = 1, paint = soft, who } = {}) {
  if (!crops[kind] && !things[kind]) throw new Error('没有这种东西：' + kind);
  open(ctx, light, paint);
  if (crops[kind]) crop(kind, stage, t); else things[kind](stage, t, who);
  g.restore();
}
/* 动作：sow、water、reap、give。reap 要说收的是哪种作物 */
export function act(ctx, name, t, light = 0, kind) {
  if (t >= 1) return;
  open(ctx, light, soft); acts[name](t, kind); g.restore();
}
function open(ctx, light, paint) {
  if (!col) load();
  const m = ctx.getTransform();
  g = ctx; E = env(light); ink = paint; dead = false;
  px = Math.max(.8, 1 / Math.hypot(m.a, m.b));
  g.save(); g.lineCap = g.lineJoin = 'round';
}
