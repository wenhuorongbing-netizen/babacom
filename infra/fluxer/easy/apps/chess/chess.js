// 国际象棋的走法，用 chess.js 算。局面是标准的 FEN，走法写成 e2e4，升变在后面加一个字母：e7e8q。
import { Chess } from 'app/vendor/chess.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const moves = fen => new Chess(fen).moves({ verbose: true }).map(m => m.lan);

export function play(fen, m) {
  const c = new Chess(fen), { san, captured, piece } = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const end = c.isCheckmate() ? 'mate' : c.isStalemate() ? 'stuck' : c.isInsufficientMaterial() ? 'bare' : null;
  return { fen: c.fen(), t: san, check: c.isCheck(), end, fresh: !!captured || piece === 'p' };
}
