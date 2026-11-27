/* DENIS QA — Container loading inspection (CILC) */
'use strict';
const CLI_PAGES = [
  { n: 1, k: 'general', title: 'General information', perm: 'cli' },
  { n: 2, k: 'checking', title: 'Container checking', perm: 'cli' },
  { n: 3, k: 'thermo', title: 'Temperature records', menu: 'Thermorecorder & temperature information', perm: 'cli' },
  { n: 4, k: 'loading', title: 'Loading plan', perm: 'cli' },
  { n: 5, k: 'validation', title: 'Validation', perm: 'validation' },
];
function newInspection() {
  return {
    id: uid(), status: 'in_progress', created: new Date().toISOString(), createdBy: App.user.id, createdByName: fullName(App.user),
    general: { loadingDt: nowLocal() }, checking: { issues: [] }, thermo: {}, loading: { positions: {}, count: 26 }, validation: {}, comments: [],
  };
}
const inspAvgTemp = (r) => avg(Object.values(r.loading?.positions || {}).map((p) => p.temp));
const cliStatusLabel = (s) => ({ in_progress: 'In progress', accepted: 'Accepted', rejected: 'Rejected', conditional: 'Cond. accepted' }[s] || s);

App.route(/^cli$/, () => ({
  render: () => `<div class="screen">${topbar('Container loading inspection')}<div class="centered-menu">
    ${App.can('cli', true) ? '<button class="btn" data-act="go" data-to="cli-new">New container loading inspection</button>' : ''}
    ${App.can('inspSummary') ? '<button class="btn" data-act="go" data-to="cli-summary">Inspection summary</button>' : ''}
  </div></div>`,
}));
App.route(/^cli-new$/, async () => {
  if (!App.can('cli', true)) { toast('No access'); App.go('cli'); return; }
  const r = newInspection(); await DB.put('inspections', r); location.replace(`#insp-${r.id}-0`);
});

/* step overview (the "NEW CONTAINER LOADING INSPECTION" menu screen) */
App.route(/^insp-(\w+)-0$/, async (id) => {
  const r = await DB.get('inspections', id); if (!r) { App.go('cli'); return; }
  const done = cliDone(r);
  return {
    render: () => `<div class="screen">${topbar('New container loading inspection', { homeTo: 'cli' })}<div class="pad">
      ${CLI_PAGES.map((p) => `<button class="row card" style="width:100%;border:0;box-shadow:var(--shadow);cursor:pointer;text-align:left" data-act="go" data-to="insp-${id}-${p.n}"><span class="avatar" style="width:44px;height:44px;font-size:18px;margin:0;background:${done[p.n] ? 'var(--ok)' : 'var(--link)'};border:0">${done[p.n] ? '✓' : p.n}</span><span><span style="font-size:17px">${esc(p.menu || p.title)}</span><br><span class="small muted">page ${p.n}/5</span></span></button>`).join('')}
    </div></div>`,
  };
});
function cliDone(r) {
  return {
    1: !!(r.general.containerNo && r.general.supplier), 2: !!(r.checking.sound !== undefined && r.checking.issueFound), 3: !!r.thermo.serial,
    4: Object.keys(r.loading.positions || {}).length > 0, 5: !!r.validation.statement,
  };
}

