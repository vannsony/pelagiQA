/* DENIS QA — Account management (web back-office) */
'use strict';
function webShell(active, inner) {
  return `<div class="screen wide"><header class="webhead"><span class="webbrand" data-act="go" data-to="admin">${brandMark()}</span>
    <nav><button class="${active === 'users' ? 'on' : ''}" data-act="go" data-to="admin-users">Account management</button><button class="${active === 'specs' ? 'on' : ''}" data-act="go" data-to="admin-specs">Online specs</button><button data-act="about">About</button><button data-act="go" data-to="home" style="color:var(--blue)">← Back to app</button></nav></header>
    <div class="webbody">${inner}</div></div>`;
}
const AdminActions = { about: () => aboutModal() };
async function aboutModal() {
  const [u, l, i, c] = await Promise.all(['users', 'lots', 'inspections', 'cold'].map((s) => DB.all(s)));
  openModal({ title: 'About DENIS QA', focus: false, body: () => `<p><b>DENIS QA</b> — Maison Denis quality control and cold chain storage app — <b>${APP_VERSION}</b>.</p><table class="t"><tr><td>Users</td><td class="num">${u.length}</td></tr><tr><td>Lots</td><td class="num">${l.length}</td></tr>${FEATURES.cli ? `<tr><td>Container inspections</td><td class="num">${i.length}</td></tr>` : ''}<tr><td>Cold chain readings</td><td class="num">${c.length}</td></tr><tr><td>Storage</td><td>${DB.mode === 'idb' ? 'On this device (IndexedDB)' : DB.mode === 'ls' ? 'On this device (local storage)' : 'Memory only — data is lost on reload'}</td></tr></table><p class="small muted">Data is stored on this device only. Use “Export backup” from the home menu to keep a copy or move it to another device.</p>`, buttons: [['Close', 'close']] });
}
const adminOnly = () => { if (!App.user.admin) { toast('Administrators only'); App.go('home'); return false; } return true; };

App.route(/^admin$/, () => {
  if (!adminOnly()) return;
  return { render: () => webShell('', `<div class="welcome"><div><h2>WELCOME!</h2><div class="row" style="justify-content:center;flex-wrap:wrap"><button class="btn big" style="background:#0050c8;padding:18px 40px" data-act="go" data-to="admin-users">User management</button><button class="btn big light" style="padding:18px 30px" data-act="go" data-to="admin-specs">Online specs</button></div></div></div>`), actions: AdminActions };
});

App.route(/^admin-users$/, async () => {
  if (!adminOnly()) return;
  const users = await DB.all('users');
  const st = (App._auState = App._auState || { q: '', sort: 'username', dir: 1 });
  return {
    render() {
      const q = st.q.toLowerCase();
      let rows = users.map((u) => ({ u, username: u.username, job: u.job || '', company: u.company || '', country: u.country || '', type: (u.type === 'external' ? 'External' : 'Internal') + (u.admin ? ' · Admin' : ''), created: u.created || '' }))
        .filter((r) => !q || [r.username, r.job, r.company, r.country, r.type, fullName(r.u), r.u.email].join(' ').toLowerCase().includes(q));
      rows = sortRows(rows, st.sort, st.dir);
      return webShell('users', `<div class="webpanel"><div class="row" style="flex-wrap:wrap;gap:12px;margin-bottom:14px"><div class="searchbar sp" style="margin:0;box-shadow:none;border:1px solid #ddd">${I.search}<input type="search" value="${esc(st.q)}" data-search="1" placeholder="Search a user, company, country…"></div><button class="btn" style="background:#222;letter-spacing:4px">Search</button><button class="btn green" data-act="go" data-to="admin-user-new">New user</button></div>
      <div class="tablewrap"><table class="t"><thead><tr>${th('Username', 'username', st)}${th('Job position', 'job', st)}${th('Company', 'company', st)}${th('Country', 'country', st)}${th('Type of user', 'type', st)}${th('Creation date', 'created', st)}<th>Status</th></tr></thead><tbody>
      ${rows.map((r) => `<tr class="click" data-act="go" data-to="admin-user-${r.u.id}"><td><b>${esc(r.username)}</b><div class="small muted">${esc(fullName(r.u))}</div></td><td>${esc(r.job || '–')}</td><td>📍 ${esc(r.company || '–')}</td><td>${esc(r.country || '–')}</td><td>${esc(r.type)}</td><td>📅 ${fdate(r.created)}</td><td>${r.u.disabled ? '<span class="badge rejected">Disabled</span>' : r.u.mustChange ? '<span class="badge in_progress">Invited</span>' : '<span class="badge accepted">Active</span>'}</td></tr>`).join('') || '<tr><td colspan="7" class="center muted">No user found</td></tr>'}
      </tbody></table></div><p class="small muted">${rows.length} user(s)</p></div>`);
    },
    onSearch: (q) => { st.q = q; const pos = $('[data-search]').selectionStart; App.rerender(); const i = $('[data-search]'); i.focus(); i.setSelectionRange(pos, pos); },
    actions: { ...AdminActions, sort: (el) => { const k = el.dataset.key; st.dir = st.sort === k ? -st.dir : 1; st.sort = k; App.rerender(); } },
  };
});

