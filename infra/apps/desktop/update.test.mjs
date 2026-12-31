// node --test update.test.mjs
// 真装一遍桌面版，从本机的假服务器更新，再卸载。要 Windows、vpk、打过补丁并装好依赖的源码和一份编译好的 win-unpacked，缺一样就跳过。
// DESKTOP_SRC、DESKTOP_APP、VPK、TEST_ROOT、FLUXER_CI_BIN 可以改掉默认位置。应用开在看不见的桌面上，签名用临时钥匙。
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(process.env.DESKTOP_SRC ?? path.join(here, '.local/src'));
const sample = path.resolve(process.env.DESKTOP_APP ?? path.join(here, '.local/work/sample'));
const vpk = process.env.VPK ?? 'D:/env/vpk/vpk.exe';
const root = path.resolve(process.env.TEST_ROOT ?? 'D:/env/tmp/babacom-desktop-test');
const desktop = path.join(source, 'fluxer_desktop');

const PACK_ID = 'BabaComDesktopTest';
const TITLE = 'BabaCom 测试';
const EXE = 'BabaComDesktop.exe';
const DATA_NAME = 'babacom-update-test';
const DEBUG_PORT = 9383;
const OLD = '2026.1231.1';
const NEW = '2026.1231.2';
// 官方离线版在数据文件夹名后面加 -distro，改名字的补丁把它去掉了。
const userDataSource = path.join(desktop, 'src/common/UserDataPath.ts');
const distro = fs.existsSync(userDataSource) && fs.readFileSync(userDataSource, 'utf8').includes('-distro');
const dataFolder = distro ? `${DATA_NAME}-distro` : DATA_NAME;
const userData = path.join(process.env.APPDATA ?? '', dataFolder);
const installed = path.join(root, 'installed');

const missing = () => {
	if (process.platform !== 'win32') return '要在 Windows 上跑';
	if (!fs.existsSync(path.join(desktop, 'src/main/SignedUpdate.ts'))) return `没有打过补丁的源码：${source}`;
	if (!fs.existsSync(path.join(desktop, 'node_modules'))) return `源码没装依赖：${source}`;
	if (!fs.existsSync(path.join(source, 'fluxer_app/dist/index.html'))) return `没有编好的界面：${source}/fluxer_app/dist`;
	if (!fs.existsSync(path.join(sample, 'resources/app.asar'))) return `没有编译结果 win-unpacked：${sample}`;
	if (!fs.existsSync(vpk)) return `没有 vpk：${vpk}`;
	return false;
};

