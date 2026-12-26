// 用 Discord 登录，由 login 容器里的 nginx 运行（见 login.conf）。
// 这里只回答“这是哪个 Discord 账号”，不管谁能进：没关联过的由 Fluxer 拒绝，靠 compose.override.yaml 里的 FLUXER_SSO_AUTO_PROVISION=false。
// 只向 Discord 要用户号。Discord 的令牌用完就丢，不传给 Fluxer，也不写日志。
import qs from 'querystring';

const env = process.env;
const issuer = env.FLUXER_SSO_ISSUER, client = env.FLUXER_SSO_CLIENT_ID, secret = env.FLUXER_SSO_CLIENT_SECRET;
// login.env 里每一项该长什么样。不对的只往外报名字，不报值：after-upgrade.mjs 靠它说清是哪一项。
const filled = /^(?!CHANGE_ME$)./;
const rules = {
  DISCORD_CLIENT_ID: /^\d{17,20}$/, DISCORD_CLIENT_SECRET: filled,
  FLUXER_SSO_ENABLED: /^(true|false)$/, FLUXER_SSO_ISSUER: /^https:\/\/[^/]+\/oidc$/,
  FLUXER_SSO_CLIENT_ID: filled, FLUXER_SSO_CLIENT_SECRET: filled, FLUXER_SSO_ALLOW_PRIVATE_ADDRESSES: /^true$/,
};
const names = Object.keys(rules);
const wrong = names.filter(name => !rules[name].test(env[name] || ''));
const off = env.FLUXER_SSO_ENABLED === 'false' || names.every(name => !env[name]); // 关掉了，或者没有 login.env
const ready = !off && !wrong.length;
const site = ready && issuer.slice(0, -'/oidc'.length);
const back = `${site}/auth/sso/callback`; // Fluxer 固定的回调地址

const logins = ngx.shared.logins, keys = ngx.shared.keys;
const ES256 = { name: 'ECDSA', namedCurve: 'P-256' };
const b64 = bytes => Buffer.from(bytes).toString('base64url');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async text => b64(await crypto.subtle.digest('SHA-256', Buffer.from(text)));
const same = async (a, b) => typeof a === 'string' && await sha256(a) === await sha256(b); // 比摘要，耗时不泄露内容
const take = name => { const saved = logins.get(name); return logins.delete(name) && saved && JSON.parse(saved); }; // 取出就删，只能用一次（njs 0.9.6 的 pop 不返回值）

async function key() {
  if (!keys.has('jwk')) {
    const made = await crypto.subtle.generateKey(ES256, true, ['sign', 'verify']);
    keys.add('jwk', JSON.stringify(await crypto.subtle.exportKey('jwk', made.privateKey)));
  }
  return JSON.parse(keys.get('jwk'));
}

function json(r, status, body) {
  r.headersOut['Cache-Control'] = 'no-store';
  r.return(status, JSON.stringify(body));
}

function page(r, status, title, text) {
  r.headersOut['Content-Type'] = 'text/html; charset=utf-8';
  r.headersOut['Cache-Control'] = 'no-store';
  r.return(status, `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="/easy/style/tokens.css">
<style>
body { margin: 0; min-height: 100dvh; display: grid; place-content: center; gap: 12px; padding: 24px; box-sizing: border-box; background: var(--bg-canvas); color: var(--text-chat); font: 16px/1.6 var(--sans); }
h1 { margin: 0; font-size: 22px; color: var(--text-primary); }
p { margin: 0; max-width: 28em; }
a { color: var(--accent-titanium); }
</style>
<h1>${title}</h1>
<p>${text}</p>
<p><a href="/login">回到登录页</a></p>
`);
}

function go(r, url, query) {
  r.headersOut['Cache-Control'] = 'no-store';
  r.return(302, `${url}?${qs.stringify(query)}`);
}