App.route(/^insp-(\w+)-([1-5])$/, async (id, n) => {
  const r = await DB.get('inspections', id); if (!r) { toast('Inspection not found'); App.go('cli'); return; }
  const P = CLI_PAGES[+n - 1];
  if (!App.can(P.perm)) { toast('No access to this page'); App.go(`insp-${id}-0`); return; }
  const readOnly = !App.can(P.perm, true);
  const body = CLIP[P.k];
  return {
    rec: r, readOnly, st: {},
    save: async () => { r.updated = new Date().toISOString(); await DB.put('inspections', r); },
    render() {
      return `<div class="screen">${topbar(P.title, { left: 'menu', save: true, more: 'climore' })}
      <div class="subbar"><b>${esc(r.general.containerNo || 'New container')}</b><span>${esc(r.general.supplier || '')} ${r.general.loadingDt ? '· ' + fdate(r.general.loadingDt) : ''}</span></div>
      ${readOnly ? '<div class="readonly-banner">Read-only — you do not have write access to this page.</div>' : ''}
      <div class="content"><fieldset ${readOnly ? 'disabled' : ''}>${body.render(r, this)}</fieldset></div>
      <nav class="wizbar">${+n > 1 ? `<button data-act="go" data-to="insp-${id}-${+n - 1}">${I.back}<span>Previous<small>Page ${+n - 1}/5</small></span></button>` : `<button data-act="go" data-to="insp-${id}-0">${I.back}<span>Steps</span></button>`}
      ${+n < 5 ? `<button data-act="clinext">  <span style="text-align:right">Next<small>Page ${+n + 1}/5</small></span>${I.next}</button>` : '<span></span>'}</nav></div>`;
    },
    calc: () => (body.calc ? body.calc(r) : null),
    actions: {
      ...EditActions, ...(body.actions || {}),
      drawer: () => openDrawer('Container loading inspection', [
        ...CLI_PAGES.map((p) => ({ label: p.menu || p.title, n: p.n, fn: () => App.go(`insp-${id}-${p.n}`) })), { sep: 1 },
        ...(App.can('inspSummary') ? [{ label: 'Archives (inspection summary)', fn: () => App.go('cli-summary') }] : []),
        { label: 'Main menu', fn: () => App.go('home') },
      ], +n - 1),
      climore: () => openPop([{ label: 'Comment', fn: () => commentsModal(r, 'inspections') }, ...(App.can('cicl') ? [{ label: 'CICL report', fn: () => App.go(`insp-${id}-report`) }] : []), { label: 'Steps overview', fn: () => App.go(`insp-${id}-0`) }]),
      clinext: async () => {
        if (+n === 1) { const g = r.general; if (num(g.gross) && num(g.structLimit) && num(g.gross) > num(g.structLimit)) await alertBox('Shipping weight limit reached', 'The gross weight is above the container structural weight limit.'); }
        App.go(`insp-${id}-${+n + 1}`);
      },
    },
  };
});

