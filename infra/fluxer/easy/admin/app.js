// 管理页：把管理员常用的几件事放在一页，直接调 Fluxer 官方的管理接口。
// 用的是你在聊天里的登录，页面里没有任何密钥。只给有全部权限的站长用，别人打开什么都读不到，这一条由服务器把关。
import('../font.js').catch(() => {}); // 自己挑的界面字体，和聊天里一样
const DAY = 864e5, view = $('main'), who = $('#who'), box = $('#ask'), made = $('#made'), toast = $('#toast');
// 一次要读十几样，碰上限速就等一秒再读。改东西的不自动重来
const admin = async (method, path, body, why, tries = 3) => {
  try { return await api(method, '/admin' + path, body, why && { 'X-Audit-Log-Reason': encodeURIComponent(why) }); } catch (e) {
    if (method !== 'GET' || e.status !== 429 || !tries) throw e;
  }
  await new Promise(r => setTimeout(r, 1000));
  return admin(method, path, body, why, tries - 1);
};
const small = (words, bad) => h('small', { className: bad ? 'bad' : '' }, words);
const cap = words => h('p', { className: 'cap' }, words);
const lines = (title, ...about) => h('div', {}, h('b', {}, title), ...about.filter(Boolean).map(s => typeof s === 'string' ? small(s) : s));
const row = (title, about, ...acts) => h('div', { className: 'row' }, lines(title, about), ...acts);
const facts = (...words) => words.filter(Boolean).join(' · ');
// 标题和下面的每一行。空的不显示，写了 empty 就显示那句话
const list = (title, items, draw, empty) => items.length || empty ? [h('h2', {}, title), ...items.map(draw), !items.length && h('p', { className: 'empty' }, empty)] : [];
const field = (label, props) => h('input', { ariaLabel: label, required: true, pattern: '.*\\S.*', autocomplete: 'off', ...props });
const pick = (label, options, props) => h('select', { ariaLabel: label, ...props }, ...options.map(([value, name]) => h('option', { value }, name)));
const named = u => u.global_name || u.username;

// 停用、警告、删除这几样 Fluxer 不拦，这里拦：不能对自己，也不能对别的管理员，要先取消他的权限
const plain = u => u.id !== me.id && !u.acls.length;

function when(t) {
  if (!t) return '';
  const d = new Date(t), now = new Date(), midnight = x => new Date(x).setHours(0, 0, 0, 0), days = Math.round((midnight(now) - midnight(d)) / DAY);
  const day = ['今天', '昨天'][days] || (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '年' : '') + `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${day} ${d.toTimeString().slice(0, 5)}`;
}

// ---------- 按钮、提示、复制 ----------
let quiet;
function say(words, bad) {
  // 弹窗开着时，提示要放进最上面那个弹窗里才看得见
  ([made, who].find(d => d.open) || document.body).append(toast);
  toast.textContent = words;
  toast.className = 'specular' + (bad ? ' bad' : '');
  toast.hidden = false;
  clearTimeout(quiet);
  quiet = setTimeout(() => (toast.hidden = true), bad ? 8000 : 2500);
}
const why = e => e.words || (e.status === 403 ? '没有权限' : e.status === 429 ? '太快了，等一会儿再试' : e.status ? e.detail || `没成功（${e.code || e.status}）` : '网断了，不知道成没成，刷新看看');
const word = (label, job) => press(h('button', { type: 'button', className: 'word' }, label), job);
function press(b, job) {
  b.onclick = async () => {
    b.disabled = true;
    try { await job(); } catch (e) { e.status || e.words || console.error(e); e.status === 401 ? start(token) : say(why(e), true); }
    b.disabled = false;
  };
  return b;
}
const [no, yes] = box.querySelectorAll('button');
// 连点两下时，第二下不能落在刚打开的确认上，也不能落在关掉以后下面露出来的按钮上
const hold = then => { box.inert = true; setTimeout(() => { box.inert = false; then(); }, 400); };
no.onclick = () => hold(() => box.close());
yes.onclick = () => hold(() => box.close('yes'));
// 找不回来的事要先照着打一遍名字，typed 就是那个名字
const echo = $('#ask input');
function sure(words, label, typed) {
  if (box.open) return false; // 正在确认另一件事，别把它换掉
  $('#ask p').textContent = words;
  yes.textContent = label;
  echo.hidden = !typed;
  echo.value = '';
  echo.placeholder = echo.ariaLabel = typed ? `输入 ${typed} 才能继续` : '';
  echo.oninput = () => (yes.disabled = !!typed && echo.value.trim() !== typed);
  echo.oninput();
  box.returnValue = '';
  box.showModal();
  hold(() => (typed ? echo : no).focus());
  return new Promise(done => (box.onclose = () => done(box.returnValue === 'yes')));
}
// 会改东西的按钮都走这里：先说后果，确认了才做，重读一遍再说结果。effect 交回 true 就是不用问，交回空的就是不做。job 可以交回一句更准的结果，有没成的就交回 [那句话, true]
const change = (label, effect, done, job, typed) => word(label, async () => {
  const words = effect.call ? await effect() : effect;
  if (!words || words !== true && !await sure(words, label, typed)) return;
  const said = await job();
  await new Promise(r => setTimeout(r, 1000)); // Fluxer 要过大半秒才读得到改完的样子
  let but = '';
  try {
    if (who.open) await again();
    await show(tab());
  } catch { but = '，但这一页没刷新'; }
  const [result, missed] = Array.isArray(said) ? said : [typeof said === 'string' ? said : done];
  say(result + but, missed || but);
});
// 对好几个人做同一件事：一个一个来，有人没成也接着做，最后说清楚是谁
async function each(folk, job) {
  const missed = [];
  for (const u of folk) await job(u).catch(e => { if (e.status === 401) throw e; missed.push(`${named(u)}：${why(e)}`); });
  return missed.length ? [`${folk.length - missed.length} 个人好了，${missed.length} 个没成。${missed.join('；')}`, true] : `${folk.length} 个人都好了`;
}
// 弹窗：again 重读同一个人或同一个社区。内容一段一段收着，一次只开一段，重画以后还开着原来那段
let again, opened = 0, part;
function dialog(title, ...kids) {
  who.replaceChildren(...kids.flat().filter(Boolean), h('footer', {}, word('关掉', () => who.close())));
  who.ariaLabel = title;
  const parts = [...who.querySelectorAll('details')];
  (parts.find(d => d.dataset.part === part) || parts[0])?.setAttribute('open', '');
  who.open || who.showModal();
}
// 要读好几样才能画：先把弹窗开出来，别让人以为没点到
async function load(title, asks) {
  const waiting = !who.open;
  if (waiting) dialog(title, cap('正在读…'));
  try { return await Promise.all(asks); } catch (e) { if (waiting) who.close(); throw e; }
}
// 不是非有不可的，读不到就先空着，记下名字给 gaps 说清楚
const soft = (lost, name, empty, ask) => ask.catch(e => { if (e.status === 401) throw e; lost.push(name); return empty; });
const gaps = lost => lost.length > 0 && h('p', { className: 'cap bad' }, `没读到${lost.join('、')}。不是没有，等一下再打开看。`);
function fold(title, ...kids) {
  kids = kids.flat().filter(Boolean);
  if (!kids.length) return false;
  const d = h('details', { name: 'part', ontoggle: () => d.open && (part = title) }, h('summary', {}, title), ...kids);
  d.dataset.part = title;
  return d;
}
// 填好再点的：回车也算点，没填的由浏览器提醒
function form(b, ...fields) {
  const go = b.onclick;
  Object.assign(b, { type: 'submit', onclick: null });
  return h('form', { onsubmit: e => { e.preventDefault(); go(); } }, ...fields, b);
}
async function copy(words) {
  try { await navigator.clipboard.writeText(words); say('复制好了'); return true; } catch { say('没能自动复制，长按链接自己复制', true); }
}
// 刚建好的链接单独弹出来，一拿到就显示。有的只给一次，不能跟着后面的页面一起换掉
function fresh(url, title, words, whole) {
  const text = h('input', { value: url, readOnly: true, ariaLabel: '链接', onfocus: () => text.select() });
  const label = whole ? '连说明一起复制' : '复制', b = h('button', { type: 'button', className: 'main', onclick: async () => {
    if (!await copy(whole || url)) return;
    b.textContent = '✓ 已复制';
    clearTimeout(b.back);
    b.back = setTimeout(() => (b.textContent = label), 2000);
  } }, label);
  const kids = [h('b', {}, title), h('div', { className: 'fresh' }, text, b), h('p', { className: 'cap' }, words)];
  if (made.open) return made.querySelector('footer').before(...kids); // 前一条可能还没复制，新的排在它下面
  made.replaceChildren(...kids, h('footer', {}, word('关掉', () => made.close())));
  made.ariaLabel = title;
  made.showModal();
}

