// 管理页：把管理员常用的几件事放在一页，直接调 Fluxer 官方的管理接口。
// 用的是你在聊天里的登录，页面里没有任何密钥。有没有权限由服务器判断，普通成员打开只会看到一句话。
// 每个改动都会记进 Fluxer 自己的操作记录，见“记录”。
const DAY = 864e5, view = $('main'), who = $('#who');
const admin = (method, path, body, why) => api(method, '/admin' + path, body, why && { 'X-Audit-Log-Reason': encodeURIComponent(why) });
const row = (...kids) => h('div', { className: 'row' }, ...kids);
const lines = (title, ...small) => h('div', {}, h('b', {}, title), ...small.filter(Boolean).map(s => typeof s === 'string' ? h('small', {}, s) : s));
const named = u => u.global_name || u.username;

function when(t) {
  if (!t) return '';
  const d = new Date(t), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / DAY);
  const clock = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  return (days === 0 ? '今天 ' : days === 1 ? '昨天 ' : d.toLocaleDateString('zh-CN', { ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }), month: 'long', day: 'numeric' }) + ' ') + clock;
}

// ---------- 按钮、提示、复制 ----------
let quiet;
const toast = $('#toast');
function say(words, bad) {
  // 弹窗开着时，提示要放进弹窗里才看得见
  (who.open ? who : document.body).append(toast);
  toast.textContent = words;
  toast.className = 'specular' + (bad ? ' bad' : '');
  toast.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => (toast.hidden = true), bad ? 8000 : 2500);
}
const why = e => e.status === 403 ? '没有权限' : e.status === 429 ? '太快了，等一会儿再试' : e.status ? e.detail || `没成功（${e.code || e.status}）` : '网不通，没成功';
async function run(b, job) {
  b.disabled = true;
  try { await job(); } catch (e) { e.status || console.error(e); e.status === 401 ? start(token) : say(why(e), true); }
  b.disabled = false;
}
const word = (label, job) => {
  const b = h('button', { type: 'button', className: 'word' }, label);
  b.onclick = () => run(b, job);
  return b;
};
// 不好反悔的事：第一下变成红色的再问一句，4 秒内再点才做
function sure(label, ask, job) {
  const b = word(label, job), go = b.onclick;
  let back;
  const reset = () => { clearTimeout(back); b.textContent = label; b.classList.remove('sure'); b.onclick = first; };
  const first = () => { b.textContent = ask; b.classList.add('sure'); b.onclick = () => { reset(); go(); }; back = setTimeout(reset, 4000); };
  b.onclick = first;
  return b;
}
async function copy(words) {
  try { await navigator.clipboard.writeText(words); say('复制好了'); } catch { say('没能自动复制，长按链接自己复制', true); }
}
function fresh(url) {
  const box = h('input', { value: url, readOnly: true, ariaLabel: '链接', onfocus: () => box.select() });
  return h('div', { className: 'fresh' }, box, h('button', { type: 'button', className: 'main', onclick: () => copy(url) }, '复制'));
}

