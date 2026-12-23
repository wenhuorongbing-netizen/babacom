// 打扮的服务器部分，由 easy 容器里的 nginx 运行（见 easy.conf）。每人一个小文件，只存选项。
// 登录令牌只转给 Fluxer 问“这是谁”，不保存也不写日志。
import fs from 'fs';
import { clean, rules } from 'looks.js';
const dir = '/looks/', file = id => `${dir}${id}.json`;
const read = name => { try { return clean(JSON.parse(fs.readFileSync(dir + name, 'utf8'))); } catch { return {}; } };

async function mine(r) {
  const answer = await r.subrequest('/easy/looks/me', { method: 'GET' });
  if (answer.status !== 200) return r.return(answer.status === 401 ? 401 : 502);
  const { id } = JSON.parse(answer.responseText);
  if (!/^\d{10,20}$/.test(id)) return r.return(502);
  if (r.method === 'GET') return r.return(200, JSON.stringify(read(`${id}.json`)));
  if (r.method !== 'PUT') return r.return(405);
  let look;
  try { look = JSON.stringify(clean(JSON.parse(r.requestText))); } catch { return r.return(400); }
  fs.writeFileSync(file(id) + '.new', look);
  fs.renameSync(file(id) + '.new', file(id));
  r.return(204);
}

const everyone = base => fs.readdirSync(dir).filter(name => /^\d+\.json$/.test(name)).map(name => rules(name.slice(0, -5), read(name), base)).filter(Boolean).join('\n');

function all(r) {
  r.headersOut['Cache-Control'] = 'no-cache';
  r.return(200, `@import "looks.css";\n${everyone('')}`);
}

// Windows 应用会删掉样式里的 @import，但留下本站完整网址的图片。所以在 Fluxer 的公开信息里，把那一行换成样式本身。
// 出了任何错都原样返回。
async function discovery(r) {
  const answer = await r.subrequest('/easy/looks/fluxer', { method: r.method });
  let body = answer.responseText;
  try {
    const info = JSON.parse(body), brand = info.app_public.branding;
    brand.custom_css = brand.custom_css.replace('@import url("/easy/looks/all.css");', () =>
      `${fs.readFileSync('/usr/share/nginx/html/easy/looks/looks.css', 'utf8')}\n${everyone(`${info.endpoints.webapp}/easy/looks/`)}`);
    body = JSON.stringify(info);
  } catch {}
  // 内容变了，Fluxer 给的 ETag 和日期就不能再用
  for (const name in answer.headersOut)
    if (!/^(etag|last-modified|content-length|date|server|connection|transfer-encoding)$/i.test(name)) r.headersOut[name] = answer.headersOut[name];
  r.return(answer.status, body);
}

export default { mine, all, discovery };
