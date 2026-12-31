// 读 Fluxer 存的登录，只读不写。网页（fluxer.js）和小程序外壳（apps/shell.js）共用，规则只在这一份。
// 这个文件也进 Fluxer 的网页，所以只放出 bbLogin 一个名字。
{
  // 桌面版带着登录重开过一次，账号就搬进主程序的账号库，IndexedDB 从此是旧的。
  // 读主程序出错就当没登录，不拿旧账号顶上。
  const stored = async () => {
    let desktop;
    try { desktop = top.electron; } catch {} // 外面套着别人的页面
    if (!desktop?.desktopStorage) return inBrowser();
    try {
      if (await desktop.desktopStorage.getMarker('legacy_import.authority') !== 'committed.v1') return inBrowser();
      return (await desktop.desktopAccounts.getAll()).map(a => a.record);
    } catch { return []; }
  };
  const inBrowser = async () => {
    if (globalThis.indexedDB) return read(indexedDB);
    // Fluxer 启动后把 indexedDB 从它的网页上拿掉了，借一个空白的同源框来读，读完就扔。
    const blank = document.createElement('iframe');
    blank.hidden = true;
    document.body.append(blank);
    try { return await read(blank.contentWindow.indexedDB); } finally { blank.remove(); }
  };
  const read = factory => new Promise(done => {
    const r = factory.open('FluxerAccounts');
    r.onupgradeneeded = () => r.transaction.abort(); // 数据库还不存在时不创建它
    r.onerror = () => done([]);
    r.onsuccess = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('accounts')) { db.close(); return done([]); }
      const q = db.transaction('accounts').objectStore('accounts').getAll();
      q.onerror = () => { db.close(); done([]); };
      q.onsuccess = () => { db.close(); done(q.result); };
    };
  });
  // 我们服务器上还有效、最近用过的那个账号。expired：有我们的账号，但都不能用了。
  globalThis.bbLogin = async () => {
    const accounts = await stored();
    const here = a => !a.instance?.apiEndpoint || new URL(a.instance.apiEndpoint, location.href).origin === (globalThis.bbSite || location.origin);
    const token = accounts.filter(a => a.token && a.isValid !== false && here(a)).sort((a, b) => b.lastActive - a.lastActive)[0]?.token;
    return { token, expired: !token && accounts.some(here) };
  };
}
