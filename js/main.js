/* DENIS QA — boot, login, home, settings */
'use strict';

/* ---------- first run: create the administrator ---------- */
App.route(/^setup$/, () => {
  const r = { firstName: '', lastName: '', username: 'admin', email: '', pw: '', pw2: '' };
  return {
    rec: r,
    render: () => `<div class="login3"><div class="lg-top">${brandMark('#2567CF')}<p>First start</p></div><form class="lg-form" onsubmit="return false"><h3 style="margin:0 0 6px;color:var(--blue)">Welcome — create the administrator</h3><p class="small muted" style="margin-top:0">This is the first start of the app on this device. The administrator creates the other users in Account management.</p>
      <div class="grid2">${F.text('firstName', 'First name', r)}${F.text('lastName', 'Last name', r)}${F.text('username', 'Username', r)}${F.text('email', 'Email', r, { type: 'email' })}${F.text('pw', 'Password (min. 8 characters)', r, { type: 'password', attrs: 'autocomplete="new-password"' })}${F.text('pw2', 'Repeat password', r, { type: 'password', attrs: 'autocomplete="new-password"' })}</div>
      <button class="btn" data-act="create" style="margin-top:12px">Create &amp; sign in</button></form></div>`,
    actions: {
      create: async () => {
        if (!r.firstName || !r.username || !r.email) return toast('Fill in name, username and email');
        if ((r.pw || '').length < 8) return toast('Password must be at least 8 characters');
        if (r.pw !== r.pw2) return toast('Passwords do not match');
        if ((await DB.all('users')).length) { App.go('login'); return; }
        const u = { id: uid(), firstName: r.firstName.trim(), lastName: r.lastName.trim(), username: r.username.trim(), email: r.email.trim(), type: 'internal', admin: true, access: {}, created: new Date().toISOString(), connections: [new Date().toISOString()], job: 'Administrator', company: 'Maison Denis' };
        u.passHash = await sha256(u.id + ':' + r.pw); await DB.put('users', u);
        Auth.start(u); App.go('home');
      },
    },
  };
});

/* ---------- login ---------- */
App.route(/^login$/, async () => {
  if (!(await DB.all('users')).length) { location.replace('#setup'); return; }
  if (App.user) { App.go('home'); return; }
  const st = { err: '' };
  return {
    render: () => `<div class="login3"><div class="lg-top">${brandMark('#2567CF')}<p>Quality control</p></div>
      <form id="lf" class="lg-form" onsubmit="return false">
        <label class="f"><span>Username or email</span><input id="lu" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
        <label class="f"><span>Password</span><input id="lp" type="password" autocomplete="current-password"></label>
        ${st.err ? `<div class="lg-err">${esc(st.err)}</div>` : ''}
        <button class="btn block big" data-act="signin">Sign in</button>
        <button class="btn ghost block" data-act="forgot" type="button">Forgot password?</button>
        ${DB.mode === 'mem' ? '<p class="small cell-ko">Storage is not available in this browser: data will be lost when the page is closed.</p>' : ''}
      </form></div>`,
    after: () => { const f = $('#lf'); f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); App.view.actions.signin(); } }); setTimeout(() => $('#lu')?.focus(), 50); },
    actions: {
      signin: async () => {
        const u = await Auth.login($('#lu').value, $('#lp').value);
        if (!u) { const un = $('#lu').value; st.err = 'Invalid username or password'; App.rerender(); $('#lu').value = un; $('#lp').focus(); return; }
        if (u.mustChange) { App._pending = u; App.user = u; App.go('password'); return; }
        Auth.start(u); App.go('home');
      },
      forgot: () => alertBox('Forgot password?', 'Ask your administrator to reset your password from Account management. You will receive a new temporary password.'),
    },
  };
});