// ---------- 总览 ----------
// check.sh 每行写一个名字和一个数。每小时写一次，和 monitor.yml 一样按 2 小时算停
async function health() {
  const text = await fetch('/easy/status.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '');
  const { ok, bad, disk, backup, apps } = Object.fromEntries(text.split('\n').map(l => l.split(' '))), at = (ok || bad) * 1000, stale = Date.now() - at > 2 * 3600e3;
  return { disk: disk ? `还剩 ${size(disk)}` : '没读到', backup: backup ? when(backup * 1000) : '没读到', apps: apps ? `占了 ${size(apps)}` : '没读到',
    fault: !at ? '还没有自动检查的结果' : stale ? `自动检查停了，上次是 ${when(at)}` : bad ? `有问题，看服务器日志，${when(at)} 检查的` : '', fine: `一切正常，${when(at)} 检查的` };
}
const busyNow = (now, calls) => `${now.sessions} 台设备连着，${calls.total_voice_states} 人在语音里，已经运行 ${span(now.uptime_seconds)}`;
async function home() {
  const lost = [], [{ pending_registrations: waiting }, { reports: told }, folk, all, calls, now, { jobs: failed }, keys, check, { regions }] = await Promise.all([
    admin('GET', '/instance/pending-registrations'), admin('GET', '/reports?status=pending&limit=50'), everyone(), pages('guilds'), soft(lost, '通话人数', null, admin('GET', '/gateway/voice-state-counts')), soft(lost, '在线情况', null, admin('GET', '/gateway/stats')),
    soft(lost, '后台任务', { jobs: [] }, admin('GET', '/jobs?status=deadletter&max_lookback_days=7&limit=10')), soft(lost, '接口密钥', [], admin('GET', '/api-keys')), health(), soft(lost, '语音服务器', { regions: [] }, admin('GET', '/voice/regions?include_servers=true'))]);
  count('invite', waiting.length);
  count('reports', told.length);
  const others = folk.filter(u => u.acls.length && u.id !== me.id), down = regions.flatMap(r => r.servers).filter(s => s.is_active && s.health.status === 'down');
  const to = (name, title, about, bad) => row(title, small(about, bad), h('a', { className: 'link', href: '#' + name }, '去看'));
  const lately = days => u => came(u) && Date.now() - new Date(u.last_active_at) < days * DAY;
  const todo = [
    waiting.length && to('invite', `${waiting.length} 个人等你同意注册`, waiting.map(named).join('、')),
    told.length && to('reports', `${told.length} 条举报等你处理`, ''),
    check.fault && to('server', '自动检查', check.fault, true),
    down.length > 0 && to('server', `${down.map(place).join('、')}的语音服务器连不上`, '通话会去别的服务器', true),
    failed.length && to('server', `${failed.length} 个后台任务失败了`, '最近 7 天', true),
    ...others.map(u => row(`${named(u)} 也有管理权限`, small('这里应该只有你。点开收回他的权限，不认识的话再停用。', true), word('看这个人', () => person(u)))),
    keys.length && to('server', `有 ${keys.length} 个接口密钥`, '拿到密钥就能不登录改这个站。不是你建的就撤掉。', true),
  ].filter(Boolean);
  return [gaps(lost), ...list('要你处理的', todo, x => x, lost.length ? '读到的里面没有要处理的' : '没有要处理的'),
    h('h2', {}, '现在'),
    to('people', `${folk.length} 个成员`, facts(`最近 7 天来过 ${folk.filter(lately(7)).length} 个`, `今天来过 ${folk.filter(lately(1)).length} 个`, `还没来过 ${folk.filter(u => !came(u)).length} 个`)),
    to('guilds', `${all.length} 个社区`, all.map(g => g.name).slice(0, 5).join('、')),
    to('server', '服务器', facts(now && calls && busyNow(now, calls), `硬盘${check.disk}`, `上次备份 ${check.backup}`))];
}

// ---------- 邀请 ----------
const linkOf = u => `${globalThis.bbSite || location.origin}/register?registration_url=${encodeURIComponent(u.id)}`;
// 复制出去就能直接发给朋友的一段话
const letter = u => [
  '来 BabaCom 玩，以后聊天开黑都在这。用电脑的 Chrome 或 Edge 打开，别在微信里直接点：', linkOf(u),
  [u.max_uses === 1 && '只能用一次', u.expires_at && `${new Date(u.expires_at).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })}到期`, '别转给别人。'].filter(Boolean).join('，'),
  `用户名和密码自己起，不用手机号和邮箱。${u.approval_required ? '注册完要等我同意才能进来。' : ''}进来后会问“以后忘了密码怎么办”，点“现在保存”，忘了密码要靠它。`,
  `以后登录打开 ${globalThis.bbSite || location.origin}`].join('\n');
const used = u => u.max_uses && u.use_count >= u.max_uses;
const late = u => u.expires_at && new Date(u.expires_at) < Date.now();
const uses = [[1, '一个人用'], [5, '5 个人用'], [25, '25 个人用'], [0, '不限人数']];
const lives = [[7, '7 天'], [1, '1 天'], [30, '30 天'], [0, '一直有效']];
const modes = {
  closed: ['拿到链接才能注册', '没有注册链接的人注册不了。'],
  approval: ['谁都能申请，要管理员同意', '知道网址的人都能申请，你在这一页点同意才进得来。'],
  open: ['谁都能注册', '知道网址的人都能直接注册，不用你同意。'],
};
async function invite() {
  const [config, mine, all, { pending_registrations: waiting }] = await Promise.all([admin('GET', '/instance/config'), api('GET', '/users/@me/guilds'), everyone(), admin('GET', '/instance/pending-registrations')]);
  const { urls, mode, admin_registration_urls_enabled: works } = config.registration;
  count('invite', waiting.length);
  const asking = (l, but) => waiting.some(w => w !== but && w.registration_url_id === l.id);
  const answer = (u, status, done) => async () => {
    await admin('PATCH', '/instance/pending-registrations/' + u.user_id, { status });
    // 链接用不了了，也没有别人在等，它带的社区邀请就该收走
    const l = urls.find(l => l.id === u.registration_url_id);
    if (l?.invite_code && (used(l) || late(l) || l.revoked_at) && !asking(l, u)) return unseat(l.invite_code).then(() => done, () => done + '，但链接带的社区邀请没删掉');
  };
  const from = u => urls.find(l => l.id === u.registration_url_id)?.label;
  const open = urls.filter(u => !u.revoked_at && !used(u) && !late(u)), done = urls.filter(u => !open.includes(u)).sort(by(u => -new Date(u.created_at)));
  // 等同意的和超过 7 天的链接，配的社区邀请不限时，链接过期了邀请还在
  const left = u => !u.revoked_at && u.invite_code && (u.approval_required || late(u) && !used(u) && new Date(u.expires_at) - new Date(u.created_at) > 7.1 * DAY);
  const revoke = u => async () => {
    await admin('DELETE', '/instance/registration-urls/' + u.id);
    if (u.invite_code) await unseat(u.invite_code).catch(() => { throw Object.assign(new Error('invite'), { words: '注册链接作废了，但它带的社区邀请没删掉，已有账号的人还能用。去聊天的社区设置里删' }); });
  };
  // 同意的时候要靠链接带的邀请把人加进社区，点的时候再看一眼有没有人在等
  const ending = (u, words) => async () => {
    const { pending_registrations: now } = await admin('GET', '/instance/pending-registrations');
    const n = u.invite_code ? now.filter(w => w.registration_url_id === u.id).length : 0;
    return words + (n ? `有 ${n} 个人用它申请了还没处理，最好先同意，不然同意了也要你再把人加进社区。` : '');
  };
  const joined = u => { const p = all.find(p => p.id === u.last_used_by_user_id); return `${p ? named(p) + ' ' : '已有人'}注册了，${when(u.last_used_at)}`; };
  const how = pick('怎么注册', Object.entries(modes).map(([k, [name]]) => [k, name]));
  how.value = mode;
  return [
    ...list('等你同意', waiting, u => row(named(u), facts(named(u) !== u.username && u.username, from(u) && `用的是给 ${from(u)} 的链接`, when(u.requested_at) + ' 申请'),
      change('拒绝', `${named(u)} 进不来，这个账号会删掉。`, '拒绝了', answer(u, 'rejected', '拒绝了')), change('同意', `${named(u)} 马上就能登录。`, '同意了', answer(u, 'approved', '同意了')))),
    ...linkForm(mine), ...await accountForm(),
    ...list('还能用的链接', open, u => row(u.label || '没写名字', facts(u.expires_at ? `${when(u.expires_at)} 前有效` : '一直有效', u.max_uses !== 1 && `${u.use_count} 人用过${u.max_uses ? `，最多 ${u.max_uses} 人` : ''}`, u.approval_required && '要管理员同意'), word('复制', () => copy(letter(u))),
      change('作废', ending(u, `${u.label || '这个人'} 点开也注册不了了。要再邀请就重新建一条。`), '作废了', revoke(u)))),
    ...list('以前的', done.filter((u, i) => i < 30 || left(u)), u => row(u.label || '没写名字', used(u) || u.last_used_at ? joined(u) : u.revoked_at ? '作废了' : '过期了，没人用', left(u) && change('作废', ending(u, '这条链接本来就不能注册了，这次把它带的社区邀请也删掉。'), '作废了', revoke(u)))),
    h('h2', {}, '怎么注册'), form(change('改', () => how.value !== mode && modes[how.value][1], '改好了', () => setUp({ registration: { mode: how.value } })), how),
      row('所有注册链接', small(works ? '能用' : '都停了，谁点开都注册不了', !works), works ? change('全部停用', '还没用的链接都注册不了，随时能再打开。', '都停了', () => setUp({ registration: { admin_registration_urls_enabled: false } }))
        : change('打开', '没作废、没过期的链接又能注册了。', '打开了', () => setUp({ registration: { admin_registration_urls_enabled: true } }))),
  ];
}
const setUp = patch => admin('PATCH', '/instance/config', patch);
// 平常只写个名字就能建，别的都有现成的，要改再点开
function linkForm(mine) {
  const name = field('写给谁', { placeholder: '写给谁，比如：小王', maxLength: 40 });
  const into = pick('注册后进哪个社区', mine.map(g => [g.id, g.name]), { hidden: mine.length < 2 }), many = pick('几个人用', uses), long = pick('多久有效', lives);
  const ask = pick('要不要管理员同意', [['', '注册完直接进来'], ['1', '注册后要管理员同意']]);
  const last = localStorage.getItem('admin-into'), home = () => mine.find(g => g.id === into.value);
  if (mine.some(g => g.id === last)) into.value = last;
  const make = change('生成邀请链接', () => +many.value === 1 || `谁拿到链接都能注册${+many.value ? `，最多 ${many.value} 个人` : '，不限人数'}。${home() ? `注册后进“${home().name}”。` : ''}${+long.value ? `${long.value} 天内有效` : '一直有效'}，随时可以作废。`, '建好了', async () => {
    const days = +long.value, code = home() && await seat(home(), +many.value, ask.value ? 0 : days);
    try {
      const { registration_url: u } = await admin('POST', '/instance/registration-urls', {
        label: name.value.trim(), approval_required: !!ask.value, ...(days && { expires_at: new Date(Date.now() + days * DAY).toISOString() }), ...(+many.value && { max_uses: +many.value }), ...(code && { invite_code: code }),
      });
      if (home()) localStorage.setItem('admin-into', into.value);
      fresh(linkOf(u), `给 ${u.label} 的注册链接`, '私下发给本人。复制的是一段能直接发的话，链接在里面。', letter(u));
    } catch (e) { if (code) await unseat(code).catch(() => {}); throw e; }
  });
  make.className = 'main';
  const brief = h('span', {}), more = h('details', {}, h('summary', {}, brief, h('u', {}, '修改')), h('div', { className: 'form' }, into, many, long, ask));
  (more.onchange = () => (brief.textContent = facts(+many.value ? `${many.value} 个人用` : '不限人数', +long.value ? `${long.value} 天内有效` : '一直有效', home() && `注册后进“${home().name}”`, ask.value && '要管理员同意')))();
  const all = form(make, name);
  all.append(more);
  return [h('h2', {}, '邀请新人'), all];
}
// 给注册链接配一个社区邀请。Fluxer 的邀请最长 7 天，更久的只能不限时，作废链接时一起删
async function seat(g, most, days) {
  const at = g.system_channel_id || (await api('GET', `/guilds/${g.id}/channels`)).filter(c => c.type === 0).sort(by(c => c.position))[0]?.id;
  return at && (await api('POST', `/channels/${at}/invites`, { max_age: days > 7 ? 0 : days * DAY / 1000, max_uses: most, unique: true })).code;
}
const unseat = code => admin('DELETE', '/invites/' + code).catch(e => { if (e.status !== 404) throw e; }); // 用掉了就已经没了
// 不会自己注册的人：替他建好账号，他点链接设个密码就能用
async function accountForm() {
  const all = await pages('guilds'), name = field('用户名', { placeholder: '用户名，登录时用', maxLength: 32 }), into = pick('进哪个社区', [...all.map(g => [g.id, g.name]), ['', '先不进社区']]);
  const last = localStorage.getItem('admin-into');
  if (all.some(g => g.id === last)) into.value = last;
  const make = change('建账号', () => `建一个叫 ${name.value.trim()} 的账号${into.value ? `，直接加进“${chosen(into)}”` : ''}。接着会给你一条设密码的链接，私下发给本人。`, '建好了', async () => {
    const { user: u, password_reset: { url, expires_at } } = await admin('POST', '/users', { username: name.value.trim() });
    const missed = into.value && await admin('PUT', `/guilds/${into.value}/members/${u.id}`).then(() => '', e => `没能加进社区（${why(e)}），去“成员”里再加一次。`);
    fresh(url, `给 ${u.username} 设密码的链接`, `私下发给本人，${when(expires_at)} 前点开。只显示这一次，过期了去“成员”里再建一条。${missed}`);
  });
  return [h('details', {}, h('summary', {}, '不会自己注册？替他建账号'), form(make, name, into))];
}

// 拉已有的人进社区，封禁和人数上限照样算
const join = (g, id) => admin('PUT', `/guilds/${g}/members/${id}?respect_bans=true`).catch(e => {
  if (e.status === 400 || e.status === 403) e.words = '没加进去。可能是在那里被封禁了、社区满了，或者对方进的社区太多了';
  throw e;
});

// ---------- 成员 ----------
const stopped = (u, days = 0) => new Date(u.temp_banned_until) - Date.now() > days * DAY;
const state = u => u.pending_deletion_at ? '等待删除' : stopped(u, 3650) ? '已停用' : stopped(u) ? `停用到 ${when(u.temp_banned_until)}` : '';
// Fluxer 一次最多给 200 个，不够就接着要
async function pages(kind, path = '/' + kind) {
  const all = [];
  for (;;) {
    const got = await admin('GET', `${path}?limit=200&offset=${all.length}`);
    all.push(...got[kind]);
    if (!got[kind].length || all.length >= got.total) return all;
  }
}
const everyone = async () => (await pages('users')).filter(u => !u.bot && !u.system);
// 替别人建账号时，Fluxer 会把建号的时刻记成来过
const came = u => u.last_active_at && (u.has_password || new Date(u.last_active_at) - born(u.id) > 6e4);
const kindsOf = { '所有人': () => true, '管理员': u => u.acls.length, '停用的': u => stopped(u), '等待删除的': u => u.pending_deletion_at, '还没来过的': u => !came(u) };
const orders = { '最近来过': u => -new Date(u.last_active_at || 0), '最新注册': u => -born(u.id), '名字': u => named(u).toLowerCase() };
let kind = '所有人', order = '最近来过', chosenOnes = null; // chosenOnes 是多选时选中的号码，没在多选就是 null
async function people() {
  const [folk, all] = await Promise.all([everyone(), pages('guilds')]);
  folk.forEach(keepUser);
  const found = h('div'), tray = h('div'), find = h('input', { id: 'find', type: 'search', placeholder: '找人', ariaLabel: '找人' });
  const only = pick('看哪些人', Object.keys(kindsOf).map(k => [k, `${k} ${folk.filter(kindsOf[k]).length}`])), sort = pick('怎么排', Object.keys(orders).map(k => [k, k]));
  only.value = kind;
  sort.value = order;
  const many = h('button', { type: 'button', className: 'word' }), picked = () => folk.filter(u => chosenOnes.has(u.id));
  const shown = () => { const q = find.value.trim().toLowerCase(); return folk.filter(u => kindsOf[kind](u) && (named(u) + ' ' + u.username).toLowerCase().includes(q)).sort(by(orders[order])); };
  const fill = () => {
    kind = only.value;
    order = sort.value;
    const hit = shown();
    found.replaceChildren(...hit.map(u => {
      const b = press(h('button', { type: 'button', className: 'row' + (state(u) ? ' gone' : '') }, userFace(u.id),
        lines(named(u), facts(named(u) !== u.username && u.username, u.acls.length && '管理员', order === '最新注册' ? `${when(born(u.id))} 注册` : came(u) ? when(u.last_active_at) + ' 来过' : '还没来过')), state(u) && small(state(u), true)),
        () => { if (!chosenOnes) return person(u); chosenOnes.delete(u.id) || chosenOnes.add(u.id); fill(); found.children[hit.indexOf(u)].focus(); });
      if (chosenOnes) b.ariaPressed = String(chosenOnes.has(u.id));
      return b;
    }));
    if (!hit.length) found.append(h('p', { className: 'empty' }, '没有这样的人'));
    many.textContent = chosenOnes ? '不选了' : '多选';
    tray.hidden = !chosenOnes;
    if (chosenOnes) sum.textContent = `选了 ${chosenOnes.size} 个人`;
  };
  const sum = h('b');
  // 确认框打开以后列表不会变，但重读以后有人可能已经不在了，所以动手前再数一遍
  const some = f => () => chosenOnes.size ? f(picked()) : say('先在下面点要选的人', true);
  const done = async (who, job) => { const said = await each(who, job); if (typeof said === 'string') chosenOnes = null; return said; };
  const into = pick('加进哪个社区', all.map(g => [g.id, g.name])), words = field('消息内容', { placeholder: '每个人收到一条系统私信', maxLength: 4000 });
  tray.append(h('div', { className: 'row' }, h('div', {}, sum), word('全选', () => { shown().forEach(u => chosenOnes.add(u.id)); fill(); }),
    change('退出所有设备', some(who => `${who.map(named).join('、')} 的手机、电脑和网页都要重新登录${who.some(u => u.id === me.id) ? '，包括你自己' : ''}。`), '', () => done(picked().sort(by(u => u.id === me.id ? 1 : 0)), u => admin('DELETE', `/users/${u.id}/sessions`)))),
    ...all.length ? [form(change('加进社区', some(who => `${who.map(named).join('、')} 马上进“${chosen(into)}”，已经在里面的不变。`), '', () => done(picked(), u => join(into.value, u.id))), into)] : [],
    form(change('发消息', some(who => `${who.map(named).join('、')} 会收到系统私信：“${words.value.trim()}”发出去收不回来。`), '发了', async () => { await admin('POST', '/system-dms', { content: words.value.trim(), user_ids: picked().map(u => u.id) }); chosenOnes = null; }), words));
  many.onclick = () => { chosenOnes = chosenOnes ? null : new Set(); fill(); };
  if (chosenOnes) chosenOnes = new Set(picked().map(u => u.id));
  find.oninput = only.onchange = sort.onchange = fill;
  fill();
  return [h('h2', {}, '成员'), h('div', { className: 'find' }, find, only, sort, many), tray, found];
}

const reasons = [[11, '骚扰别人'], [3, '刷屏、发广告'], [8, '诈骗'], [22, '冒充别人'], [10, '泄露别人隐私'], [23, '威胁别人'], [4, '搞破坏']];
const spans = [[24, '1 天'], [168, '7 天'], [720, '30 天'], [0, '一直停用']];
const one = async id => (await admin('GET', '/users/' + id)).users[0];
const chosen = s => s.selectedOptions[0].text;
// 删除、清空消息和解散都要说原因。犯规的 Fluxer 会记一份处理决定，并告诉对方
const causes = [['holder_request', '本人要求'], ['housekeeping', '不用了，清理'], ...reasons];
// 有几种处理没写说明 Fluxer 不收，没写就把原因当说明
const ruling = (code, statement = reasons.find(([c]) => c === +code)[1]) => ({ reason_code: +code, source: 'own_review', automation: 'none', statement });
const basis = cause => isNaN(cause) ? { type: cause } : { type: 'enforcement', decision: ruling(cause) };
const born = id => Number(BigInt(id) >> 22n) + 14200704e5; // 号码里带着注册时间
const looks = { avatar: '头像', banner: '横幅', global_name: '显示名', bio: '简介', pronouns: '称呼' };
const bonds = { friends: ['friend', '好友'], incoming_requests: ['incoming_request', '等本人答应的'], outgoing_requests: ['outgoing_request', '本人发出去的'] };
const rulings = { warning: '警告', suspension: '停用', temporary_suspension: '停用', permanent_suspension: '停用', account_closure: '删除账号', closure: '删除账号', feature_limit: '限制功能', profile_reset: '清掉资料', message_removal: '删消息', content_removal: '删消息' };
const limited = { direct_messages: '不能私信和加好友', reports: '不能举报', purchases: '不能购买' };
const outcomes = { lifted: '解除了', reversed: '撤销了，判错了', expired: '到期了', superseded: '换成了新的处理' };
async function person(u) {
  if (!u) throw Object.assign(new Error('gone'), { words: '这个账号已经没有了' });
  const lost = [], turn = ++opened, path = '/users/' + u.id, off = state(u), mine = u.id === me.id;
  const [{ guilds: homes }, { sessions }, all, keys, tied, { custom_status: mood }, { decisions }, { badges }, { applications: bots }, { entries: past }, folk] = await load(named(u), [admin('GET', path + '/guilds?with_counts=false'), admin('GET', path + '/sessions'), pages('guilds'),
    soft(lost, '通行密钥', [], admin('GET', path + '/webauthn-credentials')), soft(lost, '好友', {}, admin('GET', path + '/relationships')), soft(lost, '状态', {}, admin('GET', path + '/custom-status')), soft(lost, '处理记录', { decisions: null }, admin('GET', `/enforcement-decisions?review_queue=false&subject_type=user&subject_id=${u.id}`)), soft(lost, '徽章', { badges: [] }, admin('GET', '/badges?type=user')),
    soft(lost, '机器人', { applications: [] }, admin('GET', path + '/applications')), soft(lost, '改名记录', { entries: [] }, admin('GET', path + '/change-log?limit=20')), everyone()]);
  if (turn !== opened) return; // 等的时候又点了别人
  again = async () => { const now = await one(u.id); if (turn !== opened) return; now ? await person(now) : who.close(); };
  keepUser(u);
  const owned = homes.filter(g => g.owner_id === u.id), others = all.filter(g => !homes.some(x => x.id === g.id)), devices = sessions.filter(s => !s.deleted_at).sort(by(s => -new Date(s.approx_last_used_at)));
  const name = field('用户名', { value: u.username, maxLength: 32 }), into = pick('加进哪个社区', others.map(g => [g.id, g.name])), words = field('消息内容', { placeholder: '对方会收到一条系统私信', maxLength: 4000 });
  const call = id => { const f = folk.find(f => f.id === id); return f && named(f); };
  dialog(named(u), gaps(lost),
    h('div', { className: 'row' }, userFace(u.id), lines(named(u), facts(`用户名 ${u.username}`, `${when(born(u.id))} 注册`, came(u) ? `${when(u.last_active_at)} 来过` : '还没来过'), u.acls.length && small('管理员', !mine), off && small(off, true))),
    fold('登录',
      row('忘了密码', '建一条重设密码的链接，私下发给本人。', change('建链接', '谁拿到链接都能给这个账号设新密码，1 小时内有效。以前建的重设链接和本人存的恢复码马上作废。设好以后，已经登录的设备都要重新登录。', '建好了', async () => {
        const { url, expires_at } = await admin('POST', path + '/password-reset-link');
        fresh(url, `给 ${named(u)} 设密码的链接`, `私下发给本人，${when(expires_at)} 前有效。只显示这一次。`);
      })),
      u.authenticator_types?.length > 0 && row('两步验证', u.has_password ? '验证码的手机丢了，登不进来。' : '这个账号没有密码，关了就登不进来。先建条链接让本人设好密码。', u.has_password && change('关掉', `${named(u)} 以后只用密码就能登录。先确认是本人找你。`, '关掉了', () => admin('DELETE', path + '/mfa'))),
      ...keys.map(k => row(`通行密钥：${k.name || '没写名字'}`, facts(when(k.created_at) + ' 加的', k.last_used_at && `${when(k.last_used_at)} 用过`), (u.has_password || keys.length > 1) && change('删掉', `${named(u)} 不能再用这把钥匙登录。先确认是本人找你。`, '删掉了', () => admin('DELETE', `${path}/webauthn-credentials/${encodeURIComponent(k.id)}`)))),
      row('退出所有设备', small(devices.length ? devices.slice(0, 5).map(s => facts([s.client_os, s.client_platform].filter(Boolean).join(' ') || '不知道什么设备', s.client_location, s.client_ip, when(s.approx_last_used_at))).join('\n') : '手机丢了，或者怀疑被别人登录了。'),
        change('退出', `${mine ? '你' : named(u)}的手机、电脑和网页马上都要重新登录${mine ? '，这一页也是' : ''}。`, '都退出了', () => admin('DELETE', path + '/sessions'))),
      form(change('改用户名', () => name.value.trim() !== u.username && `以后要用 ${name.value.trim()} 登录，${u.username} 登不进去了。改好告诉本人。`, '改好了', () => admin('PATCH', path + '/username', { username: name.value.trim() })), name)),
    !mine && fold('发消息', form(change('发', () => `${named(u)} 会收到系统私信：“${words.value.trim()}”发出去收不回来，对方也回不了。`, '发了', () => admin('POST', '/system-dms', { content: words.value.trim(), user_ids: [u.id] })), words)),
    fold('社区',
      homes.map(g => row(g.name, g.owner_id === u.id ? '社区主人' : '', g.owner_id !== u.id && change('移出', `${named(u)} 看不到“${g.name}”了，以后有邀请还能再进。`, '移出了', () => admin('DELETE', `/guilds/${g.id}/members/${u.id}`)))),
      others.length > 0 && form(change('加进社区', () => `${named(u)} 马上进“${chosen(into)}”，不用邀请。在那里被封禁过的要先解封。`, '加进去了', () => join(into.value, u.id)), into)),
    fold('资料', profile(u, path, mood, lost.includes('状态'))),
    !lost.includes('徽章') && fold('徽章', badgesOf(badges, u.badge_ids, ids => admin('PATCH', path + '/badges', { badge_ids: ids }), named(u))),
    fold('好友', Object.entries(bonds).flatMap(([k, [category, label]]) => (tied[k] || []).map(t => {
      const their = call(t.target_user_id) || t.target && named(t.target) || '已删除的账号';
      return row(their, facts(label, when(t.since)), change('删掉', category === 'friend' ? `${named(u)} 和 ${their} 不再是好友。` : `${named(u)} 和 ${their} 之间的好友申请收回。`, '删掉了', () => admin('DELETE', `${path}/relationships/${t.target_user_id}?category=${category}`)));
    }))),
    bots.length > 0 && fold('机器人', bots.map(b => row(b.name, b.id))),
    past.length > 0 && fold('改名记录', past.map(p => row(looks[p.field] || { username: '用户名', fluxer_tag: '用户名' }[p.field] || p.field, facts(`${p.old_value || '空'} 改成 ${p.new_value || '空'}`, when(p.event_at))))),
    decisions?.length > 0 && fold('处理记录', decisions.map(d => ruled(d, u, call))),
    plain(u) && !u.pending_deletion_at && fold('违规', ...penalties(u, path, off, decisions)),
    !mine && u.acls.length > 0 && fold('管理权限', row('取消管理权限', `${named(u)} 现在能管这个站。`, change('取消', `${named(u)} 不再是管理员，账号照常用。`, '取消了', () => admin('PUT', path + '/acls', { acls: [] })))),
    plain(u) && fold('删除', ...removal(u, path, owned)),
  );
}
// 不合适的头像、名字、简介：清掉以后变回默认的
function profile(u, path, mood, unread) {
  const set = Object.entries(looks).filter(([k]) => u[k]), text = typeof mood === 'string' ? mood : mood?.text || mood?.emoji_name, has = [...set, ...mood ? [['status', '状态']] : []];
  const about = facts(u.pronouns, u.bio, text && `状态：${text}`);
  if (!has.length) return [h('p', { className: 'empty' }, unread ? '没读到状态，别的都没填' : '没填资料，用的是默认头像')];
  const which = pick('清掉哪一样', has), cause = pick('原因', causes);
  return [about && row('写了什么', about), form(change('清掉', () => `${named(u)} 的${chosen(which)}变回空的，找不回来，本人能再设。`, '清掉了',
    () => which.value === 'status' ? admin('DELETE', path + '/custom-status', { basis: basis(cause.value) }, chosen(cause)) : admin('DELETE', path + '/profile-fields', { fields: [which.value], basis: basis(cause.value) }, chosen(cause))), which, cause)];
}
// 徽章：成员和社区共用。save 收到的是改完以后全部的徽章
function badgesOf(badges, ids, save, name) {
  const have = badges.filter(b => ids.includes(b.id)), rest = badges.filter(b => !ids.includes(b.id)), give = pick('给哪个徽章', rest.map(b => [b.id, b.name]));
  if (!badges.length) return [h('p', { className: 'empty' }, '还没有徽章，去“设置”里建')];
  return [...have.map(b => row(b.name, b.description, badge(b), change('收回', `${name} 的资料上不再显示“${b.name}”。`, '收回了', () => save(ids.filter(id => id !== b.id))))),
    rest.length > 0 && form(change('给', () => `“${chosen(give)}”会显示在 ${name} 的名字旁边。`, '给了', () => save([...ids, give.value])), give)];
}
// 图片地址写死了网址，本页只许读同一个网址的图，所以只留路径
const badge = b => h('img', { className: 'badge', src: new URL(b.asset_url).pathname, alt: '' });
function ruled(d, u, call) {
  const live = d.status === 'active' && !d.expired && !d.replaced, because = reasons.find(([c]) => c === d.reason_code)?.[1];
  const title = d.kind === 'feature_limit' ? limited[d.limit] : rulings[d.kind] || d.kind.replaceAll('_', ' ');
  return row(title, small(facts(when(d.created_at), because, d.statement !== because && d.statement, d.ends_at && `到 ${when(d.ends_at)}`, d.end_outcome ? outcomes[d.end_outcome] : d.expired && '到期了', call(d.decided_by) && `${call(d.decided_by)} 处理的`)),
    live && !['suspension', 'closure'].some(k => d.kind.includes(k)) && change('撤销', `${title}这次处理算判错了，${d.kind === 'feature_limit' ? '限制马上解除' : '已经清掉的东西回不来'}。${named(u)} 会收到通知。`, '撤销了', () => admin('POST', `/enforcement-decisions/${d.decision_id}/end`, { outcome: 'reversed' }, `撤销对 ${named(u)} 的处理`)));
}
function penalties(u, path, off, decisions) {
  if (off) return [row('恢复账号', '消息和好友都还在。', change('恢复', `${named(u)} 马上就能重新登录。`, '恢复了', () => u.enforcement_decision_id ? lift(u) : admin('DELETE', path + '/ban', null, `恢复 ${named(u)}`)))];
  const reason = pick('原因', reasons), long = pick('多久', spans), words = field('给对方的说明', { placeholder: '说明原因，对方会看到', maxLength: 500 });
  const decision = () => ruling(reason.value, words.value.trim());
  const warn = change('只警告', `${named(u)} 会收到系统消息，看到原因和你写的说明。账号照常用。`, '警告了', () => admin('POST', path + '/warnings', { decision: decision() }, chosen(reason)));
  const stop = change('停用', () => `${named(u)} 马上退出，${+long.value ? chosen(long) + '内' : '恢复之前'}不能登录。消息都还在。`, '停用了', () => admin('PUT', path + '/ban', { duration_hours: +long.value, decision: decision() }, chosen(reason)));
  const f = form(stop, reason, long, words);
  warn.onclick = (go => () => f.reportValidity() && go())(warn.onclick);
  f.append(warn);
  // 账号照常用，只关掉一样功能。Fluxer 只让刷屏和诈骗的人停私信
  const limit = (key, about, effect, options) => {
    if (!decisions) return row(limited[key], '没读到现在有没有限制，等一下再打开看');
    const on = decisions.find(d => d.limit === key && d.status === 'active' && !d.expired && !d.replaced);
    if (on) return row(limited[key], small(facts(when(on.created_at) + ' 开始', on.ends_at && `到 ${when(on.ends_at)}`), true), change('解除', `${named(u)} 又能正常用了。`, '解除了', () => admin('POST', `/enforcement-decisions/${on.decision_id}/end`, { outcome: 'lifted' }, `解除 ${named(u)} 的限制`)));
    const cause = pick('原因', options);
    return h('div', { className: 'row' }, lines(limited[key], about), options.length > 1 && cause, change('限制', effect, '限制了', () => admin('PUT', path + '/feature-limits', { limit: key, decision: ruling(cause.value) }, chosen(cause))));
  };
  return [f,
    limit('direct_messages', '到处私信发广告、骗人的。', `${named(u)} 不能私信别人，也不能加好友，社区里照常说话。你解除之前一直有效。`, reasons.filter(([c]) => [3, 8].includes(c)))];
}
// 停用和因犯规删除时，Fluxer 会记一份处理决定，恢复就是结束那份决定
const lift = u => admin('POST', `/enforcement-decisions/${u.enforcement_decision_id}/end`, { outcome: 'lifted' }, `恢复 ${named(u)}`);
function removal(u, path, owned) {
  const cause = pick('原因', causes), date = pick('什么时候删', [[14, '14 天后'], [30, '30 天后'], [0, '马上']]);
  const wipe = pick('原因', causes);
  const messages = form(change('清空消息', async () => {
    const { message_count: n } = await admin('DELETE', path + '/messages?dry_run=true', { basis: { type: 'housekeeping' } });
    return n ? `${named(u)} 在频道和私聊里发过的 ${n} 条消息全部删掉，找不回来。账号还在。` : say('没有消息可删');
  }, '开始删了，消息多的话要等几分钟', () => admin('DELETE', path + '/messages?dry_run=false', { basis: basis(wipe.value) }, chosen(wipe)), u.username), wipe);
  if (u.pending_deletion_at) return [row('取消删除', `${when(u.pending_deletion_at)} 删掉，在那之前可以取消。`, change('取消删除', `${named(u)} 的账号留着，能重新登录。`, '取消了',
    () => u.enforcement_decision_id ? lift(u) : admin('DELETE', path + '/deletion', { expected_pending_deletion_at: u.pending_deletion_at }, `取消删除 ${named(u)}`))), messages];
  // Fluxer 会照删不误，留下没有主人的社区
  if (owned.length) return [row('删除账号', `${named(u)} 是“${owned.map(g => g.name).join('”“')}”的主人。先去“社区”里换个主人，才能删。`), messages];
  const remove = change('删除账号', () => `${named(u)} 马上退出${isNaN(cause.value) && +date.value ? '' : '，不能登录'}。${+date.value ? `${date.value} 天后账号彻底删掉，在那之前可以取消${isNaN(cause.value) ? '，他自己重新登录也会取消' : ''}。` : '账号马上删掉，找不回来。'}发过的消息会留着，要清掉就先点“清空消息”。${isNaN(cause.value) ? '' : '因为违规删的，他的邮箱可能以后不能再注册，针对他的举报也可能一起结掉。'}`, '等着删了', async () => {
    if (u.enforcement_decision_id && isNaN(cause.value)) throw Object.assign(new Error('held'), { words: '这个账号因为违规停用着。先恢复再删，或者选一条违规原因' });
    await admin('PUT', path + '/deletion', { days_until_deletion: +date.value || 14, immediate: !+date.value, basis: basis(cause.value) }, chosen(cause));
    if (+date.value) return;
    who.close(); // 账号正在删，再读就读不全了
    return '开始删了，过一会儿名单里就没有了';
  }, u.username);
  return [messages, form(remove, cause, date)];
}
who.addEventListener('close', () => { opened++; document.body.append(toast); });
made.addEventListener('close', () => { made.replaceChildren(); (who.open ? who : document.body).append(toast); });

// ---------- 社区 ----------
async function communities() {
  const [all, folk] = await Promise.all([pages('guilds'), everyone()]), name = field('新社区的名字', { placeholder: '新社区的名字', maxLength: 100 });
  const owner = g => { const u = folk.find(u => u.id === g.owner_id); return u ? `主人是 ${named(u)}` : '没有主人'; };
  return [...list('社区', all.sort(by(g => -g.member_count)), g => press(h('button', { type: 'button', className: 'row' }, face(g.id, g.name, g.icon && `icons/${g.id}/${g.icon}`), lines(g.name, facts(`${g.member_count} 人`, owner(g)))), () => community(g.id, g.name)), '还没有社区'),
    h('h2', {}, '建社区'), form(change('建社区', () => `建一个叫“${name.value.trim()}”的社区，主人是你，自带一个文字频道和一个语音频道。`, '建好了', () => api('POST', '/guilds', { name: name.value.trim() })), name)];
}
// 社区自己的记录，号码和 Discord 一样。不在这里面的显示号码
const acts = { 1: '改了社区设置', 10: '建了频道', 11: '改了频道', 12: '删了频道', 13: '加了频道权限', 14: '改了频道权限', 15: '删了频道权限', 20: '移出了成员', 21: '清理了不活跃的成员', 22: '封禁了成员', 23: '解封了成员', 24: '改了成员', 25: '改了成员的身份组', 26: '把人挪到别的语音', 27: '让人断开了语音', 28: '加了机器人',
  30: '建了身份组', 31: '改了身份组', 32: '删了身份组', 40: '建了邀请', 41: '改了邀请', 42: '删了邀请', 50: '建了网络钩子', 51: '改了网络钩子', 52: '删了网络钩子', 60: '加了表情', 61: '改了表情', 62: '删了表情', 72: '删了消息', 73: '批量删了消息', 74: '置顶了消息', 75: '取消了置顶', 90: '加了贴纸', 91: '改了贴纸', 92: '删了贴纸' };
async function community(id, title) {
  const lost = [], turn = ++opened, path = '/guilds/' + id;
  const [{ guild: g }, members, all, bans, invites, { emojis }, { stickers }, { audit_log_entries: past }, { badges }] = await load(title, [admin('GET', path), pages('members', path + '/members'), everyone(),
    api('GET', path + '/bans').catch(() => null), api('GET', path + '/invites').catch(() => null), // 管理接口不给这两份名单，只能用你自己在那个社区里的权限读
    soft(lost, '表情', { emojis: [] }, admin('GET', path + '/emojis')), soft(lost, '贴纸', { stickers: [] }, admin('GET', path + '/stickers')), soft(lost, '谁改过什么', { audit_log_entries: [] }, admin('GET', path + '/audit-logs?limit=50')), soft(lost, '徽章', { badges: [] }, admin('GET', '/badges?type=guild'))]);
  if (turn !== opened) return;
  if (!g) return who.close();
  again = () => community(id, title);
  // 社区这边给的用户名是 Fluxer 编的代号，真名要从全站名单里找。机器人不在名单里，就用给的
  const real = u => all.find(a => a.id === u.id) || u, call = id => { const u = all.find(u => u.id === id) || members.find(m => m.user.id === id)?.user; return u && named(u); };
  const everybody = members.map(m => ({ ...real(m.user), m })), inside = everybody.filter(u => u.id !== g.owner_id), outside = all.filter(u => !members.some(m => m.user.id === u.id) && !bans?.some(b => b.user.id === u.id) && !state(u));
  everybody.forEach(keepUser);
  const name = field('社区名', { value: g.name, maxLength: 100 }), member = pick('成员', inside.map(u => [u.id, named(u) + (u.m.nick ? `（${u.m.nick}）` : '')])), strangers = all.filter(u => !members.some(m => m.user.id === u.id)), freed = pick('解封谁', strangers.map(u => [u.id, named(u)])), guest = pick('加谁', outside.map(u => [u.id, named(u)])), cause = pick('原因', causes.filter(([v]) => v !== 'housekeeping'));
  const to = (kind, id = member.value) => `${path}/${kind}/${id}`, picked = () => inside.find(u => u.id === member.value);
  const pause = (label, days) => change(label, days ? `${days} 天内谁都不能用邀请进来，注册链接带的邀请也不行。已经停得更久的不会变短。` : '在这里停的邀请又能用了。', '', async () => {
    const { status, invites_paused_until: end } = await admin('POST', path + '/invite-pause', { until: days ? new Date(Date.now() + days * DAY).toISOString() : null });
    if (status === 'ineligible') throw Object.assign(new Error(status), { words: '这个社区不能暂停邀请' });
    if (end) return `邀请停到 ${when(end)}`;
    const now = await admin('GET', path).catch(() => null);
    return !now ? '在这里停的取消了' : now.guild?.features.includes('INVITES_DISABLED') ? '这个社区自己的设置里关着邀请，要在聊天的社区设置里打开' : '邀请能用';
  });
  const empty = words => h('p', { className: 'empty' }, words), calm = pick('新来的人收到哪些通知', [[0, '所有消息都通知'], [1, '只有 @ 我才通知']]);
  calm.value = g.default_message_notifications;
  const art = Object.entries({ icon: '头像', banner: '横幅', splash: '邀请背景' }).filter(([k]) => g[k]), pic = pick('清掉哪张图', art);
  const asset = (a, what) => row(a.name, `${call(a.creator_id) || '不知道谁'} 加的${what}`, h('img', { className: 'badge', src: new URL(a.media_url, location.href).pathname, alt: '' }), change('删掉', `大家都用不了“${a.name}”了，以前发过的也看不到图。`, '删掉了', () => admin('DELETE', path + '/assets', { ids: [a.id] })));
  dialog(g.name, gaps(lost),
    h('div', { className: 'row' }, face(g.id, g.name, g.icon && `icons/${g.id}/${g.icon}`), lines(g.name, facts(`${g.member_count} 人`, `${g.channels.length} 个频道`, `${when(born(g.id))} 建的`, call(g.owner_id) ? `主人是 ${call(g.owner_id)}` : '没有主人'))),
    fold('成员',
      inside.length > 0 && h('div', { className: 'form' }, member,
        word('看这个人', async () => person(await one(member.value))),
        change('移出', () => picked().id === me.id ? say('这是你自己', true) : `${named(picked())} 看不到这个社区了，以后有邀请还能再进。`, '移出了', () => admin('DELETE', to('members'))),
        change('封禁', () => picked().id === me.id ? say('这是你自己', true) : `${named(picked())} 移出社区，有邀请也进不来。以前的消息留着，别的社区不受影响。`, '封禁了', () => admin('PUT', to('bans'), { delete_message_days: 0 })),
        change('清掉昵称', () => picked().m.nick ? `${named(picked())} 在这个社区里的昵称“${picked().m.nick}”去掉，显示原来的名字。` : say('没有另起昵称', true), '清掉了', () => admin('DELETE', to('members') + '/profile-fields', { fields: ['nick'], basis: { type: 'holder_request' } }, '清掉昵称')),
        change('设为主人', () => picked().bot ? say('机器人不能当主人', true) : `“${g.name}”以后归 ${named(picked())} 管，原来的主人只剩自己的身份组。`, '换好了', () => admin('PATCH', path, { new_owner_id: member.value }))),
      outside.length > 0 && form(change('加进来', () => `${chosen(guest)} 马上进这个社区，不用邀请。${bans ? '' : '封禁过的人要先解封。'}`, '加进来了', () => join(id, guest.value)), guest),
      outside.length > 1 && row('把所有人都加进来', `还有 ${outside.length} 个人不在里面。`, change('全加进来', `${outside.map(named).join('、')} 马上进这个社区。`, '', () => each(outside, u => join(id, u.id))))),
    fold('封禁名单', bans ? bans.length ? bans.map(b => row(named(real(b.user)), b.reason, change('解封', `${named(real(b.user))} 有邀请就能再进来。`, '解封了', () => admin('DELETE', to('bans', b.user.id))))) : empty('没有封禁的人')
      : [empty('你在这个社区里没有封禁权限，看不到名单，但能解封。'), strangers.length > 0 && form(change('解封', () => `${chosen(freed)} 要是在这里被封禁了，有邀请就能再进来。`, '解封了', () => admin('DELETE', to('bans', freed.value))), freed)]),
    fold('邀请', invites ? invites.length ? invites.map(v => row(v.code, facts(v.inviter && `${named(real(v.inviter))} 建的`, v.channel?.name && `进 #${v.channel.name}`, `${v.uses || 0} 人用过${v.max_uses ? `，最多 ${v.max_uses} 人` : ''}`, v.expires_at ? `${when(v.expires_at)} 前有效` : '一直有效'),
      change('删掉', '点开这条邀请的人进不来了。有注册链接带着它的话，用那条链接注册的人也进不了这个社区。', '删掉了', () => unseat(v.code)))) : empty('没有还能用的邀请')
      : empty('你在这个社区里没有管理邀请的权限，看不到。')),
    fold('设置',
      form(change('改名', () => name.value.trim() !== g.name && `所有人看到的名字都变成“${name.value.trim()}”。`, '改好了', () => admin('PATCH', path, { name: name.value.trim() })), name),
      form(change('改通知', () => +calm.value !== g.default_message_notifications && '没自己改过通知的人都会跟着变。', '改好了', () => admin('PATCH', path, { default_message_notifications: +calm.value })), calm),
      art.length > 0 && form(change('清掉', () => `“${g.name}”的${chosen(pic)}去掉，要再传一张才有。`, '清掉了', () => admin('PATCH', path, { fields: [pic.value] })), pic),
      row('暂停邀请', '有人乱发邀请，或者来了一群捣乱的。', pause('停 1 天', 1), pause('停 7 天', 7), pause('恢复', 0)),
      row('重新加载', '有人看到的频道或成员不对时试试。', change('重新加载', '在里面的人会闪一下，消息不受影响。', '重新加载了', () => admin('POST', path + '/reloads')))),
    badges.length > 0 && fold('徽章', badgesOf(badges, g.badge_ids || [], ids => admin('PATCH', path, { badge_ids: ids }), `“${g.name}”`)),
    fold('表情和贴纸', emojis.map(e => asset(e, '表情')), stickers.map(s => asset(s, '贴纸'))),
    fold('谁改过什么', past.map(p => row(acts[p.action_type] || `改动 ${p.action_type}`, facts(call(p.user_id), when(born(p.id)))))),
    fold('解散', form(change('解散社区', `“${g.name}”的频道和消息马上全部删掉，找不回来。`, '解散了', async () => { await admin('DELETE', path, { basis: basis(cause.value) }, chosen(cause)); who.close(); }, g.name), cause)),
  );
}

// ---------- 举报 ----------
const kinds = ['消息', '成员', '社区'];
const grounds = {
  harassment: '骚扰', hate_speech: '仇恨言论', violent_content: '暴力内容', spam: '刷屏、广告', spam_account: '刷屏、广告', nsfw_violation: '成人内容', illegal_activity: '违法的事', doxxing: '泄露隐私', self_harm: '自残、轻生', child_safety: '伤害未成年人',
  malicious_links: '有害链接', malware_distribution: '传播病毒', impersonation: '冒充别人', underage_user: '年龄太小', inappropriate_profile: '资料不合适', extremist_community: '极端内容', raid_coordination: '组织捣乱', other: '其他',
};
async function reports() {
  const [{ reports: now }, { reports: old }] = await Promise.all([admin('GET', '/reports?status=pending&limit=50'), admin('GET', '/reports?status=resolved&limit=10')]);
  count('reports', now.length);
  // 被举报的原话只有单条查询才给
  await Promise.all(now.map(async r => Object.assign(r, await admin('GET', '/reports/' + r.report_id).catch(e => { if (e.status === 401) throw e; return { unread: true }; }))));
  const target = r => r.reported_user_global_name || r.reported_user_username || r.reported_guild_name || '不知道是谁';
  const said = r => { const m = r.message_context?.find(m => m.id === r.reported_message_id); return m && (m.content || '（图片或文件）'); };
  const end = (r, resolution, outcome) => admin('PATCH', '/reports/' + r.report_id, { status: 'resolved', resolution, outcome });
  const told = words => `${words}，举报的人会收到一条系统消息。改不回来。`;
  const line = (r, ...acts) => h('div', { className: 'row' }, lines(`${target(r)}（${kinds[r.report_type]}）`, said(r) && h('q', {}, said(r)), r.unread && small('原话没读到，等一下再打开看', true), r.additional_info && `说明：${r.additional_info}`,
    facts(grounds[r.category] || r.reason_label || r.category, `${r.reporter_global_name || r.reporter_username || '匿名'} 举报`, when(r.reported_at))), ...acts);
  return [
    ...list('等你处理', now, r => line(r,
      r.reported_user_id && word('看这个人', async () => person(await one(r.reported_user_id))),
      r.reported_message_id && r.reported_channel_id && change('删消息', told('这条消息删掉，谁都看不到了'), '消息删了', async () => {
        await admin('DELETE', `/channels/${r.reported_channel_id}/messages/${r.reported_message_id}`, { basis: { type: 'housekeeping' } }, '删被举报的消息'); // 不用在那个社区里，已经没了也算删了
        await end(r, 'actioned', 'removed');
      }),
      change('没问题', told('没有违规'), '记为没问题', () => end(r, 'no_violation')),
      change('处理过了', told('已经处理'), '记为处理过了', () => end(r, 'actioned', 'action_taken'))), '没有新的举报'),
    ...list('最近处理过的', old, r => line(r)),
  ];
}
// 标签上的数字
function count(name, n) { const b = $(`.tabs a[href="#${name}"] b`); b.textContent = n; b.hidden = !n; }

// ---------- 服务器 ----------
const places = { default: '首尔', europe: '斯德哥尔摩' }, place = s => places[s.region_id] || s.region_id;
const size = mb => mb < 1024 ? mb + ' MB' : (mb / 1024).toFixed(1) + ' GB';
const jobs = { queued: '排队中', running: '正在做', deadletter: '失败了', succeeded: '做完了' };
const tasks = { sendSystemDm: '发系统私信', refreshSearchIndex: '重建搜索', bulkAddGuildMembers: '批量加人进社区', deleteUserMessages: '清空消息', deleteUserMessagesByIds: '删消息', userProcessPendingDeletion: '删除账号', userProcessPendingDeletions: '删除到期的账号', deleteExtensionUserData: '清掉已删账号的数据' };
async function server() {
  const [{ regions }, calls, now, { notice }, { jobs: busy }, { jobs: failed }, check, keys] = await Promise.all([admin('GET', '/voice/regions?include_servers=true'), admin('GET', '/gateway/voice-state-counts'), admin('GET', '/gateway/stats'), admin('GET', '/instance/config'),
    admin('GET', '/jobs/active'), admin('GET', '/jobs?status=deadletter&max_lookback_days=7&limit=10'), health(), admin('GET', '/api-keys')]);
  const all = regions.flatMap(r => r.servers), taking = all.filter(s => s.is_active && !s.draining && s.health.status !== 'down');
  return [
    h('h2', {}, '网站'),
    row('自动检查', small(check.fault || check.fine, check.fault)), row('现在', busyNow(now, calls)), row('硬盘', check.disk), row('上次备份', check.backup), row('小程序存档', check.apps),
    ...list('语音服务器', all, s => {
      const n = calls.servers.find(c => c.server_id === s.server_id)?.voice_state_count || 0, up = s.health.status, name = place(s);
      const set = patch => () => admin('PATCH', `/voice/regions/${s.region_id}/servers/${s.server_id}`, patch), most = field('最多几个人', { type: 'number', min: 1, max: 1000, value: s.soft_connection_limit || '', placeholder: '最多几个人' });
      return h('div', {}, row(name, small(facts(!s.is_active ? '关着' : up === 'down' ? '连不上' : s.draining ? '不接新通话' : up === 'up' ? '正常' : '还没检查', `${n} 人在用`, s.soft_connection_limit && `满 ${s.soft_connection_limit} 人后新通话去别处`), up === 'down' && s.is_active),
        s.is_active && (s.draining ? change('接新通话', `新通话又会用${name}这台。`, '开始接新通话', set({ draining: false }))
          : taking.some(t => t !== s) && change('暂停', '新通话都去别的服务器，正在打的不会断。', '不接新通话了', set({ draining: true })))),
        all.length > 1 && form(change('限人数', () => `${name}这台满 ${most.value} 人以后，新通话先去别的服务器。正在打的不会断，别处也满了还是会用它。`, '改好了', () => set({ soft_connection_limit: +most.value })()), most, s.soft_connection_limit && change('不限', `${name}这台不再按人数分流。`, '不限了', set({ soft_connection_limit: null }))));
    }),
    ...notices(notice),
    ...list('后台任务', [...busy, ...failed], j => row(tasks[j.task_type] || j.task_type, small(facts(jobs[j.status] || j.status, j.progress_total > 0 && `${j.progress_current}/${j.progress_total}`, j.error_message, when(j.started_at || j.created_at)), j.status === 'deadletter'),
      j.status !== 'deadletter' && !j.cancel_requested && change('取消', '做了一半的不会退回去。', '', async () => (await admin('PUT', `/jobs/${j.job_id}/cancellation`)).cancelled ? '让它停了，手上这一步做完就停' : ['没停成，可能已经做完了', true])), '没有在做的，最近 7 天也没有失败的'),
    h('h2', {}, '修东西'),
    row('重新加载所有社区', '好几个人都看到不对的频道或成员时用。', change('重新加载', '所有人会闪一下，消息不受影响。正在打的电话可能要重连。', '', async () => `${(await admin('POST', '/gateway/reloads', { guild_ids: [] })).count} 个社区重新加载了`)),
    row('重建搜索', '消息、成员或社区搜不到时用。', change('重建', '后台慢慢做，做完之前可能搜不全。', '开始重建了，在“后台任务”里看进度', () => admin('POST', '/search/indexes/all/refreshes', {}))),
    ...list('接口密钥', keys, k => row(k.name || '没写名字', small(facts(when(k.created_at) + ' 建的', k.last_used_at && `${when(k.last_used_at)} 用过`), true), change('撤掉', '用这个密钥的程序马上连不上了。', '撤掉了', () => admin('DELETE', '/api-keys/' + (k.key_id || k.id))))),
    h('h2', {}, '更多'),
    row('重启、备份、升级', '要登录服务器才能做，网页上没有这个权限，免得账号被盗连服务器一起丢。'),
    row('官方管理后台', '存储、登录方式这些不常用的设置都在那边，也只有你能进。', h('a', { className: 'link', href: (globalThis.bbSite || '') + '/admin', target: '_blank', rel: 'noopener' }, '打开')),
  ];
}
function notices(notice) {
  const text = field('公告内容', { placeholder: '比如：今晚 11 点维护，大约 10 分钟', maxLength: 1000 }), long = pick('挂多久', [[2, '2 小时'], [24, '1 天'], [168, '7 天'], [0, '一直挂着']]), words = field('消息内容', { placeholder: '每个人都会收到一条私信', maxLength: 4000 });
  return [h('h2', {}, '通知大家'),
    notice && row('正在挂的横条', facts(notice.message, notice.ends_at && `${when(notice.ends_at)} 撤下`), change('撤下', '大家马上就看不到了。', '撤下了', () => setUp({ notice: { message: null } }))),
    form(change('挂横条', () => `每个人的聊天界面顶上都会出现这句话${+long.value ? `，${chosen(long)}后自己消失` : '，直到你撤下'}${notice ? '。现在挂着的会换掉' : ''}。`, '挂上了', () => setUp({ notice: { message: text.value.trim(), ends_at: +long.value ? new Date(Date.now() + long.value * 3600e3).toISOString() : null } })), text, long),
    form(change('发给所有人', () => `每个成员都会收到一条系统私信：“${words.value.trim()}”发出去收不回来。`, '开始发了', () => admin('POST', '/system-dms', { content: words.value.trim(), all_users: true })), words)];
}
const span = s => s >= 86400 ? `${Math.floor(s / 86400)} 天` : s >= 3600 ? `${Math.floor(s / 3600)} 小时` : `${Math.max(1, Math.floor(s / 60))} 分钟`;

// ---------- 设置 ----------
const MB = 1048576;
// 名字、几档可选、怎么念。现在的值不在档位里也会列出来
const caps = {
  max_attachment_file_size: ['一个文件最大', [10, 25, 50, 100, 250, 500, 1000, 2000].map(n => n * MB), n => size(Math.round(n / MB))],
  max_attachments_per_message: ['一条消息带几个文件', [1, 5, 10], n => n + ' 个'],
  max_message_length: ['一条消息最长', [1000, 2000, 4000, 8000], n => n + ' 字'],
  max_voice_message_duration: ['语音消息最长', [60, 300, 600, 1200], n => n / 60 + ' 分钟'],
  max_screen_share_resolution: ['屏幕共享最清楚', [720, 1080, 1440, 2160], n => n + 'p'],
  max_screen_share_frame_rate: ['屏幕共享最流畅', [30, 60, 120], n => n + ' 帧'],
  max_camera_resolution: ['摄像头最清楚', [720, 1080], n => n + 'p'],
  max_guilds: ['一个人进几个社区', [10, 50, 100, 200], n => n + ' 个'],
};
const walls = { phrase: ['句子', '带这句话的消息发不出去。', '不让说的话'], 'url-domain': ['网址', '带这个网址的消息发不出去，它下面的子网址也算。', '比如 example.com'], ip: ['网络地址', '从这个地址上网的人都打不开这个站。同一个 WiFi、同一个公司的人用的是同一个地址，别把自己也拦在外面。', '比如 203.0.113.7'] };
const pull = file => new Promise((done, no) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => no(Object.assign(new Error('file'), { words: '这张图读不出来' })); r.readAsDataURL(file); });
const upload = label => h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', ariaLabel: label, required: true });
async function photo(input) {
  if (input.files[0].size > 8 * MB) throw Object.assign(new Error('big'), { words: '图片太大，换一张 8 MB 以内的' });
  return pull(input.files[0]);
}
async function settings() {
  const [{ policy, app_public: { branding } }, { limit_config: limits }, { badges }, ...walled] = await Promise.all([admin('GET', '/instance/config'), admin('GET', '/limit-config'), admin('GET', '/badges'), ...Object.keys(walls).map(k => admin('GET', `/blocklists/${k}/entries?limit=100`))]);
  const base = limits.rules.find(r => r.id === 'default').limits;
  const title = field('站点名字', { value: branding.product_name, maxLength: 64 }), icon = upload('站点图标'), art = upload('徽章图片'), tag = field('徽章名字', { placeholder: '徽章名字，比如：元老', maxLength: 64 }), about = field('徽章说明', { placeholder: '说明，可以不写', maxLength: 200, required: false, pattern: '.*' }), type = pick('给谁用', [['user', '给成员用'], ['guild', '给社区用']]);
  const wall = pick('拦什么', Object.entries(walls).map(([k, [name]]) => [k, name])), what = field('要拦的内容', { maxLength: 200 }), long = pick('拦多久', [[24, '1 天'], [168, '7 天'], [720, '30 天'], [8760, '一年']]);
  wall.onchange = () => { what.placeholder = walls[wall.value][2]; long.hidden = wall.value !== 'ip'; };
  wall.onchange();
  const flip = (name, on, about, off, patch) => row(name, on ? '开着' : '关着', change(on ? '关掉' : '打开', on ? off : about, on ? '关掉了' : '打开了', () => setUp({ policy: patch(!on) })));
  // 整份限制一起交，所以改之前重读一遍，免得把别处刚改的盖掉
  const cap = async (key, value) => {
    const { limit_config: now } = await admin('GET', '/limit-config');
    now.rules.find(r => r.id === 'default').limits[key] = value;
    await admin('PUT', '/limit-config', { limit_config: now });
  };
  return [
    h('h2', {}, '站点'),
    form(change('改名字', () => title.value.trim() !== branding.product_name && `登录页、浏览器标签和系统消息里都显示“${title.value.trim()}”。大家刷新以后才看到。`, '改好了', () => setUp({ app_public: { branding: { product_name: title.value.trim() } } })), title),
    form(change('换图标', '浏览器标签和登录页都换成这张图，最好是正方形。大家刷新以后才看到。', '换好了', async () => admin('POST', '/instance/config/branding-assets', { kind: 'icon', image: await photo(icon) })), icon, branding.icon_url && change('用回原来的', '图标换回 Fluxer 自带的。', '换回来了', () => admin('POST', '/instance/config/branding-assets', { kind: 'icon', image: null }))),
    h('h2', {}, '开关'),
    // Fluxer 重新打开私信后会锁住，再关要带上解锁
    flip('私信', !policy.direct_messages_disabled, '大家又能一对一聊天了。', '大家不能一对一聊天，只能在社区里说话。以前的私信还在。', on => ({ direct_messages_disabled: !on, ...(!on && { direct_messages_locked: false }), friends_disabled: policy.friends_disabled })),
    flip('加好友', !policy.friends_disabled, '大家又能互相加好友了。', '谁都不能再加好友，已经是好友的不变。', on => ({ friends_disabled: !on })),
    flip('谁都能建社区', policy.guild_create_access, '每个人都能自己建社区。', '只有你能建社区，已经有的不变。', on => ({ guild_create_access: on })),
    h('h2', {}, '上限'),
    ...Object.entries(caps).filter(([k]) => base[k] != null).map(([k, [name, steps, read]]) => {
      const s = pick(name, [...new Set([...steps, base[k]])].sort((a, b) => a - b).map(n => [n, read(n)]));
      s.value = base[k];
      return row(name, '', s, change('改', () => +s.value !== base[k] && `${name}改成 ${chosen(s)}，对所有人都算。${/screen|camera/.test(k) && +s.value > base[k] ? '调高了更吃网速和服务器流量，国内的朋友可能会卡。' : k === 'max_attachment_file_size' && +s.value > base[k] ? '大文件更占存储。' : ''}`, '改好了', () => cap(k, +s.value)));
    }),
    ...list('徽章', badges, b => row(b.name, facts(b.type === 'guild' ? '给社区用' : '给成员用', b.description), badge(b), change('删掉', `有“${b.name}”的都会没掉。`, '删掉了', () => admin('DELETE', '/badges/' + b.id))), '还没有徽章'),
    form(change('建徽章', () => `建一个叫“${tag.value.trim()}”的徽章，建好以后去“${chosen(type).includes('社区') ? '社区' : '成员'}”里给。`, '建好了', async () => admin('POST', '/badges', { type: type.value, name: tag.value.trim(), ...(about.value.trim() && { description: about.value.trim() }), image: await photo(art) })), tag, about, type, art),
    ...list('拦住的', walled.flatMap(({ items }, i) => items.map(x => ({ ...x, kind: Object.keys(walls)[i] }))), x => row(x.value, facts(walls[x.kind][0], x.expires_at && `到 ${when(x.expires_at)}`), change('放开', `不再拦“${x.value}”。`, '放开了', () => admin('DELETE', `/blocklists/${x.kind}/entries/${encodeURIComponent(x.value)}`))), '什么都没拦'),
    form(change('拦住', () => `“${what.value.trim()}”：${walls[wall.value][1]}`, '拦住了', () => { const v = what.value.trim(); return admin('POST', `/blocklists/${wall.value}/entries`, wall.value === 'ip' ? { ip: v, duration_hours: +long.value } : wall.value === 'phrase' ? { phrase: v } : { domain: v }); }), wall, what, long),
  ];
}

