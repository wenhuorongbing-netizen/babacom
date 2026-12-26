// 管理页：把管理员常用的几件事放在一页，直接调 Fluxer 官方的管理接口。
// 用的是你在聊天里的登录，页面里没有任何密钥。有没有权限由服务器判断，普通成员打开只会看到一句话。
const DAY = 864e5, view = $('main'), who = $('#who'), box = $('#ask'), toast = $('#toast');
const admin = (method, path, body, why) => api(method, '/admin' + path, body, why && { 'X-Audit-Log-Reason': encodeURIComponent(why) });
const small = (words, bad) => h('small', { className: bad ? 'bad' : '' }, words);
const lines = (title, ...about) => h('div', {}, h('b', {}, title), ...about.map(s => s && typeof s === 'string' ? small(s) : s));
const row = (title, about, ...acts) => h('div', { className: 'row' }, lines(title, about), ...acts);
const facts = (...words) => words.filter(Boolean).join(' · ');
// 标题和下面的每一行。空的不显示，写了 empty 就显示那句话
const list = (title, items, draw, empty) => items.length || empty ? [h('h2', {}, title), ...items.map(draw), !items.length && h('p', { className: 'empty' }, empty)] : [];
const field = (label, props) => h('input', { ariaLabel: label, required: true, pattern: '.*\\S.*', autocomplete: 'off', ...props });
const pick = (label, options, props) => h('select', { ariaLabel: label, ...props }, ...options.map(([value, name]) => h('option', { value }, name)));
const named = u => u.global_name || u.username;

function when(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date(), midnight = x => new Date(x).setHours(0, 0, 0, 0), days = Math.round((midnight(now) - midnight(d)) / DAY);
  const day = ['今天', '昨天'][days] || (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '年' : '') + `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${day} ${d.toTimeString().slice(0, 5)}`;
}

// ---------- 按钮、提示、复制 ----------
let quiet;
function say(words, bad) {
  // 弹窗开着时，提示要放进弹窗里才看得见
  (who.open ? who : document.body).append(toast);
  toast.textContent = words;
  toast.className = 'specular' + (bad ? ' bad' : '');
  toast.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => (toast.hidden = true), bad ? 8000 : 2500);
}
const why = e => e.status === 403 ? '没有权限' : e.status === 429 ? '太快了，等一会儿再试' : e.status ? e.detail || `没成功（${e.code || e.status}）` : '网断了，不知道成没成，刷新看看';
const word = (label, job) => {
  const b = h('button', { type: 'button', className: 'word' }, label);
  b.onclick = async () => {
    b.disabled = true;
    try { await job(); } catch (e) { e.status || console.error(e); e.status === 401 ? start(token) : say(why(e), true); }
    b.disabled = false;
  };
  return b;
};
const [no, yes] = box.querySelectorAll('button');
// 连点两下时，第二下不能落在刚打开的确认上，也不能落在关掉以后下面露出来的按钮上
const hold = then => { box.inert = true; setTimeout(() => { box.inert = false; then(); }, 400); };
no.onclick = () => hold(() => box.close());
yes.onclick = () => hold(() => box.close('yes'));
function sure(words, label) {
  $('#ask p').textContent = words;
  yes.textContent = label;
  box.returnValue = '';
  box.showModal();
  hold(() => no.focus());
  return new Promise(done => (box.onclose = () => done(box.returnValue === 'yes')));
}
// 会改东西的按钮都走这里：先说后果，确认了才做，重读一遍再说结果。job 交回来的数组（刚建好的链接）放进 .made
const change = (label, effect, done, job) => word(label, async () => {
  const words = effect.call ? effect() : effect;
  if (!words || !await sure(words, label)) return;
  const made = await job();
  let but = '';
  try {
    if (who.open) person(await one(shown));
    await show(tab());
  } catch { but = '，但这一页没刷新'; }
  if (Array.isArray(made)) (who.open ? who : view).querySelector('.made').replaceChildren(...made);
  say(done + but, but);
});
// 填好再点的：回车也算点，没填的由浏览器提醒
function form(b, ...fields) {
  const go = b.onclick;
  Object.assign(b, { type: 'submit', onclick: null });
  return h('form', { onsubmit: e => { e.preventDefault(); go(); } }, ...fields, b);
}
async function copy(words) {
  try { await navigator.clipboard.writeText(words); say('复制好了'); } catch { say('没能自动复制，长按链接自己复制', true); }
}
function fresh(url, words) {
  const text = h('input', { value: url, readOnly: true, ariaLabel: '链接', onfocus: () => text.select() });
  return [h('div', { className: 'fresh' }, text, h('button', { type: 'button', className: 'main', onclick: () => copy(url) }, '复制')), h('p', { className: 'cap' }, words)];
}