/* ---------- change password (forced after a temporary password) ---------- */
App.route(/^password$/, () => {
  const u = App.user; if (!u) { App.go('login'); return; }
  const r = { pw: '', pw2: '', cur: '' }; const forced = !!u.mustChange;
  return {
    rec: r,
    render: () => `<div class="screen">${forced ? `<header class="topbar"><h1 style="padding-left:10px">Choose your password</h1></header>` : topbar('Change password')}<div class="pad" style="max-width:420px;margin:0 auto">
      ${forced ? `<p>Welcome ${esc(u.firstName || u.username)}. You signed in with a temporary password — please choose your own password.</p>` : F.text('cur', 'Current password', r, { type: 'password', attrs: 'autocomplete="current-password"' })}
      ${F.text('pw', 'New password (min. 8 characters)', r, { type: 'password', attrs: 'autocomplete="new-password"' })}${F.text('pw2', 'Repeat new password', r, { type: 'password', attrs: 'autocomplete="new-password"' })}
      <button class="btn block big" data-act="setpw">Save password</button>${forced ? '<button class="btn ghost block" data-act="cancelpw">Cancel</button>' : ''}</div></div>`,
    actions: {
      setpw: async () => {
        if (!forced && u.passHash !== await sha256(u.id + ':' + r.cur)) return toast('Current password is wrong');
        if ((r.pw || '').length < 8) return toast('Password must be at least 8 characters');
        if (r.pw !== r.pw2) return toast('Passwords do not match');
        await Auth.setPassword(u, r.pw); Auth.start(u); toast('Password saved'); App.go('home');
      },
      cancelpw: () => { App.user = null; App.go('login'); },
    },
  };
});

/* ---------- home ---------- */
App.route(/^home$/, async () => {
  const u = App.user;
  if (u.mustChange) { App.go('password'); return; }
  const qc = App.can('newLot') || App.can('lotSummary') || App.can('thawing') || App.can('lotStatus');
  const cli = FEATURES.cli && (App.can('cli') || App.can('inspSummary') || App.can('validation') || App.can('cicl'));
  const lots = qc ? (await DB.all('lots')).sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created)) : [];
  const open = lots.filter((l) => (l.status || 'in_progress') === 'in_progress');
  const last = open[0];
  const cold = App.can('coldChain') ? await DB.all('cold') : [];
  const h = new Date().getHours(), hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const mod = (to, ic, t, s) => `<button class="navcard" data-act="go" data-to="${to}"><span class="nc-ic">${ic}</span><span><b>${t}</b><small>${s}</small></span>${LI.chev}</button>`;
  return {
    render: () => `<div class="screen home3"><div class="hero"><div class="hero-top">${brandMark('#ffffff', 'hero-brand')}<button class="iconbtn" data-act="homemenu" aria-label="Menu">${LI.more}</button></div>
      <div class="hero-hi">${hello}, <b>${esc(u.firstName || u.username)}</b></div><div class="hero-d">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div></div>
      <div class="content">
      ${last ? `<button class="resume" data-act="go" data-to="lot-${last.id}-lotid"><small>Continue</small><b>${esc(last.lotNumber || 'New lot')}</b><span>${esc([last.lotId?.producer, last.lotId?.fishType].filter(Boolean).join(' · ') || 'Lot in progress')}</span>${LI.chev}</button>` : ''}
      <div class="list">
        ${qc ? mod('qc', LI.clip, 'Quality control', `${open.length} lot(s) in progress`) : ''}
        ${App.can('coldChain') ? mod('cold', LI.thermo, 'Cold chain storage', `${cold.length} reading(s)`) : ''}
        ${cli ? mod('cli', LI.check, 'Container loading inspection', '') : ''}
        ${u.admin ? mod('admin', LI.users, 'Account management', 'Users, access rights, online specs') : ''}
      </div>
      ${!qc && !cli && !App.can('coldChain') && !u.admin ? '<p class="empty">No section is enabled for your account yet. Ask your administrator for access.</p>' : ''}
      ${App.installPrompt ? '<button class="btn light block" data-act="install">Install the app on this phone</button>' : ''}
      <p class="appver">${APP_NAME} ${APP_VERSION}</p>
      </div>
      ${qc && App.can('newLot', true) ? `<div class="dock"><button class="btn block big" data-act="go" data-to="qc-new">${LI.plus} New lot</button></div>` : ''}</div>`,
    actions: {
      install: async () => { try { App.installPrompt.prompt(); await App.installPrompt.userChoice; } catch {} App.installPrompt = null; App.rerender(); },
      homemenu: () => openPop([
        FEATURES.login ? { label: 'Change password', fn: () => App.go('password') } : { label: 'Inspector name…', fn: nameModal },
        { label: 'Export backup (all data)', fn: exportBackup },
        { label: 'Import backup…', fn: importBackup },
        { label: 'Automatic sending (WhatsApp / cloud)…', fn: () => App.go('send-settings') },
        { label: 'How to install on a phone', fn: installHelp },
        ...(u.admin ? [{ sep: 1 }, { label: 'Load demo data', fn: loadDemo }, { label: 'Delete all lots & readings', fn: clearData }] : []),
        { sep: 1 }, { label: 'About', fn: aboutModal }, ...(FEATURES.login ? [{ label: 'Sign out', fn: () => Auth.logout() }] : []),
      ]),
    },
  };
});