// ---------- 记录 ----------
const did = {
  create_registration_url: '建了注册链接', update_instance_config: '改了站点设置', upload_branding_asset: '换了站点图片', create_badge: '建了徽章', rename_registration_url: '改了注册链接的名字', revoke_registration_url: '作废了注册链接', remove_registration_url: '删了注册链接',
  create_user: '建了账号', create_password_reset_link: '建了重设密码的链接', send_password_reset: '发了重设密码的邮件', terminate_sessions: '退出了所有设备', change_username: '改了用户名',
  temp_ban: '停用了账号', unban: '恢复了账号', end_enforcement_decision: '结束了一次处理', schedule_deletion: '安排了删除账号', cancel_deletion: '取消了删除账号', warn_user: '发了警告', disable_mfa: '关了两步验证', set_acls: '改了管理权限',
  resolve_report: '处理了举报', delete_message: '删了消息', kick_member: '移出了社区', ban_member: '在社区里封禁了', unban_member: '在社区里解封了', force_add_to_guild: '加进了社区', delete_invite: '删了邀请', update_guild: '改了社区',
  approve_registration: '同意了注册', reject_registration: '拒绝了注册', update_name: '改了社区名', transfer_ownership: '换了社区主人', pause_guild_invites: '暂停或恢复了社区邀请', delete_guild: '解散了社区', reload_guild: '重新加载了社区', delete_all_user_messages: '清空了消息', delete_all_user_messages_dry_run: '数了有多少条消息', cancel_job: '取消了后台任务',
  update_voice_server: '改了语音服务器', create_voice_server: '加了语音服务器', delete_voice_server: '删了语音服务器', update_voice_region: '改了语音地区', create_voice_region: '加了语音地区', 'system_dm.send': '发了系统通知',
  delete_webauthn_credential: '删了通行密钥', clear_fields: '清掉了资料', clear_custom_status: '清掉了状态', clear_member_fields: '清掉了社区昵称', limit_features: '限制了功能', remove_relationship: '删了好友', update_user_badges: '改了成员的徽章', update_guild_badges: '改了社区的徽章', delete_badge: '删了徽章', update_limit_config: '改了上限',
  update_settings: '改了社区设置', purge_guild_emoji_asset: '删了表情', purge_guild_sticker_asset: '删了贴纸', auto_resolve_reports_on_deletion: '顺带结掉了举报', update_badge: '改了徽章', reorder_badges: '排了徽章', revoke_admin_access: '取消了管理权限', reload_guilds: '重新加载了所有社区', create_admin_api_key: '建了接口密钥', revoke_admin_api_key: '撤掉了接口密钥', queue_refresh_index: '重建了搜索', queue_bulk_job: '安排了后台任务',
  ban_ip: '拦了网络地址', unban_ip: '放开了网络地址', ban_phrase: '拦了句子', unban_phrase: '放开了句子', ban_url_domain: '拦了网址', unban_url_domain: '放开了网址', update_restrictions: '改了账号的限制',
}; // 不在这里面的显示原名
let about = ''; // 只看关于谁的
async function log() {
  const [everybody, homes] = await Promise.all([everyone(), pages('guilds')]), folk = everybody.sort(by(u => named(u).toLowerCase())), box = h('div'), more = h('button', { type: 'button', className: 'word' }, '再往前看');
  const which = pick('只看关于谁的', [['', '所有记录'], ...folk.map(u => [u.id, `关于 ${named(u)} 的`])]);
  which.value = folk.some(u => u.id === about) ? about : '';
  const target = l => ['user', 'guild_member', 'message_deletion'].includes(l.target_type) ? l.target_id !== '0' && (l.target_user || l.related_users?.[l.target_id]) : folk.find(u => u.id === l.metadata?.subject_id);
  const where = l => { const id = l.target_type === 'guild' ? l.target_id : l.metadata?.guild_id; return id && `社区“${homes.find(g => g.id === id)?.name || '已经解散了'}”`; };
  let seen = 0;
  const next = async fresh => {
    if (fresh) seen = 0;
    const id = which.value, { logs } = await admin('GET', `/audit-logs?access=write&limit=100&offset=${seen}${id && `&target_id=${id}`}`);
    if (id !== which.value) return; // 等的时候又换了人
    seen += logs.length;
    const rows = logs.map(l => row(did[l.action] || l.action.replaceAll('_', ' '), facts(target(l) && `对 ${named(target(l))}`, where(l), l.metadata?.new_name && `改成“${l.metadata.new_name}”`, l.metadata?.ip || l.metadata?.phrase || l.metadata?.domain, l.audit_log_reason, l.admin_user && `${named(l.admin_user)} 操作`, when(l.created_at))));
    fresh ? box.replaceChildren(...rows) : box.append(...rows);
    if (!seen) box.append(h('p', { className: 'empty' }, '还没有记录'));
    more.hidden = logs.length < 100;
  };
  press(more, () => next());
  which.onchange = () => { about = which.value; next(true).catch(e => say(why(e), true)); };
  await next(true);
  return [h('h2', {}, '你改过什么'), h('div', { className: 'find' }, which), box, more];
}

