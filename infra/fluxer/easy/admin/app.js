// 管理页：把管理员常用的几件事放在一页，直接调 Fluxer 官方的管理接口。
// 用的是你在聊天里的登录，页面里没有任何密钥。权限由服务器把关，这一页只是把你没权限的按钮藏起来。
const DAY = 864e5, view = $('main'), who = $('#who'), box = $('#ask'), made = $('#made'), toast = $('#toast');
const admin = (method, path, body, why) => api(method, '/admin' + path, body, why && { 'X-Audit-Log-Reason': encodeURIComponent(why) });
const small = (words, bad) => h('small', { className: bad ? 'bad' : '' }, words);
const lines = (title, ...about) => h('div', {}, h('b', {}, title), ...about.filter(Boolean).map(s => typeof s === 'string' ? small(s) : s));
const row = (title, about, ...acts) => h('div', { className: 'row' }, lines(title, about), ...acts);
const facts = (...words) => words.filter(Boolean).join(' · ');
// 标题和下面的每一行。空的不显示，写了 empty 就显示那句话
const list = (title, items, draw, empty) => items.length || empty ? [h('h2', {}, title), ...items.map(draw), !items.length && h('p', { className: 'empty' }, empty)] : [];
const field = (label, props) => h('input', { ariaLabel: label, required: true, pattern: '.*\\S.*', autocomplete: 'off', ...props });
const pick = (label, options, props) => h('select', { ariaLabel: label, ...props }, ...options.map(([value, name]) => h('option', { value }, name)));
const named = u => u.global_name || u.username;

// ---------- 权限 ----------
const can = (...acls) => me.acls.includes('*') || acls.every(a => me.acls.includes(a));
// 没权限读的就当是空的，别的照常显示
const read = (acl, path, empty) => can(acl) ? admin('GET', path) : empty;
// 对方有你没有的权限时，改他的登录会被 Fluxer 拒绝
const over = u => u.acls.every(a => can(a));
// 停用、警告、删除这几样 Fluxer 不拦，这里拦：不能对自己，也不能对管理员，要先取消他的权限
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
    try { await job(); } catch (e) { e.status || console.error(e); e.status === 401 ? start(token) : say(why(e), true); }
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
// 会改东西的按钮都走这里：先说后果，确认了才做，重读一遍再说结果。job 可以交回一句更准的结果
const change = (label, effect, done, job, typed) => word(label, async () => {
  const words = effect.call ? await effect() : effect;
  if (!words || !await sure(words, label, typed)) return;
  const said = await job();
  let but = '';
  try {
    if (who.open) await again();
    await show(tab());
  } catch { but = '，但这一页没刷新'; }
  say((typeof said === 'string' ? said : done) + but, but);
});
// 弹窗：again 重读同一个人或同一个社区。内容一段一段收着，一次只开一段，重画以后还开着原来那段
let again, opened = 0, part;
function dialog(title, ...kids) {
  who.replaceChildren(...kids.flat().filter(Boolean), h('footer', {}, word('关掉', () => who.close())));
  who.ariaLabel = title;
  const parts = [...who.querySelectorAll('details')];
  (parts.find(d => d.dataset.part === part) || parts[0])?.setAttribute('open', '');
  who.open || who.showModal();
}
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
  try { await navigator.clipboard.writeText(words); say('复制好了'); } catch { say('没能自动复制，长按链接自己复制', true); }
}
// 刚建好的链接单独弹出来，一拿到就显示。有的只给一次，不能跟着后面的页面一起换掉
function fresh(url, title, words) {
  const text = h('input', { value: url, readOnly: true, ariaLabel: '链接', onfocus: () => text.select() });
  const kids = [h('b', {}, title), h('div', { className: 'fresh' }, text, h('button', { type: 'button', className: 'main', onclick: () => copy(url) }, '复制')), h('p', { className: 'cap' }, words)];
  if (made.open) return made.querySelector('footer').before(...kids); // 前一条可能还没复制，新的排在它下面
  made.replaceChildren(...kids, h('footer', {}, word('关掉', () => made.close())));
  made.ariaLabel = title;
  made.showModal();
}

