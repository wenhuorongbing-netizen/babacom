// 备份：中继一边在写，一边打包；再解到别处，用另一个中继打开
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const file = f => fileURLToPath(new URL(f, import.meta.url));
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-backup-')), relays = [];
const fluxer = http.createServer((req, res) => res.end(JSON.stringify({ id: '9000', username: 'alice' })));
await new Promise(ok => fluxer.listen(0, '127.0.0.1', ok));
fs.mkdirSync(path.join(box, 'apps', 'list'), { recursive: true });
fs.writeFileSync(path.join(box, 'apps', 'list', 'manifest.json'), JSON.stringify({ kind: 'room', rules: 1, choices: { main: '' } }));
fs.copyFileSync(file('../easy/apps/sdk.js'), path.join(box, 'apps', 'sdk.js'));
after(() => { relays.forEach(r => r.kill()); fluxer.closeAllConnections(); fluxer.close(); setTimeout(() => fs.rmSync(box, { recursive: true, force: true, maxRetries: 5 }), 200).unref(); });
async function up(data) {
  const r = spawn(process.execPath, [file('../apps-server.js')], { env: { ...process.env, DATA: data, APPS: path.join(box, 'apps'), FLUXER: 'http://127.0.0.1:' + fluxer.address().port, PORT: '0' } });
  relays.push(r);
  const port = await new Promise((ok, bad) => r.on('exit', bad).stdout.on('data', d => { const p = String(d).match(/中继在 (\d+)/); if (p) ok(p[1]); }));
  return (what, method = 'GET', body) => fetch(`http://127.0.0.1:${port}/easy/play/${what}`, { method, headers: { Authorization: 'token-of-alice' }, body: body && JSON.stringify(body) });
}
const backup = dir => new Promise(done => {
  const p = spawn('sh', [file('../backup-apps.sh').replaceAll('\\', '/')], { env: { ...process.env, DIR: dir.replaceAll('\\', '/') } });
  let stderr = '';
  p.stderr.on('data', d => { stderr += d; });
  p.on('close', status => done({ status, stderr }));
});

test('备份能恢复，一边写一边打包也行，只留 3 份', { skip: spawnSync('sh', ['-c', 'tar --version']).status !== 0 && '这台电脑没有 sh 和 tar' }, async () => {
  const live = path.join(box, 'live'), room = 'room/list/main/100000000000000001-abc', packs = () => fs.readdirSync(path.join(live, 'apps-backups')).sort();
  assert.notEqual((await backup(box)).status, 0, '没有数据要报错');
  const call = await up(path.join(live, 'apps-data'));
  assert.equal((await call('save/list', 'PUT', { version: 0, data: { gold: 7 } })).status, 200);
  const dead = 'room/list/main/100000000000000001-dead';
  assert.equal((await call(dead, 'POST', { id: 'one-step', do: 1 })).status, 200);
  assert.equal((await call(dead, 'DELETE')).status, 204);
  let n = 0, stop = false;
  const work = (async () => { while (!stop) { if ((await call(room, 'POST', { id: 'one-step-' + n, do: 'x'.repeat(3000) })).status === 200) n++; else await new Promise(r => setTimeout(r, 50)); } })();
  while (n < 5) await new Promise(r => setTimeout(r, 10));
  let had;
  for (let i = 0; i < 5; i++) {
    had = n;
    const { status, stderr } = await backup(live);
    assert.equal(status, 0, stderr);
    await new Promise(r => setTimeout(r, 1000)); // 名字里只写到秒
  }
  stop = true;
  await work;
  assert.equal(packs().length, 3);
  assert.ok(packs().every(f => /^apps-\d{8}-\d{6}\.tar\.gz$/.test(f)));
  // 恢复：解开就行
  const back = path.join(box, 'back');
  fs.mkdirSync(back);
  assert.equal(spawnSync('tar', ['-xzf', '-'], { cwd: back, input: fs.readFileSync(path.join(live, 'apps-backups', packs().at(-1))) }).status, 0);
  const there = await up(path.join(back, 'apps-data'));
  assert.deepEqual((await (await there('save/list')).json()).data, { gold: 7 });
  const id = 'after-restore', { n: next } = await (await there(room, 'POST', { id, do: 1 })).json();
  assert.ok(next > had && next <= n + 1, `打包时有 ${had} 步，恢复出 ${next - 1} 步，最后有 ${n} 步`);
  assert.equal((await there(dead, 'POST', { id, do: 1 })).status, 410, '备份以前删掉的，恢复以后还是删掉的');
  const lines = f => fs.readFileSync(path.join(f, 'apps-data', 'rooms', 'list~main~100000000000000001-abc'), 'utf8').split('\n');
  assert.deepEqual(lines(back).slice(0, next), lines(live).slice(0, next), '恢复出来的每一步都和原来一样');
});
