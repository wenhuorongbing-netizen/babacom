// 只有 BabaCom 桌面版加载这个文件：它把这一行加进 Fluxer 的首页和我们的每个页面（apps/frame.html 除外），网页版用不到。
// 桌面版的网页开在 fluxer-app://app，不是我们的网址。这里做三件事：
// 一、bbSite：真正的网址。要发给别人的链接、要和账号里的服务器比较时用它。
// 二、cookie：这种网址上存不下，改存在 localStorage 里，写法不变。
// 三、首页里补上 nginx 给网页版加的那几个脚本。
(() => {
  const site = document.querySelector('meta[name="bb-site"]')?.content;
  if (!site) return;
  globalThis.bbSite = site;

  // Fluxer 启动后把 localStorage 从它的网页上拿掉了，从一个空框里拿，存的还是同一份
  let store;
  const storage = () => {
    if (!store) {
      store = window.localStorage;
      if (!store) {
        const blank = document.documentElement.appendChild(document.createElement('iframe'));
        blank.hidden = true;
        store = blank.contentWindow.localStorage;
      }
    }
    return store;
  };
  const read = () => JSON.parse(storage().getItem('bb-cookies') || '{}');
  // 不让改：Fluxer 会把 document.cookie 换成一个什么都不记的，这样它换不掉
  Object.defineProperty(document, 'cookie', {
    configurable: false,
    get: () => Object.entries(read()).filter(([, c]) => c.until > Date.now()).map(([name, c]) => `${name}=${c.value}`).join('; '),
    set: text => {
      const [pair, ...rest] = String(text).split(';');
      const at = pair.indexOf('='), name = pair.slice(0, at).trim();
      if (at < 1 || !name.startsWith('bb_')) return;
      const age = rest.map(x => x.trim().split('=')).find(([k]) => k.toLowerCase() === 'max-age')?.[1];
      const all = read();
      all[name] = { value: pair.slice(at + 1).trim(), until: Date.now() + (age === undefined ? 31536000 : +age) * 1000 };
      storage().setItem('bb-cookies', JSON.stringify(all));
    },
  });

  if (location.pathname.startsWith('/easy/')) return;
  for (const file of ['p2p.js', 'looks/icon.js', 'apps/loader.js', 'login.js', 'sounds/web.js']) {
    const script = document.createElement('script');
    script.src = '/easy/' + file;
    script.async = false;
    document.head.append(script);
  }
})();
