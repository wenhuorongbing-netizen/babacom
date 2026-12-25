// 打扮的服务器部分，由 easy 容器里的 nginx 运行（见 easy.conf）。每人一个小文件，只存选项；每个社区一个 g 开头的小文件，存标签和渐变身份组。
// 登录令牌只转给 Fluxer 问“这是谁”“他在哪些社区”，不保存也不写日志。
import fs from 'fs';
import { clean, cleanGuild, css, known, guildKnown, icons, number, add } from 'looks.js';
// 四套风格，一套一个文件。去掉一套，见 looks.js
import sakura from 'sets/sakura.js';
import astral from 'sets/astral.js';
import proxy from 'sets/proxy.js';
import dossier from 'sets/dossier.js';
add('sakura', sakura); add('astral', astral); add('proxy', proxy); add('dossier', dossier);
const dir = '/looks/';
const read = (name, sift = clean) => { try { return sift(JSON.parse(fs.readFileSync(dir + name, 'utf8'))); } catch { return {}; } };
const files = shape => fs.readdirSync(dir).filter(name => shape.test(name));

// 读旧文件时，不认识的选项跳过；有人交上来时，直接拒绝
function sent(r, sift, keys) {
  try {
    const raw = JSON.parse(r.requestText), good = sift(raw);
    return keys.some(k => raw[k] !== undefined && good[k] === undefined) ? undefined : good;
  } catch { return undefined; }
}
function save(name, x) {
  fs.writeFileSync(dir + name + '.new', JSON.stringify(x));
  fs.renameSync(dir + name + '.new', dir + name);
}
// 问 Fluxer。没问到就回掉这次请求，返回 undefined
async function ask(r, path) {
  const answer = await r.subrequest(path, { method: 'GET' });
  if (answer.status === 200) return JSON.parse(answer.responseText);
  r.return(answer.status === 401 ? 401 : 502);
}

async function mine(r) {
  const me = await ask(r, '/easy/looks/me');
  if (!me) return;
  if (!number(me.id)) return r.return(502);
  if (r.method === 'GET') return r.return(200, JSON.stringify(read(`${me.id}.json`)));
  if (r.method !== 'PUT') return r.return(405);
  const look = sent(r, clean, known);
  if (!look) return r.return(400);
  if (look.tag) { // 只能戴自己在的社区的标签
    const joined = await ask(r, '/easy/looks/joined');
    if (!joined) return;
    if (!joined.some(g => g.id === look.tag)) return r.return(403);
  }
  save(`${me.id}.json`, look);
  r.return(204);
}

// 社区那一份，在里面的人都能看。群主和管理员都能改；另外，标签和渐变身份组，有“管理身份组”权限的人能改；
// 名字样式和身份组颜色谁优先（over），有“管理社区”权限的人能改
const may = (bits, g, me) => g.owner_id === me.id || (BigInt(g.permissions || 0) & (bits | 8n)) !== 0n;
const manages = (g, me) => may(0x10000000n, g, me), runs = (g, me) => may(0x20n, g, me);
const differ = (a, b, keys) => keys.some(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
async function guilds(r) {
  const me = await ask(r, '/easy/looks/me');
  const joined = me && await ask(r, '/easy/looks/joined');
  if (!joined) return;
  if (r.method === 'GET') return r.return(200, JSON.stringify(joined.filter(g => number(g.id)).map(g => Object.assign({ id: g.id, name: g.name, manage: manages(g, me), run: runs(g, me) }, read(`g${g.id}.json`, cleanGuild)))));
  if (r.method !== 'PUT') return r.return(405);
  const guild = joined.find(g => g.id === r.args.id);
  if (!guild || !number(guild.id) || !(manages(guild, me) || runs(guild, me))) return r.return(403);
  const look = sent(r, cleanGuild, guildKnown);
  if (!look) return r.return(400);
  const old = read(`g${guild.id}.json`, cleanGuild);
  if (!manages(guild, me) && differ(look, old, ['tag', 'roles']) || !runs(guild, me) && differ(look, old, ['over'])) return r.return(403);
  save(`g${guild.id}.json`, look);
  r.return(204);
}

const everyone = () => css(files(/^\d+\.json$/).map(name => [name.slice(0, -5), read(name)]), files(/^g\d+\.json$/).map(name => [name.slice(1, -5), read(name, cleanGuild)]));

function all(r) {
  r.headersOut['Cache-Control'] = 'no-cache';
  r.return(200, `@import "looks.css";\n${everyone()}`);
}

// Windows 应用会删掉样式里的 @import。所以在 Fluxer 的公开信息里，把那一行换成样式本身。
// 应用的页面不在我们的网址上，所以图片的地址要写全。出了任何错都原样返回。
async function discovery(r) {
  const answer = await r.subrequest('/easy/looks/fluxer', { method: r.method });
  let body = answer.responseText;
  try {
    const info = JSON.parse(body), brand = info.app_public.branding;
    // Host 是请求方写的，只认像域名的；别的就留着相对网址
    const host = r.headersIn.Host || '', site = /^[\w.-]+(:\d+)?$/.test(host) ? `https://${host}` : '';
    brand.custom_css = brand.custom_css.replace('@import url("/easy/looks/all.css");', () =>
      `${fs.readFileSync('/usr/share/nginx/html/easy/looks/looks.css', 'utf8')}\n${everyone().replaceAll('url("/easy/', `url("${site}/easy/`)}`);
    body = JSON.stringify(info);
  } catch {}
  // 内容变了，Fluxer 给的 ETag 和日期就不能再用
  for (const name in answer.headersOut)
    if (!/^(etag|last-modified|content-length|date|server|connection|transfer-encoding)$/i.test(name)) r.headersOut[name] = answer.headersOut[name];
  r.return(answer.status, body);
}

// 装成应用时用的那份说明，照 Fluxer 自己的来，只把图标换成挑的那个
async function app(r) {
  const info = await ask(r, '/easy/looks/manifest');
  if (!info) return;
  if (icons.includes(r.args.icon)) info.icons = [{ src: `/easy/looks/icons/${r.args.icon}.png`, sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: `/easy/looks/icons/${r.args.icon}.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }];
  r.headersOut['Cache-Control'] = 'no-cache';
  r.return(200, JSON.stringify(info));
}

export default { mine, guilds, all, discovery, app };
