// node --test update.test.mjs
// 在装着轻便版（用同名的假启动项和假快捷方式代替）的样子上，真装一遍桌面版，从本机的假服务器更新，再卸载。要 Windows、vpk、打过补丁并装好依赖的源码和一份编译好的 win-unpacked，缺一样就跳过。
// DESKTOP_SRC、DESKTOP_APP、VPK、TEST_ROOT、FLUXER_CI_BIN 可以改掉默认位置。应用开在看不见的桌面上，签名用临时钥匙。
import assert from 'node:assert/strict';
import {execFile, execFileSync, spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {promisify} from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(process.env.DESKTOP_SRC ?? path.join(here, '.local/src'));
const sample = path.resolve(process.env.DESKTOP_APP ?? path.join(here, '.local/work/sample'));
const vpk = process.env.VPK ?? 'D:/env/vpk/vpk.exe';
const root = path.resolve(process.env.TEST_ROOT ?? 'D:/env/tmp/babacom-desktop-test');
const desktop = path.join(source, 'fluxer_desktop');

const PACK_ID = 'BabaComDesktopTest';
const TITLE = 'BabaCom 测试';
// 轻便版占着 TITLE 这个名字，桌面版的快捷方式和已装程序列表用这个。
const SHORTCUT = `${TITLE} 桌面版`;
const EXE = 'BabaComDesktop.exe';
const DATA_NAME = 'babacom-update-test';
const DEBUG_PORT = 9383;
const OLD = '2026.1231.1';
const MID = '2026.1231.2';
const NEW = '2026.1231.3';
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
	// 假的轻便版：和应用同名的启动项，桌面和开始菜单各一个同名快捷方式。
	portable: `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$run = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
$links = [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs') | % { Join-Path $_ '${TITLE}.lnk' }
$value = (Get-ItemProperty $run).'${TITLE}'
if ($env:DO -eq 'create') {
  if ($value -or (Test-Path -LiteralPath $links[0]) -or (Test-Path -LiteralPath $links[1])) { throw '同名的启动项或快捷方式已经在了' }
  Set-ItemProperty $run '${TITLE}' '"Z:\\portable\\BabaCom.exe" --background'
  $shell = New-Object -ComObject WScript.Shell
  foreach ($l in $links) { $s = $shell.CreateShortcut("$env:TEMP\\portable-test.lnk"); $s.TargetPath = 'Z:\\portable\\BabaCom.exe'; $s.Save(); Move-Item "$env:TEMP\\portable-test.lnk" -Destination $l }
} elseif ($env:DO -eq 'remove') {
  Remove-ItemProperty $run '${TITLE}' -ErrorAction SilentlyContinue
  foreach ($l in $links) { Remove-Item -LiteralPath $l -ErrorAction SilentlyContinue }
} else {
  "run|$value"
  foreach ($l in $links) { if (Test-Path -LiteralPath $l) { (Get-FileHash -LiteralPath $l).Hash } else { 'gone' } }
}`,
	installedName: `
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${PACK_ID}').DisplayName
$link = Join-Path ([Environment]::GetFolderPath('Desktop')) '${SHORTCUT}.lnk'
if (Test-Path -LiteralPath $link) { [Text.Encoding]::Unicode.GetString([IO.File]::ReadAllBytes($link)).Contains('BabaCom.DesktopTest') -or [Text.Encoding]::Unicode.GetString([IO.File]::ReadAllBytes($link), 1, (Get-Item -LiteralPath $link).Length - 1).Contains('BabaCom.DesktopTest') } else { 'gone' }`,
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

// 主程序只编一次，几个版本只差包里写的版本号。
function buildMain(edits) {
	const originals = new Map();
	const built = path.join(root, 'built');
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
				BUILD_VERSION: OLD,
				ELECTRON_ARCH: 'x64',
				FLUXER_SKIP_NATIVE: 'true',
				BABACOM_SERVER: '',
			},
		});
		for (const part of ['main', 'preload']) fs.cpSync(path.join(desktop, 'dist', part), path.join(built, part), {recursive: true});
	} finally {
		for (const [file, text] of originals) fs.writeFileSync(file, text);
	}
	return built;
}

const execute = promisify(execFile);

// 硬链接复制，几百 MB 不用抄三遍；vpk 只读这个目录。
function linkTree(from, to, skip) {
	fs.mkdirSync(to);
	for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
		const source = path.join(from, entry.name);
		const target = path.join(to, entry.name);
		if (skip(entry.name)) continue;
		if (entry.isDirectory()) linkTree(source, target, skip);
		else fs.linkSync(source, target);
	}
}

