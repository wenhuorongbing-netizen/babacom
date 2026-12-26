// 聊天里那张卡片上的两行字：谁和谁，轮到谁。一局一个口子，走的步由外壳递进来。
import { connect } from 'sdk';
import { start, step, turn, seat } from 'app/rules.js';

function words(s, me) {
  const mine = seat(s, me.id), next = s.seats[turn(s)], win = s.seats[s.over?.win];
  const who = s.seats.filter(Boolean).map(p => p.name).join(' 和 ');
  const state = s.over ? s.over.win < 0 ? '和棋' : mine === s.over.win ? '你赢了' : `${win?.name ?? ['先手', '后手'][s.over.win]}赢了`
    : mine >= 0 && turn(s) === mine ? '轮到你' : next && (mine >= 0 || s.seats.every(Boolean)) ? `轮到${next.name}` : '等人来下';
  return who ? `${who}\n${state}` : state;
}
boot.port.addEventListener('message', ({ data: { setup, me }, ports: [port] }) => port && connect(port, { ...boot, setup, me }).room({ start, step }, s => port.postMessage({ say: words(s, me) })));