// ---------- 邀请 ----------
const linkOf = u => `${location.origin}/register?registration_url=${encodeURIComponent(u.id)}`;
const used = u => u.max_uses && u.use_count >= u.max_uses;
const late = u => u.expires_at && new Date(u.expires_at) < Date.now();
async function invite() {
  const [{ registration }, mine, { users: list }] = await Promise.all([admin('GET', '/instance/config'), api('GET', '/users/@me/guilds'), admin('GET', '/users?limit=200')]);
  const name = h('input', { placeholder: '写给谁，比如：小王', maxLength: 40, required: true, ariaLabel: '写给谁' });
  const into = h('select', { ariaLabel: '注册后进哪个社区', hidden: mine.length < 2 }, ...mine.map(g => h('option', { value: g.id }, g.name)));
  const last = localStorage.getItem('admin-into');
  if (mine.some(g => g.id === last)) into.value = last;
  const made = h('div'), go = h('button', { className: 'main' }, '建链接');
  const form = h('form', {}, name, into, go);
  form.onsubmit = e => {
    e.preventDefault();
    run(go, async () => {
      const code = into.value && await seat(mine.find(g => g.id === into.value));
      const { registration_url: u } = await admin('POST', '/instance/registration-urls', { label: name.value.trim(), expires_at: new Date(Date.now() + 7 * DAY).toISOString(), max_uses: 1, ...(code && { invite_code: code }) });
      if (into.value) localStorage.setItem('admin-into', into.value);
      await show('invite');
      $('#made').append(fresh(linkOf(u)), h('p', { className: 'cap' }, `私下发给 ${u.label}。用户名自己起，密码至少 8 位。`));
    });
  };
  made.id = 'made';
  const open = registration.urls.filter(u => !u.revoked_at && !used(u) && !late(u)), done = registration.urls.filter(u => !open.includes(u));
  const line = (u, state, ...acts) => row(lines(u.label || '没写名字', state), ...acts);
  const joined = u => { const p = list.find(p => p.id === u.last_used_by_user_id); return `${p ? named(p) + ' ' : '已有人'}注册了，${when(u.last_used_at)}`; };
  return [
    h('h2', {}, '邀请新人'), form,
    h('p', { className: 'cap' }, mine.length ? '一条链接只能注册一个人，7 天内有效。注册完直接进社区。' : '一条链接只能注册一个人，7 天内有效。'), made,
    open.length && h('h2', {}, '还没用的'),
    ...open.map(u => line(u, u.expires_at ? `${when(u.expires_at)} 前有效` : '一直有效', word('复制', () => copy(linkOf(u))), sure('作废', '确定作废？', async () => { await admin('DELETE', '/instance/registration-urls/' + u.id); await show('invite'); say('作废了'); }))),
    done.length && h('h2', {}, '以前的'),
    ...done.sort((a, b) => a.created_at < b.created_at ? 1 : -1).slice(0, 30).map(u => line(u, used(u) || u.last_used_at ? joined(u) : u.revoked_at ? '作废了' : '过期了，没人用')),
  ];
}
// 给注册链接配一个社区邀请，人数和期限跟链接一样
async function seat(g) {
  const at = g.system_channel_id || (await api('GET', `/guilds/${g.id}/channels`)).filter(c => c.type === 0).sort((a, b) => a.position - b.position)[0]?.id;
  return at && (await api('POST', `/channels/${at}/invites`, { max_age: 7 * DAY / 1000, max_uses: 1, unique: true })).code;
}

// ---------- 成员 ----------
const stopped = u => u.temp_banned_until && new Date(u.temp_banned_until) > Date.now();
const forever = u => new Date(u.temp_banned_until) - Date.now() > 3650 * DAY;
const state = u => u.pending_deletion_at ? '等待删除' : stopped(u) ? (forever(u) ? '已停用' : `停用到 ${when(u.temp_banned_until)}`) : '';
async function people() {
  const { users: all, total } = await admin('GET', '/users?limit=200');
  const list = all.filter(u => !u.bot && !u.system).sort(by(u => -new Date(u.last_active_at || 0)));
  list.forEach(keepUser);
  const box = h('div'), find = h('input', { id: 'find', type: 'search', placeholder: '找人', ariaLabel: '找人' });
  const fill = () => {
    const q = find.value.trim().toLowerCase(), hit = list.filter(u => !q || (named(u) + ' ' + u.username).toLowerCase().includes(q));
    box.replaceChildren(...hit.map(u => {
      const b = h('button', { type: 'button', className: 'row' + (state(u) ? ' gone' : '') }, userFace(u.id),
        lines(named(u), [named(u) !== u.username && u.username, u.acls.length && '管理员', u.last_active_at ? when(u.last_active_at) + ' 来过' : '还没来过'].filter(Boolean).join(' · ')), state(u) && h('small', { className: 'bad' }, state(u)));
      b.onclick = () => person(u);
      return b;
    }));
    if (!hit.length) box.append(h('p', { className: 'empty' }, '没有这个人'));
  };
  find.oninput = fill;
  fill();
  return [h('h2', {}, `${list.length} 位成员`), find, box, total > 200 && h('p', { className: 'cap' }, '只显示前 200 位。')];
}

