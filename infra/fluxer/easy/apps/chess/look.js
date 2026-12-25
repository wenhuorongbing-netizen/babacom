// 棋盘和棋子的样子，全部自己画。一格 100。
import { read, HAN, NAMES } from 'app/xiangqi.js';

const WORDS = { ...NAMES, N: '馬', n: '馬', R: '車', r: '車', c: '砲' };
const SHAPES = {
  p: 'M50 22a13 13 0 0 1 8 23.200h5v6h-6c1 10 5 17 12 23H31c7-6 11-13 12-23h-6v-6h5A13 13 0 0 1 50 22z',
  r: 'M28 20h10v8h7v-8h10v8h7v-8h10v19l-7 6 2 29H33l2-29-7-6z',
  n: 'M45 17l5 8c17 3 25 17 25 33 0 6-1 11-3 16H33c0-13 13-19 15-29-5 4-10 5-14 8l-6 5-7-7c1-8 8-13 12-22 2-5 6-9 12-12z',
  b: 'M50 13a5 5 0 0 1 3.500 8.500C62 27 68 36 68 45c0 7-3 12-8 16h5v6h-5c1 3 3 5 5 7H35c2-2 4-4 5-7h-5v-6h5c-5-4-8-9-8-16 0-9 6-18 14.500-23.500A5 5 0 0 1 50 13zM52 47l9-11-3-3.500-10 11.500z',
  q: 'M22 27a5 5 0 1 1 5.500 5L36 50l1-23a5 5 0 1 1 5 0l8 21 8-21a5 5 0 1 1 5 0l1 23 8.500-18a5 5 0 1 1 5.500-5c0 2-1 4-3 5L68 74H32L25 32c-2-1-3-3-3-5z',
  k: 'M47 12h6v6h6v6h-6v8c13-5 26 2 26 15 0 11-7 19-12 27H33c-5-8-12-16-12-27 0-13 13-20 26-15v-8h-6v-6h6zM36 66h28v-5H36z',
};

// 画的东西都先按先手在下摆好；后手坐在下面时，位置倒过来
export function board(game, flip) {
  const chess = game === 'chess', W = chess ? 8 : 9, H = chess ? 8 : 10, low = chess ? 1 : 0, edge = chess ? 0 : 34;
  const seen = i => flip ? W * H - 1 - i : i;
  const at = i => [seen(i) % W * 100, (seen(i) / W | 0) * 100];
  const name = i => 'abcdefghi'[i % W] + (H - 1 - (i / W | 0) + low);
  const index = s => (H - 1 - s[1] + low) * W + s.charCodeAt(0) - 97;
  const cells = Array.from({ length: W * H }, (_, i) => i);

  let ground = '';
  if (chess) {
    ground = cells.map(i => { const [x, y] = at(i); return `<rect class="${(i % 8 + (i >> 3)) % 2 ? 'dark' : 'pale'}" x="${x}" y="${y}" width="100" height="100"/>`; }).join('');
    for (let k = 0; k < 8; k++) ground += `<text class="mark" x="${k * 100 + 92}" y="792" text-anchor="end">${'abcdefgh'[flip ? 7 - k : k]}</text><text class="mark" x="6" y="${k * 100 + 24}">${flip ? k + 1 : 8 - k}</text>`;
  } else {
    const c = k => k * 100 + 50;
    let grid = 'M350 50l200 200m0-200l-200 200M350 750l200 200m0-200l-200 200';
    for (let k = 0; k < 10; k++) grid += `M50 ${c(k)}h800` + (k > 8 ? '' : `M${c(k)} 50v${k % 8 ? '400m0 100v400' : 900}`);
    ground = `<rect class="felt" y="-34" width="900" height="1068" rx="12"/><path class="grid" d="${grid}"/>`
      + `<text class="river" x="250" y="516" text-anchor="middle">楚 河</text><text class="river" x="650" y="516" text-anchor="middle">汉 界</text>`;
    // 路数：先手一到九从右往左，后手 1 到 9 从自己的右往左
    for (let k = 0; k < 9; k++) ground += `<text class="mark" x="${c(k)}" y="1016" text-anchor="middle">${flip ? 9 - k : HAN[8 - k]}</text><text class="mark" x="${c(k)}" y="-2" text-anchor="middle">${flip ? HAN[k] : k + 1}</text>`;
  }
  const piece = (p, i, kind = '') => {
    const [x, y] = at(i), own = p < 'a' ? 'one' : 'two';
    return `<g class="piece ${own} ${kind}" data-i="${i}" transform="translate(${x} ${y})">` + (chess ? `<path d="${SHAPES[p.toLowerCase()]}M24 84h52v-7H24z" fill-rule="evenodd"/>`
      : `<circle cx="50" cy="50" r="43"/><circle class="ring" cx="50" cy="50" r="37"/><text x="50" y="52" text-anchor="middle" dominant-baseline="central">${WORDS[p]}</text>`) + '</g>';
  };
  const corner = (i, kind) => { const [x, y] = at(i); return `<path class="${kind}" transform="translate(${x} ${y})" d="M4 24V4h20M76 4h20v20M96 76v20H76M24 96H4V76"/>`; };

  return {
    W, index, at,
    pieces: fen => read(fen).b,
    // last 刚走的一步，from 拿起来的子，to 它能去的地方，check 被将的王，ghost 是还没得到回音的一步
    draw({ fen, last, from, to, check, ghost }) {
      const { b, turn } = read(fen), king = check ? b.indexOf(turn === 'w' ? 'K' : 'k') : -1;
      return `<svg viewBox="0 ${-edge} ${W * 100} ${H * 100 + 2 * edge}" role="img" aria-label="棋盘"><g>${ground}</g>`
        + (last ? corner(index(last), 'last') + corner(index(last.slice(2)), 'last') : '')
        + (king >= 0 ? corner(king, 'check') : '')
        + (from ? corner(index(from), 'from') : '')
        + b.map((p, i) => p === ' ' ? '' : piece(p, i, ghost && i === index(last.slice(2)) ? 'unsent' : '')).join('')
        + to.map(s => { const [x, y] = at(index(s)); return `<circle class="${b[index(s)] === ' ' ? 'dot' : 'take'}" cx="${x + 50}" cy="${y + 50}" r="${b[index(s)] === ' ' ? 13 : 47}"/>`; }).join('') + '</svg>';
    },
    // 屏幕上的一点是哪一格
    spot(box, x, y) {
      const c = Math.floor((x - box.left) / box.width * W), r = Math.floor(((y - box.top) / box.height * (H * 100 + 2 * edge) - edge) / 100);
      return c < 0 || r < 0 || c >= W || r >= H ? null : name(seen(r * W + c));
    },
    icon: p => `<svg viewBox="0 0 100 100" aria-hidden="true">${piece(p, seen(0))}</svg>`,
  };
}