// ---------- 邀请 ----------
const linkOf = u => `${location.origin}/register?registration_url=${encodeURIComponent(u.id)}`;
const used = u => u.max_uses && u.use_count >= u.max_uses;
const late = u => u.expires_at && new Date(u.expires_at) < Date.now();
async function invite() {
  const [{ registration: { urls } }, mine, { users: all }] = await Promise.all([admin('GET', '/instance/config'), api('GET', '/users/@me/guilds'), admin('GET', '/users?limit=200')]);
  const name = field('写给谁', { placeholder: '写给谁，比如：小王', maxLength: 40 });
  const into = pick('注册后进哪个社区', mine.map(g => [g.id, g.name]), { hidden: mine.length < 2 });
  const last = localStorage.getItem('admin-into'), home = () => mine.find(g => g.id === into.value);
  if (mine.some(g => g.id === last)) into.value = last;
  const make = change('建链接', () => `谁拿到链接都能注册一个账号${home() ? `，直接进“${home().name}”` : ''}。只能用一次，7 天内有效，没用之前可以作废。`, '建好了', async () => {
    const code = home() && await seat(home());
    const { registration_url: u } = await admin('POST', '/instance/registration-urls', { label: name.value.trim(), expires_at: new Date(Date.now() + 7 * DAY).toISOString(), max_uses: 1, ...(code && { invite_code: code }) });
    if (home()) localStorage.setItem('admin-into', into.value);
    return fresh(linkOf(u), `私下发给 ${u.label}。用户名自己起，密码至少 8 位。`);
  });
  make.className = 'main';
  const joined = u => { const p = all.find(p => p.id === u.last_used_by_user_id); return `${p ? named(p) + ' ' : '已有人'}注册了，${when(u.last_used_at)}`; };
  const open = urls.filter(u => !u.revoked_at && !used(u) && !late(u)), done = urls.filter(u => !open.includes(u)).sort(by(u => -new Date(u.created_at)));
  return [
    h('h2', {}, '邀请新人'), form(make, name, into), h('div', { className: 'made' }),
    ...list('还没用的', open, u => row(u.label || '没写名字', u.expires_at ? `${when(u.expires_at)} 前有效` : '一直有效', word('复制', () => copy(linkOf(u))),
      change('作废', `${u.label || '这个人'} 点开也注册不了了。要再邀请就重新建一条。`, '作废了', () => admin('DELETE', '/instance/registration-urls/' + u.id)))),
    ...list('以前的', done.slice(0, 30), u => row(u.label || '没写名字', used(u) || u.last_used_at ? joined(u) : u.revoked_at ? '作废了' : '过期了，没人用')),
  ];
}
// 给注册链接配一个社区邀请，人数和期限跟链接一样
async function seat(g) {
  const at = g.system_channel_id || (await api('GET', `/guilds/${g.id}/channels`)).filter(c => c.type === 0).sort(by(c => c.position))[0]?.id;
  return at && (await api('POST', `/channels/${at}/invites`, { max_age: 7 * DAY / 1000, max_uses: 1, unique: true })).code;
}

// ---------- 成员 ----------
const stopped = (u, days = 0) => new Date(u.temp_banned_until) - Date.now() > days * DAY;
const state = u => u.pending_deletion_at ? '等待删除' : stopped(u, 3650) ? '已停用' : stopped(u) ? `停用到 ${when(u.temp_banned_until)}` : '';
async function people() {
  const { users: all, total } = await admin('GET', '/users?limit=200');
  const folk = all.filter(u => !u.bot && !u.system).sort(by(u => -new Date(u.last_active_at || 0)));
  folk.forEach(keepUser);
  const found = h('div'), find = h('input', { id: 'find', type: 'search', placeholder: '找人', ariaLabel: '找人' });
  const fill = () => {
    const q = find.value.trim().toLowerCase(), hit = folk.filter(u => (named(u) + ' ' + u.username).toLowerCase().includes(q));
    found.replaceChildren(...hit.map(u => h('button', { type: 'button', className: 'row' + (state(u) ? ' gone' : ''), onclick: () => person(u) }, userFace(u.id),
      lines(named(u), facts(named(u) !== u.username && u.username, u.acls.length && '管理员', u.last_active_at ? when(u.last_active_at) + ' 来过' : '还没来过')), state(u) && small(state(u), true))));
    if (!hit.length) found.append(h('p', { className: 'empty' }, '没有这个人'));
  };
  find.oninput = fill;
  fill();
  return [h('h2', {}, `${folk.length} 位成员`), find, found, total > 200 && h('p', { className: 'cap' }, '只显示前 200 位。')];
}

