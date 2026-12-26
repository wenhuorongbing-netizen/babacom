// 外壳里只有多人小程序才用的部分：连着中继收每一步、发每一步，断了自己接回来。
const GONE = [400, 401, 403, 404, 405, 410]; // 再试也没用
const FULL = [402, 409, 413, 423, 428, 507];   // 这一步不收，别的照常
const QUIET = 10e3;                       // 中继每 4 秒有一次心跳，这么久没声音就当断了
const FIRST = 5000;                       // 接上以后中继马上会说话，这么久没有第一句就换一条线

// 进房间。hear(lines) 收到的每一行要么是中继说的（见 docs/apps.md），要么是 {online}、{refused}、{lost}。
export function join(url, token, hear) {
  const out = new Map(); // 还没得到回音的操作：编号 → 内容
  let last = 0, online, closed = false, sending = false, tries = 0, cut = new AbortController();
  const waits = new Set();
  const wake = () => { for (const w of waits) w(); };
  const pause = () => new Promise(done => {
    const go = () => { clearTimeout(t); waits.delete(go); done(); };
    const t = setTimeout(go, Math.min(3000, 250 * 2 ** tries++) * (.5 + Math.random() / 2));
    waits.add(go);
  });
  const tell = on => { if (on !== online) hear([{ online: online = on }]); };
  const post = (what, method = 'POST', ms = FIRST) => fetch(url, { method, headers: { Authorization: token }, body: JSON.stringify(what), signal: AbortSignal.timeout(ms) });
  function close(status) {
    if (closed) return;
    closed = true;
    cut.abort();
    wake();
    globalThis.removeEventListener?.('online', back);
    globalThis.document?.removeEventListener('visibilitychange', wake);
    if (status) hear([{ refused: status }]);
  }

  // 收：从 last 之后接着要。少了一步就重连，来过的跳过。
  function take(m) {
    if (m.room) { last = m.from; tries = 0; tell(true); wake(); return true; }
    if (!m.n) return true;
    if (m.n <= last) return false;
    if (m.n > last + 1) throw Error('少了一步');
    last = m.n;
    out.delete(m.id);
    return true;
  }
  async function listen() {
    while (!closed) {
      const mine = cut = new AbortController();
      let quiet;
      const alive = ms => { clearTimeout(quiet); quiet = setTimeout(() => mine.abort(), ms); };
      try {
        alive(FIRST);
        const r = await fetch(`${url}?after=${last}`, { headers: { Authorization: token }, signal: mine.signal, cache: 'no-store' });
        if (GONE.includes(r.status)) return close(r.status);
        if (!r.ok) throw Error(r.status);
        const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
        for (let rest = '';;) {
          const { done, value } = await reader.read();
          if (done) break;
          alive(QUIET);
          const lines = (rest + value).split('\n');
          rest = lines.pop();
          const news = [];
          try { for (const l of lines) { const m = l && JSON.parse(l); if (m && take(m)) news.push(m); } }
          finally { if (news.length && !closed) hear(news); } // 半路少了一步，前面收下的也要交出去：重连不会再给
          if (closed) return;
        }
      } catch { if (!closed) tell(false); }
      clearTimeout(quiet);
      mine.abort();
      if (!closed) await pause();
    }
  }
  // 发：一次一步，按点的顺序。没回音就用同一个编号重发，中继认得，不会记两次。
  async function send() {
    if (sending) return;
    sending = true;
    while (out.size && !closed) {
      const [id, what] = out.entries().next().value;
      try {
        const r = await post({ id, do: what.do, sit: what.sit });
        if (GONE.includes(r.status)) return close(r.status);
        if (FULL.includes(r.status)) hear([{ lost: id, status: r.status }]);
        else if (!r.ok) throw Error(r.status);
        out.delete(id);
      } catch { if (out.has(id)) await pause(); }
    }
    sending = false;
  }
  const back = () => { cut.abort(); wake(); };
  globalThis.addEventListener?.('online', back);
  globalThis.document?.addEventListener('visibilitychange', wake);
  listen();
  return {
    do(id, what) { out.set(id, what); send(); },
    check(what) { post({ check: what }).catch(() => {}); },
    snap(what) { post(what, 'PUT', 30e3).catch(() => {}); }, // 没交上也不要紧，中继下次对账再要
    again() { last = 0; cut.abort(); wake(); }, // 从第一步重来
    close,
  };
}