const reasons = [[11, '骚扰别人'], [3, '刷屏、发广告'], [8, '诈骗'], [22, '冒充别人'], [10, '泄露别人隐私'], [23, '威胁别人'], [4, '搞破坏']];
const spans = [[24, '1 天'], [168, '7 天'], [720, '30 天'], [0, '一直停用']];
const pick = (label, list) => h('select', { ariaLabel: label }, ...list.map(([value, name]) => h('option', { value }, name)));
const one = async id => (await admin('GET', '/users/' + id)).users[0];
function person(u) {
  const path = '/users/' + u.id, off = state(u), boss = u.acls.length || u.id === me.id, out = h('div');
  const again = async done => { person(await one(u.id)); await show(tab()); say(done); };
  const reason = pick('原因', reasons), long = pick('多久', spans), words = h('input', { placeholder: '说明原因，对方会看到', maxLength: 500, ariaLabel: '给对方的说明' });
  const name = h('input', { value: u.username, maxLength: 32, required: true, ariaLabel: '用户名', autocomplete: 'off' });
  const rename = h('form', {}, name, h('button', { className: 'word' }, '改用户名'));
  rename.onsubmit = e => {
    e.preventDefault();
    if (name.value.trim() !== u.username) run(rename.lastChild, async () => { await admin('PATCH', path + '/username', { username: name.value.trim() }); await again('改好了'); });
  };
  who.replaceChildren(
    row(userFace(u.id), lines(named(u), `用户名 ${u.username}`, off && h('small', { className: 'bad' }, off))),
    row(lines('忘了密码', '建一条重设密码的链接，私下发给本人。'), word('建链接', async () => {
      const { url, expires_at } = await admin('POST', path + '/password-reset-link');
      out.replaceChildren(fresh(url), h('p', { className: 'cap' }, `${when(expires_at)} 前有效，只显示这一次。`));
    })), out,
    row(lines('退出所有设备', '手机丢了，或者怀疑被别人登录了。'), sure('退出', '确定退出？', async () => { await admin('DELETE', path + '/sessions'); say('都退出了'); })),
    rename,
    ...(boss ? [] : off
      ? [stopped(u) && row(lines('恢复账号', '马上就能重新登录。'), word('恢复', async () => {
        // 停用时 Fluxer 会记一份处理决定，恢复就是结束那份决定
        u.enforcement_decision_id ? await admin('POST', `/enforcement-decisions/${u.enforcement_decision_id}/end`, { outcome: 'lifted' }, `恢复 ${named(u)}`) : await admin('DELETE', path + '/ban', null, `恢复 ${named(u)}`);
        await again('恢复了');
      }))]
      : [row(lines('停用账号', '停用期间不能登录，消息都还在。')), h('form', { className: 'ban' }, words, reason, long, sure('停用', '确定停用？', async () => {
        if (!words.value.trim()) { words.focus(); return say('先写一句说明，对方会看到', true); }
        await admin('PUT', path + '/ban', { duration_hours: +long.value, decision: { reason_code: +reason.value, source: 'own_review', automation: 'none', statement: words.value.trim() } }, reason.selectedOptions[0].text);
        await again('停用了');
      }))]),
    h('footer', {}, h('button', { type: 'button', className: 'word', onclick: () => who.close() }, '关掉')),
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
  const [{ reports: list }, { reports: old }] = await Promise.all([admin('GET', '/reports?status=pending&limit=50'), admin('GET', '/reports?status=resolved&limit=10')]);
  count(list.length);
  // 被举报的原话只有单条查询才给
  await Promise.all(list.map(async r => Object.assign(r, await admin('GET', '/reports/' + r.report_id))));
  const target = r => r.reported_user_global_name || r.reported_user_username || r.reported_guild_name || '不知道是谁';
  const said = r => { const m = r.message_context?.find(m => m.id === r.reported_message_id); return m && (m.content || '（图片或文件）'); };
  const end = (r, body, done) => async () => { await admin('PATCH', '/reports/' + r.report_id, { status: 'resolved', ...body }); await show('reports'); say(done); };
  const line = (r, ...acts) => row(lines(`${target(r)}（${kinds[r.report_type]}）`, said(r) && h('q', {}, said(r)), r.additional_info && `说明：${r.additional_info}`,
    [grounds[r.category] || r.reason_label || r.category, `${r.reporter_global_name || r.reporter_username || '匿名'} 举报`, when(r.reported_at)].filter(Boolean).join(' · ')), ...acts);
  return [
    h('h2', {}, '等你处理'),
    ...list.map(r => line(r,
      r.reported_user_id && word('看这个人', async () => { const u = await one(r.reported_user_id); keepUser(u); person(u); }),
      r.reported_message_id && r.reported_guild_id && sure('删消息', '确定删掉？', async () => { await api('DELETE', `/channels/${r.reported_channel_id}/messages/${r.reported_message_id}`); await end(r, { resolution: 'actioned', outcome: 'removed' }, '消息删了')(); }),
      word('没问题', end(r, { resolution: 'no_violation' }, '记为没问题')), word('处理过了', end(r, { resolution: 'actioned', outcome: 'action_taken' }, '记为处理过了')))),
    !list.length && h('p', { className: 'empty' }, '没有新的举报'),
    old.length && h('h2', {}, '最近处理过的'), ...old.map(r => line(r)),
  ];
}
function count(n) { $('#count').textContent = n; $('#count').hidden = !n; }

// ---------- 服务器 ----------
const places = { default: '首尔', europe: '斯德哥尔摩' };
async function server() {
  const [{ regions }, calls, now, check] = await Promise.all([admin('GET', '/voice/regions'), admin('GET', '/gateway/voice-state-counts'), admin('GET', '/gateway/stats'),
    fetch('/easy/status.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '')]);
  const all = (await Promise.all(regions.map(r => admin('GET', `/voice/regions/${r.id}/servers`).then(({ servers }) => servers.map(s => ({ ...s, region: r })))))).flat();
  const taking = all.filter(s => s.is_active && !s.draining && s.health.status !== 'down');
  const [, ok, at] = check.match(/^(ok|bad) (\d+)/) || [], stale = at && Date.now() - at * 1000 > 2 * 3600e3; // 服务器每小时检查一次，和 monitor.yml 一样按 2 小时算停
  const health = !at ? '还没有自动检查的结果' : stale ? `自动检查停了，上次是 ${when(at * 1000)}` : `${ok === 'ok' ? '一切正常' : '有问题，看服务器日志'}，${when(at * 1000)} 检查的`;
  return [
    h('h2', {}, '网站'),
    row(lines('自动检查', h('small', { className: at && (stale || ok === 'bad') ? 'bad' : '' }, health))),
    row(lines('现在', `${now.sessions} 台设备连着，${calls.total_voice_states} 人在语音里，已经运行 ${span(now.uptime_seconds)}`)),
    h('h2', {}, '语音服务器'),
    ...all.map(s => {
      const n = calls.servers.find(c => c.server_id === s.server_id)?.voice_state_count || 0, up = s.health.status, shut = !s.is_active;
      const words = shut ? '关着' : up === 'down' ? '连不上' : s.draining ? '不接新通话' : up === 'up' ? '正常' : '还没检查';
      const set = draining => async () => { await admin('PATCH', `/voice/regions/${s.region_id}/servers/${s.server_id}`, { draining }); await show('server'); say(draining ? '新通话会去别的服务器' : '开始接新通话'); };
      return row(lines(places[s.region_id] || s.region.name, h('small', { className: up === 'down' && !shut ? 'bad' : '' }, `${words}，${n} 人在用`)),
        !shut && (s.draining ? word('接新通话', set(false)) : taking.some(t => t !== s) && sure('暂停', '确定暂停？', set(true))));
    }),
    h('p', { className: 'cap' }, '暂停只管新通话，正在打的不会断。'),
    h('h2', {}, '更多'),
    row(lines('官方管理后台', '注册方式、存储、删除账号这些不常用的都在那边。'), h('a', { className: 'link', href: '/admin', target: '_blank', rel: 'noopener' }, '打开')),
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
  return [h('h2', {}, '管理员改过什么'), ...logs.map(l => row(lines(did[l.action] || l.action.replaceAll('_', ' '),
    [l.target_user && l.target_type === 'user' && l.target_id !== '0' && `对 ${named(l.target_user)}`, l.audit_log_reason, l.admin_user && `${named(l.admin_user)} 操作`, when(l.created_at)].filter(Boolean).join(' · ')))),
  !logs.length && h('p', { className: 'empty' }, '还没有记录')];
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
addEventListener('hashchange', () => { who.open && who.close(); go(); });
async function start(rejected) {
  who.open && who.close();
  await signIn(rejected, () => note('先登录', '登录', openLogin));
  try {
    ({ user: me } = await admin('GET', '/users/@me'));
  } catch (e) {
    if (e.status === 401) return start(token);
    return e.status === 403 ? note('这一页只有管理员能用', '回到聊天', () => (location.href = '/')) : note('没读到', '再试', () => start());
  }
  await go();
  if (tab() !== 'reports') admin('GET', '/reports?status=pending&limit=50').then(r => count(r.reports.length), () => {});
}
start();