App.route(/^admin-user-(\w+)$/, async (id) => {
  if (!adminOnly()) return;
  const isNew = id === 'new';
  const users = await DB.all('users');
  const u = isNew ? { id: uid(), type: 'internal', admin: false, access: Object.fromEntries(SECTIONS.map((s) => [s.k, { read: true, write: false }])), connections: [] } : clone(users.find((x) => x.id === id));
  if (!u) { App.go('admin-users'); return; }
  const st = { tab: 'gen' };
  const v = {
    rec: u, st,
    render() {
      const tabs = [['gen', 'General information'], ['conn', 'User connections'], ['acc', 'Access to sections']];
      let body = '';
      if (st.tab === 'gen') body = `<div class="grid2" style="max-width:760px">${F.text('firstName', 'First name', u, { req: 1 })}${F.text('lastName', 'Last name', u, { req: 1 })}${F.text('username', 'Username', u, { req: 1, attrs: 'autocomplete="off"' })}${F.text('email', 'Email', u, { type: 'email', req: 1 })}${F.text('phone', 'Phone number', u, { type: 'tel' })}${F.text('job', 'Job position', u)}${F.text('company', 'Company', u)}${F.text('city', 'City', u)}${F.text('country', 'Country', u)}</div>
        <div class="row" style="flex-wrap:wrap;gap:24px;margin-top:12px"><div>${F.seg('type', u, [['external', 'External user'], ['internal', 'Internal user']])}</div><div class="row"><b>Admin status</b>${F.seg('admin', u, [[true, 'Yes'], [false, 'No']])}</div>${!isNew && u.id !== App.user.id ? F.check('disabled', 'Account disabled', u) : ''}</div>
        <p class="hint">Administrators have full access and can manage users and online specs.</p>`;
      if (st.tab === 'conn') body = `<p>Account created: <b>${fdt(u.created)}</b>${u.createdBy ? ` by ${esc(u.createdBy)}` : ''}</p><p>Password: ${u.mustChange ? '<span class="badge in_progress">Temporary — not yet changed</span>' : '<span class="badge accepted">Set by user</span>'}</p>
        <div class="tablewrap" style="max-width:460px"><table class="t"><thead><tr><th>#</th><th>Connection date &amp; time</th></tr></thead><tbody>${(u.connections || []).slice().reverse().map((c, i) => `<tr><td>${(u.connections.length - i)}</td><td>${fdt(c)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">No connection yet</td></tr>'}</tbody></table></div>`;
      if (st.tab === 'acc') body = u.admin ? '<p>This user is an administrator and has full access to every section.</p>' : `<div class="row" style="gap:8px;margin-bottom:8px"><button class="btn sm light" data-act="accall" data-m="r">Read all</button><button class="btn sm light" data-act="accall" data-m="w">Read &amp; write all</button><button class="btn sm light" data-act="accall" data-m="n">None</button></div>
        <div class="tablewrap" style="max-width:560px"><table class="t access"><thead><tr><th>Section</th><th>Read</th><th>Write</th></tr></thead><tbody>${SECTIONS.map((s) => `<tr><td>${esc(s.l)}</td><td><input type="checkbox" data-bind="access.${s.k}.read" ${u.access?.[s.k]?.read ? 'checked' : ''}></td><td><input type="checkbox" data-bind="access.${s.k}.write" ${u.access?.[s.k]?.write ? 'checked' : ''}></td></tr>`).join('')}</tbody></table></div><p class="hint">Write access includes read access. Sections without read access are hidden in the app.</p>`;
      return webShell('users', `<div class="webpanel"><div class="row" style="margin-bottom:6px"><button class="btn sm ghost" data-act="go" data-to="admin-users">← Users</button><h3 class="sp" style="margin:0;color:var(--blue)">ACCOUNT MANAGEMENT — ${isNew ? 'NEW USER' : esc(u.username)}</h3><span class="avatar" style="width:48px;height:48px;font-size:18px;margin:0">${esc(initials(u))}</span></div>
        <div class="side-tabs">${tabs.map(([k, l]) => `<button class="${st.tab === k ? 'on' : ''}" data-act="utab" data-k="${k}">${l}</button>`).join('')}</div>${body}
        <div class="row" style="margin-top:20px;flex-wrap:wrap">${!isNew ? `<button class="btn light" data-act="ureset">Reset password</button>${u.id !== App.user.id ? '<button class="btn danger" data-act="udel">Delete</button>' : ''}` : ''}<span class="sp"></span><button class="btn" data-act="usave">Save</button></div></div>`);
    },
    onChange(p, val) { if (/\.write$/.test(p) && val) set(u, p.replace(/write$/, 'read'), true); if (/\.read$/.test(p) && !val) set(u, p.replace(/read$/, 'write'), false); if (/^access\./.test(p)) App.rerender(); },
    actions: {
      ...EditActions, ...AdminActions,
      utab: (el) => { st.tab = el.dataset.k; App.rerender(); },
      accall: (el) => { const m = el.dataset.m; SECTIONS.forEach((s) => (u.access[s.k] = { read: m !== 'n', write: m === 'w' })); App.rerender(); },
      setv: (el) => { const raw = el.dataset.val; set(u, el.dataset.path, raw === 'true' ? true : raw === 'false' ? false : raw); App.rerender(); },
      usave: async () => {
        if (!u.firstName || !u.lastName || !u.username || !u.email) { st.tab = 'gen'; App.rerender(); return toast('First name, last name, username and email are required'); }
        if (!/^\S+@\S+\.\S+$/.test(u.email)) return toast('Email address is not valid');
        if (users.some((x) => x.id !== u.id && (x.username || '').toLowerCase() === u.username.toLowerCase())) return toast('This username is already used');
        if (u.id === App.user.id && !u.admin && !users.some((x) => x.id !== u.id && x.admin && !x.disabled)) return toast('Keep at least one administrator');
        if (isNew) {
          const pw = genPassword(); u.created = new Date().toISOString(); u.createdBy = fullName(App.user); u.mustChange = true; u.passHash = await sha256(u.id + ':' + pw);
          await DB.put('users', u); invitationModal(u, pw, true);
        } else {
          await DB.put('users', u); if (u.id === App.user.id) App.user = u; toast('User saved'); App.go('admin-users');
        }
      },
      ureset: async () => { if (!(await confirmBox(`Generate a new temporary password for <b>${esc(u.username)}</b>?`))) return; const pw = genPassword(); u.passHash = await sha256(u.id + ':' + pw); u.mustChange = true; await DB.put('users', u); invitationModal(u, pw, false); },
      udel: async () => { if (!(await confirmBox(`Delete user <b>${esc(u.username)}</b>? Their lots and inspections are kept.`, 'Delete', true))) return; await DB.del('users', u.id); toast('User deleted'); App.go('admin-users'); },
    },
  };
  return v;
});
function appUrl() { return location.href.split('#')[0]; }
function invitationModal(u, pw, isNew) {
  const subject = 'Your DENIS QA account';
  const body = `Hello ${u.firstName},\n\n${isNew ? 'An account has been created for you on the DENIS QA app' : 'Your DENIS QA password has been reset'}.\n\nApp link (open it on your phone, then "Add to Home screen" / "Install app"):\n${appUrl()}\n\nUsername: ${u.username}\nTemporary password: ${pw}\n\nYou will be asked to choose your own password at the first connection.\nYour data is processed according to the Maison Denis privacy policy.\n\nBest regards,\n${fullName(App.user)}`;
  openModal({
    title: isNew ? 'User created' : 'Password reset', wide: true, focus: false, dismiss: false,
    body: () => `<p>Temporary password for <b>${esc(u.username)}</b>: <code style="font-size:18px;background:#eef2fa;padding:3px 8px;border-radius:4px">${esc(pw)}</code></p><p class="small muted">It is shown only once. Send it to the user with the invitation below (to ${esc(u.email)}).</p><textarea style="width:100%;height:220px;font-size:13px" readonly>${esc(body)}</textarea>
      <p class="small"><a href="mailto:${encodeURIComponent(u.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Open in my email app</a> · ${esc(u.email)}</p>`,
    buttons: [['Copy invitation', 'icopy', async () => { try { await navigator.clipboard.writeText(body); toast('Invitation copied'); } catch { toast('Select the text and copy it'); } }, 'light'], ['Done', 'idone', () => { closeModal(); App.go('admin-users'); }, '']],
  });
}

App.route(/^admin-specs$/, () => {
  if (!adminOnly()) return;
  const S = App.specs;
  return {
    rec: S,
    save: saveSpecs,
    render: () => webShell('specs', `<div class="webpanel"><div class="row"><h3 class="sp" style="color:var(--blue);margin:0">ONLINE SPECS</h3><span class="savestate small muted"></span><button class="btn sm light" data-act="spreset">Reset to defaults</button></div><p class="hint">These specs are used by everyone to flag values in Online QC, Defrost, Distribution, Freezing and Cold chain storage. Changes are saved automatically.</p>${specsTables(true)}</div>`),
    actions: { ...EditActions, ...AdminActions, setv: (el) => { set(S, el.dataset.path, num(el.dataset.val)); App.dirty(); App.rerender(); }, spreset: async () => { if (!(await confirmBox('Reset all online specs to the default values?'))) return; App.specs = defaultSpecs(); await saveSpecs(); App.render(); } },
  };
});