/** 解开样板的 app.asar，换上刚编的主程序。 */
async function openSample(built) {
	const store = path.join(source, 'node_modules/.pnpm');
	const asarDir = fs.readdirSync(store).filter((name) => name.startsWith('@electron+asar@')).sort().at(-1);
	const asar = await import(pathToFileURL(path.join(store, asarDir, 'node_modules/@electron/asar/lib/asar.js')).href);
	const open = path.join(root, 'asar');
	asar.extractAll(path.join(sample, 'resources/app.asar'), open);
	for (const part of ['main', 'preload']) {
		fs.rmSync(path.join(open, 'dist', part), {recursive: true, force: true});
		fs.cpSync(path.join(built, part), path.join(open, 'dist', part), {recursive: true});
	}
	return {asar, open};
}

/** 编好的主程序和版本号放进一份样板里，别的原样。几个版本共用解开的目录，要一个接一个来。 */
async function stageApp(version, {asar, open}) {
	const app = path.join(root, `app-${version}`);
	linkTree(sample, app, (name) => name === 'app.asar' || name === 'app.asar.unpacked');
	const own = fs.readdirSync(app).find((name) => name === EXE || name === 'Fluxer.exe');
	fs.renameSync(path.join(app, own), path.join(app, EXE));
	const manifest = JSON.parse(fs.readFileSync(path.join(open, 'package.json'), 'utf8'));
	fs.writeFileSync(path.join(open, 'package.json'), JSON.stringify({...manifest, version}));
	const packed = path.join(app, 'resources/app.asar');
	await asar.createPackageWithOptions(open, packed, {unpack: '*.node', unpackDir: 'dist/renderer'});
	return app;
}

async function packApp(version, app, bash) {
	const release = path.join(root, 'release');
	// vpk 在临时文件夹里用固定的名字，同时打几个包要分开。
	const temp = path.join(root, `tmp-${version}`);
	fs.mkdirSync(temp);
	await execute(bash, [posix(path.join(here, 'pack.sh')), posix(app), version], {
		env: {...process.env, TEMP: temp, TMP: temp, OUT: posix(release), PACK_ID, TITLE: SHORTCUT, EXE, VPK: posix(vpk)},
		maxBuffer: 64 * 1024 * 1024,
	});
	await fs.promises.rm(app, {recursive: true, force: true});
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
		if (body.redirect) {
			response.writeHead(302, {location: body.redirect}).end();
			return;
		}
		const extra = body.extra ?? 0;
		response.writeHead(200, {'content-length': fs.statSync(body.file).size + extra});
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
		stream.on('end', () => response.end(Buffer.alloc(extra)));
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
		served.requests.length = 0;
		served.done = 0;
	};
	return served;
}