const reasons = [[11, '骚扰别人'], [3, '刷屏、发广告'], [8, '诈骗'], [22, '冒充别人'], [10, '泄露别人隐私'], [23, '威胁别人'], [4, '搞破坏']];
const spans = [[24, '1 天'], [168, '7 天'], [720, '30 天'], [0, '一直停用']];
const one = async id => (await admin('GET', '/users/' + id)).users[0];
const chosen = s => s.selectedOptions[0].text;
let shown;
function person(u) {
  shown = u.id;
  keepUser(u);
  const path = '/users/' + u.id, off = state(u), name = field('用户名', { value: u.username, maxLength: 32 });
  const reason = pick('原因', reasons), long = pick('多久', spans), words = field('给对方的说明', { placeholder: '说明原因，对方会看到', maxLength: 500 });
  who.replaceChildren(
    h('div', { className: 'row' }, userFace(u.id), lines(named(u), `用户名 ${u.username}`, off && small(off, true))),
    row('忘了密码', '建一条重设密码的链接，私下发给本人。', change('建链接', '谁拿到链接都能给这个账号设新密码，1 小时内有效。设好以后，已经登录的设备都要重新登录。', '建好了', async () => {
      const { url, expires_at } = await admin('POST', path + '/password-reset-link');
      return fresh(url, `${when(expires_at)} 前有效，只显示这一次。`);
    })), h('div', { className: 'made' }),
    row('退出所有设备', '手机丢了，或者怀疑被别人登录了。', change('退出', `${named(u)} 的手机、电脑和网页马上都要重新登录。`, '都退出了', () => admin('DELETE', path + '/sessions'))),
    form(change('改用户名', () => name.value.trim() !== u.username && `以后要用 ${name.value.trim()} 登录，${u.username} 登不进去了。改好告诉本人。`, '改好了', () => admin('PATCH', path + '/username', { username: name.value.trim() })), name),
    ...u.acls.length || u.id === me.id || off && !stopped(u) ? [] : off
      ? [row('恢复账号', '消息和好友都还在。', change('恢复', `${named(u)} 马上就能重新登录。`, '恢复了', () => u.enforcement_decision_id
        // 停用时 Fluxer 会记一份处理决定，恢复就是结束那份决定
        ? admin('POST', `/enforcement-decisions/${u.enforcement_decision_id}/end`, { outcome: 'lifted' }, `恢复 ${named(u)}`) : admin('DELETE', path + '/ban', null, `恢复 ${named(u)}`)))]
      : [row('停用账号', '停用期间不能登录，消息都还在。'), form(change('停用', () => `${named(u)} 马上退出，${+long.value ? chosen(long) + '内' : '恢复之前'}不能登录。`, '停用了',
        () => admin('PUT', path + '/ban', { duration_hours: +long.value, decision: { reason_code: +reason.value, source: 'own_review', automation: 'none', statement: words.value.trim() } }, chosen(reason))), reason, long, words)],
    h('footer', {}, word('关掉', () => who.close())),
  );
  who.ariaLabel = named(u);
  who.open || who.showModal();
}
who.addEventListener('close', () => document.body.append(toast));