function installHelp() {
  openModal({ title: 'Install pelagiQA on a phone', focus: false, body: () => `<p><b>Android (Chrome):</b> open the app link, tap ⋮ → <i>Install app</i> (or <i>Add to Home screen</i>).</p><p><b>iPhone (Safari):</b> open the app link, tap the Share button → <i>Add to Home Screen</i>.</p><p class="small muted">Once installed, the app opens full screen and works offline. Data stays on the device: export a backup regularly.</p>`, buttons: [['OK', 'close']] });
}

/* ---------- backup ---------- */
async function exportBackup() {
  const data = { app: 'denis-qa', version: 1, exported: new Date().toISOString(), by: fullName(App.user), specs: App.specs };
  for (const s of ['users', 'lots', 'inspections', 'cold']) data[s] = await DB.all(s);
  if (!App.user.admin) data.users = [];
  downloadText(`denis-qa-backup_${today()}.json`, JSON.stringify(data));
}
function importBackup() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = async () => {
    try {
      const d = JSON.parse(await inp.files[0].text());
      if (d.app !== 'denis-qa') throw new Error('This is not a pelagiQA backup');
      const n = { lots: d.lots?.length || 0, inspections: d.inspections?.length || 0, cold: d.cold?.length || 0, users: App.user.admin ? d.users?.length || 0 : 0 };
      if (!(await confirmBox(`Import ${n.lots} lot(s), ${n.inspections} inspection(s), ${n.cold} cold chain reading(s)${n.users ? ` and ${n.users} user(s)` : ''}? Records with the same ID are replaced.`, 'Import'))) return;
      for (const s of ['lots', 'inspections', 'cold']) for (const r of d[s] || []) await DB.put(s, r);
      if (App.user.admin) { for (const r of d.users || []) if (r.id !== App.user.id) await DB.put('users', r); if (d.specs) { App.specs = d.specs; await saveSpecs(); } }
      toast('Backup imported'); App.render();
    } catch (e) { alertBox('Import failed', esc(e.message)); }
  };
  inp.click();
}
async function clearData() {
  if (!(await confirmBox('Delete <b>all</b> lots and cold chain readings on this device? Users and specs are kept. Export a backup first if needed.', 'Delete all', true))) return;
  for (const s of ['lots', 'inspections', 'cold']) await DB.clear(s);
  toast('Data deleted'); App.render();
}