// ---------- 邀请 ----------
const linkOf = u => `${location.origin}/register?registration_url=${encodeURIComponent(u.id)}`;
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
  const [config, mine, all, { pending_registrations: waiting }] = await Promise.all([read('instance:config:view', '/instance/config'), api('GET', '/users/@me/guilds'), can('user:lookup') ? everyone() : [], read('registration:review', '/instance/pending-registrations', { pending_registrations: [] })]);
  const { urls, mode, admin_registration_urls_enabled: works } = config?.registration || { urls: [] };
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
    const { pending_registrations: now } = await read('registration:review', '/instance/pending-registrations', { pending_registrations: [] });
    const n = u.invite_code ? now.filter(w => w.registration_url_id === u.id).length : 0;
    return words + (n ? `有 ${n} 个人用它申请了还没处理，最好先同意，不然同意了也要你再把人加进社区。` : '');
  };
  const joined = u => { const p = all.find(p => p.id === u.last_used_by_user_id); return `${p ? named(p) + ' ' : '已有人'}注册了，${when(u.last_used_at)}`; };
  const edit = can('instance:config:view', 'instance:config:update');
  const how = pick('怎么注册', Object.entries(modes).map(([k, [name]]) => [k, name]));
  if (mode) how.value = mode;
  return [
    ...list('等你同意', waiting, u => row(named(u), facts(named(u) !== u.username && u.username, from(u) && `用的是给 ${from(u)} 的链接`, when(u.requested_at) + ' 申请'),
      change('拒绝', `${named(u)} 进不来，这个账号会删掉。`, '拒绝了', answer(u, 'rejected', '拒绝了')), change('同意', `${named(u)} 马上就能登录。`, '同意了', answer(u, 'approved', '同意了')))),
    ...edit ? linkForm(mine) : [], ...can('*') ? await accountForm() : [],
    ...list('还能用的链接', open, u => row(u.label || '没写名字', facts(u.expires_at ? `${when(u.expires_at)} 前有效` : '一直有效', u.max_uses !== 1 && `${u.use_count} 人用过${u.max_uses ? `，最多 ${u.max_uses} 人` : ''}`, u.approval_required && '要管理员同意'), word('复制', () => copy(linkOf(u))),
      edit && change('作废', ending(u, `${u.label || '这个人'} 点开也注册不了了。要再邀请就重新建一条。`), '作废了', revoke(u)))),
    ...list('以前的', done.filter((u, i) => i < 30 || left(u)), u => row(u.label || '没写名字', used(u) || u.last_used_at ? joined(u) : u.revoked_at ? '作废了' : '过期了，没人用', edit && left(u) && change('作废', ending(u, '这条链接本来就不能注册了，这次把它带的社区邀请也删掉。'), '作废了', revoke(u)))),
    ...edit ? [h('h2', {}, '怎么注册'), form(change('改', () => how.value !== mode && modes[how.value][1], '改好了', () => setUp({ registration: { mode: how.value } })), how),
      row('所有注册链接', small(works ? '能用' : '都停了，谁点开都注册不了', !works), works ? change('全部停用', '还没用的链接都注册不了，随时能再打开。', '都停了', () => setUp({ registration: { admin_registration_urls_enabled: false } }))
        : change('打开', '没作废、没过期的链接又能注册了。', '打开了', () => setUp({ registration: { admin_registration_urls_enabled: true } })))] : [],
  ];
}
const setUp = patch => admin('PATCH', '/instance/config', patch);
function linkForm(mine) {
  const name = field('写给谁', { placeholder: '写给谁，比如：小王', maxLength: 40 });
  const into = pick('注册后进哪个社区', mine.map(g => [g.id, g.name]), { hidden: mine.length < 2 }), many = pick('几个人用', uses), long = pick('多久有效', lives);
  const ask = pick('要不要管理员同意', [['', '注册完直接进来'], ['1', '注册后要管理员同意']], { hidden: !can('registration:review') });
  const last = localStorage.getItem('admin-into'), home = () => mine.find(g => g.id === into.value);
  if (mine.some(g => g.id === last)) into.value = last;
  const make = change('建链接', () => `谁拿到链接都能注册${+many.value === 1 ? '一个账号，只能用一次' : +many.value ? `，最多 ${many.value} 个人` : '，不限人数'}。${home() ? `注册后进“${home().name}”。` : ''}${+long.value ? `${long.value} 天内有效` : '一直有效'}，随时可以作废。`, '建好了', async () => {
    const days = +long.value, code = home() && await seat(home(), +many.value, ask.value ? 0 : days);
    try {
      const { registration_url: u } = await admin('POST', '/instance/registration-urls', {
        label: name.value.trim(), approval_required: !!ask.value, ...(days && { expires_at: new Date(Date.now() + days * DAY).toISOString() }), ...(+many.value && { max_uses: +many.value }), ...(code && { invite_code: code }),
      });
      if (home()) localStorage.setItem('admin-into', into.value);
      fresh(linkOf(u), `给 ${u.label} 的注册链接`, '私下发给本人。用户名自己起，密码至少 8 位。');
    } catch (e) { if (code) await unseat(code).catch(() => {}); throw e; }
  });
  make.className = 'main';
  return [h('h2', {}, '邀请新人'), form(make, name, into, many, long, ask)];
}
// 给注册链接配一个社区邀请。Fluxer 的邀请最长 7 天，更久的只能不限时，作废链接时一起删
async function seat(g, most, days) {
  const at = g.system_channel_id || (await api('GET', `/guilds/${g.id}/channels`)).filter(c => c.type === 0).sort(by(c => c.position))[0]?.id;
  return at && (await api('POST', `/channels/${at}/invites`, { max_age: days > 7 ? 0 : days * DAY / 1000, max_uses: most, unique: true })).code;
}
const unseat = code => (can('invite:delete') ? admin('DELETE', '/invites/' + code) : api('DELETE', '/invites/' + code)).catch(e => { if (e.status !== 404) throw e; }); // 用掉了就已经没了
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
  return [h('h2', {}, '替别人建账号'), form(make, name, into)];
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
let kind = '所有人';
async function people() {
  const folk = (await everyone()).sort(by(u => -new Date(u.last_active_at || 0)));
  folk.forEach(keepUser);
  const found = h('div'), find = h('input', { id: 'find', type: 'search', placeholder: '找人', ariaLabel: '找人' });
  const only = pick('看哪些人', Object.keys(kindsOf).map(k => [k, `${k} ${folk.filter(kindsOf[k]).length}`]));
  only.value = kind;
  const fill = () => {
    kind = only.value;
    const q = find.value.trim().toLowerCase(), hit = folk.filter(u => kindsOf[kind](u) && (named(u) + ' ' + u.username).toLowerCase().includes(q));
    found.replaceChildren(...hit.map(u => press(h('button', { type: 'button', className: 'row' + (state(u) ? ' gone' : '') }, userFace(u.id),
      lines(named(u), facts(named(u) !== u.username && u.username, u.acls.length && '管理员', came(u) ? when(u.last_active_at) + ' 来过' : '还没来过')), state(u) && small(state(u), true)), () => person(u))));
    if (!hit.length) found.append(h('p', { className: 'empty' }, '没有这样的人'));
  };
  find.oninput = only.onchange = fill;
  fill();
  return [h('h2', {}, '成员'), h('div', { className: 'find' }, find, only), found];
}

