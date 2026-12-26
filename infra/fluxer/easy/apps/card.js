// 聊天里的卡片上写的话，如“轮到你”。小程序的清单里写了 card 的，在看不见的沙箱里照规则算一遍。老人版用。
import { h, get, file, HERE, NOW } from './shell.js';

const boxes = {}, games = {}; // 每个小程序一个沙箱，每一局在里面占一个口子

async function box(app) {
  const m = await get(`${HERE}${app}/manifest.json`, NOW, 'json');
  if (!m.card) return {};
  const files = Object.entries(m.files).map(async ([name, v]) => [name, await file(app, name, v.split(' ')[0], undefined, () => {})]);
  const all = Object.fromEntries(await Promise.all([...files, get(HERE + 'sdk.js', NOW, 'blob').then(b => ['sdk', b])]));
  const frame = h('iframe', { hidden: true, src: HERE + 'frame.html' }), { port1: port, port2 } = new MessageChannel();
  frame.setAttribute('sandbox', 'allow-scripts');
  await new Promise(ok => { frame.onload = ok; document.body.append(frame); });
  frame.contentWindow.postMessage({ files: all, entry: m.card, css: '', kind: m.kind, old: m.old }, '*', [port2]);
  await new Promise((ok, bad) => { port.onmessage = ({ data }) => data.ready ? ok() : data.failed && bad(Error('卡片算不出')); });
  return { port, rules: m.rules };
}
const enter = (main, setup, id) => new Promise(ok => {
  const { port1: port, port2 } = new MessageChannel(), game = { port, last: 0 };
  port.onmessage = ({ data }) => data.join ? ok(game) : typeof data.say === 'string' && game.tell(data.say.slice(0, 200));
  main.postMessage({ setup, me: { id } }, [port2]);
});

// at 是 小程序/玩法/房间。只要上次以后的几步，接着往下算。tell 收到的只当纯文字用
export async function read(at, me, token, tell) {
  const [app, setup] = at.split('/'), { port, rules } = await (boxes[app] ??= box(app).catch(e => { delete boxes[app]; throw e; }));
  if (!port) return;
  const game = await (games[`${me}/${at}`] ??= enter(port, setup, me));
  if (game.busy) return;
  game.busy = true;
  game.tell = tell;
  try {
    const text = await get(`/easy/play/room/${at}?peek&after=${game.last}`, { headers: { Authorization: token }, cache: 'no-store', signal: AbortSignal.timeout(20e3) });
    const lines = text.split('\n').filter(Boolean).map(l => JSON.parse(l));
    if (lines.some(l => (l.room ?? l).rules > rules)) return; // 刚换了新规则，这一页还是旧的，算不对
    game.last = lines[0].now;
    game.port.postMessage(lines);
  } catch (e) { if (e.status === 410) tell('已经删掉了'); } finally { game.busy = false; }
}
