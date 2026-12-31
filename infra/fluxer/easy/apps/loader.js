// 小程序的入口：把消息里指向 /easy/apps/# 的链接变成按钮，点了才去下载外壳。
// nginx 把这个文件加进 Fluxer 的每个网页，老人版也用它。它没加载时，链接照常打开 /easy/apps/。
(() => {
  const HERE = '/easy/apps/', from = (globalThis.bbSite || location.origin) + HERE, mark = 'a[data-app]', css = new CSSStyleSheet();
  css.replaceSync(`${mark}{display:inline-flex;align-items:center;gap:5px;min-height:40px;margin:4px 0;padding:0 16px 0 12px;border:1px solid #ffffff0f;border-radius:8px;background:#17191E;font-size:0;text-decoration:none!important}
${mark}:hover{background:#1E2128}
${mark}::before{content:"";width:16px;height:16px;background:#A6ABB5;clip-path:path("M0 0h7v7H0zM9 0h7v7H9zM0 9h7v7H0zM9 9h7v7H9z")}
${mark}::after{content:attr(data-app);font-size:14.5px;font-weight:500;color:#F3F4F6}`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];

  let names, list;
  const parts = a => a.href.slice(from.length + 1).split('/');
  new MutationObserver(async () => {
    const found = document.querySelectorAll(`a[href^="${from}#"]:not([data-app])`);
    if (!found.length) return;
    names ||= fetch(HERE + 'list.json').then(r => r.json()).catch(() => ({}));
    list = await names;
    for (const a of found) {
      const [app, setup] = parts(a);
      if (Object.hasOwn(list, app) && Object.hasOwn(list[app].choices, setup)) a.dataset.app = list[app].choices[setup];
    }
  }).observe(document, { childList: true, subtree: true });

  addEventListener('click', e => {
    const a = e.target.closest?.(mark);
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // 链接里没写房间，就用这条消息当房间。单人的没有房间
    const m = a.closest('[data-message-id]')?.dataset, [app, setup, room = m && list[parts(a)[0]].kind !== 'solo' && `${m.channelId}-${m.messageId}`] = parts(a);
    import(HERE + 'shell.js').then(s => s.open(app, setup, room), () => { location = a.href; });
  }, true);
})();