// ---------- 举报 ----------
const kinds = ['消息', '成员', '社区'];
const grounds = {
  harassment: '骚扰', hate_speech: '仇恨言论', violent_content: '暴力内容', spam: '刷屏、广告', spam_account: '刷屏、广告', nsfw_violation: '成人内容', illegal_activity: '违法的事', doxxing: '泄露隐私', self_harm: '自残、轻生', child_safety: '伤害未成年人',
  malicious_links: '有害链接', malware_distribution: '传播病毒', impersonation: '冒充别人', underage_user: '年龄太小', inappropriate_profile: '资料不合适', extremist_community: '极端内容', raid_coordination: '组织捣乱', other: '其他',
};
async function reports() {
  const [{ reports: now }, { reports: old }] = await Promise.all([admin('GET', '/reports?status=pending&limit=50'), admin('GET', '/reports?status=resolved&limit=10')]);
  count(now.length);
  // 被举报的原话只有单条查询才给
  await Promise.all(now.map(async r => Object.assign(r, await admin('GET', '/reports/' + r.report_id))));
  const target = r => r.reported_user_global_name || r.reported_user_username || r.reported_guild_name || '不知道是谁';
  const said = r => { const m = r.message_context?.find(m => m.id === r.reported_message_id); return m && (m.content || '（图片或文件）'); };
  const end = (r, resolution, outcome) => admin('PATCH', '/reports/' + r.report_id, { status: 'resolved', resolution, outcome });
  const told = words => `${words}，举报的人会收到一条系统消息。改不回来。`;
  const line = (r, ...acts) => h('div', { className: 'row' }, lines(`${target(r)}（${kinds[r.report_type]}）`, said(r) && h('q', {}, said(r)), r.additional_info && `说明：${r.additional_info}`,
    facts(grounds[r.category] || r.reason_label || r.category, `${r.reporter_global_name || r.reporter_username || '匿名'} 举报`, when(r.reported_at))), ...acts);
  return [
    ...list('等你处理', now, r => line(r,
      r.reported_user_id && word('看这个人', async () => person(await one(r.reported_user_id))),
      r.reported_message_id && r.reported_guild_id && change('删消息', told('这条消息删掉，谁都看不到了'), '消息删了', async () => {
        await api('DELETE', `/channels/${r.reported_channel_id}/messages/${r.reported_message_id}`).catch(e => { if (e.status !== 404) throw e; }); // 已经没了也算删了
        await end(r, 'actioned', 'removed');
      }),
      change('没问题', told('没有违规'), '记为没问题', () => end(r, 'no_violation')),
      change('处理过了', told('已经处理'), '记为处理过了', () => end(r, 'actioned', 'action_taken'))), '没有新的举报'),
    ...list('最近处理过的', old, r => line(r)),
  ];
}
function count(n) { $('#count').textContent = n; $('#count').hidden = !n; }