// ---------- 切换和登录 ----------
const tabs = { home, invite, people, guilds: communities, reports, server, settings, log };
const tab = () => { const name = location.hash.slice(1); return Object.hasOwn(tabs, name) ? name : 'home'; };
let turn = 0;
async function show(name) {
  const mine = ++turn;
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.hash !== '#' + name) { a.removeAttribute('aria-current'); continue; }
    a.setAttribute('aria-current', 'page');
    a.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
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
const shut = () => { opened++; [who, box].forEach(d => d.close()); };
addEventListener('hashchange', () => { shut(); go(); });
const back = () => $('a.link[href="/"]').click(); // 和右上角的“回到聊天”一样。在设置里打开时，settings.js 接住它，只关设置
async function start(rejected) {
  shut();
  await signIn(rejected, () => note('先登录', '登录', openLogin));
  try {
    ({ user: me } = await admin('GET', '/users/@me'));
  } catch (e) {
    return e.status === 401 ? start(token) : e.status === 403 ? note('这一页只有站长能用', '回到聊天', back) : note('没读到', '再试', () => start());
  }
  if (!me.acls.includes('*')) return note('这一页只有站长能用', '回到聊天', back);
  await go();
  if (!['home', 'reports'].includes(tab())) admin('GET', '/reports?status=pending&limit=50').then(r => count('reports', r.reports.length), () => {});
  if (!['home', 'invite'].includes(tab())) admin('GET', '/instance/pending-registrations').then(r => count('invite', r.pending_registrations.length), () => {});
}
start();
