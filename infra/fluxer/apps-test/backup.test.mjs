// 备份：中继一边在写，一边打包；再解到别处，用另一个中继打开。异地备份、上线前留的旧文件和每小时的检查用假的 docker、curl、age 跑
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { listen, free } from './port.mjs';

const file = f => fileURLToPath(new URL(f, import.meta.url));
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-backup-')), relays = [];
const fluxer = http.createServer((req, res) => res.end(JSON.stringify({ id: '9000', username: 'alice' })));
const FLUXER = 'http://127.0.0.1:' + await listen(fluxer);
fs.mkdirSync(path.join(box, 'apps', 'list'), { recursive: true });
fs.writeFileSync(path.join(box, 'apps', 'list', 'manifest.json'), JSON.stringify({ kind: 'room', rules: 1, choices: { main: '' } }));
fs.copyFileSync(file('../easy/apps/sdk.js'), path.join(box, 'apps', 'sdk.js'));
after(() => { relays.forEach(r => r.kill()); fluxer.closeAllConnections(); fluxer.close(); setTimeout(() => fs.rmSync(box, { recursive: true, force: true, maxRetries: 5 }), 200).unref(); });
async function up(data) {
  const port = await free(), r = spawn(process.execPath, [file('../apps-server.js')], { env: { ...process.env, DATA: data, APPS: path.join(box, 'apps'), FLUXER, PORT: String(port) } });
  relays.push(r);
  await new Promise((ok, bad) => r.on('exit', bad).stdout.on('data', d => { if (/中继在 \d+/.test(d)) ok(); }));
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
  for (let i = 0; i < 4; i++) {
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
    const p = spawn('sh', ['-c', 'cd "$DIR" && PATH="$PWD/bin:/usr/bin:/bin:$PATH" exec /bin/bash "$0"', slash(file('../' + script))],
      { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, DIR: slash(dir), NGINX_DIR: slash(dir), CERT_FILE: 'nginx.conf', MIN_DISK_MB: '0', ...env } });
    let out = '';
    for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', d => { out += d; });
    return new Promise(done => p.on('close', status => done({ status, out })));
  };
  const old = (f, hours) => { const t = Date.now() / 1000 - hours * 3600; fs.utimesSync(path.join(dir, f), t, t); };
  return { dir, put, run, old, rm: f => fs.rmSync(path.join(dir, f), { recursive: true }), sent: () => fs.readdirSync(path.join(dir, 'r2')).filter(f => f !== '.keep').sort() };
}

// 下面每种情况一台服务器，一起跑
// 有一种错了也等别的跑完：先收场的话假命令被删掉，还在跑的就会用上真的 docker 和 curl
const every = async runs => { for (const r of await Promise.allSettled(runs)) if (r.status === 'rejected') throw r.reason; };
test('异地备份不带小程序的存档，大小不对要报错', { skip }, async () => {
  const tar = (s, code) => { s.put('bin/tar', '#!/bin/sh\n/usr/bin/tar "$@"\nexit ' + code + '\n'); fs.chmodSync(path.join(s.dir, 'bin/tar'), 0o755); };
  await every([
    ['都好', {}, null, true],
    ['大小不一致', { SHORT: '-1' }, null, false],
    ['打包时文件变了', {}, 1, true], // tar 返回 1，照样传
    ['打包真的失败', {}, 2, false],
  ].map(async ([name, env, code, works]) => {
    const s = server('offsite-' + name, []);
    s.put('apps-backups/apps-20260102-071000.tar.gz', 'today');
    if (code) tar(s, code);
    const r = await s.run('backup-offsite.sh', env);
    assert.equal(r.status === 0, works, `${name}，返回 ${r.status}：${r.out}`);
    if (env.SHORT) assert.match(r.out, /大小不一致/);
    else assert.deepEqual(s.sent(), !works ? [] : ['day.config.tar.age', 'day.tar.zst.age'], name);
  }));
  // 小程序的备份没有自己的定时器，靠它带起来
  assert.match(fs.readFileSync(file('../fluxer-backup-offsite.service'), 'utf8'), /^Wants=.*fluxer-backup-apps\.service/m);
});