test('桌面版：安装、签名更新、卸载', {skip: missing(), timeout: 900_000}, async (t) => {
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
	const started = Date.now();
	const holder = spawn('powershell.exe', psArgs('hold', []), {stdio: ['ignore', 'pipe', 'inherit']});
	const clsid = randomUUID().toUpperCase();
	const velopackData = path.join(process.env.LOCALAPPDATA ?? '', 'velopack');
	const hadVelopackData = fs.existsSync(velopackData);
	const portable = (action) => ps('portable', [], {DO: action});
	let portableState;
	let before;
	const setup = async (release) => {
		const start = Date.now();
		run(release.setup, `--silent --installto "${installed}" --log "${path.join(root, 'setup.log')}"`, 600);
		const seconds = (Date.now() - start) / 1000;
		assert.equal(installedVersion(), release.version);
		await sleep(2000);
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
		await sleep(3000);
	};
	const coexists = () => assert.deepEqual(portable('show'), portableState, '动了轻便版的启动项或快捷方式');
	const named = () => assert.deepEqual(ps('installedName'), [SHORTCUT, 'True'], '名字或快捷方式不对');

	try {
		await new Promise((resolve, reject) => {
			holder.stdout.once('data', resolve);
			holder.once('exit', () => reject(new Error('建不出看不见的桌面')));
		});
		const publicKey = ps('sign', ['public'])[0];
		const patchWith = (name, key) => {
			const file = path.join(root, name);
			fs.writeFileSync(file, `+export const SIGNED_UPDATE_PUBLIC_KEY: string = '${key}';\n`);
			return posix(file);
		};
		const sign = (file, lib, patch) =>
			execute(bash, [posix(path.join(here, 'sign.sh')), posix(file)], {
				env: {...process.env, SIGN_LIB: posix(lib), UPDATE_PATCH: patch},
			});
		const patch = patchWith('patch-own', publicKey);
		const built = buildMain(EDITS(url, publicKey, clsid));
		const opened = await openSample(built);
		const apps = [];
		for (const version of [OLD, MID, NEW]) apps.push([version, await stageApp(version, opened)]);
		const packages = await Promise.all(apps.map(([version, app]) => packApp(version, app, bash)));
		const [old, mid, next] = packages;
		await Promise.all(
			packages.map(async (release) => {
				await sign(release.file, path.join(root, 'ps'), patch);
				release.manifest = fs.readFileSync(path.join(release.directory, 'update.txt'), 'utf8');
			}),
		);
		t.diagnostic(`编一次、打三个版本的包并签名 ${((Date.now() - started) / 1000).toFixed(0)} 秒`);
		t.diagnostic(`安装包 ${fs.statSync(old.setup).size} 字节，更新包 ${fs.statSync(next.file).size} 字节`);

		// 另一把钥匙，签出来的应用不认。
		const otherKey = path.join(root, 'other-key');
		fs.mkdirSync(otherKey);
		fs.copyFileSync(script('sign'), path.join(otherKey, '签名.ps1'));
		const otherPublic = execFileSync(
			'powershell.exe',
			['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(otherKey, '签名.ps1'), 'public'],
			{encoding: 'utf8'},
		).trim();
		const copy = path.join(otherKey, mid.name);
		fs.copyFileSync(mid.file, copy);

		await t.test('sign.sh：公钥空着或对不上就停，不留下 update.txt', async () => {
			const manifest = path.join(otherKey, 'update.txt');
			for (const [key, message] of [['', /还没有公钥/u], [publicKey, /对不上/u]]) {
				fs.writeFileSync(manifest, 'stale');
				await assert.rejects(sign(copy, otherKey, patchWith('patch-refuse', key)), message);
				assert.ok(!fs.existsSync(manifest), '留下了 update.txt');
			}
		});
		await sign(copy, otherKey, patchWith('patch-other', otherPublic));

		portable('create');
		portableState = portable('show');
		assert.ok(!portableState.includes('gone') && portableState[0].length > 4, portableState.join());
		before = new Set(ps('snapshot'));

		t.diagnostic(`静默安装 ${(await setup(old)).toFixed(1)} 秒`);
		fs.mkdirSync(userData, {recursive: true});
		fs.writeFileSync(path.join(userData, 'keep-me.txt'), 'keep');
		await t.test('和轻便版同装：名字分开，轻便版的原样', coexists);

		// 这些都装不上。
		const [version, address, sha, bytes, signature] = mid.manifest.trim().split('\n');
		const rebuild = (...lines) => `${lines.join('\n')}\n`;
		const badSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
		/** asks：应用应当来要更新包；moved：转过去的地方，应用不能跟过去。 */
		const rejects = async (name, {manifest = mid.manifest, release = mid, options, files = {}, asks = false, moved}) => {
			await t.test(`装不上：${name}`, async () => {
				server.publish(manifest, release, options);
				for (const [file, body] of Object.entries(files)) server.files.set(file, body);
				const kept = installedVersion();
				launch(env);
				await ready();
				await until('查过更新', () => server.requests.some((request) => request.endsWith('update.txt')));
				if (asks) {
					await until('来要更新包', () => server.requests.some((request) => request.endsWith('.nupkg')));
					await until('处理完', () => !fs.existsSync(path.join(userData, 'update-staging')));
				}
				await sleep(500);
				assert.equal((await state()).available, false);
				assert.equal(server.requests.some((request) => request.endsWith('.nupkg')), asks);
				if (moved) assert.ok(!server.requests.some((request) => request.endsWith(moved)), '跟着转过去了');
				await page('window.electron.desktopUpdate.start()');
				await sleep(500);
				noDialogs();
				stopApp();
				await sleep(500);
				assert.equal(installedVersion(), kept);
				const stored = fs.readdirSync(path.join(installed, 'packages'));
				assert.ok(!stored.some((file) => file.includes('1231.9') || (kept === OLD && file === mid.name)), stored.join());
			});
		};
		await rejects('更新包改一个字节', {options: {flip: true}, asks: true});
		await rejects('签名不对', {manifest: rebuild(version, address, sha, bytes, badSignature)});
		await rejects('用别的钥匙签', {manifest: fs.readFileSync(path.join(otherKey, 'update.txt'), 'utf8')});
		await rejects('文本被换成别的版本', {manifest: rebuild('2026.1231.9', address, sha, bytes, signature)});
		await rejects('update.txt 太大', {manifest: `${mid.manifest}${'x'.repeat(5000)}`});
		await rejects('update.txt 转到别处', {
			manifest: {redirect: '/easy/desktop/moved.txt'},
			files: {'moved.txt': mid.manifest},
			moved: 'moved.txt',
		});
		await rejects('更新包转到别处', {
			options: {redirect: '/easy/desktop/moved.nupkg'},
			files: {'moved.nupkg': {file: mid.file}},
			asks: true,
			moved: 'moved.nupkg',
		});
		await rejects('更新包比签的长', {options: {extra: 1}, asks: true});

		await t.test('服务器关着：照样打开，没有弹窗', async () => {
			await server.close();
			const start = Date.now();
			launch(env);
			await until('窗口', () => ps('windows').some((line) => line.includes('Chrome_WidgetWin')), 30);
			await ready();
			const seconds = (Date.now() - start) / 1000;
			t.diagnostic(`服务器关着时 ${seconds.toFixed(1)} 秒打开`);
			assert.ok(seconds < 10, `${seconds} 秒`);
			await sleep(3000);
			noDialogs();
			named();
			stopApp();
			await sleep(500);
			await server.listen(port);
		});

		await t.test('下好后盘上的包被改过：不装', async () => {
			server.publish(mid.manifest, mid);
			launch(env);
			await ready();
			await until('下载好', async () => (await state())?.available);
			const file = path.join(installed, 'packages', mid.name);
			const handle = fs.openSync(file, 'r+');
			const byte = Buffer.alloc(1);
			fs.readSync(handle, byte, 0, 1, 1000);
			byte[0] ^= 1;
			fs.writeSync(handle, byte, 0, 1, 1000);
			fs.closeSync(handle);
			await page('window.electron.desktopUpdate.start()');
			await sleep(3000);
			assert.equal(installedVersion(), OLD);
			assert.equal((await state()).available, false);
			noDialogs();
			stopApp();
			await sleep(500);
			fs.rmSync(file);
		});

		await t.test('旧版自己发现、下载，点更新后装上并重启', async () => {
			server.publish(mid.manifest, mid);
			const start = Date.now();
			launch(env);
			await ready();
			await until('下载好', async () => (await state())?.available);
			const staged = Date.now();
			await page('window.electron.desktopUpdate.start()');
			await until('装上新版', () => installedVersion() === MID);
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
			named();
			coexists();
			stopApp();
			await sleep(500);
		});

		await rejects('旧版本号重放', {manifest: old.manifest, release: old});

		await t.test('不点更新，退出时装上，不自己打开', async () => {
			server.publish(next.manifest, next);
			launch(env);
			await ready();
			await until('下载好', async () => (await state())?.available);
			const socket = await debuggerSocket(async (get) => (await get('version')).webSocketDebuggerUrl);
			void send(socket, 'Browser.close'); // 应用退了就没有回话，不等
			await until('装上新版', () => installedVersion() === NEW);
			await sleep(5000);
			assert.deepEqual(running(), []);
			coexists();
		});

		await t.test('开着开机自启时卸载，轻便版的启动项和快捷方式还在', async () => {
			server.publish(next.manifest, next);
			launch(env);
			await ready();
			await page('window.electron.autostartEnable()');
			const added = await until('开机自启和链接登记', () => {
				const lines = ps('snapshot').filter((line) => !before.has(line));
				return lines.some((line) => line.startsWith('run|')) && lines.includes('classes|babacom-test') && lines;
			});
			t.diagnostic(`装着时多出来的 ${added.length} 项：${JSON.stringify(added)}`);
			await uninstall();
			coexists();
		});

		await t.test('卸载后除了用户数据什么都不留', () => {
			const now = new Set(ps('snapshot'));
			const left = [...now].filter((line) => !before.has(line));
			const rest = fs.existsSync(installed) ? fs.readdirSync(installed, {recursive: true}) : [];
			// 别的程序同时在改这些地方，只认和自己有关的行。
			const related = (line) =>
				line.startsWith('run|') || line.includes(clsid) || /babacom.?desktoptest|babacom-test|babacom-update-test|BabaCom 测试/iu.test(line);
			const own = left.filter(related);
			t.diagnostic(`装前装后对比：多出来 ${JSON.stringify(own)}，安装目录剩下 ${JSON.stringify(rest)}`);
			assert.deepEqual([...before].filter((line) => related(line) && !now.has(line)), [], '少了装之前就有的');
			// velopack 卸载时自己写的日志清不掉，测完由这里删；用户数据按要求留着。
			const kept = [`|${dataFolder}`, `|velopack_${PACK_ID}.log`, '|velopack'];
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
		if (portableState) portable('remove');
		holder.kill();
		await server.close();
		await elsewhere.close();
		fs.rmSync(path.join(velopackData, `velopack_${PACK_ID}.log`), {force: true});
		// 测之前没有这个文件夹的话，里面通用的日志也是这次写的。
		if (!hadVelopackData) {
			fs.rmSync(path.join(velopackData, 'velopack.log'), {force: true});
			if (fs.existsSync(velopackData) && fs.readdirSync(velopackData).length === 0) fs.rmdirSync(velopackData);
		}
		for (const directory of [userData, path.join(root, 'ps/key.bin'), path.join(root, 'other-key')]) {
			fs.rmSync(directory, {recursive: true, force: true, maxRetries: 10, retryDelay: 1000});
		}
	}
});
