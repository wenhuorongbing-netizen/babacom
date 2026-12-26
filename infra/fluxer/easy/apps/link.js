// 接小程序那一头：它能说的话全在这里。小程序不可信，说得太多就喊 {flood}。
// SAY 里的几句，内容对的才交给 other，一次一句；不认得的、不对的当没听见。要回音的 file 和 pick 交给 ask，没有 ask 就回 400。
// shelf 是这台设备上放一份存档的地方，只有单人的有：送之前先放进去，送到了拿掉，读的时候一起给回去。
const yes = v => v === true, whole = Number.isInteger;
const SAY = { pong: yes, ready: yes, failed: yes, esc: yes, split: whole, reopen: yes, unsaved: v => v === null || whole(v) };
const FLOOD = 200;
let queue = Promise.resolve(); // 存和读排着队来：刚关掉又打开，要等上次的存完再读
export function serve(port, { room, save, token, later, shelf, ask = () => { throw { status: 400 }; } }, other) {
  let told = [], ready = false, ended = false, count = 0, since = 0, ahead = 0; // ahead：服务器的钟比这台的快多少
  const once = new Set(later); // 每个文件头一次要不算数，不然一口气要几百张图就成了说得太多
  const answer = (k, got) => got.then(value => ({ value }), e => ({ status: e?.status ?? 0 })).then(x => port.postMessage([{ k, ...x }]));
  const hear = lines => {
    other({ lines });
    ready ? port.postMessage(lines) : told.push(...lines);
  };
  const line = room ? import('./room.js').then(r => r.join(room, token, hear)) : null; // 线还没接好时说的话，按先后等着
  line?.catch(() => hear([{ refused: true }]));
  const on = use => { line?.then(use, () => {}); };
  const put = data => shelf?.put(data, Date.now() + ahead), leave = data => data === null ? shelf?.drop() : put(data); // null 就是不用留了
  async function keep(m, left) {
    const body = 'data' in m ? new TextEncoder().encode(JSON.stringify({ version: m.version, data: m.data })) : undefined;
    // 网页关了也要送到。浏览器只让 64 KB 以内的这样送，大的靠 shelf 里那份，下次打开再补
    const r = await fetch(save, { method: body ? 'PUT' : 'GET', headers: { Authorization: token }, cache: 'no-store', signal: AbortSignal.timeout(body ? 8000 : 20e3), body, keepalive: body?.length < 6e4 });
    if (!r.ok) throw r;
    const got = await r.json();
    if (body) shelf?.drop(left);
    else { ahead = got.now - Date.now(); got.kept = shelf?.get(); }
    return got;
  }
  const reply = async m => ask(m);
  const wait = m => { const left = 'data' in m ? put(m.data) : undefined; answer(m.k, queue = queue.catch(() => {}).then(() => keep(m, left))); };
  port.onmessage = ({ data: m }) => {
    if (ended) { if (m?.keep !== undefined) leave(m.keep); else if (m?.k && 'data' in m) { port.onmessage = null; wait(m); } return; }
    const now = Date.now();
    if (now - since > 1000) { since = now; count = 0; }
    if (!once.delete(m?.file) && ++count > FLOOD) return other({ flood: true });
    if (!m || typeof m !== 'object') return;
    if (m.join) { ready = true; if (told.length) port.postMessage(told); told = []; }
    else if (m.again) on(l => l.again());
    else if (m.check) on(l => l.check(m.check));
    else if (m.snap) on(l => l.snap(m.snap));
    else if (m.keep !== undefined) leave(m.keep);
    else if (m.k) 'file' in m || 'pick' in m ? answer(m.k, reply(m)) : wait(m);
    else if ('do' in m || 'sit' in m) on(l => l.do(String(m.id), m));
    else for (const k in SAY) if (SAY[k](m[k])) other({ [k]: m[k] });
  };
  // 关掉以后再等一秒，让它把最后一次存档说完
  return () => { on(l => l.close()); ended = true; setTimeout(() => port.close(), 1000); };
}
