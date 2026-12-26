// 显示提醒。消息有两个来源：开着的页面（app.js 的 tellWorker）和 Fluxer 的推送，格式一样。
const show = async ({ type, title, body, icon, data = {} }) => {
  const tag = 'channel:' + data.channel_id, old = await registration.getNotifications({ tag });
  // 在别的设备上看过了，就收起来
  if (type === 'notification_clear') return old.forEach(n => n.close());
  if (type === 'call_over') return old.forEach(n => n.data.message_id || n.close()); // 只收通话提醒，没看的消息留着
  const again = old.some(n => data.message_id && n.data?.message_id === data.message_id); // 同一条不响两次
  return registration.showNotification(title || 'BabaCom', { body: body?.replace(/：https?:\/\/\S+\/easy\/apps\/#\S+/, ''), icon: icon || 'icon.png', tag, data, renotify: !again, silent: again });
};
onpush = e => e.waitUntil(show(e.data.json()));
onmessage = e => e.waitUntil(show(e.data));
oninstall = () => skipWaiting();
onactivate = e => e.waitUntil(clients.claim());
onnotificationclick = e => {
  e.notification.close();
  const id = e.notification.data?.channel_id;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(all => {
    const page = all.find(c => new URL(c.url).pathname === '/easy/');
    if (!page) return clients.openWindow('/easy/#' + (id || ''));
    page.postMessage(id);
    return page.focus();
  }));
};
