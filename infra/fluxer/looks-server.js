// 打扮的服务器部分，由 easy 容器里的 nginx 运行（见 easy.conf）。每人一个小文件，只存选项；每个社区一个 g 开头的小文件，存标签和渐变身份组。
// 登录令牌只转给 Fluxer 问“这是谁”“他在哪些社区”，不保存也不写日志。
import fs from 'fs';
import { clean, cleanGuild, css, known, guildKnown, icons, number, add } from 'looks.js';
// 四套风格，加和删见 docs/looks.md
import sakura from 'sets/sakura.js';
import astral from 'sets/astral.js';
import neon from 'sets/neon.js';
import dossier from 'sets/dossier.js';
Object.entries({ sakura, astral, neon, dossier }).forEach(([k, make]) => add(k, make));
const dir = '/looks/';
// 只有还没存过才算空的。读不出来就报错，不然他一存，原来的就盖掉了
function read(name, sift = clean) {
  try { return sift(JSON.parse(fs.readFileSync(dir + name, 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') throw e; return {}; }
}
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

// 社区那一份，在里面的人都能看，谁能改哪一项见 docs/looks.md
// 8 是管理员，0x10000000 是管理身份组，0x20 是管理社区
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

// 一个人的文件坏了，不能让大家都没有样式
function everyone(r) {
  const each = (shape, from, sift) => files(shape).map(name => {
    let look = {};
    try { look = read(name, sift); } catch (e) { r.error(`${name} 读不出来：${e.message}`); }
    return [name.slice(from, -5), look];
  });
  return css(each(/^\d+\.json$/, 0, clean), each(/^g\d+\.json$/, 1, cleanGuild));
}

const shared = () => fs.readFileSync('/usr/share/nginx/html/easy/looks/looks.css', 'utf8');

// 共用的那份直接放进来，不写 @import：网页要等样式齐了才画第一眼，多一个文件就多等一个来回
function all(r) {
  r.headersOut['Cache-Control'] = 'no-cache';
  r.return(200, `${shared()}\n${everyone(r)}`);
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
      `${shared()}\n${everyone(r).replaceAll('url("/easy/', `url("${site}/easy/`)}`);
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
  if (icons.includes(r.args.icon)) info.icons = ['any', 'maskable'].map(purpose => ({ src: `/easy/looks/icons/${r.args.icon}.png`, sizes: '512x512', type: 'image/png', purpose }));
  r.headersOut['Cache-Control'] = 'no-cache';
  r.return(200, JSON.stringify(info));
}

export default { mine, guilds, all, discovery, app };
