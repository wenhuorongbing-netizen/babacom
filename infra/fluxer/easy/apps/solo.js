// 外壳里只有单人小程序才用的部分，看到清单是单人的才取。

// 打开以后才下的文件。要到哪个就先下哪个，其余的 3 个 3 个接着下，下次就都在浏览器里了
export function later(names, load, signal) {
  const coming = new Map();
  // 一个文件：20 秒没有一点进展就重来，隔 2、4、8、16、32 秒再试，还不行就算了，等下次再要
  async function get(name) {
    for (let wait = 2e3;; wait *= 2) {
      const cut = new AbortController();
      let slow;
      const alive = () => { clearTimeout(slow); slow = setTimeout(() => cut.abort(), 20e3); };
      alive();
      try { return await load(name, AbortSignal.any([signal, cut.signal]), alive); } catch (e) { if (signal.aborted || wait > 32e3) throw e; } finally { clearTimeout(slow); }
      await new Promise(done => setTimeout(done, wait));
    }
  }
  const bring = name => {
    if (!names.includes(name)) throw Object.assign(Error(name), { status: 404 });
    if (!coming.has(name)) coming.set(name, get(name).finally(() => coming.delete(name)));
    return coming.get(name);
  };
  return {
    bring,
    rest() {
      if (navigator.connection?.saveData) return;
      const left = [...names];
      for (let i = 0; i < 3; i++) (async () => { while (left.length && !signal.aborted) await bring(left.shift()).catch(() => {}); })();
    },
  };
}