test('上线前留的旧文件：该有的都有，只留 3 份，没留成就不删旧的', { skip }, async () => {
  const olds = ['before-202612010000', 'before-202612020000', 'before-20261203000000'], mine = ['before-audit-202612010000', 'before-202612-noise'];
  await every([['好', true], ['没有 nginx 的配置', false]].map(async ([name, works]) => {
    const s = server('old-' + name, []);
    for (const d of [...olds, ...mine]) s.put(d + '/files.tar');
    s.put('easy/status.txt'); s.put('turnserver.conf', 'secret');
    const r = await s.run('keep-old.sh', { NGINX: works ? 'nginx.conf' : 'none.conf' });
    assert.equal(r.status === 0, works, `${name}，返回 ${r.status}：${r.out}`);
    const left = fs.readdirSync(s.dir).filter(d => d.startsWith('before-')), made = left.find(d => ![...olds, ...mine].includes(d));
    if (!works) return assert.deepEqual(left.sort(), [...olds, ...mine].sort());
    assert.deepEqual(left.sort(), [made, ...olds.slice(1), ...mine].sort()); // 手工起名的不动
    assert.match(made, /^before-\d{14}$/);
    assert.deepEqual(fs.readdirSync(path.join(s.dir, made)).sort(), ['files.tar', 'looks', 'nginx.conf']);
    const back = path.join(s.dir, 'back');
    fs.mkdirSync(back);
    assert.equal(spawnSync('tar', ['-xf', '-'], { cwd: back, input: fs.readFileSync(path.join(s.dir, made, 'files.tar')) }).status, 0);
    assert.deepEqual(fs.readdirSync(back).sort(), ['a.conf', 'a.js', 'a.sh', 'compose.override.yaml', 'compose.yaml', 'easy', 'fluxer.env', 'nginx.conf', 'turnserver.conf']);
    assert.deepEqual(fs.readdirSync(path.join(back, 'easy')), ['index.html']);
    assert.equal(fs.readFileSync(path.join(back, 'turnserver.conf'), 'utf8'), 'secret');
  }));
});

test('每小时的检查：容器停了、整个没了、小程序备份太旧或没有都要报', { skip }, async () => {
  const pack = 'apps-backups/apps-20260101-071000.tar.gz', url = 'https://app.beidi.games/', eu = 'voice-eu.beidi.games';
  const gone = (c, why) => c + ' 容器没有运行：' + why, cert = h => h + ' 的证书 14 天内到期，或连不上';
  await every([
    ['都好', () => {}],
    ['没开 Discord 登录', s => { s.put('login.env', 'FLUXER_SSO_ENABLED=false\n'); s.put('state/fluxer-trial-login-1', 'exited'); }],
    ['停了', s => {
      for (const c of ['easy', 'apps', 'login']) s.put('state/fluxer-trial-' + c + '-1', 'exited');
      s.old(pack, 30);
    }, ...['easy', 'apps', 'login'].map(c => gone(c, 'exited')), '最新的小程序备份是 30 小时前的，超过 26 小时'],
    ['整个没了', s => {
      for (const c of ['coturn', 'easy', 'apps', 'login']) s.rm('state/fluxer-trial-' + c + '-1');
      s.rm('apps-backups');
    }, ...['coturn', 'easy', 'apps', 'login'].map(c => gone(c, '查不到')), '找不到小程序备份'],
    ['还没人用过小程序', s => { s.rm('apps-backups'); s.rm('apps-data'); s.rm('login.env'); s.rm('state/fluxer-trial-login-1'); }],
    ['网址打不开，证书快到期', s => {
      s.put('state/down', ['api/v1/_health', 'easy/play/', 'livekit/'].map(p => url + p + '\n').join('') + 'https://' + eu + '/\n');
      s.put('state/expired', 'app.beidi.games:443\n' + eu + ':443\n');
    }, ...[url + 'api/v1/_health', url + 'easy/play/', url + 'livekit/', 'https://' + eu + '/'].map(u => u + ' 没有返回 200：502'), cert('app.beidi.games'), cert(eu)],
    ['有一路没写出来，备份是空的', s => {
      s.put('bin/sort', '#!/bin/sh\n/usr/bin/sort | head -n 4\n');
      fs.chmodSync(path.join(s.dir, 'bin/sort'), 0o755);
      s.put('state/expired', eu + ':443\n');
      s.put(pack, '');
    }, '网址只查到 4 个，应该是 5 个', '最新的小程序备份是空文件', cert(eu)],
  ].map(async ([name, change, ...warns]) => {
    const s = server('check-' + name, ['easy', 'apps', 'login']);
    s.put('apps-data/rooms/1');
    s.put(pack);
    s.put('login.env', 'FLUXER_SSO_ENABLED=true\n');
    s.put('easy/status.txt', 'ok 1\n'); // 上个小时的，要换掉
    change(s);
    const { status, out } = await s.run('check.sh');
    assert.deepEqual(out.split('\n').filter(l => l && !l.startsWith('OK ')).map(l => l.replace(/^WARN /, '')), warns, name);
    assert.equal(status, warns.length ? 1 : 0, name);
    const [first, ...facts] = fs.readFileSync(path.join(s.dir, 'easy/status.txt'), 'utf8').split('\n');
    assert.match(first, warns.length ? /^bad \d{10}$/ : /^ok \d{10}$/, name);
    assert.match(facts.join('\n'), fs.existsSync(path.join(s.dir, 'apps-data')) ? /^disk \d+\nbackup \d{10}\napps \d+\n$/ : /^disk \d+\nbackup \d{10}\n$/, '公开的只有这几个数');
  }));
});