// ---- PowerShell 小脚本 ----
const PS = {
	// 占着看不见的桌面，应用自己重启后还在上面。
	hold: `
Add-Type 'using System;using System.Runtime.InteropServices;public static class H{[DllImport("user32",CharSet=CharSet.Unicode)]public static extern IntPtr CreateDesktopW(string n,IntPtr a,IntPtr b,int f,uint acc,IntPtr s);}'
if ([H]::CreateDesktopW('${DATA_NAME}',[IntPtr]::Zero,[IntPtr]::Zero,0,0x10000000,[IntPtr]::Zero) -eq [IntPtr]::Zero) { exit 1 }
'ready'; Start-Sleep 3600`,
	// 参数走环境变量：以 - 开头的参数会被 powershell -File 当成它自己的。
	run: `
$Exe = $env:RUN_EXE; $Line = $env:RUN_LINE; $Wait = [int]$env:RUN_WAIT
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class R {
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] public struct SI { public int cb; public string r; public string desk; public string title; public int x,y,xs,ys,xc,yc,fill,flags; public short show,cb2; public IntPtr r2,i,o,e; }
 [StructLayout(LayoutKind.Sequential)] public struct PI { public IntPtr p,t; public int pid,tid; }
 [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] public static extern bool CreateProcessW(string a,string c,IntPtr p,IntPtr t,bool inh,uint f,IntPtr env,string dir,ref SI si,out PI pi);
 public static int Go(string exe,string line){ var si=new SI(); si.cb=Marshal.SizeOf(typeof(SI)); si.desk="winsta0\\\\${DATA_NAME}"; PI pi;
  if(!CreateProcessW(exe,"\\""+exe+"\\" "+line,IntPtr.Zero,IntPtr.Zero,false,0,IntPtr.Zero,null,ref si,out pi)) throw new Exception("proc "+Marshal.GetLastWin32Error());
  return pi.pid; } }
'@
$id = [R]::Go($Exe, $Line)
if ($Wait) { $p = Get-Process -Id $id; $null = $p.Handle; if (-not $p.WaitForExit($Wait * 1000)) { exit 124 }; exit $p.ExitCode }
$id`,
	windows: `
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class W {
 delegate bool P(IntPtr h, IntPtr l);
 [DllImport("user32",CharSet=CharSet.Unicode)] static extern IntPtr OpenDesktopW(string n,int f,bool i,uint a);
 [DllImport("user32")] static extern bool EnumDesktopWindows(IntPtr d,P p,IntPtr l);
 [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
 public static List<string> List(string name){ var r=new List<string>(); EnumDesktopWindows(OpenDesktopW(name,0,false,0x10000000),(h,l)=>{ if(IsWindowVisible(h)){ var c=new StringBuilder(200); var t=new StringBuilder(200); int pid; GetClassName(h,c,200); GetWindowText(h,t,200); GetWindowThreadProcessId(h,out pid); r.Add(pid+"\\t"+c+"\\t"+t);} return true;},IntPtr.Zero); return r; } }
'@
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
[W]::List('${DATA_NAME}')`,
	// 装和卸会动到的地方，一行一项。
	snapshot: `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$w = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion'
Get-ChildItem "$w\\Uninstall" | % { "uninstall|$($_.PSChildName)" }
foreach ($k in 'Run','Explorer\\StartupApproved\\Run') { (Get-Item "$w\\$k").Property | % { "run|$k|$_" } }
foreach ($k in '','\\CLSID','\\AppUserModelId') { Get-ChildItem "HKCU:\\Software\\Classes$k" -Name | % { "classes$k|$_" } }
Get-ChildItem "$env:APPDATA\\Microsoft\\Windows\\Start Menu" -Recurse -Name | % { "startmenu|$_" }
Get-ChildItem ([Environment]::GetFolderPath('Desktop')) -Name | % { "desktop|$_" }
foreach ($d in $env:LOCALAPPDATA, $env:APPDATA, "$env:LOCALAPPDATA\\velopack", "$env:LOCALAPPDATA\\Programs") { Get-ChildItem $d -Name -Force | % { "dir|$d|$_" } }`,
	uninstallCommand: `
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${PACK_ID}').UninstallString`,
	processes: `
Get-CimInstance Win32_Process | ? { $_.ExecutablePath -and $_.ExecutablePath.StartsWith('${installed.replaceAll('/', '\\')}\\', 'OrdinalIgnoreCase') } | % { "$($_.ProcessId)\`t$($_.Name)" }`,
	// 样子和签名库一样的临时签名脚本：用 Windows 自带的 ECDSA，钥匙是这次测试现建的文件。
	sign: `
param([string]$Do, [string]$Name, [string]$Version, [string]$File)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Core
$store = Join-Path $PSScriptRoot 'key.bin'
$format = [Security.Cryptography.CngKeyBlobFormat]::EccPrivateBlob
if (-not (Test-Path $store)) {
  $p = New-Object Security.Cryptography.CngKeyCreationParameters
  $p.ExportPolicy = [Security.Cryptography.CngExportPolicies]::AllowPlaintextExport
  $new = [Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::ECDsaP256, [NullString]::Value, $p)
  [IO.File]::WriteAllBytes($store, $new.Export($format))
}
$key = [Security.Cryptography.CngKey]::Import([IO.File]::ReadAllBytes($store), $format)
if ($Do -eq 'public') { [Convert]::ToBase64String($key.Export([Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob), 8, 64); return }
$sha = (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLower()
$bytes = (Get-Item -LiteralPath $File).Length
$dsa = New-Object Security.Cryptography.ECDsaCng $key
$dsa.HashAlgorithm = [Security.Cryptography.CngAlgorithm]::Sha256
$sha; $bytes; [Convert]::ToBase64String($dsa.SignData([Text.Encoding]::UTF8.GetBytes("$Name\`n$Version\`n$sha\`n$bytes")))`,
};
const script = (name) => path.join(root, 'ps', name === 'sign' ? '签名.ps1' : `${name}.ps1`);
const psArgs = (name, args) => ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script(name), ...args];
const ps = (name, args = [], env) =>
	execFileSync('powershell.exe', psArgs(name, args), {encoding: 'utf8', env: {...process.env, ...env}, timeout: 600_000})
		.split(/\r?\n/u)
		.filter(Boolean);