const reasons = [[11, '骚扰别人'], [3, '刷屏、发广告'], [8, '诈骗'], [22, '冒充别人'], [10, '泄露别人隐私'], [23, '威胁别人'], [4, '搞破坏']];
const spans = [[24, '1 天'], [168, '7 天'], [720, '30 天'], [0, '一直停用']];
const one = async id => (await admin('GET', '/users/' + id)).users[0];
const chosen = s => s.selectedOptions[0].text;
// 删除、清空消息和解散都要说原因。犯规的 Fluxer 会记一份处理决定，并告诉对方
const causes = [['holder_request', '本人要求'], ['housekeeping', '不用了，清理'], ...reasons];
const ruling = (code, statement) => ({ reason_code: +code, source: 'own_review', automation: 'none', ...(statement && { statement }) });
const basis = cause => isNaN(cause) ? { type: cause } : { type: 'enforcement', decision: ruling(cause) };
const ranks = {
  '': ['不是管理员', []],
  // 建注册链接和改站点设置是同一项权限，拿到它几乎什么都能改，所以不给帮手
  helper: ['帮手', ['admin:authenticate', 'registration:review', 'user:lookup', 'user:list:guilds', 'user:list:sessions', 'user:create:password_reset_link', 'user:update:flags', 'user:temp_ban', 'enforcement:view', 'guild:lookup', 'guild:list:members', 'guild:force_add_member', 'report:view', 'report:resolve']],
  full: ['全部权限', ['*']],
};
const effects = { '': '这一页就打不开了。', helper: '能同意注册、重设密码、停用成员、把人加进社区、处理举报。不能建注册链接、删账号、改设置。', full: '和你一样什么都能做，包括删账号、改设置、取消别人的权限。' };
const rankOf = u => Object.keys(ranks).find(k => ranks[k][1].length === u.acls.length && ranks[k][1].every(a => u.acls.includes(a)));
const born = id => Number(BigInt(id) >> 22n) + 14200704e5; // 号码里带着注册时间
async function person(u) {
  const turn = ++opened, path = '/users/' + u.id, off = state(u), mine = u.id === me.id;
  const [{ guilds: homes }, { sessions }, all] = await Promise.all([read('user:list:guilds', path + '/guilds?with_counts=false', { guilds: [] }), read('user:list:sessions', path + '/sessions', { sessions: [] }), can('guild:lookup') ? pages('guilds') : []]);
  if (turn !== opened) return; // 等的时候又点了别人
  again = async () => { const now = await one(u.id); if (turn !== opened) return; now ? await person(now) : who.close(); };
  keepUser(u);
  const owned = homes.filter(g => g.owner_id === u.id), others = all.filter(g => !homes.some(x => x.id === g.id)), devices = sessions.filter(s => !s.deleted_at).sort(by(s => -new Date(s.approx_last_used_at)));
  const name = field('用户名', { value: u.username, maxLength: 32 }), into = pick('加进哪个社区', others.map(g => [g.id, g.name]));
  const rank = rankOf(u), role = pick('权限', [...Object.entries(ranks).filter(([, [, acls]]) => can(...acls)).map(([k, [label]]) => [k, label]), ...(rank == null ? [['custom', '自定义']] : [])]);
  role.value = rank ?? 'custom';
  dialog(named(u),
    h('div', { className: 'row' }, userFace(u.id), lines(named(u), facts(`用户名 ${u.username}`, `${when(born(u.id))} 注册`), u.acls.length && small(rank ? ranks[rank][0] === '帮手' ? '管理员（帮手）' : '管理员（全部权限）' : '管理员（自定义权限）'), off && small(off, true))),
    fold('登录',
      can('user:create:password_reset_link') && over(u) && row('忘了密码', '建一条重设密码的链接，私下发给本人。', change('建链接', '谁拿到链接都能给这个账号设新密码，1 小时内有效。以前建的重设链接和本人存的恢复码马上作废。设好以后，已经登录的设备都要重新登录。', '建好了', async () => {
        const { url, expires_at } = await admin('POST', path + '/password-reset-link');
        fresh(url, `给 ${named(u)} 设密码的链接`, `私下发给本人，${when(expires_at)} 前有效。只显示这一次。`);
      })),
      can('user:update:mfa') && over(u) && u.authenticator_types?.length > 0 && row('两步验证', u.has_password ? '验证码的手机丢了，登不进来。' : '这个账号没有密码，关了就登不进来。先建条链接让本人设好密码。', u.has_password && change('关掉', `${named(u)} 以后只用密码就能登录。先确认是本人找你。`, '关掉了', () => admin('DELETE', path + '/mfa'))),
      can('user:update:flags') && row('退出所有设备', small(devices.length ? devices.slice(0, 5).map(s => facts([s.client_os, s.client_platform].filter(Boolean).join(' '), when(s.approx_last_used_at))).join('\n') : '手机丢了，或者怀疑被别人登录了。'),
        change('退出', `${mine ? '你' : named(u)}的手机、电脑和网页马上都要重新登录${mine ? '，这一页也是' : ''}。`, '都退出了', () => admin('DELETE', path + '/sessions'))),
      can('user:update:username') && over(u) && form(change('改用户名', () => name.value.trim() !== u.username && `以后要用 ${name.value.trim()} 登录，${u.username} 登不进去了。改好告诉本人。`, '改好了', () => admin('PATCH', path + '/username', { username: name.value.trim() })), name)),
    fold('社区',
      homes.map(g => row(g.name, g.owner_id === u.id ? '社区主人' : '', g.owner_id !== u.id && can('guild:kick_member') && change('移出', `${named(u)} 看不到“${g.name}”了，以后有邀请还能再进。`, '移出了', () => admin('DELETE', `/guilds/${g.id}/members/${u.id}`)))),
      others.length > 0 && can('guild:force_add_member', 'user:list:guilds') && form(change('加进社区', () => `${named(u)} 马上进“${chosen(into)}”，不用邀请。在那里被封禁过的要先解封。`, '加进去了', () => join(into.value, u.id)), into)),
    can('acl:set:user') && !mine && over(u) && fold('管理权限', form(change('改权限', () => role.value !== (rank ?? 'custom') && effects[role.value], '改好了', () => admin('PUT', path + '/acls', { acls: ranks[role.value][1] })), role)),
    plain(u) && !u.pending_deletion_at && fold('违规', ...penalties(u, path, off)),
    plain(u) && fold('删除', ...removal(u, path, owned)),
  );
}
function penalties(u, path, off) {
  const reason = pick('原因', reasons), long = pick('多久', spans), words = field('给对方的说明', { placeholder: '说明原因，对方会看到', maxLength: 500 });
  if (off) return [can('user:temp_ban') && (!u.enforcement_decision_id || can('enforcement:view')) && row('恢复账号', '消息和好友都还在。', change('恢复', `${named(u)} 马上就能重新登录。`, '恢复了', () => u.enforcement_decision_id ? lift(u) : admin('DELETE', path + '/ban', null, `恢复 ${named(u)}`)))];
  const warn = can('user:update:flags') && change('只警告', `${named(u)} 会收到系统消息，看到原因和你写的说明。账号照常用。`, '警告了', () => admin('POST', path + '/warnings', { decision: ruling(reason.value, words.value.trim()) }, chosen(reason)));
  const stop = can('user:temp_ban') && change('停用', () => `${named(u)} 马上退出，${+long.value ? chosen(long) + '内' : '恢复之前'}不能登录。消息都还在。`, '停用了', () => admin('PUT', path + '/ban', { duration_hours: +long.value, decision: ruling(reason.value, words.value.trim()) }, chosen(reason)));
  if (!warn && !stop) return [];
  const f = form(stop || warn, reason, stop && long, words);
  if (warn && stop) { warn.onclick = (go => () => f.reportValidity() && go())(warn.onclick); f.append(warn); }
  return [f];
}
// 停用和因犯规删除时，Fluxer 会记一份处理决定，恢复就是结束那份决定
const lift = u => admin('POST', `/enforcement-decisions/${u.enforcement_decision_id}/end`, { outcome: 'lifted' }, `恢复 ${named(u)}`);
function removal(u, path, owned) {
  const cause = pick('原因', causes), date = pick('什么时候删', [[14, '14 天后'], [30, '30 天后'], [0, '马上']]);
  const wipe = pick('原因', causes);
  const messages = can('message:delete_all') && form(change('清空消息', async () => {
    const { message_count: n } = await admin('DELETE', path + '/messages?dry_run=true', { basis: { type: 'housekeeping' } });
    return n ? `${named(u)} 在频道和私聊里发过的 ${n} 条消息全部删掉，找不回来。账号还在。` : say('没有消息可删');
  }, '开始删了，消息多的话要等几分钟', () => admin('DELETE', path + '/messages?dry_run=false', { basis: basis(wipe.value) }, chosen(wipe)), u.username), wipe);
  if (!can('user:delete', 'user:list:guilds')) return [messages];
  if (u.pending_deletion_at) return [row('取消删除', `${when(u.pending_deletion_at)} 删掉，在那之前可以取消。`, (!u.enforcement_decision_id || can('enforcement:view')) && change('取消删除', `${named(u)} 的账号留着，能重新登录。`, '取消了',
    () => u.enforcement_decision_id ? lift(u) : admin('DELETE', path + '/deletion', { expected_pending_deletion_at: u.pending_deletion_at }, `取消删除 ${named(u)}`))), messages];
  // Fluxer 会照删不误，留下没有主人的社区
  if (owned.length) return [row('删除账号', `${named(u)} 是“${owned.map(g => g.name).join('”“')}”的主人。先去“社区”里换个主人，才能删。`), messages];
  const remove = change('删除账号', () => `${named(u)} 马上退出，不能登录。${+date.value ? `${date.value} 天后账号彻底删掉，在那之前可以取消。` : '账号马上删掉，找不回来。'}发过的消息会留着，要清掉就先点“清空消息”。`, '好了', () => {
    if (u.enforcement_decision_id && isNaN(cause.value)) throw Object.assign(new Error('held'), { words: '这个账号因为违规停用着。先恢复再删，或者选一条违规原因' });
    return admin('PUT', path + '/deletion', { days_until_deletion: +date.value || 14, immediate: !+date.value, basis: basis(cause.value) }, chosen(cause));
  }, u.username);
  return [messages, form(remove, cause, date)];
}
who.addEventListener('close', () => { opened++; document.body.append(toast); });
made.addEventListener('close', () => { made.replaceChildren(); (who.open ? who : document.body).append(toast); });