function discovery(r) {
  json(r, 200, {
    issuer,
    authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`,
    jwks_uri: `${issuer}/jwks`,
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['ES256'],
    token_endpoint_auth_methods_supported: ['client_secret_post'],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: ['openid'],
  });
}

async function jwks(r) {
  const { kty, crv, x, y } = await key();
  json(r, 200, { keys: [{ kty, crv, x, y, kid: x, alg: 'ES256', use: 'sig' }] });
}

// 第一步：Fluxer 把人送来，记下这次登录，再送去 Discord。
function authorize(r) {
  const { client_id, redirect_uri, response_type, code_challenge_method, code_challenge, state, nonce } = r.args;
  // 三个值都限了长度：一笔记录不到 1 KB，记录区不会被几个大请求挤满。
  if (client_id !== client || redirect_uri !== back || response_type !== 'code' || code_challenge_method !== 'S256'
    || !/^[\w-]{43}$/.test(code_challenge) || ![state, nonce].every(value => value && typeof value === 'string' && value.length <= 256))
    return page(r, 400, '登录链接不对', '请从登录页重新点一次。');
  const id = random();
  logins.set(`in:${id}`, JSON.stringify({ code_challenge, state, nonce }));
  // 回来时必须是同一个浏览器，防止别人把自己开的登录链接发给你点。
  r.headersOut['Set-Cookie'] = [`login=${id}; Path=/oidc/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`];
  go(r, 'https://discord.com/oauth2/authorize', {
    client_id: env.DISCORD_CLIENT_ID,
    redirect_uri: `${issuer}/discord`,
    response_type: 'code',
    scope: 'identify',
    state: id,
    prompt: 'none', // 同意过一次，以后不再问
  });
}

async function ask(path, options) {
  const answer = await ngx.fetch(`https://discord.com/api/v10${path}`, options);
  const body = await answer.json().catch(() => ({}));
  if (answer.status !== 200) throw { status: answer.status, error: body.error };
  return body;
}

// 第二步：Discord 把人送回来，查清楚是谁，再送回 Fluxer。
async function discord(r) {
  const { state: id, code } = r.args;
  const cookies = (r.headersIn.Cookie || '').split(/;\s*/);
  const login = typeof id === 'string' && cookies.includes(`login=${id}`) && take(`in:${id}`);
  if (!login) return page(r, 400, '登录过期了', '请从登录页重新点一次。');
  if (typeof code !== 'string') return go(r, back, { error: 'access_denied', state: login.state }); // 在 Discord 点了取消

  let me;
  try {
    const token = await ask('/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: qs.stringify({
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${issuer}/discord`,
      }),
    });
    me = await ask('/users/@me', { headers: { Authorization: `Bearer ${token.access_token}` } });
    if (!/^\d{17,20}$/.test(me.id)) throw new Error('no user');
  } catch (e) {
    if (e.error === 'invalid_grant') return page(r, 400, '登录码过期了', '请从登录页重新点一次。');
    // Discord 不认我们的应用或密钥，等多久都没用，所以不说“等一会儿”。
    if (e.status === 400 || e.status === 401) return page(r, 500, 'Discord 登录没有设好', '不是你的问题。请先用用户名和密码登录，再告诉管理员。');
    return page(r, 502, '暂时连不上 Discord', '等一会儿再试，或者用用户名和密码登录。');
  }

  const pass = random();
  logins.set(`out:${pass}`, JSON.stringify({
    code_challenge: login.code_challenge,
    claims: { sub: `discord:${me.id}`, nonce: login.nonce },
  }), 60000);
  go(r, back, { code: pass, state: login.state });
}

// 第三步：Fluxer 用一次性的登录码换这个人的身份。
async function token(r) {
  if (r.method !== 'POST') return r.return(405);
  const form = qs.parse(r.requestText || '');
  if (form.client_id !== client || !await same(form.client_secret, secret)) return json(r, 401, { error: 'invalid_client' });
  if (form.grant_type !== 'authorization_code') return json(r, 400, { error: 'unsupported_grant_type' });
  const login = typeof form.code === 'string' && take(`out:${form.code}`);
  if (!login || form.redirect_uri !== back || typeof form.code_verifier !== 'string'
    || await sha256(form.code_verifier) !== login.code_challenge) return json(r, 400, { error: 'invalid_grant' });

  const jwk = await key(), now = Math.floor(Date.now() / 1000);
  const text = [
    { alg: 'ES256', typ: 'JWT', kid: jwk.x },
    Object.assign({ iss: issuer, aud: client, iat: now, exp: now + 300 }, login.claims),
  ].map(part => b64(JSON.stringify(part))).join('.');
  const signer = await crypto.subtle.importKey('jwk', jwk, ES256, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, Buffer.from(text));
  json(r, 200, { access_token: random(), token_type: 'Bearer', expires_in: 300, id_token: `${text}.${b64(signature)}` });
}

// 没配好或关掉了就不提供登录，只说哪几项不对。
const only = run => r => ready ? run(r) : json(r, 404, { off, wrong });
export default { discovery: only(discovery), jwks: only(jwks), authorize: only(authorize), discord: only(discord), token: only(token) };