const CLIP = {};
CLIP.general = {
  render(r) {
    return `${sec('pl', 'Product & loading information', `<div class="grid2">${F.text('general.supplier', 'Supplier', r)}${F.dt('general.loadingDt', 'Loading date & hour', r)}${F.text('general.product', 'Product description', r)}${F.text('general.place', 'Loading place', r)}${F.select('general.packing', 'Packing', r, REF.packing)}</div>`)}
    ${sec('ci', 'Container information', `<div class="grid2">${F.text('general.containerNo', 'Container number', r, { attrs: 'style="text-transform:uppercase"' })}${F.text('general.sealNo', 'Seal number', r)}${F.num('general.qty', 'Quantity (mt)', r)}${F.num('general.net', 'Net weight (mt)', r)}${F.num('general.gross', 'Gross weight (mt)', r)}${F.num('general.structLimit', 'Container structural weight limit (mt)', r)}</div>
      <div class="row">${F.photo('general.cscPhoto', r, 'Picture of the CSC plate')}</div><div data-calc="wlim"></div>
      <div class="row" style="margin-top:8px"><b style="color:var(--blue)" class="sp">Use of genset?</b>${F.yesno('general.genset', r)}</div>`)}
    ${sec('ti', 'Transportation information', `<div class="grid2">${F.text('general.carrier', 'Shipping carrier', r)}${F.text('general.timeOrigin', 'Time at origin', r)}${F.text('general.port', 'Port of landing', r)}${F.text('general.transportTime', 'Transportation time', r)}</div>`)}`;
  },
  calc(r) { const g = r.general; const over = num(g.gross) && num(g.structLimit) && num(g.gross) > num(g.structLimit); return { wlim: over ? '<div class="card" style="border-color:var(--ko);color:var(--ko)"><b>Shipping weight limit reached</b><br>The gross weight is above the container structural weight limit.</div>' : '' }; },
};
CLIP.checking = {
  render(r) {
    const C = r.checking;
    const aspects = [['sound', 'Structurally sound'], ['weather', 'Weather tight'], ['noFalse', 'No false compartment'], ['noUnmanifested', 'No unmanifested materials']];
    const issues = listTable('issues', {
      path: 'checking.issues', addLabel: 'Add an issue', title: (_, i) => `Issue number ${i + 1}`, wide: true,
      cols: [{ l: '#', f: (_, i) => i + 1 }, { l: 'Type', k: 'type' }, { l: 'Int./Ext.', k: 'side' }, { l: 'Location', k: 'location' }, { l: 'Decision', f: (x) => x.decision ? `<span class="badge ${x.decision}">${x.decision === 'accepted' ? 'Accepted' : 'Rejected'}</span>` : '–' }, { l: '📷', f: (x) => (x.photo ? '📷' : '') }],
      form: (x) => `<div class="grid3">${F.select('type', 'Type of issue', x, REF.issueTypes)}${F.select('side', 'Exterior or interior?', x, REF.issueSides)}${F.select('location', 'Location', x, REF.issueLocations)}</div>${F.area('desc', 'Description of the issue', x)}${F.area('corrective', 'Description of the corrective actions', x)}<div class="row"><div class="chips sp">${[['accepted', 'Accepted', 'acc'], ['rejected', 'Rejected', 'rej']].map(([k, l, c]) => `<button type="button" class="chip st-${c} ${x.decision === k ? 'on' : ''}" data-act="setv" data-path="decision" data-val="${k}">${l}</button>`).join('')}</div>${F.photo('photo', x)}</div>`,
    }, r);
    return `${sec('ga', 'General aspects', aspects.map(([k, l]) => `<div class="row" style="padding:5px 0;border-bottom:1px solid #f0f0f0"><span class="sp">${l}</span>${F.seg(`checking.${k}`, r, [['yes', 'Yes'], ['no', 'No']])}</div>`).join(''))}
    ${sec('is', 'List of issue(s)', `<div class="row" style="margin-bottom:8px"><b style="color:var(--blue)" class="sp">Issue found?</b>${F.seg('checking.issueFound', r, [['yes', 'Yes'], ['no', 'No']])}</div>${C.issueFound === 'yes' ? issues : ''}`)}`;
  },
};
CLIP.thermo = {
  render(r) {
    const minT = App.specs.minSetTemp;
    return `<div class="pad">
      <div class="row">${F.text('thermo.serial', 'Serial number', r, { cls: 'sp' })}${F.photo('thermo.serialPhoto', r)}</div>
      <div class="grid2">${F.time('thermo.timeStarted', 'Time started', r)}${F.select('thermo.type', 'Type of thermorecorder', r, REF.thermoTypes)}</div>
      <div class="row" style="margin:8px 0"><b style="color:var(--blue)" class="sp">Clock sound?</b>${F.yesno('thermo.clock', r)}</div>
      <div class="row" style="margin:8px 0"><b style="color:var(--blue)" class="sp">Adapted for -25 °C?</b>${F.yesno('thermo.adapted', r)}</div>
      <div class="grid2">${F.num('thermo.regDays', 'Registration time (days)', r)}${F.num('thermo.releaseT', 'FCL release T°C', r)}</div>
      <div class="row">${F.num('thermo.setT', 'Set T°C', r, { cls: 'sp' })}${F.photo('thermo.setPhoto', r)}</div><div data-calc="setw"></div>
      <div class="grid2"><div>${F.num('thermo.initialT', 'FCL initial T°C', r)}${F.photo('thermo.initialPhoto', r)}</div><div>${F.num('thermo.closureT', 'FCL closure T°C', r)}${F.photo('thermo.closurePhoto', r)}</div></div>
      <p class="hint">Minimum required set temperature (online specs): ${minT} °C.</p></div>`;
  },
  calc(r) { const t = num(r.thermo.setT); return { setw: t !== null && t > App.specs.minSetTemp ? `<p class="cell-ko small">Set temperature is warmer than the required ${App.specs.minSetTemp} °C.</p>` : '' }; },
};
CLIP.loading = {
  render(r) {
    const L = r.loading; const type = L.type;
    const cnt = L.count || 26;
    let grid = '';
    if (type) {
      const rows = []; for (let i = 1; i <= cnt; i += 2) rows.push([i, i + 1]);
      const cell = (n) => { const p = L.positions[n]; return `<button type="button" class="${p ? 'has' : ''}" data-act="pos" data-n="${n}">${n}</button>`; };
      const tcell = (n) => { const t = num(L.positions[n]?.temp); return `<td class="temp" style="background:${tempColor(t)}">${t === null ? '' : fmt(t, 1)}</td>`; };
      grid = type === 'bundle'
        ? `<table><thead><tr><th>Fish °C</th><th colspan="2">Bundle #</th><th>Fish °C</th></tr></thead><tbody>${rows.map(([a, b]) => `<tr>${tcell(a)}<td>${cell(a)}</td><td>${cell(b)}</td>${tcell(b)}</tr>`).join('')}</tbody></table>`
        : `<table><thead><tr><th>Row #</th><th>Fish °C</th><th>Row #</th><th>Fish °C</th></tr></thead><tbody>${rows.map(([a, b]) => `<tr><td>${cell(a)}</td>${tcell(a)}<td>${cell(b)}</td>${tcell(b)}</tr>`).join('')}</tbody></table>`;
      grid = `${sec('pt', 'Product temperature', `<div class="cgrid"><div class="ends">Back of the container</div>${grid}<div class="ends" style="margin-top:8px">Front of the container</div></div>
        <div class="row" style="margin-top:6px"><button class="btn sm light" data-act="posmore">＋ 2 positions</button><button class="btn sm light" data-act="posless" ${cnt <= 2 ? 'disabled' : ''}>− 2</button><span class="sp"></span><b style="color:var(--warn)" data-calc="avgT">Average: –</b></div>
        <p class="hint">Tap a ${type === 'bundle' ? 'bundle' : 'row'} to record its fish core temperature. Colours: blue = cold, red = above ${App.specs.fishTempMax} °C.</p>`)}`;
    }
    return `${sec('tl', 'Type of loading', `<div class="row" style="gap:24px">
      <button type="button" class="row ploc ${type === 'loose' ? 'on' : ''}" style="background:${type === 'loose' ? '' : '#eef1f6'};color:${type === 'loose' ? '#fff' : '#333'};flex-direction:row;gap:8px;padding:8px 14px" data-act="setv" data-path="loading.type" data-val="loose"><img src="assets/icons/loose.png" style="width:40px;height:40px;background:#fff;border-radius:4px" alt="">Loose</button>
      <button type="button" class="row ploc ${type === 'bundle' ? 'on' : ''}" style="background:${type === 'bundle' ? '' : '#eef1f6'};color:${type === 'bundle' ? '#fff' : '#333'};flex-direction:row;gap:8px;padding:8px 14px" data-act="setv" data-path="loading.type" data-val="bundle"><img src="assets/icons/bundle.png" style="width:40px;height:40px;background:#fff;border-radius:4px" alt="">Bundle</button></div>
      ${type === 'bundle' ? F.select('loading.bundleType', 'Bundle type', r, REF.bundleTypes) : ''}
      <div class="row" style="margin-top:10px"><b style="color:var(--blue)" class="sp">If pallets, ISPM #15 certified?</b>${F.seg('loading.ispm', r, [['yes', 'Yes'], ['no', 'No'], ['na', 'N/A']])}</div>`)}${grid}`;
  },
  calc(r) { return { avgT: `Average: ${fmt(inspAvgTemp(r), 1, ' °C')}` }; },
  actions: {
    pos: (el) => {
      const r = App.view.rec, n = el.dataset.n, L = r.loading, loose = L.type === 'loose';
      const rec = clone(L.positions[n] || {});
      if (loose && !L.positions[n]) { const prev = L.positions[n - 1]; if (prev) Object.assign(rec, { lot: prev.lot, order: prev.order, producer: prev.producer, prodDate: prev.prodDate, kgUnit: prev.kgUnit }); }
      openModal({
        title: `${loose ? 'Row' : 'Bundle'} ${n}`, rec,
        body: (x) => `<fieldset ${App.view.readOnly ? 'disabled' : ''}>${F.num('temp', 'Fishcore T°C', x)}${loose ? `<div class="grid2">${F.text('lot', 'Lot number', x)}${F.text('order', 'Order number', x)}${F.text('producer', 'Producer', x)}${F.date('prodDate', 'Production date', x)}${F.num('units', 'Unit #', x)}${F.num('kgUnit', 'KG/unit', x)}</div>` : F.text('lot', 'Lot number (optional)', x)}</fieldset>`,
        buttons: App.view.readOnly ? [] : [['Clear', 'pclr', () => { delete L.positions[n]; closeModal(); App.dirty(); App.rerender(); }, 'danger'], ['Save', 'psave', () => { if (num(Modal.rec.temp) === null) return toast('Enter the temperature'); L.positions[n] = Modal.rec; closeModal(); App.dirty(); App.rerender(); }, '']],
      });
    },
    posmore: () => { const L = App.view.rec.loading; L.count = (L.count || 26) + 2; App.dirty(); App.rerender(); },
    posless: () => { const L = App.view.rec.loading; L.count = Math.max(2, (L.count || 26) - 2); App.dirty(); App.rerender(); },
  },
};
CLIP.validation = {
  render(r) {
    const V = r.validation;
    const t = inspAvgTemp(r), setT = num(r.thermo.setT);
    const auto = [];
    if (t !== null && t > App.specs.fishTempMax) auto.push(`Average product temperature ${fmt(t, 1)} °C is above ${App.specs.fishTempMax} °C`);
    if (setT !== null && setT > App.specs.minSetTemp) auto.push(`Set temperature ${fmt(setT, 1)} °C is warmer than ${App.specs.minSetTemp} °C`);
    if (num(r.general.gross) && num(r.general.structLimit) && num(r.general.gross) > num(r.general.structLimit)) auto.push('Gross weight is above the container structural limit');
    if ((r.checking.issues || []).some((i) => i.decision === 'rejected')) auto.push('At least one container issue was rejected');
    return `<div class="pad">${auto.length ? `<div class="card" style="border-color:var(--warn)"><b class="cell-warn">Points to check</b><ul class="small" style="margin:6px 0 0;padding-left:18px">${auto.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>` : '<div class="card small cell-ok">No automatic alert on temperatures, weight or issues.</div>'}
      <div class="row" style="margin:12px 0"><b style="color:var(--blue)" class="sp">Temperature and timeframe within specification?</b>${F.yesno('validation.inSpec', r)}</div></div>
      ${sec('ss', 'Shipment statement', `${F.status('validation.statement', r)}<div class="row" style="align-items:flex-end">${F.area('validation.desc', 'Description of the issue', r, { cls: 'sp' })}${F.photo('validation.photo', r)}</div>
      ${V.validatedAt ? `<p class="small muted">Validated by ${esc(V.validatedBy)} on ${fdt(V.validatedAt)}</p>` : ''}
      <button class="btn block big" data-act="validate">Save</button>`)}`;
  },
  actions: {
    validate: async () => {
      const r = App.view.rec, V = r.validation;
      if (!V.statement) return toast('Choose Accepted, Rejected or Conditionally accepted');
      if (V.statement !== 'accepted' && !V.desc) return toast('Describe the issue');
      V.validatedBy = fullName(App.user); V.validatedAt = new Date().toISOString(); r.status = V.statement;
      App.dirty(); await App.flush(); toast('Inspection validated');
      App.go(App.can('cicl') ? `insp-${r.id}-report` : 'cli');
    },
  },
};

/* ---------- inspection summary ---------- */
App.route(/^cli-summary$/, async () => {
  if (!App.can('inspSummary')) { toast('No access'); App.go('cli'); return; }
  const all = (await DB.all('inspections')).sort((a, b) => (b.general.loadingDt || b.created).localeCompare(a.general.loadingDt || a.created));
  const st = (App._isState = App._isState || { q: '', sort: null, dir: 1, status: '' });
  const rowsAll = all.map((r) => ({ r, container: r.general.containerNo || '(no number)', supplier: r.general.supplier || '', date: r.general.loadingDt || '', qty: num(r.general.qty), avgT: inspAvgTemp(r), release: num(r.thermo.releaseT), thermo: r.thermo.serial ? 'YES' : 'NO', status: r.status }));
  return {
    render() {
      const q = st.q.toLowerCase();
      let rows = rowsAll.filter((x) => (!st.status || x.status === st.status) && (!q || [x.container, x.supplier, x.r.general.product, x.r.general.sealNo, x.r.general.place].join(' ').toLowerCase().includes(q)));
      rows = sortRows(rows, st.sort, st.dir);
      const stc = [['', 'All'], ['in_progress', 'In progress'], ['accepted', 'Accepted'], ['conditional', 'Conditional'], ['rejected', 'Rejected']];
      return `<div class="screen">${topbar('Inspection summary', { homeTo: 'cli', more: 'ismore' })}${searchbar('Search a loading, a producer etc.', st.q)}
      <div class="filters">${stc.map(([k, l]) => `<button class="chip ${st.status === k ? 'on' : ''}" data-act="isf" data-k="${k}">${l}</button>`).join('')}</div>
      <div class="results">Results found (${rows.length})</div>
      <div class="tablewrap"><table class="t"><thead><tr>${th('Container N°', 'container', st)}${th('Supplier', 'supplier', st)}${th('Loading date', 'date', st)}${th('Quantity', 'qty', st, 'num')}${th('Average °C', 'avgT', st, 'num')}${th('FCL Temp °C release', 'release', st, 'num')}${th('Thermorecorder', 'thermo', st)}${th('Status', 'status', st)}</tr></thead><tbody>
      ${rows.map((x) => `<tr class="click st-${x.status}" data-act="isopen" data-id="${x.r.id}"><td><a href="#insp-${x.r.id}-report" data-act="isrep" data-id="${x.r.id}">${esc(x.container)}</a></td><td>${esc(x.supplier || '–')}</td><td>${fdate(x.date)}</td><td class="num">${fmt(x.qty, 3, ' mt')}</td><td class="num">${fmt(x.avgT, 1)}</td><td class="num">${fmt(x.release, 1)}</td><td>${x.thermo}</td><td><span class="badge ${x.status}">${cliStatusLabel(x.status)}</span></td></tr>`).join('') || '<tr><td colspan="8" class="center muted">No inspection found</td></tr>'}
      </tbody></table></div><p class="hint pad">Tap the container number to open its CICL report.</p>
      ${App.can('cli', true) ? '<button class="fab low" data-act="go" data-to="cli-new" aria-label="New inspection">+</button>' : ''}</div>`;
    },
    onSearch: (q) => { st.q = q; const pos = $('[data-search]').selectionStart; App.rerender(); const i = $('[data-search]'); i.focus(); i.setSelectionRange(pos, pos); },
    actions: {
      sort: (el) => { const k = el.dataset.key; st.dir = st.sort === k ? -st.dir : 1; st.sort = k; App.rerender(); },
      isf: (el) => { st.status = el.dataset.k; App.rerender(); },
      isrep: (el, ev) => { ev.stopPropagation(); if (App.can('cicl')) App.go(`insp-${el.dataset.id}-report`); else toast('No access to CICL reports'); },
      isopen: (el) => {
        const r = all.find((x) => x.id === el.dataset.id);
        openSheet([
          { label: 'Edit', color: '#3b6fd1', icon: I.next, fn: () => App.go(`insp-${r.id}-0`) },
          ...(App.can('cicl') ? [{ label: 'CICL report', color: '#f39324', icon: I.report, fn: () => App.go(`insp-${r.id}-report`) }] : []),
          ...(App.can('cli', true) ? [{ label: 'Duplicate', color: '#2e9a47', icon: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11z"/></svg>', fn: async () => { const n = newInspection(); n.general = { ...clone(r.general), containerNo: '', sealNo: '', cscPhoto: null, loadingDt: nowLocal() }; n.loading = { type: r.loading.type, bundleType: r.loading.bundleType, ispm: r.loading.ispm, positions: {}, count: r.loading.count }; await DB.put('inspections', n); toast('Inspection duplicated (product, supplier & loading set-up)'); App.go(`insp-${n.id}-1`); } }] : []),
          ...(App.user.admin || r.createdBy === App.user.id ? [{ label: 'Delete', color: '#c62828', icon: I.close, fn: async () => { if (await confirmBox(`Delete inspection <b>${esc(r.general.containerNo || '')}</b>?`, 'Delete', true)) { await DB.del('inspections', r.id); App.render(); } } }] : []),
        ]);
      },
      ismore: () => openPop([{ label: 'Export inspections (CSV)', fn: () => downloadText(`container_inspections_${today()}.csv`, csv([['Container', 'Seal', 'Supplier', 'Loading date', 'Product', 'Quantity (mt)', 'Gross (mt)', 'Average °C', 'FCL release °C', 'Set °C', 'Thermorecorder', 'Issues', 'Status', 'Validated by'], ...rowsAll.map((x) => [x.container, x.r.general.sealNo, x.supplier, x.date, x.r.general.product, x.qty, x.r.general.gross, x.avgT?.toFixed(1), x.release, x.r.thermo.setT, x.r.thermo.serial, (x.r.checking.issues || []).length, cliStatusLabel(x.status), x.r.validation.validatedBy])]), 'text/csv') }]),
    },
  };
});

/* ---------- CICL report (one page) ---------- */
App.route(/^insp-(\w+)-report$/, async (id) => {
  if (!App.can('cicl')) { toast('No access to CICL reports'); App.go('cli'); return; }
  const r = await DB.get('inspections', id); if (!r) { App.go('cli-summary'); return; }
  const G = r.general, C = r.checking, T = r.thermo, L = r.loading, V = r.validation;
  const yn = (v) => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : v === 'na' ? 'N/A' : '–');
  const kv = (pairs) => `<table class="kv">${pairs.reduce((acc, p, i) => acc + (i % 2 === 0 ? '<tr>' : '') + `<td>${esc(p[0])}</td><td>${p[1] ?? '–'}</td>` + (i % 2 === 1 ? '</tr>' : i === pairs.length - 1 ? '<td></td><td></td></tr>' : ''), '')}</table>`;
  const pos = Object.entries(L.positions || {}).sort((a, b) => a[0] - b[0]);
  const temps = pos.map(([, p]) => num(p.temp)).filter((x) => x !== null);
  const photos = [[G.cscPhoto, 'CSC plate'], [T.serialPhoto, 'Thermorecorder'], [T.setPhoto, 'Set T°'], [T.initialPhoto, 'FCL initial'], [T.closurePhoto, 'FCL closure'], [V.photo, 'Validation'], ...(C.issues || []).map((x, i) => [x.photo, `Issue ${i + 1}`])].filter(([p]) => p);
  const html = `<div class="report">
    <div class="rhead"><img src="assets/logo.png" alt="DENIS"><div><h2>Container Inspection &amp; Loading Checklist</h2><div class="small right">CICL report · ${esc(G.containerNo || '')} · ${fdt(new Date().toISOString())}</div></div></div>
    <h3>1. General information</h3>${kv([['Supplier', esc(G.supplier)], ['Loading date & hour', fdt(G.loadingDt)], ['Product description', esc(G.product)], ['Loading place', esc(G.place)], ['Packing', esc(G.packing)], ['Container number', `<b>${esc(G.containerNo)}</b>`], ['Seal number', esc(G.sealNo)], ['Quantity', fmt(num(G.qty), 3, ' mt')], ['Net / gross weight', `${fmt(num(G.net), 3)} / ${fmt(num(G.gross), 3)} mt`], ['Structural weight limit', fmt(num(G.structLimit), 3, ' mt') + (num(G.gross) > num(G.structLimit) && num(G.structLimit) ? ' <b class="cell-ko">EXCEEDED</b>' : '')], ['Use of genset', yn(G.genset)], ['Shipping carrier', esc(G.carrier)], ['Time at origin', esc(G.timeOrigin)], ['Port of landing', esc(G.port)], ['Transportation time', esc(G.transportTime)]])}
    <h3>2. Container checking</h3>${kv([['Structurally sound', yn(C.sound)], ['Weather tight', yn(C.weather)], ['No false compartment', yn(C.noFalse)], ['No unmanifested materials', yn(C.noUnmanifested)], ['Issue found', yn(C.issueFound)], ['Number of issues', (C.issues || []).length]])}
    ${(C.issues || []).length ? `<table class="kv" style="margin-top:4px">${C.issues.map((x, i) => `<tr><td>Issue ${i + 1}</td><td>${esc([x.type, x.side, x.location].filter(Boolean).join(' · '))} — ${esc(x.desc || '')}${x.corrective ? `<br><i>Corrective action:</i> ${esc(x.corrective)}` : ''} ${x.decision ? `<span class="badge ${x.decision}">${x.decision}</span>` : ''}</td></tr>`).join('')}</table>` : ''}
    <h3>3. Thermorecorder &amp; temperature information</h3>${kv([['Serial number', esc(T.serial)], ['Time started', esc(T.timeStarted)], ['Type', esc(T.type)], ['Clock sound', yn(T.clock)], ['Adapted for -25 °C', yn(T.adapted)], ['Registration time', fmt(num(T.regDays), 0, ' days')], ['Set T°C', fmt(num(T.setT), 1) + (num(T.setT) > App.specs.minSetTemp ? ' <b class="cell-ko">above spec</b>' : '')], ['FCL release T°C', fmt(num(T.releaseT), 1)], ['FCL initial T°C', fmt(num(T.initialT), 1)], ['FCL closure T°C', fmt(num(T.closureT), 1)]])}
    <h3>4. Loading plan &amp; product temperature</h3>${kv([['Type of loading', L.type === 'bundle' ? 'Bundle' + (L.bundleType ? ' — ' + esc(L.bundleType) : '') : L.type === 'loose' ? 'Loose' : '–'], ['ISPM #15 certified', yn(L.ispm)], ['Positions measured', `${temps.length} / ${L.count || 26}`], ['Average / min / max', temps.length ? `<b>${fmt(avg(temps), 1)}</b> / ${fmt(Math.min(...temps), 1)} / ${fmt(Math.max(...temps), 1)} °C` : '–']])}
    ${pos.length ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin-top:6px">${pos.map(([n, p]) => `<div style="background:${tempColor(num(p.temp))};color:#fff;border-radius:3px;padding:3px 6px;font-size:11px;min-width:58px;text-align:center"><b>${n}</b> ${fmt(num(p.temp), 1)}°${p.lot ? `<br>${esc(p.lot)}` : ''}</div>`).join('')}</div>` : ''}
    <h3>5. Validation</h3>${kv([['Temperature & timeframe within spec', yn(V.inSpec)], ['Shipment statement', V.statement ? `<span class="badge ${V.statement}">${cliStatusLabel(V.statement)}</span>` : '–'], ['Description of the issue', esc(V.desc)], ['Validated by', V.validatedBy ? `${esc(V.validatedBy)} · ${fdt(V.validatedAt)}` : '–']])}
    ${photos.length ? `<h3>Photos</h3><div class="photos">${photos.map(([p, l]) => `<figure style="margin:0"><img src="${p}" alt=""><figcaption class="small center">${esc(l)}</figcaption></figure>`).join('')}</div>` : ''}
    ${(r.comments || []).length ? `<h3>Comments</h3>${r.comments.map((c) => `<p class="small"><b>${esc(c.user)}</b> · ${fdt(c.ts)}<br>${esc(c.text)}</p>`).join('')}` : ''}
    <div class="sign"><div>Inspector — ${esc(r.createdByName || '')}</div><div>Supplier representative</div></div></div>`;
  return { render: () => `<div class="screen" style="max-width:900px">${topbar('CICL report', { left: 'back', backTo: App.can('inspSummary') ? 'cli-summary' : 'cli', right: `<button class="iconbtn" data-act="pr" aria-label="Print">${I.report}</button>` })}${html}<div class="pad no-print row"><button class="btn light" data-act="go" data-to="insp-${id}-0">Edit inspection</button><button class="btn sp" data-act="pr">Print / save as PDF</button></div></div>`, actions: { pr: printPage } };
});
