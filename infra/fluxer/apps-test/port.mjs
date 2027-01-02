// 测试用的端口。系统随机给的可能正好是 fetch 和浏览器不肯连的（6000、6665 这些，最大 10080），Jack 的电脑就从 1024 开始发，所以自己挑。
import net from 'node:net';
export async function listen(server) {
  for (let i = 0; i < 50; i++) {
    const port = 20_000 + Math.floor(Math.random() * 10_000);
    const ok = await new Promise(done => {
      const no = () => done(false);
      server.once('error', no).listen(port, '127.0.0.1', () => { server.off('error', no); done(true); });
    });
    if (ok) return port;
  }
  throw new Error('找不到空的端口');
}
export async function free() {
  const s = net.createServer(), port = await listen(s);
  await new Promise(done => s.close(done));
  return port;
}