// ---- 编译、打包 ----
// 按表名找 stable 那一行换掉，改名字的补丁打没打都认。
const stable = (table, value) => [new RegExp(`(const ${table}\\b[^{]*\\{\\s*stable: )'[^']*'`, 'u'), `$1'${value}'`];
const EDITS = (url, publicKey, clsid) => ({
	'src/common/SignedUpdateConfig.ts': [
		['https://app.beidi.games/easy/desktop/', url],
		["SIGNED_UPDATE_PUBLIC_KEY: string = ''", `SIGNED_UPDATE_PUBLIC_KEY: string = '${publicKey}'`],
	],
	// 测试版用自己的数据文件夹、链接名和编号，不碰正式的。
	'src/common/UserDataPath.ts': [stable('channelStorageDirectoryMap', DATA_NAME)],
	'src/common/Constants.ts': [stable('CHANNEL_APP_PROTOCOLS', 'babacom-test')],
	'src/common/DesktopIdentity.ts': [
		stable('DESKTOP_APP_NAMES', TITLE),
		stable('WINDOWS_VELOPACK_IDS', PACK_ID),
		stable('WINDOWS_APP_USER_MODEL_IDS', 'BabaCom.DesktopTest'),
		stable('WINDOWS_TOAST_ACTIVATOR_CLSIDS', `{${clsid}}`),
	],
});

async function buildPackage(version, edits, bash) {
	const originals = new Map();
	const built = path.join(root, `build-${version}`);
	try {
		for (const [name, replacements] of Object.entries(edits)) {
			const file = path.join(desktop, name);
			let text = fs.readFileSync(file, 'utf8');
			originals.set(file, text);
			for (const [from, to] of replacements) {
				const changed = text.replace(from, to);
				assert.notEqual(changed, text, `${name} 里没找到 ${from}`);
				text = changed;
			}
			fs.writeFileSync(file, text);
		}
		execFileSync(process.execPath, ['scripts/build.mjs', '--use-shared-renderer'], {
			cwd: desktop,
			stdio: 'pipe',
			env: {
				...process.env,
				NODE_ENV: 'production',
				FLUXER_DESKTOP_PRODUCTION: 'true',
				BUILD_CHANNEL: 'stable',
				FLUXER_OFFLINE: '1',
				BUILD_VERSION: version,
				ELECTRON_ARCH: 'x64',
				FLUXER_SKIP_NATIVE: 'true',
			},
		});
		for (const part of ['main', 'preload']) fs.cpSync(path.join(desktop, 'dist', part), path.join(built, part), {recursive: true});
	} finally {
		for (const [file, text] of originals) fs.writeFileSync(file, text);
	}
	// 编好的主程序换进样板的副本里，别的原样。
	const app = path.join(root, `app-${version}`);
	fs.cpSync(sample, app, {recursive: true});
	const own = fs.readdirSync(app).find((name) => name === EXE || name === 'Fluxer.exe');
	fs.renameSync(path.join(app, own), path.join(app, EXE));
	const store = path.join(source, 'node_modules/.pnpm');
	const asarDir = fs.readdirSync(store).filter((name) => name.startsWith('@electron+asar@')).sort().at(-1);
	const asar = await import(pathToFileURL(path.join(store, asarDir, 'node_modules/@electron/asar/lib/asar.js')).href);
	const packed = path.join(app, 'resources/app.asar');
	const open = path.join(root, `asar-${version}`);
	asar.extractAll(packed, open);
	for (const part of ['main', 'preload']) {
		fs.rmSync(path.join(open, 'dist', part), {recursive: true, force: true});
		fs.cpSync(path.join(built, part), path.join(open, 'dist', part), {recursive: true});
	}
	const manifest = JSON.parse(fs.readFileSync(path.join(open, 'package.json'), 'utf8'));
	fs.writeFileSync(path.join(open, 'package.json'), JSON.stringify({...manifest, version}));
	fs.rmSync(packed);
	fs.rmSync(`${packed}.unpacked`, {recursive: true, force: true});
	await asar.createPackageWithOptions(open, packed, {unpack: '*.node', unpackDir: 'dist/renderer'});
	const release = path.join(root, 'release');
	execFileSync(bash, [posix(path.join(here, 'pack.sh')), posix(app), version], {
		stdio: 'pipe',
		env: {...process.env, OUT: posix(release), PACK_ID, TITLE, EXE, VPK: posix(vpk)},
	});
	fs.rmSync(app, {recursive: true, force: true});
	fs.rmSync(open, {recursive: true, force: true});
	const directory = path.join(release, version);
	return {
		version,
		directory,
		setup: path.join(directory, `${PACK_ID}-Setup.exe`),
		name: `${PACK_ID}-${version}-full.nupkg`,
		file: path.join(directory, `${PACK_ID}-${version}-full.nupkg`),
	};
}
const posix = (file) => file.replaceAll('\\', '/').replace(/^([A-Za-z]):/u, (_, drive) => `/${drive.toLowerCase()}`);