/* ---------- demo data (from the prototype's sample rows) ---------- */
async function loadDemo() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const gauss = (m, s) => m + s * Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const day = (d, h = 8) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  const lots = [['SBM325SAP10.5NEG', 'SBM', 12, 'in_progress', 1056], ['828', 'SOGSACO', 9, 'in_progress', 3288], ['10121/19', 'AFROPESCA', 6, 'rejected', 5976], ['10112/18', 'AFROPESCA', 3, 'accepted', 2642]];
  for (const [no, prod, d, status, kg] of lots) {
    const l = newLot(); l.lotNumber = no; l.productionDate = day(d).slice(0, 10); l.status = status; l.created = day(d); l.updated = day(d - 1);
    Object.assign(l.lotId, { producer: prod, plant: 'Agadir', boat: 'Atlas ' + Math.ceil(rnd() * 9), fishType: 'Sardine', productType: REF.productTypes[d % 3], technique: 'Purse seining' });
    l.lotId.catches = [{ dt: day(d + 2, 4), qty: 18.5, hatch: 'H1', zone: 'FAO 34', temp: 2.1 }, { dt: day(d + 2, 6), qty: 11.2, hatch: 'H2', zone: 'FAO 34', temp: 2.6 }];
    l.lotId.unloading = { dt: day(d + 1, 9), port: 'Agadir', temp: 3.4, qty: 29.7 };
    l.lotId.transports = [{ time: 2.5, truck: 'TR-' + (100 + d), qtyUnit: 20, units: Math.round(kg / 20), temp: -1.5 }];
    l.lotId.quantity = { unitType: 'Carton', perUnit: 20, blocksPerUnit: 2, units: Math.round(kg / 20) };
    l.assessment.scores = { texture: 4, freshness: status === 'rejected' ? 2 : 4, scales: 3, bellyThick: 4, bellyStrength: status === 'rejected' ? 2 : 4, fat: 3 }; l.assessment.fatPct = 8.5; l.assessment.feed = { S: 3, M: 6, L: 4, XL: 2 }; l.assessment.feedNature = 'Animal'; l.assessment.histamine = { reception: 12, finished: 18 };
    l.parasite.fish = Array.from({ length: 20 }, () => { const n = rnd() < (status === 'rejected' ? 0.6 : 0.2) ? Math.ceil(rnd() * 4) : 0; return { Anisakis: { guts: n, meat: n > 2 ? 1 : 0, anus: 0, other: 0 } }; });
    const E = l.distribution.entries;
    for (let i = 0; i < 60; i++) { E.raw.push({ s: 0, v: Math.max(20, Math.round(gauss(62, 11))) }); if (i % 15 === 7) E.raw.push({ s: 1, v: Math.round(gauss(180, 30)), n: 'Mackerel' }); }
    E.raw.push({ s: 2, v: 4, type: 'Plastic', comment: 'Small piece of blue plastic' });
    for (let i = 0; i < 40; i++) { E.fpw.push({ s: 0, v: Math.max(15, Math.round(gauss(48, 8))) }); E.fpl.push({ s: 0, v: Math.max(60, Math.round(gauss(104, 6))) }); }
    E.raw.push({ s: 3, v: 132, n: 'Horse mackerel' }, { s: 3, v: 145, n: 'Horse mackerel' });
    l.distribution.otherName = 'Mackerel'; l.distribution.other = { comment: 'Juvenile mackerel mixed in the catch', photos: [] }; l.distribution.otherName2 = 'Horse mackerel'; l.distribution.other2 = { comment: '2 horse mackerel found', photos: [] };
    l.onlineqc.samples = Array.from({ length: 5 }, (_, i) => { const c = {}; qcDefects(l).forEach((dd) => (c[dd.k] = rnd() < 0.5 ? Math.round(rnd() * (status === 'rejected' ? 8 : 3)) : 0)); c.good = 80 + Math.round(rnd() * 20); return { dt: day(d, 22 + i), line: String(1 + (i % 2)), bundle: String(10 + i), netWeight: 10.2 + rnd() * 0.4, temp: -1 + rnd(), counts: c, gutsWeight: 39 }; });
    l.onlineqc.calibrations = [{ dt: day(d, 7), std: 10, reading: 10.02, user: 'Demo QC' }];
    l.freezing.batches = [1, 2, 3].map((b) => ({ freezer: b + 'A', tech: REF.freezeTech[b], first: String(b * 10), last: String(b * 10 + 9), start: day(d, 22 + 2 * b), end: day(d, 25 + 2 * b), load: 8 + rnd() * 3, temp: -20 - rnd() * 10 }));
    l.thawing.blocks = [1, 2, 3].map((b) => { const fz = 12 + rnd() * 0.4; const ntw = fz * (0.97 - rnd() * 0.04); const df = {}; defrostDefects(l).forEach((dd) => (df[dd.k] = rnd() < 0.4 ? Math.round(rnd() * 250) : 0)); df.fwg = df.fwg || null; return { block: String(b), frozen: +fz.toFixed(2), invoiced: 12, netThawed: +ntw.toFixed(2), thawStart: day(d - 1, 6), inspectStart: day(d - 1, 14), defects: df, fishes: 180, goodWeight: +(ntw - 0.6).toFixed(2), gutsWeight: df.fwg ? 12 : null }; });
    if (status !== 'in_progress') l.allocation = { sizes: ['TALL', 'JITNEY', 'BUFFET'], pct: { TALL: 30, JITNEY: 30, BUFFET: 40 }, status, grading: status === 'accepted' ? 'A' : 'D', nc: status === 'rejected' ? 'yes' : 'no', ncDesc: status === 'rejected' ? 'Freshness and parasites above specification' : '', conditions: '', factoryComments: '' };
    if (!FEATURES.legacyQC) { l.distribution.entries = { raw: [], fpw: [], fpl: [] }; l.onlineqc.samples = []; l.thawing.blocks = []; }
    if (!FEATURES.parasite) l.parasite.fish = [];
    if (!FEATURES.histamine) l.assessment.histamine = {};
    l.inspections = ['fresh', 'defrost'].map((type, j) => {
      const ins = newInspection(l, type); ins.start = day(d - j, 8 + j); ins.weight = type === 'defrost' ? 12.2 : 10.4; ins.weighN = 30;
      const cats = inspCats(l, type).map((x) => x.k); const bad = status === 'rejected' ? 0.22 : 0.08;
      const pick = () => (rnd() < bad ? cats[Math.floor(rnd() * cats.length)] : 'ok');
      for (let i = 0; i < 30; i++) ins.fish.push({ s: 0, c: pick(), w: Math.max(20, Math.round(gauss(62, 11))) });
      ins.fish.push({ s: 1, w: Math.round(gauss(180, 30)), n: ins.fish.length && l.distribution.otherName });
      for (let i = 0; i < 90; i++) ins.fish.push({ s: 0, c: pick() });
      if (j === 0 && status === 'rejected') ins.fish.push({ s: 2, w: 4, type: 'Plastic', comment: 'Small piece of blue plastic' });
      if (type === 'defrost') { ins.defrostStart = day(d - j, 6); ins.defrosted = +(12.2 * (0.97 - rnd() * 0.04)).toFixed(2); ins.end = day(d - j, 14); }
      ins.catW = { ok: Math.round(ins.fish.filter((f) => f.c === 'ok').length * 62) };
      ins.phase = 'done'; return ins;
    });
    l.belly = { n: 10, values: Array.from({ length: 10 }, () => Math.max(0, Math.min(15, Math.round(gauss(status === 'rejected' ? 6 : 10, 2.2))))) };
    l.lotId.fishing = d % 2 ? 'Artisanal' : 'Industrial';
    if (!FEATURES.freezing) { l.freezing.batches = []; l.freezing.readings = []; }
    l.inspections.forEach((i) => (i.temp = i.type === 'defrost' ? -1.5 + rnd() : 1 + rnd() * 3));
    l.comments = [{ ts: day(d, 9), user: 'Demo QC', text: 'Lot received in good condition.' }];
    await DB.put('lots', l);
  }
  if (FEATURES.cli) {
  const insps = [['MSKU 325109-4', 'SBM', 12, 'in_progress', -20.3, -21.2], ['TGHU 828771-0', 'SOGSACO', 9, 'in_progress', -19.6, -22.6], ['CAIU 101219-7', 'AFROPESCA', 6, 'rejected', -15.8, -20.6], ['SUDU 101128-3', 'AFROPESCA', 3, 'accepted', -21.6, -22.4]];
  for (const [cn, sup, d, status, avgT, rel] of insps) {
    const r = newInspection(); r.status = status; r.created = day(d);
    r.general = { supplier: sup, loadingDt: day(d, 14), product: 'Frozen sardine WR 20 kg blocks', place: 'Agadir', packing: 'Nude Blocks', containerNo: cn, sealNo: 'SL' + (40000 + d * 77), qty: 28.008, net: 28.008, gross: 29.4, structLimit: 30.48, genset: 'no', carrier: 'Maersk', timeOrigin: '2 days', port: 'Port Klang', transportTime: '24 days' };
    r.checking = { sound: 'yes', weather: 'yes', noFalse: 'yes', noUnmanifested: 'yes', issueFound: status === 'rejected' ? 'yes' : 'no', issues: status === 'rejected' ? [{ type: 'Dirty', side: 'Interior', location: 'Bottom', desc: 'Floor stained with blood residue', corrective: 'Container washed and re-inspected', decision: 'rejected' }] : [] };
    r.thermo = { serial: 'TR' + (5000 + d), timeStarted: '14:10', type: 'Digital', clock: 'yes', adapted: 'yes', regDays: 60, releaseT: rel, setT: -25, initialT: -18, closureT: -21 };
    r.loading = { type: 'bundle', bundleType: 'Pallets', ispm: 'yes', count: 20, positions: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, { temp: +(avgT + gauss(0, 1.4)).toFixed(1) }])) };
    if (status !== 'in_progress') r.validation = { inSpec: status === 'accepted' ? 'yes' : 'no', statement: status, desc: status === 'rejected' ? 'Product temperature above specification' : '', validatedBy: 'Demo QC', validatedAt: day(d, 18) };
    await DB.put('inspections', r);
  }
  }
  const cold = [['User A', 'SOGSACO', '2B', 'Coldstore 1', 'CST1', 12, -23.5, -21.2], ['User B', 'AFROPESCA', '1705', 'Coldstore 1', 'CST2', 9, -22.5, -18.2], ['User C', 'SBM', '2', 'Coldstore 3', 'CST3', 9, -20.1, -15.2]];
  for (const [u, c, room, loc, nm, d, rt, ft] of cold) await DB.put('cold', { id: uid(), userId: 'demo', userName: u, company: c, room, location: loc, storageName: nm, dt: day(d, 22), roomT: rt, fishT: ft });
  toast('Demo data loaded'); App.render();
}