// ---------- 社区 ----------
async function communities() {
  const all = (await pages('guilds')).sort(by(g => -g.member_count));
  return list('社区', all, g => press(h('button', { type: 'button', className: 'row' }, face(g.id, g.name, g.icon && `icons/${g.id}/${g.icon}`), lines(g.name, facts(`${g.member_count} 人`, `主人是 ${g.owner_global_name || g.owner_username || '（没有主人）'}`))), () => community(g.id)), '还没有社区');
}
async function community(id) {
  const turn = ++opened, path = '/guilds/' + id;
  const [{ guild: g }, members, all, bans] = await Promise.all([admin('GET', path), can('guild:list:members') ? pages('members', path + '/members') : [], can('guild:force_add_member', 'user:lookup') ? everyone() : [],
    api('GET', path + '/bans').catch(() => null)]); // 管理接口不给封禁名单，只能用你自己在那个社区里的权限读
  if (turn !== opened) return;
  if (!g) return who.close();
  again = () => community(id);
  members.forEach(m => keepUser(m.user));
  const inside = members.map(m => m.user).filter(u => u.id !== g.owner_id), outside = all.filter(u => !members.some(m => m.user.id === u.id) && !bans?.some(b => b.user.id === u.id) && !state(u));
  const name = field('社区名', { value: g.name, maxLength: 100 }), member = pick('成员', inside.map(u => [u.id, named(u)])), guest = pick('加谁', outside.map(u => [u.id, named(u)])), cause = pick('原因', causes.filter(([v]) => v !== 'housekeeping'));
  const to = (kind, id = member.value) => `${path}/${kind}/${id}`, picked = () => inside.find(u => u.id === member.value);
  const pause = (label, days) => change(label, days ? `${days} 天内谁都不能用邀请进来，注册链接带的邀请也不行。已经停得更久的不会变短。` : '在这里停的邀请又能用了。', '', async () => {
    const { status, invites_paused_until: end } = await admin('POST', path + '/invite-pause', { until: days ? new Date(Date.now() + days * DAY).toISOString() : null });
    if (status === 'ineligible') throw Object.assign(new Error(status), { words: '这个社区不能暂停邀请' });
    if (end) return `邀请停到 ${when(end)}`;
    const now = await admin('GET', path).catch(() => null);
    return !now ? '在这里停的取消了' : now.guild?.features.includes('INVITES_DISABLED') ? '这个社区自己的设置里关着邀请，要在聊天的社区设置里打开' : '邀请能用';
  });
  dialog(g.name,
    h('div', { className: 'row' }, face(g.id, g.name, g.icon && `icons/${g.id}/${g.icon}`), lines(g.name, facts(`${g.member_count} 人`, `${g.channels.length} 个频道`, `主人是 ${g.owner_global_name || g.owner_username || '（没有主人）'}`))),
    fold('成员',
      inside.length > 0 && h('div', { className: 'form' }, member,
        can('guild:kick_member') && change('移出', () => `${named(picked())} 看不到这个社区了，以后有邀请还能再进。`, '移出了', () => admin('DELETE', to('members'))),
        can('guild:ban_member') && change('封禁', () => `${named(picked())} 移出社区，有邀请也进不来。以前的消息留着，别的社区不受影响。`, '封禁了', () => admin('PUT', to('bans'), { delete_message_days: 0 })),
        can('guild:transfer_ownership') && change('设为主人', () => picked().bot ? say('机器人不能当主人', true) : `“${g.name}”以后归 ${named(picked())} 管，原来的主人只剩自己的身份组。`, '换好了', () => admin('PATCH', path, { new_owner_id: member.value }))),
      outside.length > 0 && can('guild:list:members') && form(change('加进来', () => `${chosen(guest)} 马上进这个社区，不用邀请。${bans ? '' : '封禁过的人要先解封。'}`, '加进来了', () => join(id, guest.value)), guest)),
    can('guild:ban_member') && fold('封禁名单', bans ? bans.length ? bans.map(b => row(named(b.user), b.reason, change('解封', `${named(b.user)} 有邀请就能再进来。`, '解封了', () => admin('DELETE', to('bans', b.user.id))))) : h('p', { className: 'empty' }, '没有封禁的人')
      : h('p', { className: 'empty' }, '你在这个社区里没有封禁权限，看不到名单。')),
    fold('设置',
      can('guild:update:name') && form(change('改名', () => name.value.trim() !== g.name && `所有人看到的名字都变成“${name.value.trim()}”。`, '改好了', () => admin('PATCH', path, { name: name.value.trim() })), name),
      can('guild:update:features') && row('暂停邀请', '有人乱发邀请，或者来了一群捣乱的。', pause('停 1 天', 1), pause('停 7 天', 7), pause('恢复', 0)),
      can('guild:reload') && row('重新加载', '有人看到的频道或成员不对时试试。', change('重新加载', '在里面的人会闪一下，消息不受影响。', '重新加载了', () => admin('POST', path + '/reloads')))),
    can('guild:delete') && fold('解散', form(change('解散社区', `“${g.name}”的频道和消息马上全部删掉，找不回来。`, '解散了', () => admin('DELETE', path, { basis: basis(cause.value) }, chosen(cause)), g.name), cause)),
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
  await Promise.all(now.map(async r => Object.assign(r, await admin('GET', '/reports/' + r.report_id))));
  const target = r => r.reported_user_global_name || r.reported_user_username || r.reported_guild_name || '不知道是谁';
  const said = r => { const m = r.message_context?.find(m => m.id === r.reported_message_id); return m && (m.content || '（图片或文件）'); };
  const end = (r, resolution, outcome) => admin('PATCH', '/reports/' + r.report_id, { status: 'resolved', resolution, outcome });
  const told = words => `${words}，举报的人会收到一条系统消息。改不回来。`;
  const settle = can('report:resolve');
  const line = (r, ...acts) => h('div', { className: 'row' }, lines(`${target(r)}（${kinds[r.report_type]}）`, said(r) && h('q', {}, said(r)), r.additional_info && `说明：${r.additional_info}`,
    facts(grounds[r.category] || r.reason_label || r.category, `${r.reporter_global_name || r.reporter_username || '匿名'} 举报`, when(r.reported_at))), ...acts);
  return [
    ...list('等你处理', now, r => line(r,
      r.reported_user_id && can('user:lookup') && word('看这个人', async () => person(await one(r.reported_user_id))),
      settle && r.reported_message_id && r.reported_guild_id && change('删消息', told('这条消息删掉，谁都看不到了'), '消息删了', async () => {
        await api('DELETE', `/channels/${r.reported_channel_id}/messages/${r.reported_message_id}`).catch(e => { if (e.status !== 404) throw e; }); // 已经没了也算删了
        await end(r, 'actioned', 'removed');
      }),
      settle && change('没问题', told('没有违规'), '记为没问题', () => end(r, 'no_violation')),
      settle && change('处理过了', told('已经处理'), '记为处理过了', () => end(r, 'actioned', 'action_taken'))), '没有新的举报'),
    ...list('最近处理过的', old, r => line(r)),
  ];
}
// 标签上的数字
function count(name, n) { const b = $(`.tabs a[href="#${name}"] b`); b.textContent = n; b.hidden = !n; }

// ---------- 服务器 ----------
const places = { default: '首尔', europe: '斯德哥尔摩' };
const size = mb => mb < 1024 ? mb + ' MB' : (mb / 1024).toFixed(1) + ' GB';
const jobs = { queued: '排队中', running: '正在做', deadletter: '失败了' };
async function server() {
  const [{ regions }, calls, now, config, { jobs: busy }, { jobs: failed }, check] = await Promise.all([
    read('voice:region:list', '/voice/regions', { regions: [] }), read('gateway:memory_stats', '/gateway/voice-state-counts'), read('gateway:memory_stats', '/gateway/stats'), read('instance:config:view', '/instance/config'),
    read('jobs:view', '/jobs/active', { jobs: [] }), read('jobs:view', '/jobs?status=deadletter&max_lookback_days=7&limit=10', { jobs: [] }),
    fetch('/easy/status.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '')]);
  const all = can('voice:server:list') ? (await Promise.all(regions.map(r => admin('GET', `/voice/regions/${r.id}/servers`).then(({ servers }) => servers.map(s => ({ ...s, region: r })))))).flat() : [];
  const taking = all.filter(s => s.is_active && !s.draining && s.health.status !== 'down');
  // check.sh 每行写一个名字和一个数。每小时写一次，和 monitor.yml 一样按 2 小时算停
  const { ok, bad, disk, backup, apps } = Object.fromEntries(check.split('\n').map(l => l.split(' '))), at = (ok || bad) * 1000, stale = Date.now() - at > 2 * 3600e3;
  return [
    h('h2', {}, '网站'),
    row('自动检查', small(!at ? '还没有自动检查的结果' : stale ? `自动检查停了，上次是 ${when(at)}` : `${ok ? '一切正常' : '有问题，看服务器日志'}，${when(at)} 检查的`, stale || bad)),
    now && row('现在', `${now.sessions} 台设备连着，${calls.total_voice_states} 人在语音里，已经运行 ${span(now.uptime_seconds)}`),
    row('硬盘', disk ? `还剩 ${size(disk)}` : '没读到'), row('上次备份', backup ? when(backup * 1000) : '没读到'), row('小程序存档', apps ? `占了 ${size(apps)}` : '没读到'),
    ...list('语音服务器', all, s => {
      const n = calls?.servers.find(c => c.server_id === s.server_id)?.voice_state_count || 0, up = s.health.status, name = places[s.region_id] || s.region.name;
      const set = draining => () => admin('PATCH', `/voice/regions/${s.region_id}/servers/${s.server_id}`, { draining });
      return row(name, small(facts(!s.is_active ? '关着' : up === 'down' ? '连不上' : s.draining ? '不接新通话' : up === 'up' ? '正常' : '还没检查', calls && `${n} 人在用`), up === 'down' && s.is_active),
        can('voice:server:update') && s.is_active && (s.draining ? change('接新通话', `新通话又会用${name}这台。`, '开始接新通话', set(false))
          : taking.some(t => t !== s) && change('暂停', '新通话都去别的服务器，正在打的不会断。', '不接新通话了', set(true))));
    }),
    ...config && can('instance:config:update') || can('system_dm:send') ? notices(config?.notice) : [],
    ...can('jobs:view') ? list('后台任务', [...busy, ...failed], j => row(j.task_type, small(facts(jobs[j.status] || j.status, j.progress_total > 0 && `${j.progress_current}/${j.progress_total}`, j.error_message, when(j.started_at || j.created_at)), j.status === 'deadletter'),
      can('jobs:cancel') && j.status !== 'deadletter' && !j.cancel_requested && change('取消', '做了一半的不会退回去。', '取消了', () => admin('PUT', `/jobs/${j.job_id}/cancellation`))), '没有在做的，最近 7 天也没有失败的') : [],
    h('h2', {}, '更多'),
    row('重启、备份、升级', '要登录服务器才能做，网页上没有这个权限，免得账号被盗连服务器一起丢。'),
    row('官方管理后台', '存储、邮件、登录方式这些不常用的设置都在那边。', h('a', { className: 'link', href: '/admin', target: '_blank', rel: 'noopener' }, '打开')),
  ];
}
function notices(notice) {
  const text = field('公告内容', { placeholder: '比如：今晚 11 点维护，大约 10 分钟', maxLength: 1000 }), long = pick('挂多久', [[2, '2 小时'], [24, '1 天'], [168, '7 天'], [0, '一直挂着']]), words = field('消息内容', { placeholder: '每个人都会收到一条私信', maxLength: 4000 });
  return [h('h2', {}, '通知大家'),
    ...can('instance:config:view', 'instance:config:update') ? [
      notice && row('正在挂的横条', facts(notice.message, notice.ends_at && `${when(notice.ends_at)} 撤下`), change('撤下', '大家马上就看不到了。', '撤下了', () => setUp({ notice: { message: null } }))),
      form(change('挂横条', () => `每个人的聊天界面顶上都会出现这句话${+long.value ? `，${chosen(long)}后自己消失` : '，直到你撤下'}${notice ? '。现在挂着的会换掉' : ''}。`, '挂上了', () => setUp({ notice: { message: text.value.trim(), ends_at: +long.value ? new Date(Date.now() + long.value * 3600e3).toISOString() : null } })), text, long)] : [],
    can('system_dm:send') && form(change('发给所有人', () => `每个成员都会收到一条系统私信：“${words.value.trim()}”发出去收不回来。`, '开始发了', () => admin('POST', '/system-dms', { content: words.value.trim(), all_users: true })), words)];
}
const span = s => s >= 86400 ? `${Math.floor(s / 86400)} 天` : s >= 3600 ? `${Math.floor(s / 3600)} 小时` : `${Math.max(1, Math.floor(s / 60))} 分钟`;

// ---------- 记录 ----------
const did = {
  create_registration_url: '建了注册链接', update_instance_config: '改了站点设置', upload_branding_asset: '换了站点图片', create_badge: '建了徽章', rename_registration_url: '改了注册链接的名字', revoke_registration_url: '作废了注册链接', remove_registration_url: '删了注册链接',
  create_user: '建了账号', create_password_reset_link: '建了重设密码的链接', send_password_reset: '发了重设密码的邮件', terminate_sessions: '退出了所有设备', change_username: '改了用户名',
  temp_ban: '停用了账号', unban: '恢复了账号', end_enforcement_decision: '恢复了账号', schedule_deletion: '安排了删除账号', cancel_deletion: '取消了删除账号', warn_user: '发了警告', disable_mfa: '关了两步验证', set_acls: '改了管理权限',
  resolve_report: '处理了举报', delete_message: '删了消息', kick_member: '移出了社区', ban_member: '在社区里封禁了', unban_member: '在社区里解封了', force_add_to_guild: '加进了社区', delete_invite: '删了邀请', update_guild: '改了社区',
  approve_registration: '同意了注册', reject_registration: '拒绝了注册', update_name: '改了社区名', transfer_ownership: '换了社区主人', pause_guild_invites: '暂停或恢复了社区邀请', delete_guild: '解散了社区', reload_guild: '重新加载了社区', delete_all_user_messages: '清空了消息', delete_all_user_messages_dry_run: '数了有多少条消息', cancel_job: '取消了后台任务',
  update_voice_server: '改了语音服务器', create_voice_server: '加了语音服务器', delete_voice_server: '删了语音服务器', update_voice_region: '改了语音地区', create_voice_region: '加了语音地区', 'system_dm.send': '发了系统通知',
}; // 不在这里面的显示原名
async function log() {
  const { logs } = await admin('GET', '/audit-logs?access=write&limit=100');
  const target = l => ['user', 'guild_member', 'message_deletion'].includes(l.target_type) && l.target_id !== '0' && (l.target_user || l.related_users?.[l.target_id]);
  return list('管理员改过什么', logs, l => row(did[l.action] || l.action.replaceAll('_', ' '),
    facts(target(l) && `对 ${named(target(l))}`, l.audit_log_reason, l.admin_user && `${named(l.admin_user)} 操作`, when(l.created_at))), '还没有记录');
}

// ---------- 切换和登录 ----------
const tabs = { invite, people, guilds: communities, reports, server, log };
// 有其中一项就能看这一页
const keys = { invite: ['instance:config:view', 'registration:review'], people: ['user:lookup'], guilds: ['guild:lookup'], reports: ['report:view'], server: ['gateway:memory_stats', 'voice:region:list', 'jobs:view', 'instance:config:view', 'system_dm:send'], log: ['audit_log:view'] };
const may = name => keys[name]?.some(a => can(a));
const tab = () => { const name = location.hash.slice(1); return may(name) ? name : Object.keys(tabs).find(may); };
let turn = 0;
async function show(name) {
  const mine = ++turn;
  for (const a of document.querySelectorAll('.tabs a')) a.hidden = !may(a.hash.slice(1)), a.hash === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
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
  if (!tab()) return note('你是管理员，但还没有能用的权限', '回到聊天', () => (location.href = '/'));
  try { await show(tab()); note(); }
  catch (e) { e.status === 401 ? start(token) : note(e.status === 429 ? '太快了，等一会儿' : '没读到', '再试', go); }
}
const shut = () => { opened++; [who, box].forEach(d => d.close()); };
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
  if (may('reports') && tab() !== 'reports') admin('GET', '/reports?status=pending&limit=50').then(r => count('reports', r.reports.length), () => {});
  if (can('registration:review') && tab() !== 'invite') admin('GET', '/instance/pending-registrations').then(r => count('invite', r.pending_registrations.length), () => {});
}
start();