// ---- 应用 ----
async function until(what, ready, seconds = 120) {
	const end = Date.now() + seconds * 1000;
	for (;;) {
		const value = await ready();
		if (value) return value;
		assert.ok(Date.now() < end, `等了 ${seconds} 秒还没有：${what}`);
		await sleep(500);
	}
}

async function debuggerSocket(pick) {
	try {
		const url = await pick(async (route) => (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/${route}`)).json());
		if (!url) return null;
		const socket = new WebSocket(url);
		await new Promise((resolve, reject) => {
			socket.onopen = resolve;
			socket.onerror = reject;
		});
		return socket;
	} catch {
		return null;
	}
}

function send(socket, method, params = {}) {
	return new Promise((resolve) => {
		const id = Math.floor(Math.random() * 1e9);
		const listen = (event) => {
			const message = JSON.parse(event.data);
			if (message.id !== id) return;
			socket.removeEventListener('message', listen);
			resolve(message.result);
		};
		socket.addEventListener('message', listen);
		socket.send(JSON.stringify({id, method, params}));
		setTimeout(() => resolve(undefined), 20_000).unref();
	});
}

async function page(expression) {
	const socket = await debuggerSocket(async (get) =>
		(await get('list')).find((target) => target.url.startsWith('fluxer-app'))?.webSocketDebuggerUrl,
	);
	if (!socket) return undefined;
	const result = await send(socket, 'Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
	socket.close();
	return result?.result?.value;
}

const running = () => ps('processes');
function stopApp() {
	for (const line of running()) {
		try {
			process.kill(Number(line.split('\t')[0]));
		} catch {}
	}
}
const installedVersion = () => {
	try {
		return fs.readFileSync(path.join(installed, 'current/sq.version'), 'utf8').match(/<version>([^<]+)<\/version>/u)?.[1];
	} catch {
		return undefined;
	}
};
const noDialogs = () => assert.deepEqual(ps('windows').filter((line) => line.split('\t')[1] === '#32770'), [], '弹窗了');

/** 在看不见的桌面上开程序；seconds 大于 0 时等它结束。 */
const run = (exe, line, seconds = 0, env = {}) =>
	ps('run', [], {...env, RUN_EXE: exe, RUN_LINE: line, RUN_WAIT: String(seconds)});

let launches = 0;
function launch(env) {
	launches += 1;
	const netLog = path.join(root, 'netlog', `${launches}.json`);
	const line = `--remote-debugging-port=${DEBUG_PORT} --remote-debugging-address=127.0.0.1 --mute-audio --log-net-log=${netLog}`;
	run(path.join(installed, 'current', EXE), line, 0, env);
}
const state = () => page('window.electron.desktopUpdate.state()');
const ready = () => until('界面', async () => (await state()) !== undefined);

// ---- 假的更新服务器 ----
function updateServer() {
	const served = {requests: [], files: new Map(), done: 0};
	const server = http.createServer((request, response) => {
		served.requests.push(request.url);
		const body = served.files.get(request.url.replace('/easy/desktop/', ''));
		if (body === undefined) {
			response.writeHead(404).end();
			return;
		}
		if (typeof body === 'string') {
			response.end(body);
			return;
		}
		response.writeHead(200, {'content-length': fs.statSync(body.file).size});
		let flip = body.flip ?? false;
		const stream = fs.createReadStream(body.file, {highWaterMark: 1 << 20});
		stream.on('data', (chunk) => {
			if (flip) chunk[0] ^= 1;
			flip = false;
			if (!response.write(chunk)) {
				stream.pause();
				response.once('drain', () => stream.resume());
			}
		});
		stream.on('end', () => response.end());
		response.on('close', () => {
			stream.destroy();
			served.done += 1;
		});
	});
	served.listen = (port) => new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
	served.close = () => {
		server.closeAllConnections();
		return new Promise((resolve) => server.close(resolve));
	};
	served.port = () => server.address().port;
	served.publish = (manifest, release, options) => {
		served.files = new Map([['update.txt', manifest]]);
		if (release) served.files.set(release.name, {file: release.file, ...options});
	};
	return served;
}

test('桌面版：安装、签名更新、卸载', {skip: missing(), timeout: 1_800_000}, async (t) => {
	const bash = process.env.BASH_EXE ?? 'C:/Program Files/Git/bin/bash.exe';
	const freePort = await new Promise((resolve) => {
		const probe = net.createServer().listen(DEBUG_PORT, '127.0.0.1', () => probe.close(() => resolve(true)));
		probe.on('error', () => resolve(false));
	});
	assert.ok(freePort, `端口 ${DEBUG_PORT} 被占着`);
	assert.ok(!fs.existsSync(userData), `${userData} 已经在了，上次没收拾干净`);
	fs.rmSync(root, {recursive: true, force: true});
	for (const name of ['ps', 'netlog']) fs.mkdirSync(path.join(root, name), {recursive: true});
	for (const [name, text] of Object.entries(PS)) fs.writeFileSync(script(name), `\ufeff${text.trimStart()}\n`);

	const server = updateServer();
	const elsewhere = updateServer();
	await server.listen(0);
	await elsewhere.listen(0);
	const port = server.port();
	const url = `http://127.0.0.1:${port}/easy/desktop/`;
	const env = {FLUXER_DESKTOP_PACKAGE_ORIGIN: `http://127.0.0.1:${elsewhere.port()}`};
	const holder = spawn('powershell.exe', psArgs('hold', []), {stdio: ['ignore', 'pipe', 'inherit']});
	const clsid = randomUUID().toUpperCase();
	let before;
	const setup = async (release) => {
		const start = Date.now();
		run(release.setup, `--silent --installto "${installed}" --log "${path.join(root, 'setup.log')}"`, 600);
		const seconds = (Date.now() - start) / 1000;
		assert.equal(installedVersion(), release.version);
		await sleep(3000);
		stopApp();
		return seconds;
	};
	const uninstall = async () => {
		stopApp();
		await sleep(2000);
		const [command] = ps('uninstallCommand');
		const [, exe, rest] = command.match(/^"([^"]+)"\s*(.*)$/u);
		run(exe, `${rest} --silent`, 600);
		await until('卸载完', () => !fs.existsSync(path.join(installed, 'current')), 60);
		await sleep(5000);
	};

	try {
		await new Promise((resolve, reject) => {
			holder.stdout.once('data', resolve);
			holder.once('exit', () => reject(new Error('建不出看不见的桌面')));
		});
		const publicKey = ps('sign', ['public'])[0];
		const edits = EDITS(url, publicKey, clsid);
		const old = await buildPackage(OLD, edits, bash);
		const next = await buildPackage(NEW, edits, bash);
		for (const release of [old, next]) {
			execFileSync(bash, [posix(path.join(here, 'sign.sh')), posix(release.file)], {
				env: {...process.env, SIGN_LIB: posix(path.join(root, 'ps'))},
				stdio: 'pipe',
			});
			release.manifest = fs.readFileSync(path.join(release.directory, 'update.txt'), 'utf8');
		}
		t.diagnostic(`安装包 ${fs.statSync(old.setup).size} 字节，更新包 ${fs.statSync(next.file).size} 字节`);
		before = new Set(ps('snapshot'));

		t.diagnostic(`静默安装 ${(await setup(old)).toFixed(1)} 秒`);
		fs.mkdirSync(userData, {recursive: true});
		fs.writeFileSync(path.join(userData, 'keep-me.txt'), 'keep');

		// 这些都装不上。
		const [version, address, sha, bytes, signature] = next.manifest.trim().split('\n');
		const rebuild = (...lines) => `${lines.join('\n')}\n`;
		const otherKey = path.join(root, 'other-key');
		fs.mkdirSync(otherKey);
		fs.copyFileSync(script('sign'), path.join(otherKey, '签名.ps1'));
		const copy = path.join(otherKey, next.name);
		fs.copyFileSync(next.file, copy);
		execFileSync(bash, [posix(path.join(here, 'sign.sh')), posix(copy)], {
			env: {...process.env, SIGN_LIB: posix(otherKey)},
			stdio: 'pipe',
		});
		const badSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
		const cases = [
			['更新包改一个字节', next.manifest, {flip: true}, true],
			['签名不对', rebuild(version, address, sha, bytes, badSignature)],
			['用别的钥匙签', fs.readFileSync(path.join(otherKey, 'update.txt'), 'utf8')],
			['文本被换成别的版本', rebuild('2026.1231.9', address, sha, bytes, signature)],
		];
		const rejects = async (name, manifest, options, downloads) => {
			await t.test(`装不上：${name}`, async () => {
				const release = manifest === old.manifest ? old : next;
				server.publish(manifest, release, options);
				server.requests.length = 0;
				server.done = 0;
				const kept = installedVersion();
				launch(env);
				await ready();
				await until('查过更新', () => server.requests.some((request) => request.endsWith('update.txt')));
				if (downloads) await until('下载完', () => server.done > 0 && !fs.existsSync(path.join(userData, 'update-staging')));
				await sleep(4000);
				assert.equal((await state()).available, false);
				assert.equal(server.requests.some((request) => request.endsWith('.nupkg')), Boolean(downloads));
				await page('window.electron.desktopUpdate.start()');
				await sleep(3000);
				noDialogs();
				stopApp();
				await sleep(1500);
				assert.equal(installedVersion(), kept);
				const packages = fs.readdirSync(path.join(installed, 'packages'));
				assert.ok(!packages.some((file) => file.includes('1231.9') || (kept === OLD && file === next.name)), packages.join());
			});
		};
		for (const [name, manifest, options, downloads] of cases) await rejects(name, manifest, options, downloads);

		await t.test('服务器关着：照样打开，没有弹窗', async () => {
			await server.close();
			const start = Date.now();
			launch(env);
			await until('窗口', () => ps('windows').some((line) => line.includes('Chrome_WidgetWin')), 30);
			await ready();
			const seconds = (Date.now() - start) / 1000;
			t.diagnostic(`服务器关着时 ${seconds.toFixed(1)} 秒打开`);
			assert.ok(seconds < 10, `${seconds} 秒`);
			await sleep(8000);
			noDialogs();
			stopApp();
			await sleep(1500);
			await server.listen(port);
		});

		await t.test('下好后盘上的包被改过：不装', async () => {
			server.publish(next.manifest, next);
			launch(env);
			await ready();
			await until('下载好', async () => (await state())?.available);
			const file = path.join(installed, 'packages', next.name);
			const handle = fs.openSync(file, 'r+');
			const byte = Buffer.alloc(1);
			fs.readSync(handle, byte, 0, 1, 1000);
			byte[0] ^= 1;
			fs.writeSync(handle, byte, 0, 1, 1000);
			fs.closeSync(handle);
			await page('window.electron.desktopUpdate.start()');
			await sleep(8000);
			assert.equal(installedVersion(), OLD);
			assert.equal((await state()).available, false);
			noDialogs();
			stopApp();
			await sleep(1500);
			fs.rmSync(file);
		});

		await t.test('旧版自己发现、下载，点更新后装上并重启', async () => {
			server.publish(next.manifest, next);
			const start = Date.now();
			launch(env);
			await ready();
			await until('下载好', async () => (await state())?.available, 600);
			const staged = Date.now();
			await page('window.electron.desktopUpdate.start()');
			await until('装上新版', () => installedVersion() === NEW, 600);
			await ready();
			t.diagnostic(
				`启动到下载好 ${((staged - start) / 1000).toFixed(1)} 秒，点更新到新版界面出来 ${((Date.now() - staged) / 1000).toFixed(1)} 秒`,
			);
			assert.ok(running().length > 0, '更新后没有自己打开');
			// 界面里拿掉了浏览器自带的存储接口，看它落在盘上的库还在不在。
			assert.ok(fs.existsSync(path.join(userData, 'IndexedDB')), '应用的数据库不见了');
			assert.equal(fs.readFileSync(path.join(userData, 'keep-me.txt'), 'utf8'), 'keep');
			assert.equal((await state()).available, false);
			noDialogs();
			stopApp();
			await sleep(1500);
		});

		await rejects('旧版本号重放', old.manifest);

		await t.test('开着开机自启时卸载', async () => {
			server.publish(old.manifest, old);
			launch(env);
			await ready();
			await page('window.electron.autostartEnable()');
			const added = await until('开机自启和链接登记', () => {
				const lines = ps('snapshot').filter((line) => !before.has(line));
				return lines.some((line) => line.startsWith('run|')) && lines.includes('classes|babacom-test') && lines;
			});
			t.diagnostic(`装着时多出来的：${JSON.stringify(added)}`);
			await uninstall();
		});

		await t.test('不点更新，退出时装上，不自己打开', async () => {
			await setup(old);
			server.publish(next.manifest, next);
			launch(env);
			await ready();
			await until('下载好', async () => (await state())?.available, 600);
			const socket = await debuggerSocket(async (get) => (await get('version')).webSocketDebuggerUrl);
			await send(socket, 'Browser.close');
			await until('装上新版', () => installedVersion() === NEW, 600);
			await sleep(8000);
			assert.deepEqual(running(), []);
			await uninstall();
		});

		await t.test('卸载后除了用户数据什么都不留', () => {
			const left = ps('snapshot').filter((line) => !before.has(line));
			t.diagnostic(`多出来的：${JSON.stringify(left)}`);
			const rest = fs.existsSync(installed) ? fs.readdirSync(installed, {recursive: true}) : [];
			t.diagnostic(`安装目录剩下：${JSON.stringify(rest)}`);
			// 别的程序同时在改这些地方，只认和自己有关的行。
			const own = left.filter((line) => line.startsWith('run|') || line.includes(clsid) || /babacom.?desktoptest|babacom-test|babacom-update-test|BabaCom 测试/iu.test(line));
			// 卸载程序自己写的日志清不掉；用户数据按要求留着。
			const kept = [`|${dataFolder}`, `|velopack_${PACK_ID}.log`];
			assert.deepEqual(own.filter((line) => !kept.some((end) => line.endsWith(end))), []);
			assert.deepEqual(rest.filter((name) => name !== '.dead'), []);
		});

		await t.test('没有请求去别处', () => {
			const hosts = new Set();
			for (const name of fs.readdirSync(path.join(root, 'netlog'))) {
				const text = fs.readFileSync(path.join(root, 'netlog', name), 'utf8');
				assert.ok(!text.includes('pkgs.fluxer.com'), `${name} 里有 pkgs.fluxer.com`);
				for (const [, host] of text.matchAll(/"url":"(?:https?|wss?):\/\/([^/"]+)/gu)) hosts.add(host);
			}
			t.diagnostic(`请求过的主机：${[...hosts].join(' ')}`);
			assert.ok(hosts.has(`127.0.0.1:${port}`), '网络记录里连更新服务器都没有');
			assert.deepEqual(elsewhere.requests, [], '环境变量把更新地址改走了');
		});
	} finally {
		stopApp();
		if (fs.existsSync(path.join(installed, 'Update.exe'))) await uninstall().catch((error) => t.diagnostic(String(error)));
		holder.kill();
		await server.close();
		await elsewhere.close();
		for (const directory of [userData, path.join(root, 'ps/key.bin'), path.join(root, 'other-key')]) {
			fs.rmSync(directory, {recursive: true, force: true, maxRetries: 10, retryDelay: 1000});
		}
	}
});
