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

function all(r) {
  const people = fs.readdirSync(dir).filter(name => /^\d+\.json$/.test(name));
  r.headersOut['Cache-Control'] = 'no-cache';
  r.return(200, ['@import "looks.css";', ...people.map(name => rules(name.slice(0, -5), read(name)))].filter(Boolean).join('\n'));
}

export default { mine, all };