// ---------- 服务器 ----------
const places = { default: '首尔', europe: '斯德哥尔摩' };
const size = mb => mb < 1024 ? mb + ' MB' : (mb / 1024).toFixed(1) + ' GB';
async function server() {
  const [{ regions }, calls, now, check] = await Promise.all([admin('GET', '/voice/regions'), admin('GET', '/gateway/voice-state-counts'), admin('GET', '/gateway/stats'),
    fetch('/easy/status.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '')]);
  const all = (await Promise.all(regions.map(r => admin('GET', `/voice/regions/${r.id}/servers`).then(({ servers }) => servers.map(s => ({ ...s, region: r })))))).flat();
  const taking = all.filter(s => s.is_active && !s.draining && s.health.status !== 'down');
  // check.sh 每行写一个名字和一个数。每小时写一次，和 monitor.yml 一样按 2 小时算停
  const { ok, bad, disk, backup, apps } = Object.fromEntries(check.split('\n').map(l => l.split(' '))), at = (ok || bad) * 1000, stale = Date.now() - at > 2 * 3600e3;
  return [
    h('h2', {}, '网站'),
    row('自动检查', small(!at ? '还没有自动检查的结果' : stale ? `自动检查停了，上次是 ${when(at)}` : `${ok ? '一切正常' : '有问题，看服务器日志'}，${when(at)} 检查的`, stale || bad)),
    row('现在', `${now.sessions} 台设备连着，${calls.total_voice_states} 人在语音里，已经运行 ${span(now.uptime_seconds)}`),
    row('硬盘', disk ? `还剩 ${size(disk)}` : '没读到'), row('上次备份', backup ? when(backup * 1000) : '没读到'), row('小程序存档', apps ? `占了 ${size(apps)}` : '没读到'),
    ...list('语音服务器', all, s => {
      const n = calls.servers.find(c => c.server_id === s.server_id)?.voice_state_count || 0, up = s.health.status, name = places[s.region_id] || s.region.name;
      const set = draining => () => admin('PATCH', `/voice/regions/${s.region_id}/servers/${s.server_id}`, { draining });
      return row(name, small(`${!s.is_active ? '关着' : up === 'down' ? '连不上' : s.draining ? '不接新通话' : up === 'up' ? '正常' : '还没检查'}，${n} 人在用`, up === 'down' && s.is_active),
        s.is_active && (s.draining ? change('接新通话', `新通话又会用${name}这台。`, '开始接新通话', set(false))
          : taking.some(t => t !== s) && change('暂停', `新通话都去别的服务器，正在打的不会断。`, '不接新通话了', set(true))));
    }),
    h('h2', {}, '更多'),
    row('官方管理后台', '注册方式、存储、删除账号这些不常用的都在那边。', h('a', { className: 'link', href: '/admin', target: '_blank', rel: 'noopener' }, '打开')),
  ];
}
const span = s => s >= 86400 ? `${Math.floor(s / 86400)} 天` : s >= 3600 ? `${Math.floor(s / 3600)} 小时` : `${Math.max(1, Math.floor(s / 60))} 分钟`;

// ---------- 记录 ----------
const did = {
  create_registration_url: '建了注册链接', update_instance_config: '改了站点设置', upload_branding_asset: '换了站点图片', create_badge: '建了徽章', rename_registration_url: '改了注册链接的名字', revoke_registration_url: '作废了注册链接', remove_registration_url: '删了注册链接',
  create_user: '建了账号', create_password_reset_link: '建了重设密码的链接', send_password_reset: '发了重设密码的邮件', terminate_sessions: '退出了所有设备', change_username: '改了用户名',
  temp_ban: '停用了账号', unban: '恢复了账号', end_enforcement_decision: '恢复了账号', schedule_deletion: '安排了删除账号', cancel_deletion: '取消了删除账号', warn_user: '发了警告', disable_mfa: '关了两步验证', set_acls: '改了管理权限',
  resolve_report: '处理了举报', delete_message: '删了消息', kick_member: '移出了社区', ban_member: '在社区里封禁了', unban_member: '在社区里解封了', force_add_to_guild: '加进了社区', delete_invite: '删了邀请', update_guild: '改了社区',
  update_voice_server: '改了语音服务器', create_voice_server: '加了语音服务器', delete_voice_server: '删了语音服务器', update_voice_region: '改了语音地区', create_voice_region: '加了语音地区', 'system_dm.send': '发了系统通知',
}; // 不在这里面的显示原名
async function log() {
  const { logs } = await admin('GET', '/audit-logs?access=write&limit=100');
  return list('管理员改过什么', logs, l => row(did[l.action] || l.action.replaceAll('_', ' '),
    facts(l.target_user && l.target_type === 'user' && l.target_id !== '0' && `对 ${named(l.target_user)}`, l.audit_log_reason, l.admin_user && `${named(l.admin_user)} 操作`, when(l.created_at))), '还没有记录');
}

// ---------- 切换和登录 ----------
const tabs = { invite, people, reports, server, log };
const tab = () => tabs[location.hash.slice(1)] ? location.hash.slice(1) : 'invite';
let turn = 0;
async function show(name) {
  const mine = ++turn;
  for (const a of document.querySelectorAll('.tabs a')) a.hash === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const kids = await tabs[name]();
  if (mine === turn) view.replaceChildren(...kids.filter(Boolean));
}
function note(words, label, onclick) {
  view.hidden = !!words;
  $('#note').hidden = !words;
  $('.tabs').hidden = !!words;
  if (!words) return;
  $('#note h1').textContent = words;
  Object.assign($('#note button'), { textContent: label, onclick });
}
async function go() {
  try { await show(tab()); note(); }
  catch (e) { e.status === 401 ? start(token) : note(e.status === 429 ? '太快了，等一会儿' : '没读到', '再试', go); }
}
const shut = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
addEventListener('hashchange', () => { shut(); go(); });
async function start(rejected) {
  shut();
  await signIn(rejected, () => note('先登录', '登录', openLogin));
  try {
    ({ user: me } = await admin('GET', '/users/@me'));
  } catch (e) {
    return e.status === 401 ? start(token) : e.status === 403 ? note('这一页只有管理员能用', '回到聊天', () => (location.href = '/')) : note('没读到', '再试', () => start());
  }
  await go();
  if (tab() !== 'reports') admin('GET', '/reports?status=pending&limit=50').then(r => count(r.reports.length), () => {});
}
start();
