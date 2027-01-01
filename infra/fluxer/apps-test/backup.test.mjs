// 备份：中继一边在写，一边打包；再解到别处，用另一个中继打开。异地备份和每小时的检查用假的 docker、curl、age 跑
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
const slash = f => f.replaceAll('\\', '/');
const backup = dir => new Promise(done => {
  const p = spawn('sh', [slash(file('../backup-apps.sh'))], { env: { ...process.env, DIR: slash(dir) } });
  let stderr = '';
  p.stderr.on('data', d => { stderr += d; });
  p.on('close', status => done({ status, stderr }));
});
const skip = spawnSync('sh', ['-c', 'tar --version']).status !== 0 && '这台电脑没有 sh 和 tar';

test('备份能恢复，一边写一边打包也行，只留 3 份', { skip }, async () => {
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

// 一台假服务器：容器的状态在 state/，传到 R2 的东西在 r2/
const fakes = {
  docker: `case "$*" in
    inspect*) cat "state/$4" ;;
    *psql*) echo 5 0 0 0 ;;
    *stat*) echo "$(date +%s) 2048" ;;
    *ls*) echo /var/lib/fluxer/backups/day.tar.zst ;;
    *cat*) echo fluxer-data ;;
  esac`,
  age: 'echo locked > "$4"; cat >> "$4"', // age -R 公钥 -o 文件
  curl: `case "$*" in *"-K -"*) cat > /dev/null ;; esac # 像真的一样先读完密钥，不然写的那头有时会断
  for last; do :; done; name=r2/\${last##*/}
  case "$*" in
    *http_code*) if grep -qxF "$last" state/down 2>/dev/null; then printf 502; else printf 200; fi ;;
    *" -T "*) while [ "$1" != -T ]; do shift; done; cat "$2" > "$name" ;;
    *) echo "Content-Length: $(($(wc -c < "$name") + \${SHORT:-0}))" ;;
  esac`,
  systemctl: '[ "$1" = is-active ]', openssl: 'case "$*" in s_client*) echo "$3" ;; *-in*) ;; *) ! grep -qxF "$(cat)" state/expired 2>/dev/null ;; esac', free: 'echo Mem: 0 0 0 0 0 9999',
};
function server(name, containers) {
  const dir = path.join(box, name), put = (f, text = f) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
  for (const [f, text] of Object.entries(fakes)) { put('bin/' + f, '#!/bin/sh\n' + text + '\n'); fs.chmodSync(path.join(dir, 'bin', f), 0o755); }
  for (const f of ['compose.yaml', 'compose.override.yaml', 'a.conf', 'a.js', 'a.sh', 'looks/1', 'easy/index.html', 'backup.pub', 'backup-r2.key', 'nginx.conf', 'r2/.keep']) put(f);
  put('fluxer.env', 'FLUXER_S3_ENDPOINT=https://r2.invalid\n');
  put('state/fluxer-trial-fluxer-1', 'running healthy');
  for (const c of ['coturn', ...containers]) put(`state/fluxer-trial-${c}-1`, 'running');
  const run = (script, env) => {
    const { status, stdout, stderr } = spawnSync('sh', ['-c', 'cd "$DIR" && PATH="$PWD/bin:/usr/bin:/bin:$PATH" exec /bin/bash "$0"', slash(file('../' + script))],
      { encoding: 'utf8', env: { ...process.env, DIR: slash(dir), NGINX_DIR: slash(dir), CERT_FILE: 'nginx.conf', MIN_DISK_MB: '0', ...env } });
    return { status, out: stdout + stderr };
  };
  const old = (f, hours) => { const t = Date.now() / 1000 - hours * 3600; fs.utimesSync(path.join(dir, f), t, t); };
  return { dir, put, run, old, rm: f => fs.rmSync(path.join(dir, f), { recursive: true }), sent: () => fs.readdirSync(path.join(dir, 'r2')).filter(f => f !== '.keep').sort() };
}

test('异地备份不带小程序的存档，大小不对要报错', { skip }, () => {
  const s = server('offsite', []);
  s.put('apps-backups/apps-20260102-071000.tar.gz', 'today');
  let r = s.run('backup-offsite.sh');
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(s.sent(), ['day.config.tar.age', 'day.tar.zst.age']);
  r = s.run('backup-offsite.sh', { SHORT: '-1' });
  assert.notEqual(r.status, 0);
  assert.match(r.out, /大小不一致/);
  // 打包时文件变了，tar 返回 1，照样传；真的失败就停
  for (const [code, works] of [[1, true], [2, false]]) {
    s.sent().forEach(f => s.rm('r2/' + f));
    s.put('bin/tar', `#!/bin/sh\n/usr/bin/tar "$@"\nexit ${code}\n`);
    fs.chmodSync(path.join(s.dir, 'bin/tar'), 0o755);
    r = s.run('backup-offsite.sh');
    assert.equal(r.status === 0, works, r.out);
    assert.equal(s.sent().length, works ? 2 : 0);
  }
  // 小程序的备份没有自己的定时器，靠它带起来
  assert.match(fs.readFileSync(file('../fluxer-backup-offsite.service'), 'utf8'), /^Wants=.*fluxer-backup-apps\.service/m);
});

test('每小时的检查：容器停了、整个没了、小程序备份太旧或没有都要报', { skip }, () => {
  const pack = 'apps-backups/apps-20260101-071000.tar.gz', s = server('check', ['easy', 'apps', 'login']);
  const check = (...warns) => {
    const { status, out } = s.run('check.sh');
    assert.deepEqual(out.split('\n').filter(l => l && !l.startsWith('OK ')).map(l => l.replace(/^WARN /, '')), warns);
    assert.equal(status, warns.length ? 1 : 0);
    const [first, ...facts] = fs.readFileSync(path.join(s.dir, 'easy/status.txt'), 'utf8').split('\n');
    assert.match(first, warns.length ? /^bad \d{10}$/ : /^ok \d{10}$/);
    assert.match(facts.join('\n'), fs.existsSync(path.join(s.dir, 'apps-data')) ? /^disk \d+\nbackup \d{10}\napps \d+\n$/ : /^disk \d+\nbackup \d{10}\n$/, '公开的只有这几个数');
  };
  s.put('apps-data/rooms/1');
  s.put(pack);
  s.put('login.env', 'FLUXER_SSO_ENABLED=true\n');
  check();
  for (const c of ['easy', 'apps', 'login']) {
    s.put(`state/fluxer-trial-${c}-1`, 'exited');
    check(`${c} 容器没有运行：exited`);
    if (c === 'login') { s.put('login.env', 'FLUXER_SSO_ENABLED=false\n'); check(); s.rm('login.env'); check(); }
    s.put(`state/fluxer-trial-${c}-1`, 'running');
  }
  // 网址打不开、证书快到期，说得出是哪一个
  const down = ['https://app.beidi.games/api/v1/_health', 'https://app.beidi.games/easy/play/', 'https://app.beidi.games/livekit/', 'https://voice-eu.beidi.games/'];
  const hosts = ['app.beidi.games', 'voice-eu.beidi.games'];
  s.put('state/down', down.join('\n') + '\n');
  s.put('state/expired', hosts.map(h => h + ':443\n').join(''));
  check(...down.map(u => u + ' 没有返回 200：502'), ...hosts.map(h => h + ' 的证书 14 天内到期，或连不上'));
  s.rm('state/down');
  s.put('bin/sort', '#!/bin/sh\n/usr/bin/sort | head -n 4\n'); // 有一路没写出来
  fs.chmodSync(path.join(s.dir, 'bin/sort'), 0o755);
  s.put('state/expired', hosts[1] + ':443\n');
  check('网址只查到 4 个，应该是 5 个', hosts[1] + ' 的证书 14 天内到期，或连不上');
  s.rm('bin/sort');
  s.rm('state/expired');
  s.old(pack, 30);
  check('最新的小程序备份是 30 小时前的，超过 26 小时');
  s.put(pack, '');
  check('最新的小程序备份是空文件');
  s.rm('apps-backups');
  check('找不到小程序备份');
  s.rm('apps-data'); // 还没人用过小程序
  check();
  const all = ['coturn', 'easy', 'apps', 'login'];
  for (const c of all) s.rm(`state/fluxer-trial-${c}-1`);
  s.put('login.env', 'FLUXER_SSO_ENABLED=true\n');
  check(...all.map(c => `${c} 容器没有运行：查不到`));
});