/* name shown on records and reports while sign-in is off */
function nameModal() {
  const u = App.user;
  openModal({ title: 'Inspector name', rec: { firstName: u.firstName || '', lastName: u.lastName || '' }, body: (r) => `<div class="grid2">${F.text('firstName', 'First name', r)}${F.text('lastName', 'Last name', r)}</div><p class="small muted">Shown on the lots and reports recorded on this phone.</p>`,
    buttons: [['Save', 'nmsave', async () => { u.firstName = (Modal.rec.firstName || '').trim() || 'QC'; u.lastName = (Modal.rec.lastName || '').trim(); await DB.put('users', u); closeModal(); App.rerender(); toast('Name saved'); }, '']] });
}

/* ---------- boot ---------- */
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); App.installPrompt = e; if (location.hash === '#home') App.rerender(); });
(async function boot() {
  try { App.embedded = window.self !== window.top; } catch { App.embedded = true; }
  await DB.open();
  await loadSpecs();
  const users = await DB.all('users');
  if (!FEATURES.login) {
    /* no sign-in for now: open straight on the first administrator (created automatically on a new device) */
    let u = users.find((x) => x.admin && !x.disabled) || users[0];
    if (!u) { u = { id: uid(), firstName: 'Inspector', lastName: '', username: 'qc', email: '', type: 'internal', admin: true, access: {}, created: new Date().toISOString(), connections: [], job: 'Quality control', company: 'Maison Denis' }; await DB.put('users', u); }
    App.user = u;
    Hist.seed();
  } else if (!users.length) { location.replace('#setup'); }
  else await Auth.restore();
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.__BUNDLE) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
  }
  App.render();
})();
