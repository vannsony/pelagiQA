/* DENIS QA — Quality control module */
'use strict';

/* ---------- generic list editor (rows edited in a modal) ---------- */
const Lists = {};
function listTable(key, cfg, rec) {
  Lists[key] = cfg;
  const rows = get(rec, cfg.path) || [];
  const head = cfg.cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.l)}</th>`).join('');
  const body = rows.map((r, i) => `<tr class="click" data-act="ledit" data-list="${key}" data-i="${i}">${cfg.cols.map((c) => `<td class="${c.num ? 'num' : ''}">${c.f ? c.f(r, i, rows) : esc(r[c.k] ?? '–')}</td>`).join('')}</tr>`).join('');
  return `<div class="tablewrap"><table class="t"><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${cfg.cols.length}" class="muted center">${esc(cfg.empty || 'Nothing recorded yet')}</td></tr>`}</tbody>${cfg.foot && rows.length ? `<tfoot><tr>${cfg.foot(rows)}</tr></tfoot>` : ''}</table></div>
  ${cfg.noAdd ? '' : `<button class="btn ghost" data-act="ladd" data-list="${key}">＋ ${esc(cfg.addLabel || 'Add')}</button>`}`;
}
function openListItem(key, i) {
  const cfg = Lists[key]; const host = App.view.rec; const arr = get(host, cfg.path) || [];
  const isNew = i === null;
  const item = isNew ? (cfg.init ? cfg.init(arr) : {}) : clone(arr[i]);
  const ro = App.view.readOnly;
  openModal({
    title: (cfg.title ? cfg.title(item, isNew ? arr.length : i) : 'Item'), rec: item, wide: cfg.wide,
    body: (r) => `<fieldset ${ro ? 'disabled' : ''}>${cfg.form(r)}</fieldset>`,
    calc: cfg.calc,
    buttons: [
      ...(!isNew && !ro ? [['Delete', 'ldel', async () => { if (!(await confirmBox('Delete this entry?', 'Delete', true))) return; arr.splice(i, 1); set(host, cfg.path, arr); App.dirty(); App.rerender(); }, 'danger']] : []),
      ...(ro ? [] : [['Save', 'lsave', () => {
        const err = cfg.validate && cfg.validate(Modal.rec); if (err) { toast(err); return; }
        if (isNew) arr.push(Modal.rec); else arr[i] = Modal.rec; set(host, cfg.path, arr); closeModal(); App.dirty(); App.rerender(); cfg.after && cfg.after(Modal.rec);
      }, '']]),
    ],
  });
}
EditActions.ladd = (el) => openListItem(el.dataset.list, null);
EditActions.ledit = (el) => openListItem(el.dataset.list, +el.dataset.i);
EditActions.inc = (el) => { const tgt = el.closest('#modal-root') ? Modal.rec : App.view.rec; const v = Math.max(0, (num(get(tgt, el.dataset.path)) || 0) + (+el.dataset.d)); set(tgt, el.dataset.path, v); if (el.closest('#modal-root')) Modal.refresh(); else { App.dirty(); App.rerender(); } };

/* ---------- lot model ---------- */
const LOT_SECTIONS = [
  { k: 'lotid', l: 'Lot', title: 'Lot identification', ic: 'nav-lotid', svg: 'tag', perm: 'newLot' },
  { k: 'parasite', l: 'Parasite', title: 'Parasite', ic: 'nav-parasite', svg: 'fish', perm: 'newLot', f: 'parasite' },
  { k: 'distribution', l: 'Distribution', title: 'Distribution', ic: 'nav-distribution', svg: 'chart', perm: 'newLot', f: 'legacyQC' },
  { k: 'onlineqc', l: 'Online QC', title: 'Online QC', ic: 'nav-onlineqc', svg: 'check', perm: 'newLot', f: 'legacyQC' },
  { k: 'inspection', l: 'Inspection', title: 'Inspection', ic: 'nav-onlineqc', svg: 'check', perm: 'newLot' },
  { k: 'belly', l: 'BR', title: 'Belly resistance (BR)', ic: 'nav-belly', svg: 'gauge', perm: 'newLot' },
  { k: 'assessment', l: 'Visual', title: 'Visual assessment', ic: 'nav-assessment', svg: 'eye', perm: 'newLot' },
  { k: 'freezing', l: 'Freezing', title: 'Freezing', ic: 'nav-freezing', svg: 'snow', perm: 'newLot', f: 'freezing' },
  { k: 'thawing', l: 'Defrost', title: 'Defrost', ic: 'nav-thawing', svg: 'thermo', perm: 'thawing', f: 'legacyQC' },
].filter((s) => !s.f || FEATURES[s.f]);
/* next section in the order of the bottom bar: Lot → Inspection → BR → Visual → lot report */
/* buttons for the usual values, with an optional free-text box for any other one */
function chipsOther(path, label, rec, opts, otherPh) {
  const v = path.split('.').reduce((o, k) => o?.[k], rec) || '', other = v && !opts.includes(v);
  return `<div class="f"><span>${esc(label)}</span><div class="chips choice">${opts.map((x) => `<button type="button" class="chip ${x === v ? 'on' : ''}" data-act="setv" data-path="${path}" data-val="${esc(x)}">${esc(x)}</button>`).join('')}</div>${otherPh ? `<input data-bind="${path}" value="${other ? esc(v) : ''}" placeholder="${esc(otherPh)}" autocomplete="off" style="margin-top:6px">` : ''}</div>`;
}
function nextSecBtn(cur) {
  const i = LOT_SECTIONS.findIndex((s) => s.k === cur), nx = LOT_SECTIONS[i + 1];
  return `<div class="pad"><button class="btn block" ${nx ? `data-act="tab" data-k="${nx.k}">Next: ${esc(nx.title)} ›` : `data-act="go" data-to="lotreport-${App.view?.rec?.id || ''}">Next: lot report & decision ›`}</button></div>`;
}
function newLot() {
  return {
    id: uid(), lotNumber: '', productionDate: today(), status: 'in_progress', created: new Date().toISOString(), createdBy: App.user.id, createdByName: fullName(App.user),
    lotId: { catches: [], transports: [], unloading: {}, quantity: {} },
    assessment: { scores: {}, feed: { S: 0, M: 0, L: 0, XL: 0 }, histamine: {} },
    parasite: { types: ['Anisakis'], fish: [], photos: [] },
    distribution: { entries: { raw: [], fpw: [], fpl: [] }, target: null, otherName: null, other: {} },
    onlineqc: { samples: [], calibrations: [] },
    freezing: { mode: 'batch', batches: [], readings: [] },
    thawing: { blocks: [] },
    allocation: { sizes: [], pct: {} },
    comments: [],
  };
}
/* upgrade lots saved by v1.0 */
function migrateLot(l) {
  if (l.lotId?.productType) { const p = l.lotId.productType; l.lotId.productType = /HGT|Tailed/i.test(p) ? 'HGT' : /\(HG\)|Headed & Gutted|^HG$/i.test(p) ? 'HG' : /WR|Whole/i.test(p) ? 'WR' : p; }
  const D = l.distribution = l.distribution || {};
  if (!D.entries) {
    D.entries = { raw: [], fpw: [], fpl: [] };
    for (const t of ['raw', 'fpw', 'fpl']) {
      const a = D.data?.[t] || [];
      (a[0] || []).forEach((v) => D.entries[t].push({ s: 0, v }));
      [1, 2].forEach((i) => (a[i] || []).forEach((v) => D.entries[t].push({ s: 1, v, n: D.species?.[i] || 'Other species' })));
      (a[3] || []).forEach((v) => D.entries[t].push({ s: 2, v }));
    }
    D.target = D.species?.[0] || null; D.otherName = D.species?.[1] || D.species?.[2] || null; D.other = {};
    delete D.data; delete D.species;
  }
  (l.thawing?.blocks || []).forEach((b) => { b.defects = b.defects || {}; if (b.fwgWeight != null && b.defects.fwg == null) b.defects.fwg = b.fwgWeight; delete b.fwgWeight; });
  return l;
}
const dv = (lot, tab, s) => (lot.distribution.entries[tab] || []).filter((e) => e.s === s).map((e) => e.v);
function lotDone(lot, k) {
  switch (k) {
    case 'lotid': return !!(lot.lotNumber && lot.lotId?.producer);
    case 'assessment': return Object.keys(lot.assessment?.scores || {}).length > 0;
    case 'inspection': return (lot.inspections || []).some((i) => i.fish.length);
    case 'belly': return (lot.belly?.values || []).some((v) => v !== null && v !== undefined);
    case 'parasite': return (lot.parasite?.fish || []).length > 1;
    case 'distribution': return ['raw', 'fpw', 'fpl'].some((t) => (lot.distribution?.entries?.[t] || []).length);
    case 'onlineqc': return (lot.onlineqc?.samples || []).length > 0;
    case 'freezing': return (lot.freezing?.batches || []).length + (lot.freezing?.readings || []).length > 0;
    case 'thawing': return (lot.thawing?.blocks || []).length > 0;
  }
  return false;
}
function fishSpecName(lot, sp) { const n = (sp || lot.lotId?.fishType || 'Sardine'); return App.specs.sizes[n] ? n : (n.includes('ackerel') ? 'Mackerel' : 'Sardine'); }
function isWR(lot) { return /WR|Whole/i.test(lot.lotId?.productType || ''); }
function defectClass(lot, k, v) {
  const s = App.specs.discrepancies[k]; if (!s || v === null) return '';
  const border = FEATURES.cutDefects && !isWR(lot) ? s.hgt : s.wr;
  if (s.reject !== null && s.reject !== undefined && s.reject > 0 && s.reject < 100 && v >= s.reject) return 'cell-ko';
  if (border !== null && border !== undefined && v > border) return 'cell-warn';
  return '';
}
/* target fish = the fish type chosen in Lot ID (mackerel lot → mackerel is the target) */
const lotSpecies = (lot, i) => i === 2 ? 'Foreign matter' : i === 1 || i === 3 ? 'Other species' : (lot.lotId?.fishType || lot.distribution.target || 'Target fish');
const spFamily = (n) => (/mackerel/i.test(n || '') ? 'mackerel' : /sardin/i.test(n || '') ? 'sardine' : (n || '').toLowerCase());
/* discrepancies shown depend on the product type (fresh fish) */
function qcDefectKeys(lot) {
  const p = lot.lotId?.productType || '';
  const wr = ['hd', 'soft', 'mash', 'brk', 'bb', 'lbb', 'ld'], hg = [...wr, 'oc', 'gc', 'fwg'], hgt = [...hg, 'tails', 't1'];
  if (!FEATURES.cutDefects) return wr;
  return /HGT|Tailed/i.test(p) ? hgt : /HG|Headed/i.test(p) ? hg : /WR|Whole/i.test(p) ? wr : hgt;
}
const qcDefects = (lot) => qcDefectKeys(lot).map((k) => REF.defects.find((d) => d.k === k));
const defrostDefects = (lot) => ['ox', 'fb', ...qcDefectKeys(lot)].map((k) => REF.defects.find((d) => d.k === k));

/* ---------- QC home: lots in progress + start a new lot (thumb zone) ---------- */
App.route(/^qc$/, async () => {
  const lots = (await DB.all('lots')).map(migrateLot).sort((a, b) => (b.updated || b.created).localeCompare(a.updated || a.created));
  const open = lots.filter((l) => (l.status || 'in_progress') === 'in_progress');
  const recent = lots.filter((l) => (l.status || 'in_progress') !== 'in_progress').slice(0, 5);
  const card = (l) => `<button class="lotrow" data-act="go" data-to="lot-${l.id}-${LOT_SECTIONS.find((s) => !lotDone(l, s.k))?.k || 'lotid'}">
    <span class="lr-main"><b>${esc(l.lotNumber || 'New lot')}</b><small>${esc([l.lotId?.producer, l.lotId?.fishType, fdate(l.productionDate)].filter(Boolean).join(' · '))}</small>
    <span class="lr-steps">${LOT_SECTIONS.map((s) => `<i class="${lotDone(l, s.k) ? 'on' : ''}" title="${esc(s.title)}"></i>`).join('')}</span></span>${statusChip(l.status)}<span class="lr-go">${LI.chev}</span></button>`;
  return {
    render: () => `<div class="screen">${topbar('Quality control', { right: `<button class="iconbtn" data-act="go" data-to="specs" aria-label="Online specs">${LI.sliders}</button>` })}<div class="content">
      ${App.can('lotSummary') ? `<button class="navcard" data-act="go" data-to="qc-summary"><span class="nc-ic">${LI.chart}</span><span><b>Lot summary & dashboard</b><small>${lots.length} lot(s) · traffic lights, trends, exports</small></span>${LI.chev}</button>` : ''}
      <h2 class="h2">In progress <span>${open.length}</span></h2>
      ${open.length ? `<div class="list">${open.map(card).join('')}</div>` : '<p class="empty">No lot in progress. Start a new lot below.</p>'}
      ${recent.length ? `<h2 class="h2">Recently closed</h2><div class="list">${recent.map(card).join('')}</div>` : ''}
      </div>${App.can('newLot', true) ? `<div class="dock"><button class="btn block big" data-act="go" data-to="qc-new">${LI.plus} New lot</button></div>` : ''}</div>`,
  };
});
App.route(/^qc-new$/, async () => {
  if (!App.can('newLot', true)) { toast('You do not have access to create lots'); App.go('qc'); return; }
  const lot = newLot(); await DB.put('lots', lot); location.replace('#lot-' + lot.id + '-lotid');
});

/* ---------- lot workspace ---------- */
App.route(/^lot-(\w+)-(\w+)$/, async (id, sk) => {
  const lot = await DB.get('lots', id);
  if (!lot) { toast('Lot not found'); App.go('qc-summary'); return; }
  migrateLot(lot);
  const S = QCS[sk]; if (!S) { App.go(`lot-${id}-lotid`); return; }
  const meta = LOT_SECTIONS.find((s) => s.k === sk) || { title: S.title, perm: S.perm };
  const readOnly = !App.can(meta.perm, true);
  if (!App.can(meta.perm)) { toast('No access to this section'); App.go('qc'); return; }
  const v = {
    rec: lot, sk, readOnly, st: v_state(id, sk),
    save: async () => { lot.updated = new Date().toISOString(); lot.updatedBy = fullName(App.user); await DB.put('lots', lot); },
    render() {
      const focus = S.focus && S.focus(lot, v);
      return `<div class="screen lotscreen ${focus ? 'focus' : ''}">${focus ? '' : topbar(lot.lotNumber || 'New lot', { sub: `${esc(meta.title)} · ${esc(lot.lotId?.producer || '')} ${fdate(lot.productionDate)}`, save: true, right: statusChip(lot.status), homeTo: sk === 'status' ? `lot-${id}-lotid` : 'qc' })}
      ${readOnly ? '<div class="readonly-banner">Read-only — you do not have write access to this section.</div>' : ''}
      <div class="content"><fieldset ${readOnly ? 'disabled' : ''}>${S.render(lot, v)}</fieldset></div>
      ${(() => { const fab = typeof S.fab === 'function' ? S.fab(lot, v) : S.fab; return fab && !readOnly ? `<button class="fab" data-act="${fab}" aria-label="Add">+</button>` : ''; })()}
      ${focus ? '' : tabbar(lot, sk)}</div>`;
    },
    calc: () => S.calc ? S.calc(lot, v) : null,
    after: (el) => S.after && S.after(lot, v, el),
    onChange: (p, val, el) => S.onChange && S.onChange(lot, v, p, val, el),
    actions: {
      ...EditActions, ...(S.actions || {}),
      tab: (el) => App.go(`lot-${id}-${el.dataset.k}`),
      lotmenu: () => lotSheet(lot),
    },
  };
  return v;
});
const _vstate = {};
function v_state(id, sk) { const k = id + sk; return (_vstate[k] = _vstate[k] || {}); }
function tabbar(lot, cur) {
  return `<nav class="tabbar" style="grid-template-columns:repeat(${LOT_SECTIONS.length + 1},1fr)">${LOT_SECTIONS.map((s) => `<button class="${s.k === cur ? 'on' : ''}" data-act="tab" data-k="${s.k}" aria-label="${esc(s.title)}"><span class="ti">${LI[s.svg] || LI.clip}${lotDone(lot, s.k) ? '<i class="dot"></i>' : ''}</span><span class="tl">${s.l}</span></button>`).join('')}<button class="more ${cur === 'status' ? 'on' : ''}" data-act="lotmenu" aria-label="More"><span class="ti">${LI.more}</span><span class="tl">More</span></button></nav>`;
}
function lotSheet(lot) {
  openSheet([
    { label: 'Comment', color: '#3b6fd1', icon: I.comment, fn: () => commentsModal(lot, 'lots') },
    ...(App.can('lotStatus') ? [{ label: 'Lot status', color: '#8e3fb0', icon: I.status, busy: 'Checking the lot data…', fn: () => App.go(`lot-${lot.id}-status`) }] : []),
    { label: 'Lot report', color: '#f39324', icon: I.report, busy: 'Preparing the lot report…', fn: () => App.go(`lotreport-${lot.id}`) },
    { label: 'PDF report (A4)', color: '#c62828', icon: I.report, fn: async () => { await App.flush(); lotPdfOut(lot); } },
    { label: 'Send lot data', color: '#0a8f6a', icon: '<svg viewBox="0 0 24 24"><path d="M2 21 23 12 2 3v7l15 2-15 2z"/></svg>', fn: async () => { await App.flush(); sendLotNow(lot); } },
    ...(App.can('newLot', true) ? [{ label: 'Duplicate', color: '#2e9a47', icon: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11z"/></svg>', fn: () => duplicateLot(lot) }] : []),
    ...(App.user.admin || lot.createdBy === App.user.id ? [{ label: 'Delete lot', color: '#c62828', icon: I.close, fn: async () => { if (await confirmBox(`Delete lot <b>${esc(lot.lotNumber || 'without number')}</b> and all its data?`, 'Delete', true)) { await DB.del('lots', lot.id); App.view = null; App.go('qc'); toast('Lot deleted'); } } }] : []),
  ]);
}
function commentsModal(rec, store) {
  const draft = { text: '', file: null };
  const list = () => (rec.comments || []).map((c) => `<div class="comment"><div class="meta">${fdt(c.ts)}</div><div class="bub"><b>${esc(c.user)}</b>${esc(c.text)}${c.file ? `<div><img src="${c.file}" style="max-width:160px;margin-top:6px;border-radius:4px"></div>` : ''}</div></div>`).join('') || '<p class="muted small">No comments yet.</p>';
  openModal({
    title: 'Comments', rec: draft, wide: true,
    body: (r) => `<div style="max-height:46vh;overflow:auto">${list()}</div><hr>${F.area('text', 'Add a comment', r, { ph: 'Comments' })}${F.photo('file', r, 'Attachment')}`,
    buttons: [['Post', 'cpost', async () => {
      if (!Modal.rec.text?.trim() && !Modal.rec.file) return toast('Write a comment first');
      rec.comments = [...(rec.comments || []), { ts: new Date().toISOString(), user: fullName(App.user), text: Modal.rec.text.trim(), file: Modal.rec.file }];
      await DB.put(store, rec); Modal.rec.text = ''; Modal.rec.file = null; Modal.refresh(); toast('Comment added');
    }, '']],
  });
}

/* ================= sections ================= */
const QCS = {};

/* ----- Lot ID ----- */
QCS.lotid = {
  render(lot) {
    const L = lot.lotId;
    const catches = listTable('catches', {
      path: 'lotId.catches', addLabel: 'Add a catch', title: (_, i) => `Catch information ${i + 1}`,
      init: () => ({ dt: nowLocal() }),
      cols: [{ l: 'Date & time', f: (r) => fdt(r.dt) }, { l: 'Qty (mt)', num: 1, f: (r) => fmt(num(r.qty), 3) }, { l: 'Hatch ID', k: 'hatch' }, { l: 'Zone', k: 'zone' }, { l: 'T °C', num: 1, f: (r) => fmt(num(r.temp), 1) }],
      foot: (rows) => `<td>Total</td><td class="num">${fmt(sum(rows.map((r) => r.qty)), 3)}</td><td colspan="3"></td>`,
      form: (r) => `${F.dt('dt', 'Catch date & hour', r)}<div class="grid2">${F.num('qty', 'Fishing quantity (mt)', r)}${F.text('hatch', 'Hatch ID', r)}${F.text('zone', 'Fishing zone', r, { req: 1 })}${F.num('temp', 'Temperature (°C)', r)}</div>`,
      validate: (r) => !r.zone ? 'Fishing zone is required' : null,
    }, lot);
    const transports = listTable('transports', {
      path: 'lotId.transports', addLabel: 'Add a transport', title: (_, i) => `Transport information ${i + 1}`,
      cols: [{ l: 'Time (h)', num: 1, f: (r) => fmt(num(r.time), 1) }, { l: 'Truck ID', k: 'truck' }, { l: 'kg/unit', num: 1, f: (r) => fmt(num(r.qtyUnit), 1) }, { l: 'Units', num: 1, f: (r) => fmt(num(r.units), 0) }, { l: 'T °C', num: 1, f: (r) => fmt(num(r.temp), 1) + (r.photo ? ' 📷' : '') }, { l: 'Total (kg)', num: 1, f: (r) => fmt((num(r.qtyUnit) || 0) * (num(r.units) || 0), 0) }],
      foot: (rows) => `<td colspan="5">Total quantity</td><td class="num">${fmt(sum(rows.map((r) => (num(r.qtyUnit) || 0) * (num(r.units) || 0))) / 1000, 3)} mt</td>`,
      form: (r) => `<div class="grid2">${F.num('time', 'Transportation time (h)', r)}${F.text('truck', 'Truck ID', r)}${F.num('qtyUnit', 'Quantity (kg)/unit', r)}${F.num('units', 'Number of unit', r)}${F.num('temp', 'Fish temperature (°C)', r)}<div class="f"><span>Photo of the probe reading</span>${F.photo('photo', r, '', { icon: I.probe })}</div></div><p class="total">Total: <span data-mcalc="t">–</span></p>`,
      calc: (r) => { const e = $('[data-mcalc=t]'); if (e) e.textContent = fmt((num(r.qtyUnit) || 0) * (num(r.units) || 0), 0, ' kg'); },
    }, lot);
    if (!FEATURES.lotExtras) {
      return `${sec('gen', 'Lot', `<div class="grid2">${F.text('lotNumber', 'Lot number', lot, { req: 1 })}${F.date('productionDate', 'Production date', lot)}</div>${F.text('lotId.producer', 'Producer', lot)}${F.choice('lotId.fishType', 'Fish type', lot, REF.fishTypes)}${F.choice('lotId.productType', 'Product type', lot, REF.productTypes)}${F.text('lotId.size', 'Size', lot, { histAll: true, ph: 'Type a size — it becomes a button' })}${chipsOther('lotId.grade', 'Grade', lot, ['P', 'A', 'B', 'C', '-'], null)}${F.area('lotId.comment', 'Comment', lot)}`)}
    ${sec('boat', 'Boat & fishing', `${F.text('lotId.boat', 'Boat name (optional)', lot)}${F.choice('lotId.fishing', 'Fishing (optional)', lot, REF.fishingTypes)}${F.text('lotId.unloading.port', 'Unloading place (optional)', lot)}`, false, '<span class="opt-tag">optional</span>')}
    ${sec('qty', 'Quantity', `${F.choice('lotId.quantity.unitType', 'Type of unit', lot, REF.unitTypes)}<div class="grid2">${F.num('lotId.quantity.perUnit', 'Invoiced weight/unit (kg)', lot)}${F.num('lotId.quantity.units', 'Number of units', lot)}</div>
      <div class="f"><span>Blocks per unit</span><div class="seg wnseg">${[1, 2, 3, 4].map((n) => `<button type="button" class="${(num(lot.lotId.quantity.blocksPerUnit) || 1) === n ? 'on' : ''}" data-act="setv" data-path="lotId.quantity.blocksPerUnit" data-val="${n}">${n}</button>`).join('')}</div></div>
      <div class="total">Total quantity <span data-calc="qtot">–</span></div><div class="total">Inspection standard (IW) <span data-calc="qblk">–</span></div>`, false, '<span data-calc="x-qty"></span>')}
    ${nextSecBtn('lotid')}`;
    }
    return `<div class="pad" style="background:#d9d9d9;padding-top:6px;padding-bottom:6px"><div class="grid2">${F.text('lotNumber', 'Lot number', lot, { req: 1 })}${F.date('productionDate', 'Production date', lot)}</div></div>
    ${sec('gen', 'Lot', `<div class="grid2">${F.text('lotId.producer', 'Producer', lot)}${F.select('lotId.fishType', 'Fish type', lot, REF.fishTypes)}${F.select('lotId.productType', 'Product type (sets the defects list)', lot, REF.productTypes, { cls: 'span2' })}</div>`)}
    <div class="optlbl">Optional details</div>
    ${sec('more', 'Plant, boat & fishing technique', `<div class="grid2">${F.text('lotId.plant', 'Plant location', lot)}${F.text('lotId.boat', 'Boat name', lot)}${F.select('lotId.technique', 'Fishing technique', lot, REF.fishingTechniques)}</div>`, false)}
    ${sec('fish', 'Fishing information', catches, false, '<span data-calc="x-fish"></span>')}
    ${sec('unl', 'Unloading', `${F.dt('lotId.unloading.dt', 'Unloading date & hour', lot)}<div class="grid2">${F.text('lotId.unloading.port', 'Unloading port', lot)}${F.num('lotId.unloading.temp', 'Fish temperature (°C)', lot)}${F.num('lotId.unloading.qty', 'Unloaded quantity (mt)', lot)}</div>
      <div class="f"><span>Photos of the fish temperature during unloading</span><div class="photos">${(lot.lotId.unloading.photos || []).map((p, i) => (p ? F.photo(`lotId.unloading.photos.${i}`, lot, '', { icon: I.probe }) : '')).join('')}${F.photo(`lotId.unloading.photos.${(lot.lotId.unloading.photos || []).length}`, lot, '', { icon: I.probe })}</div></div>`, false, '<span data-calc="x-unl"></span>')}
    ${sec('tr', 'Transportation', transports, false, '<span data-calc="x-tr"></span>')}
    ${sec('qty', 'Quantity', `<div class="grid2">${F.select('lotId.quantity.unitType', 'Type of unit', lot, REF.unitTypes)}${F.num('lotId.quantity.perUnit', 'Invoiced weight/unit (kg)', lot)}${F.num('lotId.quantity.units', 'Total of unit', lot)}<div class="f"><span>&nbsp;</span><div class="total">Total quantity <span data-calc="qtot">–</span></div></div></div>`, false, '<span data-calc="x-qty"></span>')}
    ${sec('chain', 'Time–temperature chain', `<div data-calc="chain"></div>`, false, '<span data-calc="x-chain"></span>')}
    ${nextSecBtn('lotid')}`;
  },
  calc(lot) {
    const L = lot.lotId, q = L.quantity, qkg = (num(q.perUnit) || 0) * (num(q.units) || 0);
    const cMt = sum((L.catches || []).map((r) => r.qty)), tKg = sum((L.transports || []).map((r) => (num(r.qtyUnit) || 0) * (num(r.units) || 0)));
    const ch = lotChain(lot);
    return {
      qtot: fmt(qkg, 0, ' kg'), qblk: lotBlockKg(lot) ? `${fmt(lotBlockKg(lot), 2)} kg / block${(num(q.blocksPerUnit) || 1) > 1 ? ` (${fmt(num(q.perUnit), 1)} kg ÷ ${num(q.blocksPerUnit)})` : ''}` : '–',
      'x-fish': (L.catches || []).length ? `${(L.catches || []).length} catch · ${fmt(cMt, 3)} mt` : '',
      'x-unl': [num(L.unloading?.qty) !== null ? fmt(num(L.unloading.qty), 3, ' mt') : '', num(L.unloading?.temp) !== null ? fmt(num(L.unloading.temp), 1, ' °C') : ''].filter(Boolean).join(' · '),
      'x-tr': (L.transports || []).length ? `${(L.transports || []).length} truck · ${fmt(tKg / 1000, 3)} mt` : '',
      'x-qty': qkg ? `${fmt(qkg / 1000, 3)} mt` : '',
      'x-chain': ch.total ? `${fdurD(ch.total)} catch → frozen` : '',
      chain: chainHtml(lot, ch),
    };
  },
  onChange(lot, v, p) { if (p === 'lotNumber') { const s = $('.topbar h1'); if (s) s.textContent = lot.lotNumber || 'New lot'; } },
};
/* ---------- time–temperature chain: every timed temperature from fishing to the end of freezing ---------- */
function lotChain(lot) {
  const L = lot.lotId || {}, pts = [], phases = [];
  const T = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d.getTime(); };
  const chillRag = (v) => (v <= 2 ? 'g' : v < 10 ? 'a' : 'r');
  const catches = (L.catches || []).map((c, i) => ({ t: T(c.dt), v: num(c.temp), l: `Catch ${i + 1}${c.zone ? ' (' + c.zone + ')' : ''}` })).filter((p) => p.t);
  catches.forEach((p) => p.v !== null && pts.push({ ...p, rag: chillRag(p.v) }));
  const unl = T(L.unloading?.dt);
  if (catches.length && unl) phases.push({ a: Math.min(...catches.map((p) => p.t)), b: unl, l: 'Fishing → unloading', short: 'At sea' });
  if (unl && num(L.unloading?.temp) !== null) pts.push({ t: unl, v: num(L.unloading.temp), l: 'Unloading', rag: chillRag(num(L.unloading.temp)) });
  let tt = unl;
  if (unl) (L.transports || []).forEach((r, i) => { const h = num(r.time); if (!h) return; const a = tt; tt += h * 36e5; phases.push({ a, b: tt, l: `Transport ${i + 1}${r.truck ? ' (' + r.truck + ')' : ''}`, short: 'Truck' }); if (num(r.temp) !== null) pts.push({ t: tt, v: num(r.temp), l: `Truck ${r.truck || i + 1} arrival`, rag: chillRag(num(r.temp)) }); });
  const qc = (lot.onlineqc?.samples || []).map((s, i) => ({ t: T(s.dt), v: num(s.temp), l: `Online QC #${i + 1}` })).filter((p) => p.t);
  if (qc.length > 1) phases.push({ a: Math.min(...qc.map((p) => p.t)), b: Math.max(...qc.map((p) => p.t)), l: 'Production (online QC)', short: 'Production' });
  qc.forEach((p) => p.v !== null && pts.push({ ...p, rag: chillRag(p.v) }));
  const lim = App.specs.fishTempMax;
  (lot.freezing?.batches || []).forEach((b, i) => { const a = T(b.start), e = T(b.end); if (a && e) phases.push({ a, b: e, l: `Freezing batch ${i + 1}${b.freezer ? ' (' + b.freezer + ')' : ''}`, short: 'Freezing' }); if ((e || a) && num(b.temp) !== null) pts.push({ t: e || a, v: num(b.temp), l: `End of freezing batch ${i + 1}`, rag: num(b.temp) <= lim ? 'g' : 'r' }); });
  (lot.freezing?.readings || []).forEach((r, i) => { const t = T(r.dt); if (t && num(r.temp) !== null) pts.push({ t, v: num(r.temp), l: `Freezing reading ${i + 1}${r.bundle ? ' (bundle ' + r.bundle + ')' : ''}`, rag: num(r.temp) <= lim ? 'g' : 'r' }); });
  // merge consecutive bands with the same short label so the axis stays readable
  phases.sort((a, b) => a.a - b.a);
  const merged = []; phases.forEach((p) => { const m = merged[merged.length - 1]; if (m && m.short === p.short && p.a <= m.b + 36e5) { m.b = Math.max(m.b, p.b); m.l = m.short; } else merged.push({ ...p }); });
  const all = [...pts.map((p) => p.t), ...merged.flatMap((p) => [p.a, p.b])];
  const first = catches.length ? Math.min(...catches.map((p) => p.t)) : null;
  const frozenEnd = Math.max(0, ...(lot.freezing?.batches || []).map((b) => T(b.end) || 0), ...(lot.freezing?.readings || []).map((r) => T(r.dt) || 0));
  const total = first && frozenEnd > first ? (frozenEnd - first) / 36e5 : null;
  const freezeStart = Math.min(Infinity, ...(lot.freezing?.batches || []).map((b) => T(b.start) || Infinity), ...(lot.freezing?.readings || []).map((r) => T(r.dt) || Infinity));
  const toFreezer = first && freezeStart < Infinity ? (freezeStart - first) / 36e5 : null;
  const unlToFreezer = unl && freezeStart < Infinity ? (freezeStart - unl) / 36e5 : null;
  const fresh = pts.filter((p) => !/freez/i.test(p.l)).map((p) => p.v), warm = fresh.length ? Math.max(...fresh) : null;
  return { pts, phases: merged, total, toFreezer, unlToFreezer, warm, n: all.length };
}
function chainHtml(lot, ch) {
  ch = ch || lotChain(lot);
  const lim = App.specs.fishTempMax;
  return `${Charts.chain(ch.pts, ch.phases, { refs: [{ v: 2, s: 'a', l: '2°C' }, { v: 10, s: 'r', l: '10°C' }, { v: lim, s: 'r', l: `${lim}°C` }] })}
    <div class="vtiles" style="padding:8px 0 0">${Charts.tile('Catch → into freezer', fdurD(ch.toFreezer), null)}${Charts.tile('Unloading → into freezer', fdurD(ch.unlToFreezer), null)}${Charts.tile('Warmest before freezing', fmt(ch.warm, 1, ' °C'), ch.warm === null ? null : ch.warm <= 2 ? 'g' : ch.warm < 10 ? 'a' : 'r')}${Charts.tile('Catch → end of freezing', fdurD(ch.total), null)}</div>
    <div class="legend" style="margin-top:6px"><span>${ragBadge('g')} fresh ≤ 2 °C / frozen ≤ ${lim} °C</span><span>${ragBadge('a')} 2–10 °C</span><span>${ragBadge('r')} ≥ 10 °C or not frozen</span></div>
    <p class="hint">Uses the date, time and temperature of each catch, the unloading, every truck (timed from unloading), online QC controls and freezing. Tap a point for details.</p>`;
}
const lotQtyKg = (lot) => { const q = lot.lotId?.quantity || {}; const k = (num(q.perUnit) || 0) * (num(q.units) || 0); return k || null; };

/* ----- Fish assessment ----- */
const SCORE_ITEMS = [['texture', 'Meat texture'], ['freshness', 'Freshness'], ['scales', 'Scales'], ['bellyThick', 'Belly thickness'], ['bellyStrength', 'Belly strength'], ['fat', 'Fat content']];
const FEED_COL = { S: '#16A34A', M: '#EAB308', L: '#F97316', XL: '#E11D48' };
/* how to lay out the visual assessment photo: butterfly cuts on the left, section cuts on the right */
const VA_SKETCH = (() => {
  const B = '#2567CF';
  const bf = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${B}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18 L16 28 L4 38 M16 28 C34 18 70 12 120 12 L150 14 C166 18 172 26 174 30 C170 36 158 42 140 42 L60 44 C38 42 24 36 16 28"/><path d="M44 20 L118 -8 L118 20" /><path d="M24 28 L118 26 M60 32 L118 32" stroke-dasharray="4 4"/><path d="M118 14 L118 42" stroke-dasharray="3 3"/><circle cx="150" cy="27" r="2.5" fill="${B}"/><path d="M136 20 C140 26 140 32 136 38"/></g>`;
  const sc = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${B}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8 L18 22 L2 36 M18 22 L40 18 L40 28 L18 22"/><path d="M40 16 L40 30" stroke-dasharray="3 3"/>${[0, 1, 2].map((i) => `<ellipse cx="${60 + i * 30}" cy="22" rx="${10 + i}" ry="${14 + i}"/><ellipse cx="${58 + i * 30}" cy="28" rx="${5 + i}" ry="${6 + i}"/>`).join('')}<path d="M134 8 L134 36 M134 8 L150 8 C164 12 172 18 176 22 C172 28 164 34 150 36 L134 36" /><path d="M142 14 C146 20 146 26 142 32"/><circle cx="160" cy="21" r="2.5" fill="${B}"/></g>`;
  return `<svg viewBox="0 0 400 146" role="img" aria-label="Butterfly cuts on the left, section cuts on the right" style="width:100%;max-width:440px;display:block;margin:4px auto;background:#F4F7FC;border:1.5px dashed #9fb3d6;border-radius:12px">
    ${bf(8, 22, 1)}${bf(18, 74, 0.86)}<line x1="196" y1="10" x2="196" y2="128" stroke="#9fb3d6" stroke-dasharray="4 4"/>${sc(206, 8, 1)}${sc(212, 48, 0.92)}${sc(216, 86, 0.88)}
    <text x="98" y="139" font-size="11" font-weight="700" text-anchor="middle" fill="${B}">BUTTERFLY CUT</text><text x="300" y="139" font-size="11" font-weight="700" text-anchor="middle" fill="${B}">SECTION CUT</text></svg>`;
})();
QCS.assessment = {
  render(lot) {
    const A = lot.assessment;
    const scores = SCORE_ITEMS.map(([k, l]) => `<div class="score"><div class="lbl">${l}</div>${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="${A.scores[k] === n ? 'on s' + n : ''}" data-act="setv" data-toggle="1" data-path="assessment.scores.${k}" data-val="${n}">${n}</button>`).join('')}<div class="of">/5</div></div>`).join('');
    const feedTot = sum(Object.values(A.feed));
    const FEED_L = { S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra large' };
    const counters = ['S', 'M', 'L', 'XL'].map((k) => `<div class="feedrow"><span class="tag" style="background:${FEED_COL[k]};color:${k === 'M' ? '#222' : '#fff'}">${k}</span><span class="fl">${FEED_L[k]}<small>${feedTot ? pct((A.feed[k] || 0) / feedTot * 100, 0) : ''}</small></span><button type="button" class="m" data-act="inc" data-path="assessment.feed.${k}" data-d="-1" aria-label="Minus ${k}">−</button><output>${A.feed[k] || 0}</output><button type="button" class="p" data-act="inc" data-path="assessment.feed.${k}" data-d="1" aria-label="Plus ${k}">+</button></div>`).join('');
    const nature = ['Vegetal & Animal', 'Animal', 'Vegetal', 'No feed'].map((n) => `<button type="button" class="chip ${A.feedNature === n ? 'on' : ''}" data-act="setv" data-path="assessment.feedNature" data-val="${n}">${n}</button>`).join('');
    return `${sec('vis', 'Visual aspects', `<div style="margin:-10px -14px 0">${scores}</div><p class="small" style="margin:8px 0">Average score: <b data-calc="avgScore">–</b></p>${F.num('assessment.fatPct', 'Fat content (%)', lot)}
      <div class="f" style="margin-top:10px"><span>Visual assessment photo</span>${VA_SKETCH}<p class="hint" style="margin:4px 0 8px">Lay the fish on a clean tray: <b>butterfly cut</b> fish on the <b>left</b> (belly opened along the back), <b>section cuts</b> on the <b>right</b> (tail, 3 cross-sections, head). Take the picture from above.</p>${F.photo('assessment.fatPhoto', lot, 'Take the visual assessment photo')}</div>`)}
    ${sec('feed', 'Feed characteristics', `<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">${micBtn('fvoice', FeedVoice)}<span class="small muted">Voice: say "small", "medium", "3 large", "extra large"</span></div><div class="f"><span>Feed photo</span>${F.photo('assessment.feedPhoto', lot, 'Take the feed photo')}</div><div class="center">${Charts.donut(['S', 'M', 'L', 'XL'].map((k) => ({ v: A.feed[k] || 0, c: FEED_COL[k] })), feedTot ? String(feedTot) : '0', 130)}</div><div class="feedrows">${counters}</div>`)}
    ${sec('nat', 'Nature / type of feed', `<div class="chips">${nature}</div>`)}
    ${!FEATURES.histamine ? '' : sec('hist', 'Histamine analysis', `<div class="grid2"><div>${F.num('assessment.histamine.reception', '• At reception — results (ppm)', lot)}${F.photo('assessment.histamine.receptionDoc', lot, 'Attachment')}</div><div>${F.num('assessment.histamine.finished', '• Finished product — results (ppm)', lot)}${F.photo('assessment.histamine.finishedDoc', lot, 'Attachment')}</div></div>`)}
    ${nextSecBtn('assessment')}`;
  },
  calc(lot) { const v = Object.values(lot.assessment.scores).filter(Boolean); return { avgScore: v.length ? fmt(avg(v), 1) + ' / 5' : '–' }; },
};

/* ----- Parasite ----- */
const PLOC = [['guts', 'GUTS'], ['meat', 'MEAT'], ['anus', 'ANUS'], ['other', 'OTHER']];
function parasiteStats(lot, type) {
  const fish = lot.parasite.fish.filter((f) => f._done !== false);
  const n = fish.length; if (!n) return null;
  const per = fish.map((f) => PLOC.reduce((s, [k]) => s + (num(f[type]?.[k]) || 0), 0));
  const inf = per.filter((x) => x > 0);
  const loc = Object.fromEntries(PLOC.map(([k]) => [k, inf.length ? fish.filter((f) => (num(f[type]?.[k]) || 0) > 0).length / inf.length * 100 : 0]));
  const meat = fish.map((f) => num(f[type]?.meat) || 0).filter((x) => x > 0);
  return { n, infested: inf.length, prevalence: inf.length / n * 100, avg: avg(inf), std: stdev(inf), min: inf.length ? Math.min(...inf) : null, max: inf.length ? Math.max(...inf) : null, loc, total: sum(per),
    meatN: meat.length, meatPrev: meat.length / n * 100, meatAvg: avg(meat), meatStd: stdev(meat), meatMin: meat.length ? Math.min(...meat) : null, meatMax: meat.length ? Math.max(...meat) : null };
}
QCS.parasite = {
  render(lot, v) {
    const P = lot.parasite; const st = v.st;
    if (!P.fish.length) P.fish.push({});
    if (st.fish === undefined || st.fish >= P.fish.length) st.fish = P.fish.length - 1;
    st.type = P.types.includes(st.type) ? st.type : P.types[0];
    st.loc = st.loc || 'guts';
    const f = P.fish[st.fish];
    const types = P.types.map((t) => `<button type="button" class="ploc type ${t === st.type ? 'on' : ''}" data-act="ptype" data-t="${esc(t)}">${esc(t.toUpperCase())}</button>`).join('');
    const stats = P.types.map((t) => [t, parasiteStats(lot, t)]);
    const sumTable = `<div class="tablewrap"><table class="t"><thead><tr><th>Parasites</th>${stats.map(([t]) => `<th class="num">${esc(t)}</th>`).join('')}</tr></thead><tbody>
      <tr><td><b>Prevalence</b></td>${stats.map(([, s]) => `<td class="center">${s ? Charts.donut([{ v: s.infested, c: VZ.status.r }, { v: s.n - s.infested, c: VZ.status.g }], `<tspan fill="${s.infested ? VZ.status.r : VZ.status.g}">${pct(s.prevalence, 0)}</tspan>`, 92) + `<div class="small"><span class="pinf">${ragBadge('r')}Infested ${s.infested}/${s.n}</span><br><span>${ragBadge('g')}Clean ${s.n - s.infested}/${s.n}</span></div>` : '–'}</td>`).join('')}</tr>
      ${[['avg', 'Intensity — average'], ['std', 'Intensity — std'], ['min', 'Intensity — min'], ['max', 'Intensity — max']].map(([k, l]) => `<tr><td>${l}</td>${stats.map(([, s]) => `<td class="num">${s ? fmt(s[k], k === 'min' || k === 'max' ? 0 : 1) : '–'}</td>`).join('')}</tr>`).join('')}
      <tr><td><b>Meat</b> — prevalence</td>${stats.map(([, s]) => `<td class="num">${s ? `${pct(s.meatPrev, 0)} (${s.meatN}/${s.n})` : '–'}</td>`).join('')}</tr>
      ${[['meatAvg', 'Meat intensity — average'], ['meatStd', 'Meat intensity — std'], ['meatMin', 'Meat intensity — min'], ['meatMax', 'Meat intensity — max']].map(([k, l]) => `<tr><td>${l}</td>${stats.map(([, s]) => `<td class="num">${s ? fmt(s[k], k === 'meatMin' || k === 'meatMax' ? 0 : 1) : '–'}</td>`).join('')}</tr>`).join('')}
      ${PLOC.map(([k, l]) => `<tr><td>Location — ${l.toLowerCase()}</td>${stats.map(([, s]) => `<td>${s ? Charts.bar(s.loc[k], 100, pct(s.loc[k], 0)) : '–'}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`;
    return `<div class="sechead">Location and number of parasites found in each fish</div>
    <div class="fishno"><span>FISH</span><b>${st.fish + 1}</b><span>of ${P.fish.length}</span></div>
    <div class="pad small muted" style="padding:0 14px">Pick the parasite, tap a location, then type the count.</div>
    <div class="parasite-loc"><button type="button" class="iconbtn" style="color:var(--blue);width:30px" data-act="paddtype" aria-label="Add parasite type">⊕</button>${types}</div>
    <div class="kp2"><div class="side">${PLOC.map(([k, l]) => `<button type="button" class="opt ${k === st.loc ? 'on' : ''}" data-act="ploc" data-k="${k}"><small>${l}</small><b>${num(f[st.type]?.[k]) || 0}</b></button>`).join('')}</div>${keypad({ enter: 'Next ↓' })}</div>
    <div class="row pad"><button class="btn light" style="flex:1" data-act="pprev" ${st.fish === 0 ? 'disabled' : ''}>◀ Previous fish</button><button class="btn green" style="flex:1.4" data-act="pnext">Next fish ▶</button></div>
    <div class="pad right total" style="padding-top:0">Total fishes: ${P.fish.length}</div>
    ${sec('psum', 'Parasite summary', sumTable)}
    ${sec('pph', 'Pictures', `<div class="photos">${(P.photos || []).map((_, i) => F.photo(`parasite.photos.${i}`, lot)).join('')}${F.photo(`parasite.photos.${(P.photos || []).length}`, lot, 'Add')}</div>`, false)}`;
  },
  actions: {
    ptype: (el) => { App.view.st.type = el.dataset.t; App.rerender(); },
    ploc: (el) => { App.view.st.loc = el.dataset.k; App.view.st.buf = ''; App.rerender(); },
    async paddtype() {
      const P = App.view.rec.parasite;
      const left = REF.parasiteNames.filter((n) => !P.types.includes(n));
      openModal({ title: 'Parasite name', rec: { n: left[0] || '' }, body: (r) => `${F.select('n', 'Parasite', r, left)}${F.text('n', 'or type a name', r)}`, buttons: [['Add', 'padd', () => { const n = (Modal.rec.n || '').trim(); if (!n) return; if (!P.types.includes(n)) P.types.push(n); App.view.st.type = n; closeModal(); App.dirty(); App.rerender(); }, '']] });
    },
    key: (el) => {
      const lot = App.view.rec, st = App.view.st, k = el.dataset.k;
      const f = lot.parasite.fish[st.fish]; f[st.type] = f[st.type] || {};
      if (k === 'enter') { const i = PLOC.findIndex(([x]) => x === st.loc); st.loc = PLOC[(i + 1) % PLOC.length][0]; st.buf = ''; App.rerender(); return; }
      st.buf = st.buf || '';
      st.buf = k === 'del' ? st.buf.slice(0, -1) : (st.buf + k).replace(/^0+(?=\d)/, '').slice(0, 2);
      f[st.type][st.loc] = st.buf === '' ? 0 : +st.buf;
      App.dirty(); App.rerender();
    },
    pprev: () => { const st = App.view.st; st.fish = Math.max(0, st.fish - 1); st.buf = ''; st.loc = 'guts'; App.rerender(); },
    pnext: () => { const P = App.view.rec.parasite, st = App.view.st; if (st.fish === P.fish.length - 1) P.fish.push({}); st.fish++; st.buf = ''; st.loc = 'guts'; App.dirty(); App.rerender(); },
  },
};
function keypad(o = {}) {
  return `<div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-act="key" data-k="${n}">${n}</button>`).join('')}<button type="button" class="del" data-act="key" data-k="del" aria-label="Delete">${I.del}</button><button type="button" data-act="key" data-k="0">0</button><button type="button" class="enter" data-act="key" data-k="enter">${o.enter || 'enter'}</button></div>`;
}

/* ----- Distribution ----- */
const DTABS = [['raw', 'Raw material', 'WEIGHT', 'g'], ['fpw', 'Finish product', 'WEIGHT', 'g'], ['fpl', 'Finish product', 'LENGTH', 'mm']];
const SPC = [VZ.series[0], VZ.series[1], '#c0322b', VZ.series[2]];
const OTH = { 1: { name: 'otherName', note: 'other', l: 'Other species 1' }, 3: { name: 'otherName2', note: 'other2', l: 'Other species 2' } };
const spName = (lot, s) => {
  if (s === 0) return lotSpecies(lot, 0);
  if (s === 2) return 'Foreign matter';
  const n = lot.distribution[OTH[s].name], t = lotSpecies(lot, 0);
  /* 1st other species is the "other" pelagic: sardine for a mackerel lot, mackerel for a sardine lot */
  if (s === 1 && (!n || spFamily(n) === spFamily(t))) return spFamily(t) === 'mackerel' ? 'Sardine' : 'Mackerel';
  return n || OTH[s].l;
};
const FM_TYPES = ['Plastic', 'Wood', 'Metal', 'Glass', 'Stone / sand', 'Shell', 'Rope / net', 'Paper / cardboard', 'Other'];
function distStats(vals) {
  const v = vals.map(num).filter((x) => x !== null);
  const m = avg(v), s = stdev(v);
  return { n: v.length, total: sum(v), avg: m, median: median(v), min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null, std: s, stdPct: m && s !== null ? s / m * 100 : null };
}
function sizeAlloc(lot, sp, tab, vals) {
  const spec = App.specs.sizes[fishSpecName(lot, sp)] || {};
  const v = vals.map(num).filter((x) => x !== null); const tot = sum(v);
  if (tab === 'fpl') return []; /* length specs removed (weight only) */
  return Object.entries(spec).map(([cut, s]) => {
    const [lo, hi] = [s.wmin, s.wmax];
    const inR = v.filter((x) => x >= lo && x <= hi);
    return { cut, lo, hi, pcs: v.length ? inR.length / v.length * 100 : null, grm: tot ? sum(inR) / tot * 100 : null };
  });
}
/* stacked columns (target + other species) with the finished product as a line; drag to draw a range box */
function distChart(series, step, unit, lo, hi) {
  const all = series.flatMap((s) => s.vals);
  if (!all.length) return '<p class="muted small">No values yet.</p>';
  const d0 = Math.floor(Math.min(...all) / step) * step, d1 = Math.floor(Math.max(...all) / step) * step;
  const nb = Math.round((d1 - d0) / step) + 1;
  const bins = (vals) => { const b = Array(nb).fill(0); vals.forEach((x) => { b[Math.min(nb - 1, Math.floor((x - d0) / step + 1e-9))]++; }); return b; };
  const bars = series.filter((s) => s.type === 'bar').map((s) => ({ ...s, b: bins(s.vals) }));
  const lines = series.filter((s) => s.type === 'line').map((s) => ({ ...s, b: bins(s.vals) }));
  const W = 340, H = 180, pl = 28, pb = 26, pt = 10, bw = (W - pl - 8) / nb;
  const max = Math.max(1, ...Array.from({ length: nb }, (_, i) => sum(bars.map((s) => s.b[i]))), ...lines.flatMap((s) => s.b));
  const y = (n) => H - pb - (n / max) * (H - pb - pt);
  let svg = '';
  for (let i = 0; i < nb; i++) { let acc = 0; bars.forEach((s) => { const n = s.b[i]; if (!n) return; svg += `<rect x="${pl + i * bw + 1}" y="${y(acc + n)}" width="${Math.max(1, bw - 2)}" height="${y(acc) - y(acc + n)}" fill="${s.color}"><title>${s.label} ${fmt(d0 + i * step, 0)}–${fmt(d0 + (i + 1) * step, 0)}: ${n}</title></rect>`; acc += n; }); }
  lines.forEach((s) => { const pts = s.b.map((n, i) => `${pl + i * bw + bw / 2},${y(n)}`).join(' '); svg += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round"/>${s.b.map((n, i) => (n ? `<circle cx="${pl + i * bw + bw / 2}" cy="${y(n)}" r="2.6" fill="${s.color}"/>` : '')).join('')}`; });
  const every = Math.ceil(nb / 8);
  const xl = Array.from({ length: nb }, (_, i) => (i % every ? '' : `<text x="${pl + i * bw}" y="${H - pb + 12}" font-size="9" text-anchor="middle" fill="#555">${fmt(d0 + i * step, step < 1 ? 1 : 0)}</text>`)).join('');
  const toX = (v) => pl + (v - d0) / step * bw;
  const box = lo !== null && lo !== undefined && hi !== null && hi !== undefined ? `<rect id="rbox" class="range-box" x="${Math.max(pl, toX(lo))}" y="${pt}" width="${Math.max(0, Math.min(W - 8, toX(hi)) - Math.max(pl, toX(lo)))}" height="${H - pb - pt}"/>` : '<rect id="rbox" class="range-box" x="0" y="0" width="0" height="0"/>';
  return `<svg id="dchart" class="chart" viewBox="0 0 ${W} ${H}" data-pl="${pl}" data-bw="${bw}" data-d0="${d0}" data-step="${step}" data-w="${W}" data-top="${pt}" data-h="${H - pb - pt}">
    ${svg}<line x1="${pl}" y1="${H - pb}" x2="${W - 6}" y2="${H - pb}" stroke="#999"/>${xl}<text x="${pl - 4}" y="${y(max) + 4}" font-size="9" text-anchor="end" fill="#555">${max}</text><text x="${pl - 4}" y="${H - pb}" font-size="9" text-anchor="end" fill="#555">0</text><text x="${W - 6}" y="${H - 4}" font-size="9" text-anchor="end" fill="#555">${unit}</text>${box}</svg>
    <div class="legend">${series.map((s) => `<span><i style="background:${s.color};${s.type === 'line' ? 'height:3px;vertical-align:3px' : ''}"></i>${esc(s.label)}</span>`).join('')}</div>`;
}
QCS.distribution = {
  render(lot, v) {
    const D = lot.distribution, st = v.st;
    st.tab = st.tab || 'raw'; st.sp = st.sp ?? 0; st.buf = st.buf || ''; st.step = st.step || 5;
    const tabDef = DTABS.find((t) => t[0] === st.tab); const unit = tabDef[3];
    const E = D.entries[st.tab];
    const bounds = (() => { const sa = sizeAlloc(lot, lotSpecies(lot, 0), st.tab, []); return sa.length ? [Math.min(...sa.map((x) => x.lo)), Math.max(...sa.map((x) => x.hi))] : null; })();
    const TAG = { raw: 'RM', fpw: 'FP', fpl: 'FP' }[st.tab];
    const strip = `<div class="strip t-${st.tab}" id="dstrip"><div class="stag"><b>${TAG}</b><small>${st.tab === 'raw' ? 'Raw mat.' : 'Finished'}<br>${st.tab === 'fpl' ? 'length' : 'weight'}</small></div>${E.map((e, i) => `<div data-act="dedit" data-i="${i}" class="s${e.s} ${i === E.length - 1 ? 'last' : ''} ${e.s === 0 && bounds && (e.v < bounds[0] || e.v > bounds[1]) ? 'oos' : ''}" title="${TAG} · ${esc(OTH[e.s] ? e.n || spName(lot, e.s) : lotSpecies(lot, e.s))}"><span>${TAG}${i + 1}</span><span>${e.v}${e.s === 2 && e.photo ? '📷' : ''}</span></div>`).join('')}<div class="cur"><span>${TAG}${E.length + 1}</span><span>&nbsp;</span></div></div>`;
    const cnt = (s) => E.filter((e) => e.s === s).length;
    const side = [0, 1, 3, 2].map((i) => `<button type="button" class="opt sp${i} ${st.sp === i ? 'on' : ''}" data-act="dsp" data-i="${i}"><small>${i === 0 ? 'Target fish' : i === 2 ? 'Foreign matter' : OTH[i].l}</small>${esc(i === 0 ? lotSpecies(lot, 0) : i === 2 ? '📷 + type' : (D[OTH[i].name] || 'tap to name'))}<small>${cnt(i)} entered</small></button>`).join('');
    // analysis
    const cols = [0, 1, 3].filter((i) => cnt(i));
    const stats = cols.map((i) => [i, distStats(dv(lot, st.tab, i))]);
    const grand = sum(cols.map((i) => sum(dv(lot, st.tab, i)))), grandN = sum(cols.map((i) => cnt(i)));
    const rows = [['n', 'Count', 0, ''], ['total', 'Total', 0, ' ' + unit], ['avg', 'Average', 1, ' ' + unit], ['median', 'Median', 1, ' ' + unit], ['min', 'Min', 0, ' ' + unit], ['max', 'Max', 0, ' ' + unit], ['std', 'Standard deviation', 1, ''], ['stdPct', 'Standard deviation (%)', 1, '%']];
    const analysis = stats.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>${tabDef[1]} ${tabDef[2].toLowerCase()}</th>${stats.map(([i]) => `<th class="num">${esc(spName(lot, i))}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(([k, l, d, u]) => `<tr><td>${l}</td>${stats.map(([, x]) => `<td class="num">${fmt(x[k], d, u)}</td>`).join('')}</tr>`).join('')}
      ${st.tab !== 'fpl' ? `<tr><td>% of each species (kg/kg)</td>${stats.map(([i]) => `<td class="num">${pct(grand ? sum(dv(lot, st.tab, i)) / grand * 100 : null)}</td>`).join('')}</tr>` : ''}
      <tr><td>% of each species (pc/pc)</td>${stats.map(([i]) => `<td class="num">${pct(grandN ? cnt(i) / grandN * 100 : null)}</td>`).join('')}</tr>
    </tbody></table></div>` : '<p class="muted small">No values yet for this measurement.</p>';
    const fm = E.filter((e) => e.s === 2);
    const fmList = fm.length ? `<p class="small" style="margin-top:10px"><b>Foreign matter:</b> ${fm.length} item(s), ${fmt(sum(fm.map((e) => e.v)), 0)} g — ${fm.map((e) => esc(e.type || '?')).join(', ')}</p>` : '';
    // chart: weight tabs show raw stacked columns + finished product weight line; length tab shows FP length
    const weight = st.tab !== 'fpl';
    const series = weight
      ? [{ type: 'bar', vals: dv(lot, 'raw', 0), color: SPC[0], label: `Raw ${lotSpecies(lot, 0)}` }, { type: 'bar', vals: dv(lot, 'raw', 1), color: SPC[1], label: `Raw ${spName(lot, 1)}` }, { type: 'bar', vals: dv(lot, 'raw', 3), color: SPC[3], label: `Raw ${spName(lot, 3)}` }, { type: 'line', vals: dv(lot, 'fpw', 0), color: VZ.series[3], label: 'Finished product' }]
      : [{ type: 'bar', vals: dv(lot, 'fpl', 0), color: SPC[0], label: `Finished product ${lotSpecies(lot, 0)} length` }, { type: 'bar', vals: dv(lot, 'fpl', 1), color: SPC[1], label: `${spName(lot, 1)} length` }, { type: 'bar', vals: dv(lot, 'fpl', 3), color: SPC[3], label: `${spName(lot, 3)} length` }];
    const rk = weight ? 'w' : 'l';
    st.range = st.range || {}; const rg = st.range[rk] || {};
    const inR = (vals) => (rg.lo == null || rg.hi == null ? [] : vals.filter((x) => x >= rg.lo && x <= rg.hi));
    const rangeStats = rg.lo != null && rg.hi != null ? `<div class="tablewrap" style="margin-top:6px"><table class="t"><thead><tr><th>In range ${fmt(rg.lo, 0)}–${fmt(rg.hi, 0)} ${unit}</th><th class="num">n</th><th class="num">% pc/pc</th>${weight ? '<th class="num">% g/g</th>' : ''}<th class="num">Average</th></tr></thead><tbody>
      ${series.filter((x) => x.vals.length).map((x) => { const r = inR(x.vals); return `<tr><td><i style="display:inline-block;width:10px;height:10px;background:${x.color};border-radius:2px;margin-right:5px"></i>${esc(x.label)}</td><td class="num">${r.length}/${x.vals.length}</td><td class="num">${pct(r.length / x.vals.length * 100)}</td>${weight ? `<td class="num">${pct(sum(x.vals) ? sum(r) / sum(x.vals) * 100 : null)}</td>` : ''}<td class="num">${fmt(avg(r), 1)}</td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="hint">Slide a finger across the chart to draw a box (lower and upper limit), or type the limits.</p>';
    const sa = sizeAlloc(lot, lotSpecies(lot, 0), st.tab, dv(lot, st.tab, 0));
    const saTable = sa.length && cnt(0) ? `<div class="tablewrap" style="margin-top:8px"><table class="t"><thead><tr><th>Cut type (${esc(fishSpecName(lot, lotSpecies(lot, 0)))} specs)</th><th class="num">Range</th><th class="num">% pc/pc</th>${st.tab !== 'fpl' ? '<th class="num">% g/g</th>' : ''}</tr></thead><tbody>${sa.map((r) => `<tr><td>${esc(r.cut)}</td><td class="num">${fmt(r.lo, 1)}–${fmt(r.hi, 1)} ${unit}</td><td class="num">${pct(r.pcs)}</td>${st.tab !== 'fpl' ? `<td class="num">${pct(r.grm)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '';
    const otherBox = [1, 3].map((i) => { const nk = OTH[i].note; const N = D[nk] = D[nk] || {}; if (N.photo && !N.photos) { N.photos = [N.photo]; delete N.photo; } N.photos = N.photos || [];
      return cnt(i) || N.photos.length || N.comment || D[OTH[i].name] ? sec('d' + nk, `${OTH[i].l}${D[OTH[i].name] ? ' — ' + D[OTH[i].name] : ''}`, `<div class="f"><span>Pictures</span><div class="photos">${N.photos.map((p, j) => (p ? F.photo(`distribution.${nk}.photos.${j}`, lot) : '')).join('')}${F.photo(`distribution.${nk}.photos.${N.photos.length}`, lot, 'Add')}</div></div>${F.area(`distribution.${nk}.comment`, 'Comment', lot, { ph: 'How many, size, where found…' })}`) : ''; }).join('');
    return `<div class="tabs">${DTABS.map(([k, a, b]) => `<button type="button" class="${st.tab === k ? 'on' : ''}" data-act="dtab" data-k="${k}">${a}<br>${b}</button>`).join('')}</div>
      ${strip}
      <div class="dval"><button type="button" class="btn light" style="color:var(--ko);min-width:64px" data-act="dundo" ${E.length ? '' : 'disabled'} aria-label="Undo last">↶</button><input id="dval" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="${esc(st.buf)}" aria-label="Value"><span class="unit">${unit}<br><b style="color:${SPC[st.sp]}">${esc(st.sp === 2 ? 'Foreign m.' : spName(lot, st.sp))}</b></span></div>
      <div class="kp2"><div class="side">${side}</div>${keypad()}</div>
      <p class="hint pad" style="margin:0">Values 1–500 ${unit}. Tap the value box to type with the phone keyboard. Tap a value in the strip to correct it.</p>
      ${otherBox}
      ${sec('dan', 'Distribution analysis', analysis + fmList)}
      ${sec('dhist', weight ? 'Weight distribution — raw material & finished product' : 'Length distribution — finished product', `<div class="row small" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">Steps: ${[1, 2, 5, 10, 25].map((x) => `<button type="button" class="chip ${st.step === x ? 'on' : ''}" style="padding:6px 11px" data-act="dstep" data-s="${x}">${x}</button>`).join('')}</div>
        ${distChart(series, st.step, unit, rg.lo, rg.hi)}
        <div class="row" style="align-items:flex-end"><label class="f sp"><span>Lower limit (${unit})</span><input inputmode="decimal" data-rlim="lo" value="${esc(rg.lo ?? '')}"></label><label class="f sp"><span>Upper limit (${unit})</span><input inputmode="decimal" data-rlim="hi" value="${esc(rg.hi ?? '')}"></label><button class="btn light" style="margin-bottom:10px" data-act="rclear">Clear</button></div>
        ${rangeStats}${saTable}`)}`;
  },
  after(lot, v, el) {
    const st = v.st;
    const strip = $('#dstrip'); if (strip) strip.scrollLeft = strip.scrollWidth;
    const inp = $('#dval');
    if (inp) {
      inp.addEventListener('input', () => { st.buf = inp.value.replace(',', '.'); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); QCS.distribution.actions.key({ dataset: { k: 'enter' } }, null, true); } });
      if (st.refocus) { st.refocus = false; inp.focus(); }
    }
    const rk = st.tab !== 'fpl' ? 'w' : 'l';
    $$('[data-rlim]').forEach((i) => i.addEventListener('change', () => { st.range[rk] = st.range[rk] || {}; st.range[rk][i.dataset.rlim] = num(i.value); const r = st.range[rk]; if (r.lo != null && r.hi != null && r.lo > r.hi) [r.lo, r.hi] = [r.hi, r.lo]; App.rerender(); }));
    const svg = $('#dchart'); if (!svg) return;
    const g = svg.dataset, W = +g.w, pl = +g.pl, bw = +g.bw, d0 = +g.d0, step = +g.step;
    const toV = (ev) => { const r = svg.getBoundingClientRect(); const x = (ev.clientX - r.left) * W / r.width; return Math.max(d0, d0 + (x - pl) / bw * step); };
    const toX = (val) => pl + (val - d0) / step * bw;
    let a = null, moved = false;
    const box = $('#rbox');
    svg.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') e.preventDefault(); a = toV(e); moved = false; try { svg.setPointerCapture(e.pointerId); } catch {} });
    svg.addEventListener('pointermove', (e) => { if (a === null) return; const b = toV(e); if (Math.abs(toX(b) - toX(a)) > 3) moved = true; const x1 = toX(Math.min(a, b)), x2 = toX(Math.max(a, b)); box.setAttribute('x', x1); box.setAttribute('width', x2 - x1); box.setAttribute('y', g.top); box.setAttribute('height', g.h); });
    svg.addEventListener('pointerup', (e) => { if (a === null) return; const b = toV(e); if (moved) { st.range[rk] = { lo: Math.round(Math.min(a, b)), hi: Math.round(Math.max(a, b)) }; App.rerender(); } a = null; });
  },
  actions: {
    dtab: (el) => { const st = App.view.st; st.tab = el.dataset.k; st.buf = ''; App.rerender(); },
    dstep: (el) => { App.view.st.step = +el.dataset.s; App.rerender(); },
    rclear: () => { const st = App.view.st; st.range[st.tab !== 'fpl' ? 'w' : 'l'] = {}; App.rerender(); },
    dsp: (el) => {
      const lot = App.view.rec, st = App.view.st, i = +el.dataset.i, D = lot.distribution;
      if (OTH[i] && (st.sp === i || !D[OTH[i].name])) {
        const nk = OTH[i].name, other = D[OTH[i === 1 ? 3 : 1].name];
        openModal({ title: OTH[i].l, rec: { n: D[nk] || '' }, body: (r) => `${F.select('n', 'Species', r, REF.otherSpecies.filter((x) => x !== lotSpecies(lot, 0) && (x !== other || x === 'Other species')))}${F.text('n', 'or type the species', r)}`, buttons: [['OK', 'spok', () => { D[nk] = (Modal.rec.n || '').trim() || null; (D.entries[st.tab] || []).forEach((e) => { if (e.s === i) e.n = D[nk] || OTH[i].l; }); st.sp = i; closeModal(); App.dirty(); App.rerender(); }, '']] });
        return;
      }
      if (i === 0 && st.sp === 0) { openModal({ title: 'Target fish', rec: { n: D.target || lot.lotId.fishType || '' }, body: (r) => F.select('n', 'Species', r, REF.fishTypes), buttons: [['OK', 'spok', () => { D.target = Modal.rec.n || null; closeModal(); App.dirty(); App.rerender(); }, '']] }); return; }
      st.sp = i; App.rerender();
    },
    key: (el, ev, fromInput) => {
      const lot = App.view.rec, st = App.view.st, k = el.dataset.k;
      if (k === 'enter') {
        const n = num(st.buf); if (!st.buf) return;
        if (!(n >= 1 && n <= 500)) { toast('Value must be between 1 and 500'); st.buf = ''; App.rerender(); return; }
        const e = { s: st.sp, v: n }; if (OTH[st.sp]) e.n = spName(lot, st.sp);
        lot.distribution.entries[st.tab].push(e); st.buf = ''; st.refocus = !!fromInput; App.dirty(); App.rerender();
        if (st.sp === 2) fmModal(lot, e, true);
        return;
      }
      st.buf = k === 'del' ? st.buf.slice(0, -1) : (st.buf + k).replace(/^0+(?=\d)/, '').slice(0, 5);
      const i = $('#dval'); if (i) i.value = st.buf;
    },
    dundo: () => { const lot = App.view.rec, st = App.view.st; lot.distribution.entries[st.tab].pop(); App.dirty(); App.rerender(); },
    dedit: (el) => {
      if (App.view.readOnly) return;
      const lot = App.view.rec, st = App.view.st, i = +el.dataset.i, arr = lot.distribution.entries[st.tab], e = arr[i];
      if (e.s === 2) { fmModal(lot, e, false, i); return; }
      openModal({ title: `Value #${i + 1}`, rec: { v: e.v, s: String(e.s) }, body: (r) => `${F.num('v', 'Value', r)}<div class="f"><span>Species</span>${F.seg('s', r, [['0', lotSpecies(lot, 0)], ['1', spName(lot, 1)], ['3', spName(lot, 3)]])}</div>`, buttons: [['Delete', 'ddel', () => { arr.splice(i, 1); closeModal(); App.dirty(); App.rerender(); }, 'danger'], ['Save', 'dsave', () => { const n = num(Modal.rec.v); if (!(n >= 1 && n <= 500)) return toast('Value must be between 1 and 500'); e.v = n; e.s = +Modal.rec.s; if (OTH[e.s]) e.n = spName(lot, e.s); closeModal(); App.dirty(); App.rerender(); }, '']] });
    },
  },
};
/* foreign matter: each item gets a type, a photo (camera opens straight away) and a comment */
function fmModal(lot, e, isNew, idx) {
  const arr = lot.distribution.entries[App.view.st.tab];
  openModal({
    title: `Foreign matter — ${e.v} g`, rec: { type: e.type || '', photo: e.photo || null, comment: e.comment || '', v: e.v }, focus: false,
    body: (r) => `${F.photo('photo', r, 'Photo of the foreign matter')}${F.select('type', 'Type of foreign matter', r, FM_TYPES)}${F.num('v', 'Weight (g)', r)}${F.area('comment', 'Comment', r)}`,
    buttons: [...(!isNew ? [['Delete', 'fmdel', () => { arr.splice(idx, 1); closeModal(); App.dirty(); App.rerender(); }, 'danger']] : []), ['Save', 'fmsave', () => { Object.assign(e, { type: Modal.rec.type, photo: Modal.rec.photo, comment: Modal.rec.comment, v: num(Modal.rec.v) || e.v }); closeModal(); App.dirty(); App.rerender(); }, '']],
  });
  if (isNew) { const f = $('#modal-root input[type=file]'); if (f) try { f.click(); } catch {} }
}

/* ----- Online QC ----- */
const QC_DEFECTS = REF.defects.filter((d) => d.qc);
function qcSampleStats(s) {
  const tot = sum(Object.values(s.counts || {}));
  const p = Object.fromEntries(REF.defects.map((d) => [d.k, tot ? (num(s.counts?.[d.k]) || 0) / tot * 100 : null]));
  return { tot, p, good: tot ? (num(s.counts?.good) || 0) / tot * 100 : null, defects: tot ? 100 - (num(s.counts?.good) || 0) / tot * 100 : null };
}
function defectGrid(rec, base, defs, o = {}) {
  return `<div class="defects">${defs.map((d) => `<div class="defect"><div class="name">${esc(d.l)}</div><button type="button" class="bubble" data-act="${o.act}" data-k="${d.k}"><img src="assets/icons/${d.ic}.png" alt=""><b>${o.show(get(rec, `${base}.${d.k}`), d.k)}</b>${o.sub ? `<span class="wt">${o.sub(d.k)}</span>` : ''}</button><button type="button" class="minus" data-act="${o.minus}" data-k="${d.k}" aria-label="Remove">−</button>${d.k === 'fwg' && o.guts ? `<button type="button" class="grm" style="top:auto;bottom:-2px;left:auto;right:6px;border:0;cursor:pointer" data-act="${o.guts}">grm</button>` : ''}</div>`).join('')}
    <div class="defect"><div class="name">Good fish</div><button type="button" class="bubble good" data-act="${o.act}" data-k="good"><svg viewBox="0 0 24 24" width="34" height="34" fill="#3266c9"><path d="M1 21h4V9H1zm22-11a2 2 0 0 0-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L14.2 1 7.6 7.6C7.2 7.9 7 8.4 7 9v10c0 1.1.9 2 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1.2-.7z"/></svg><b>${o.show(get(rec, `${base}.good`), 'good')}</b>${o.sub ? `<span class="wt">${o.sub('good')}</span>` : ''}</button><button type="button" class="minus" data-act="${o.minus}" data-k="good" aria-label="Remove">−</button></div></div>`;
}
QCS.onlineqc = {
  fab: (lot, v) => (v.st.edit === undefined ? 'qcnew' : null),
  render(lot, v) {
    const Q = lot.onlineqc, st = v.st;
    if (st.edit !== undefined && Q.samples[st.edit]) {
      const s = Q.samples[st.edit]; s.counts = s.counts || {};
      return `<div class="row pad" style="background:var(--navy);color:#fff;padding:8px 12px"><button class="iconbtn" data-act="qcdone" aria-label="Back">${I.back}</button><b class="sp">Quality control #${st.edit + 1}</b><span><b data-calc="qcn">0</b> fishes</span></div>
      <p class="hint pad" style="margin:0">Tap a picture to count one fish, “−” to remove one. Analysis is pcs/pcs.</p>
      <p class="hint pad" style="margin:0">${esc(lot.lotId.productType || 'Product type not set in Lot ID — all discrepancies shown')}</p>
      ${defectGrid(lot, `onlineqc.samples.${st.edit}.counts`, qcDefects(lot), { act: 'qcinc', minus: 'qcdec', guts: qcDefectKeys(lot).includes('fwg') ? 'qcguts' : null, show: (x) => num(x) || 0 })}
      ${qcDefectKeys(lot).includes('fwg') ? `<p class="small pad">Weight of the guts: <b>${fmt(num(s.gutsWeight), 0, ' g')}</b>${s.gutsPhoto ? ' · photo attached' : ''}</p>` : ''}
      <div class="pad"><button class="btn block" data-act="qcdone">Save</button></div>`;
    }
    const rows = Q.samples.map((s, i) => [s, qcSampleStats(s), i]);
    const avgOf = (fn) => avg(rows.map(fn).filter((x) => x !== null));
    const DEF = qcDefects(lot);
    const colMax = Object.fromEntries(DEF.map((d) => [d.k, Math.max(0, ...rows.map(([, x]) => x.p[d.k] || 0))]));
    const tcell = (t) => (t === null ? '<td class="num">–</td>' : `<td class="num" style="background:${chillColor(t)};color:#fff;font-weight:700">${fmt(t, 1)}</td>`);
    const dcell = (k, v) => (v ? `<td class="num ${defectClass(lot, k, v)}">${Charts.bar(v, colMax[k], pct(v))}</td>` : `<td class="num muted">${pct(v)}</td>`);
    const table = rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>#</th><th>Line</th><th>Time</th><th>Bundle</th><th class="num">kg</th><th class="num">T °C</th><th class="num">Fish</th>${DEF.map((d) => `<th class="num" title="${esc(d.l)}">${esc(d.l)}</th>`).join('')}<th class="num">Good</th></tr></thead><tbody>
      ${rows.map(([s, x, i]) => `<tr class="click" data-act="qcopen" data-i="${i}"><td>${i + 1}</td><td>${esc(s.line ?? '–')}</td><td>${s.dt ? new Date(s.dt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '–'}</td><td>${esc(s.bundle ?? '–')}</td><td class="num">${fmt(num(s.netWeight), 2)}</td>${tcell(num(s.temp))}<td class="num">${x.tot}</td>${DEF.map((d) => dcell(d.k, x.p[d.k])).join('')}<td class="num">${pct(x.good)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="4">Average</td><td class="num">${fmt(avgOf(([s]) => num(s.netWeight)), 2)}</td>${tcell(avgOf(([s]) => num(s.temp)))}<td class="num">${fmt(avgOf(([, x]) => x.tot), 0)}</td>${DEF.map((d) => { const a = avgOf(([, x]) => x.p[d.k]); return `<td class="num ${defectClass(lot, d.k, a)}">${pct(a)}</td>`; }).join('')}<td class="num">${pct(avgOf(([, x]) => x.good))}</td></tr></tfoot></table></div>` : '<p class="pad muted">No quality control yet. Tap + to start one.</p>';
    const cal = listTable('cal', {
      path: 'onlineqc.calibrations', addLabel: 'New weight calibration', noAdd: !App.can('weightCal', true), title: () => 'Weight calibration — accuracy control',
      init: () => ({ dt: nowLocal(), user: fullName(App.user) }),
      cols: [{ l: 'Date & time', f: (r) => fdt(r.dt) }, { l: 'Standard (kg)', num: 1, f: (r) => fmt(num(r.std), 3) }, { l: 'Reading (kg)', num: 1, f: (r) => fmt(num(r.reading), 3) }, { l: 'Accuracy', num: 1, f: (r) => { const a = balAcc(r); return `<span class="${a !== null && a < 99 ? 'cell-ko' : 'cell-ok'}">${pct(a, 2)}</span>`; } }, { l: 'By', k: 'user' }],
      form: (r) => `<div class="grid2">${F.num('std', 'Standard weight (kg)', r)}${F.num('reading', 'Balance reading (kg)', r)}</div><p class="total">Balance accuracy: <span data-mcalc="acc">–</span></p>${F.dt('dt', 'Date & time', r)}`,
      calc: (r) => { const e = $('[data-mcalc=acc]'); if (e) e.textContent = pct(balAcc(r), 2); },
    }, lot);
    return `<div class="sechead">Quality controls — % pcs/pcs</div>${table}
      <p class="hint pad">Discrepancies shown for ${esc(lot.lotId.productType || 'all product types (set the product type in Lot ID)')}. Temperature: blue ≤ 2 °C → red ≥ 10 °C. Orange = above the border value of the online specs, red = rejection value reached.</p>
      ${App.can('weightCal') ? sec('cal', 'Weight calibration', cal, false) : ''}`;
  },
  calc(lot, v) { const s = lot.onlineqc.samples[v.st.edit]; return s ? { qcn: qcSampleStats(s).tot } : {}; },
  actions: {
    qcnew: () => {
      const lot = App.view.rec, Q = lot.onlineqc; const last = Q.samples[Q.samples.length - 1] || {};
      openModal({
        title: `Quality control #${Q.samples.length + 1}`, rec: { dt: nowLocal(), line: last.line ?? '', counts: {} },
        body: (r) => `<div class="grid2">${F.num('netWeight', 'Net weight (kg)', r)}${F.text('line', 'Production line #', r)}${F.num('temp', 'Fishcore temperature (°C)', r)}${F.text('bundle', 'Bundle #', r)}</div>${F.dt('dt', 'Production date & time', r)}`,
        buttons: [['Next', 'qcnext', () => { Q.samples.push(Modal.rec); App.view.st.edit = Q.samples.length - 1; closeModal(); App.dirty(); App.rerender(); window.scrollTo(0, 0); }, '']],
      });
    },
    qcopen: (el) => {
      const lot = App.view.rec, i = +el.dataset.i, s = lot.onlineqc.samples[i];
      openModal({
        title: `Quality control #${i + 1}`, rec: s,
        body: (r) => `<div class="grid2">${F.num('netWeight', 'Net weight (kg)', r)}${F.text('line', 'Production line #', r)}${F.num('temp', 'Fishcore temperature (°C)', r)}${F.text('bundle', 'Bundle #', r)}</div>${F.dt('dt', 'Production date & time', r)}`,
        onChange: () => App.dirty(),
        buttons: [...(App.view.readOnly ? [] : [['Delete', 'qcdel', async () => { if (!(await confirmBox('Delete this quality control?', 'Delete', true))) return; lot.onlineqc.samples.splice(i, 1); App.dirty(); App.rerender(); }, 'danger']]), ['Defect counts', 'qcgo', () => { closeModal(); App.view.st.edit = i; App.dirty(); App.rerender(); window.scrollTo(0, 0); }, '']],
      });
    },
    qcinc: (el) => { const s = App.view.rec.onlineqc.samples[App.view.st.edit]; s.counts[el.dataset.k] = (num(s.counts[el.dataset.k]) || 0) + 1; el.querySelector('b').textContent = s.counts[el.dataset.k]; App.dirty(); App.calc(); if (navigator.vibrate) try { navigator.vibrate(15); } catch {} },
    qcdec: (el) => { const s = App.view.rec.onlineqc.samples[App.view.st.edit]; s.counts[el.dataset.k] = Math.max(0, (num(s.counts[el.dataset.k]) || 0) - 1); App.dirty(); App.rerender(); },
    qcguts: () => {
      const s = App.view.rec.onlineqc.samples[App.view.st.edit];
      openModal({ title: 'Fish with guts', rec: { w: s.gutsWeight ?? null, p: s.gutsPhoto || null }, body: (r) => `${F.num('w', 'Weight of the guts (g)', r)}${F.photo('p', r)}`, buttons: [['Save', 'gsave', () => { s.gutsWeight = num(Modal.rec.w); s.gutsPhoto = Modal.rec.p; closeModal(); App.dirty(); App.rerender(); }, '']] });
    },
    qcdone: () => { delete App.view.st.edit; App.flush(); App.rerender(); },
  },
};
const balAcc = (r) => { const s = num(r.std), b = num(r.reading); return s && b !== null ? 100 - Math.abs(b - s) / s * 100 : null; };

/* ----- Freezing ----- */
QCS.freezing = {
  fab: 'fzadd',
  render(lot) {
    const Z = lot.freezing; const batch = Z.mode !== 'continuous';
    const tempCls = (t) => (num(t) !== null && num(t) > App.specs.fishTempMax ? 'cell-ko' : '');
    const bt = listTable('batches', {
      path: 'freezing.batches', noAdd: true, title: (_, i) => `Batch ${i + 1}`, init: () => ({ start: nowLocal() }),
      cols: [{ l: 'Batch #', f: (_, i) => i + 1 }, { l: 'Freezer ID', k: 'freezer' }, { l: 'Technology', k: 'tech' }, { l: 'Bundles', f: (r) => r.first || r.last ? `${esc(r.first ?? '')}–${esc(r.last ?? '')}` : '–' }, { l: 'Freezing time', f: (r) => fdur(hoursBetween(r.start, r.end)) }, { l: 'Total load (mt)', num: 1, f: (r) => fmt(num(r.load), 1) }, { l: 'Temp. °C', num: 1, f: (r) => `<span class="${tempCls(r.temp)}">${fmt(num(r.temp), 1)}</span>` }],
      foot: (rows) => `<td colspan="5">Total / average</td><td class="num">${fmt(sum(rows.map((r) => r.load)), 1)}</td><td class="num">${fmt(avg(rows.map((r) => r.temp)), 1)}</td>`,
      form: (r) => `<div class="grid2">${F.text('freezer', 'Freezer ID', r)}${F.select('tech', 'Technology', r, REF.freezeTech)}${F.text('first', 'First bundle #', r)}${F.text('last', 'Last bundle #', r)}${F.dt('start', 'Date & start time', r)}${F.dt('end', 'Date & end time', r)}${F.num('load', 'Total load (mt)', r)}${F.num('temp', 'Temperature (°C)', r)}</div>${F.photo('photo', r)}`,
    }, lot);
    const rt = listTable('readings', {
      path: 'freezing.readings', noAdd: true, title: (_, i) => `Reading ${i + 1}`, init: () => ({ dt: nowLocal() }),
      cols: [{ l: 'Reading #', f: (_, i) => i + 1 }, { l: 'Bundle #', k: 'bundle' }, { l: 'Time', f: (r) => fdt(r.dt) }, { l: 'Quantity (mt/h)', num: 1, f: (r, i, rows) => { if (!i) return '–'; const p = rows[i - 1]; const h = hoursBetween(p.dt, r.dt); const q = (num(r.acc) || 0) - (num(p.acc) || 0); return h ? fmt(q / 1000 / h, 2) : '–'; } }, { l: 'Freezing time', k: 'ftime' }, { l: 'Temp °C', num: 1, f: (r) => `<span class="${tempCls(r.temp)}">${fmt(num(r.temp), 1)}</span>` }],
      form: (r) => `<div class="grid2">${F.text('bundle', 'Bundle #', r)}${F.dt('dt', 'Date & time', r)}${F.num('acc', 'Accumulated quantity (kg)', r)}${F.text('ftime', 'Freezing time (e.g. 3h20)', r)}${F.num('temp', 'Temperature (°C)', r)}</div>${F.photo('photo', r)}`,
    }, lot);
    return `<div class="row pad" style="gap:18px"><label class="toggle"><input type="radio" name="fzm" ${batch ? 'checked' : ''} data-act="fzmode" data-m="batch"> <b style="color:var(--link)">BATCH FREEZING</b></label><label class="toggle"><input type="radio" name="fzm" ${!batch ? 'checked' : ''} data-act="fzmode" data-m="continuous"> <b style="color:var(--link)">CONTINUOUS FREEZING</b></label></div>
    ${batch ? bt : rt}<p class="hint pad">Temperatures above ${App.specs.fishTempMax} °C are shown in red. Tap a row to edit it, + to add.</p>`;
  },
  actions: {
    fzmode: (el) => { App.view.rec.freezing.mode = el.dataset.m; App.dirty(); App.rerender(); },
    fzadd: () => openListItem(App.view.rec.freezing.mode === 'continuous' ? 'readings' : 'batches', null),
  },
};

/* ----- Defrost (thawing) ----- */
const TH_DEFECTS = REF.defects.filter((d) => d.thaw);
function thawStats(b) {
  const ntw = num(b.netThawed), fz = num(b.frozen), inv = num(b.invoiced);
  const base = ntw ? ntw * 1000 : null;
  const p = Object.fromEntries(TH_DEFECTS.map((d) => [d.k, base ? (num(b.defects?.[d.k]) || 0) / base * 100 : null]));
  const defG = sum(Object.values(b.defects || {}));
  const fwg = num(b.defects?.fwg);
  return { drip: fz && ntw !== null ? (fz - ntw) / fz * 100 : null, ntwInv: inv && ntw !== null ? ntw / inv * 100 : null, p, defects: base ? defG / base * 100 : null, usable: base ? 100 - defG / base * 100 : null, guts: fwg ? (num(b.gutsWeight) || 0) / fwg * 100 : null, defG };
}
const specCls = (v, s, higherIsBad) => { if (v === null) return ''; if (higherIsBad) return v > s.border ? 'cell-ko' : v > s.std ? 'cell-warn' : 'cell-ok'; return v < s.border ? 'cell-ko' : v < s.std ? 'cell-warn' : 'cell-ok'; };
QCS.thawing = {
  fab: (lot, v) => (v.st.edit === undefined ? 'thnew' : null),
  render(lot, v) {
    const T = lot.thawing, st = v.st, SP = App.specs;
    if (st.edit !== undefined && T.blocks[st.edit]) {
      const b = T.blocks[st.edit]; b.defects = b.defects || {};
      const step = st.step || 2;
      const head = `<div class="row pad" style="background:var(--navy);color:#fff;padding:8px 12px"><button class="iconbtn" data-act="thdone" aria-label="Back">${I.back}</button><b class="sp">Block ${esc(b.block ?? st.edit + 1)} — defrost step ${step}</b><span>${num(b.fishes) || 0} fishes</span></div>`;
      if (step === 2) return `${head}<div class="pad" style="padding-bottom:0"><div class="grid2">${F.dt(`thawing.blocks.${st.edit}.thawStart`, 'Defrost start', lot)}${F.dt(`thawing.blocks.${st.edit}.inspectStart`, 'Inspection start', lot)}</div><p class="hint" style="margin:0">Tap a picture to enter its weight in grams (analysis is grm/grm).</p></div>
        <div class="pad" style="padding-top:4px"><div class="grid2">${F.num(`thawing.blocks.${st.edit}.fishes`, 'Number of fishes', lot)}${F.num(`thawing.blocks.${st.edit}.goodWeight`, 'Good fish weight (kg)', lot)}</div></div>
        ${defectGrid(lot, `thawing.blocks.${st.edit}.defects`, defrostDefects(lot), { act: 'thw', minus: 'thclr', show: (x, k) => k === 'good' ? fmt(num(b.goodWeight), 2) : (num(x) || 0), sub: (k) => (k === 'good' ? 'kg' : k === 'fwg' && num(b.gutsWeight) !== null ? `g<br>guts ${fmt(num(b.gutsWeight), 0)} g` : 'g') })}
        <div class="pad"><button class="btn block" data-act="thstep" data-s="3">Next</button></div>`;
      return `${head}<div class="pad">${F.num(`thawing.blocks.${st.edit}.netThawed`, 'Net thawed weight (kg)', lot)}${F.num(`thawing.blocks.${st.edit}.parasitesUV`, 'Parasites (UV light) — number found', lot)}${F.photo(`thawing.blocks.${st.edit}.photo`, lot, 'Photo')}
        <div class="card small"><div>Discrepancies weight: <b>${fmt(thawStats(b).defG, 0, ' g')}</b></div><div>Drip loss: <b data-calc="thdrip">–</b></div><div>Net thawed / invoiced: <b data-calc="thntw">–</b></div><div>Usable fish: <b data-calc="thuse">–</b></div></div>
        <div class="row"><button class="btn light" data-act="thstep" data-s="2">Previous</button><button class="btn sp" data-act="thdone">Save</button></div></div>`;
    }
    const rows = T.blocks.map((b, i) => [b, thawStats(b), i]);
    const A = (fn) => avg(rows.map(fn).filter((x) => x !== null));
    const DEF = defrostDefects(lot);
    const table = rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Block #</th><th>Status</th><th class="num">Frozen weight</th><th class="num">NW defrosted</th><th class="num">Drip loss</th><th class="num">NTW / invoiced</th><th class="num">Guts</th>${DEF.map((d) => `<th class="num">${esc(d.l)}</th>`).join('')}<th class="num">Total defects</th><th class="num">Usable</th></tr></thead><tbody>
      ${rows.map(([b, x, i]) => `<tr class="click" data-act="thopen" data-i="${i}"><td>${esc(b.block ?? i + 1)}</td><td>${b.netThawed != null ? 'Done' : b.inspectStart ? 'Inspection' : 'Defrosting since ' + (b.thawStart ? new Date(b.thawStart).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '–')}</td><td class="num">${fmt(num(b.frozen), 2, ' kg')}</td><td class="num">${fmt(num(b.netThawed), 2, ' kg')}</td><td class="num ${specCls(x.drip, SP.dripLoss, true)}">${pct(x.drip, 2)}</td><td class="num ${specCls(x.ntwInv, SP.netThawed, false)}">${pct(x.ntwInv)}</td><td class="num ${specCls(x.guts, SP.gutsWeight, true)}">${pct(x.guts)}</td>${DEF.map((d) => `<td class="num ${defectClass(lot, d.k, x.p[d.k])}">${pct(x.p[d.k])}</td>`).join('')}<td class="num">${pct(x.defects)}</td><td class="num">${pct(x.usable)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2">Average</td><td class="num">${fmt(A(([b]) => num(b.frozen)), 2)}</td><td class="num">${fmt(A(([b]) => num(b.netThawed)), 2)}</td><td class="num ${specCls(A(([, x]) => x.drip), SP.dripLoss, true)}">${pct(A(([, x]) => x.drip), 2)}</td><td class="num ${specCls(A(([, x]) => x.ntwInv), SP.netThawed, false)}">${pct(A(([, x]) => x.ntwInv))}</td><td class="num">${pct(A(([, x]) => x.guts))}</td>${DEF.map((d) => { const a = A(([, x]) => x.p[d.k]); return `<td class="num ${defectClass(lot, d.k, a)}">${pct(a)}</td>`; }).join('')}<td class="num">${pct(A(([, x]) => x.defects))}</td><td class="num">${pct(A(([, x]) => x.usable))}</td></tr></tfoot></table></div>` : '<p class="pad muted">No block defrosted yet. Tap + to start (step 1: weigh the frozen block).</p>';
    return `<div class="sechead">Defrost analysis — % grm/grm</div>${table}
      <p class="hint pad">Specs: drip loss ≤ ${SP.dripLoss.std}% (border ${SP.dripLoss.border}%), net thawed / invoiced ≥ ${SP.netThawed.std}% (border ${SP.netThawed.border}%), guts ≤ ${SP.gutsWeight.std}% (border ${SP.gutsWeight.border}%).</p>`;
  },
  calc(lot, v) { const b = lot.thawing.blocks[v.st.edit]; if (!b) return {}; const x = thawStats(b); return { thdrip: pct(x.drip, 2), thntw: pct(x.ntwInv), thuse: pct(x.usable) }; },
  actions: {
    thnew: () => {
      const T = App.view.rec.thawing;
      openModal({
        title: 'Defrost step 1', rec: { block: String(T.blocks.length + 1), defects: {}, thawStart: nowLocal() },
        body: (r) => `<div class="grid2">${F.text('block', 'Block #', r)}${F.num('frozen', 'Frozen weight (kg)', r)}${F.num('invoiced', 'Invoiced weight (kg)', r)}</div>${F.dt('thawStart', 'Defrost start (date & time)', r)}<p class="small muted">Set to now — tap to change it if the defrost started earlier.</p>`,
        buttons: [['Start defrost', 'thstart', () => { const b = Modal.rec; if (num(b.frozen) === null) return toast('Enter the frozen weight'); b.thawStart = b.thawStart || nowLocal(); T.blocks.push(b); closeModal(); App.dirty(); App.rerender(); toast('Defrost started'); }, '']],
      });
    },
    thopen: async (el) => {
      const i = +el.dataset.i, b = App.view.rec.thawing.blocks[i], st = App.view.st;
      if (!b.inspectStart && !App.view.readOnly) {
        openModal({ title: `Block ${esc(b.block ?? i + 1)}`, rec: b, body: (r) => `<div class="grid2">${F.text('block', 'Block #', r)}${F.num('frozen', 'Frozen weight (kg)', r)}${F.num('invoiced', 'Invoiced weight (kg)', r)}</div>${F.dt('thawStart', 'Defrost start (date & time)', r)}`, onChange: () => App.dirty(),
          buttons: [['Delete', 'thdel', async () => { if (!(await confirmBox('Delete this block?', 'Delete', true))) return; App.view.rec.thawing.blocks.splice(i, 1); App.dirty(); App.rerender(); }, 'danger'], ['Start inspection', 'thinsp', () => { b.inspectStart = nowLocal(); closeModal(); st.edit = i; st.step = 2; App.dirty(); App.rerender(); window.scrollTo(0, 0); }, '']] });
        return;
      }
      st.edit = i; st.step = b.netThawed != null ? 3 : 2; App.rerender(); window.scrollTo(0, 0);
    },
    thw: (el) => {
      const b = App.view.rec.thawing.blocks[App.view.st.edit], k = el.dataset.k;
      if (k === 'good') { promptBox('Good fish', 'Good fish weight (kg)', b.goodWeight ?? '', { num: 1 }).then((x) => { if (x === null) return; b.goodWeight = num(x); App.dirty(); App.rerender(); }); return; }
      if (k === 'fwg') {
        openModal({ title: 'Fish with guts', rec: { a: b.defects.fwg ?? null, g: b.gutsWeight ?? null, p: b.gutsPhoto || null }, body: (r) => `<div class="grid2">${F.num('a', 'Fish with guts weight (g)', r)}${F.num('g', 'Guts weight (g)', r)}</div>${F.photo('p', r, 'Photo')}`, buttons: [['Save', 'gs', () => { b.defects.fwg = num(Modal.rec.a); b.gutsWeight = num(Modal.rec.g); b.gutsPhoto = Modal.rec.p; closeModal(); App.dirty(); App.rerender(); }, '']] });
        return;
      }
      const d = TH_DEFECTS.find((x) => x.k === k);
      promptBox(d.l, `${d.l} — weight (g)`, b.defects[k] ?? '', { num: 1 }).then((x) => { if (x === null) return; b.defects[k] = num(x); App.dirty(); App.rerender(); });
    },
    thclr: (el) => { const b = App.view.rec.thawing.blocks[App.view.st.edit]; if (el.dataset.k === 'good') b.goodWeight = null; else { b.defects[el.dataset.k] = null; if (el.dataset.k === 'fwg') b.gutsWeight = null; } App.dirty(); App.rerender(); },
    thstep: (el) => { App.view.st.step = +el.dataset.s; App.rerender(); window.scrollTo(0, 0); },
    thdone: () => { delete App.view.st.edit; App.flush(); App.rerender(); },
  },
};

/* ----- Lot size allocation & status ----- */
QCS.status = {
  title: FEATURES.allocation ? 'Lot size allocation & status' : 'Lot status', perm: 'lotStatus',
  render(lot) {
    const A = lot.allocation; const canAlloc = App.can('allocation', true);
    const chips = REF.sizes.map((s) => `<button type="button" class="chip ${A.sizes.includes(s) ? 'on' : ''}" data-act="szt" data-s="${s}" ${canAlloc ? '' : 'disabled'}>${s}</button>`).join('');
    const pcts = A.sizes.map((s) => `<label class="f"><span>${s} (%)</span><input inputmode="decimal" data-type="num" data-bind="allocation.pct.${s}" value="${esc(A.pct[s] ?? '')}" ${canAlloc ? '' : 'disabled'}></label>`).join('');
    const bar = A.sizes.length ? `<div style="display:flex;height:26px;border-radius:4px;overflow:hidden;margin:6px 0" data-calc="szbar"></div>` : '';
    return `${!FEATURES.allocation ? '' : sec('sz', 'Size allocation', `<div class="chips">${chips}</div>${A.sizes.length ? `<div class="grid3" style="margin-top:10px">${pcts}</div>${bar}<p class="small" data-calc="sztot"></p>` : '<p class="hint">Select the size categories allocated to this lot.</p>'}`)}
    ${sec('ls', 'Lot status', `${F.status('allocation.status', lot)}${F.area('allocation.conditions', 'Conditions, if any', lot)}${F.area('allocation.factoryComments', 'Comments for factory', lot)}${(() => { const gv = A.grading || ''; const other = gv && !REF.grading.includes(gv); return `<div class="f"><span>Grading</span><div class="chips choice">${REF.grading.map((x) => `<button type="button" class="chip ${x === gv ? 'on' : ''}" data-act="setv" data-path="allocation.grading" data-val="${esc(x)}">${esc(x)}</button>`).join('')}</div><input class="${other ? 'on' : ''}" data-bind="allocation.grading" value="${other ? esc(gv) : ''}" placeholder="Other grading…" autocomplete="off" style="margin-top:6px"></div>`; })()}`)}
    ${sec('nc', 'Non-conformances', `<div class="row"><b style="color:var(--blue)" class="sp">Non-conformance?</b>${F.seg('allocation.nc', lot, [['yes', 'Yes'], ['no', 'No']], { colors: { yes: '#E11D48', no: '#16A34A' } })}</div>${A.nc === 'yes' ? `<div class="f"><span>Category (several possible)</span><div class="chips ncchips">${NC_CATS.map((c) => { const on = (A.ncCats || []).includes(c); return `<button type="button" class="chip ${on ? 'on' : ''}" ${on ? 'style="background:#E11D48;border-color:#E11D48;color:#fff"' : ''} data-act="ncCat" data-c="${esc(c)}">${esc(c)}</button>`; }).join('')}</div></div>${F.check('allocation.bypassFifo', 'By-pass FIFO', lot)}${F.area('allocation.ncDesc', 'Description of out-of-specification defects encountered', lot)}${F.area('allocation.approval', 'Explanation of the lot approval', lot)}` : ''}`)}
    ${sec('sig', 'Inspector signature', sigBlock(lot))}
    <div class="pad"><button class="btn block" data-act="go" data-to="lotreport-${lot.id}">View lot report</button></div>`;
  },
  after(lot) { sigInit(); },
  calc(lot) {
    const A = lot.allocation; const t = sum(A.sizes.map((s) => A.pct[s]));
    const cols = ['#3c71cd', '#f39324', '#2e9a47', '#8e3fb0', '#c62828', '#0aa', '#777', '#b58900', '#012666'];
    return { sztot: `Total: <b class="${Math.abs(t - 100) < 0.01 ? 'cell-ok' : 'cell-ko'}">${fmt(t, 1)}%</b>${Math.abs(t - 100) < 0.01 ? '' : ' — should be 100%'}`, szbar: A.sizes.map((s, i) => `<div style="width:${Math.max(0, num(A.pct[s]) || 0)}%;background:${cols[i % cols.length]};color:#fff;font-size:11px;display:grid;place-items:center;overflow:hidden">${s}</div>`).join('') };
  },
  onChange(lot, v, p) { if (p === 'allocation.status') lot.status = lot.allocation.status || 'in_progress'; },
  actions: {
    sigclr: () => { const c = $('.sigpad'); if (c) { c.getContext('2d').clearRect(0, 0, c.width, c.height); c.dataset.ink = ''; } },
    sigredo: async () => { const lot = App.view.rec; if (lot.signature?.img && !(await confirmBox('Replace the signature?', 'Sign again'))) return; delete lot.signature; App.dirty(); App.rerender(); },
    ncCat: (el) => { const A = App.view.rec.allocation, c = el.dataset.c; A.ncCats = (A.ncCats || []).includes(c) ? A.ncCats.filter((x) => x !== c) : [...(A.ncCats || []), c]; App.dirty(); App.rerender(); },
    sigok: async () => {
      const lot = App.view.rec, c = $('.sigpad');
      if ((lot.status || 'in_progress') === 'in_progress') return toast('Choose the lot decision first');
      if (!c || !c.dataset.ink) return toast('Sign in the box first');
      const now = new Date().toISOString();
      lot.decidedAt = now; lot.decidedBy = fullName(App.user);
      lot.signature = { name: fullName(App.user), at: now, img: sigTrim(c), status: lot.status, hash: lotSealHash(lot) };
      lot.signatures = [...(lot.signatures || []), { name: lot.signature.name, at: now, status: lot.status, hash: lot.signature.hash }];
      App.dirty(); await App.flush(); App.rerender(); toast('Signature saved — decision sealed');
      onLotDecided(lot);
    },
    szt: (el) => {
      const A = App.view.rec.allocation, s = el.dataset.s;
      A.sizes = A.sizes.includes(s) ? A.sizes.filter((x) => x !== s) : [...A.sizes, s];
      const n = A.sizes.length, each = n ? Math.floor(1000 / n) / 10 : 0; A.pct = {};
      A.sizes.forEach((x, i) => (A.pct[x] = i === 0 ? Math.round((100 - each * (n - 1)) * 10) / 10 : each));
      App.dirty(); App.rerender();
    },
    setv: async (el) => { const lot = App.view.rec; if (el.dataset.path === 'allocation.status' && el.dataset.val !== (lot.allocation?.status || '') && ['accepted', 'rejected', 'conditional'].includes(el.dataset.val) && !(await auditGate(lot, el.dataset.val))) return; EditActions.setv(el); lot.status = lot.allocation.status || 'in_progress'; App.dirty(); if (el.dataset.path === 'allocation.status' || el.dataset.path === 'allocation.nc' || el.dataset.path === 'allocation.grading') App.rerender(); },
  },
};

/* ---------- online specs (read only for users) ---------- */
App.route(/^specs$/, () => ({
  render: () => `<div class="screen" style="max-width:900px">${topbar('Online specs', { homeTo: 'qc', right: App.user.admin ? '<button class="btn sm light" data-act="go" data-to="admin-specs">Edit</button>' : '' })}<div class="pad">${specsTables(false)}</div></div>`,
}));
function specsTables(edit) {
  const S = App.specs;
  const inp = (path, v) => edit ? `<input class="specin" inputmode="decimal" data-type="num" data-bind="${path}" value="${esc(v ?? '')}">` : (v === null || v === undefined ? '–' : esc(v));
  return `<h4>• Cold chain storage — maximum fish temperature</h4>${edit ? `<label class="f" style="width:160px"><span>°C</span><input inputmode="decimal" data-type="num" data-bind="fishTempMax" value="${esc(S.fishTempMax)}"></label>` : `<b>${S.fishTempMax} °C</b>`}<p class="small muted">Benchmark for the cold room readings (green at or below, red above ${S.fishTempMax + 2} °C).</p>
  <h4>• Drip loss (defrost inspection)</h4><div class="tablewrap"><table class="t specs"><thead><tr><th></th><th class="num">Standard (%)</th><th class="num">Border (%)</th></tr></thead><tbody><tr><td>Drip loss</td><td class="num">${inp('dripLoss.std', S.dripLoss.std)}</td><td class="num">${inp('dripLoss.border', S.dripLoss.border)}</td></tr></tbody></table></div>
  <h4>• Inspection</h4>${edit ? `<label class="f" style="width:220px"><span>Fish weighed before count-only (default)</span><input inputmode="decimal" data-type="num" data-bind="inspWeighN" value="${esc(S.inspWeighN ?? 30)}"></label>` : `<p>Fish weighed before count-only: <b>${S.inspWeighN ?? 30}</b></p>`}
  <h4>• Report thresholds (traffic lights in summaries)</h4><div class="tablewrap"><table class="t specs"><thead><tr><th></th><th class="num">Green ≤ / ≥</th><th class="num">Amber</th></tr></thead><tbody>
  ${[['score', 'Visual score (/5) — at least', 1], ['parasitePrev', 'Parasite prevalence (%) — at most', FEATURES.parasite], ['meatPrev', 'Parasites in meat (%) — at most', FEATURES.parasite], ['histamine', 'Histamine (ppm) — at most', FEATURES.histamine], ['qcDefects', 'Inspection total defects (%) — at most', 1], ['inSize', 'Raw fish in allocated sizes (%) — at least', FEATURES.allocation]].filter((x) => x[2]).map(([k, l]) => `<tr><td>${l}</td><td class="num">${inp(`kpi.${k}.std`, S.kpi[k].std)}</td><td class="num">${inp(`kpi.${k}.border`, S.kpi[k].border)}</td></tr>`).join('')}</tbody></table></div><p class="hint">Beyond the border value the indicator turns red.</p>
  <h4>• Belly resistance (BR) zones</h4><div class="tablewrap"><table class="t specs"><tbody>${BR_ZONES.map(([k, l, c], i) => { const z = brSpec(); return `<tr><td><span class="ccode" style="background:${c};color:#fff">${l}</span></td><td class="num">${i === 0 ? '0' : edit ? inp(`br.${k}`, S.br?.[k] ?? z[k]) : z[k]}</td><td class="num">${i === 3 ? '15 (≥ 15)' : `&lt; ${z[BR_ZONES[i + 1][0]]}`}</td></tr>`; }).join('')}</tbody></table></div><p class="small muted">From the first value (included) up to the next zone; the last button of the BR grid is ≥ 15.</p>
  <h4>• Inspection criteria</h4><p class="small muted" style="margin-top:-4px">Rejection value = % of the category that is unusable. Border value = share of the inspected fish (pieces or net weight) above which the lot is pre-classified as rejected.</p>
  <div class="tablewrap"><table class="t specs crit"><thead><tr><th></th><th>Criterion</th><th class="num">Rejection %</th><th class="num">Border %</th></tr></thead><tbody>
  ${CRIT.map((c) => { const sp = critSpec(c.k); return `<tr><td><span class="ccode" style="background:${critColor(sp.k, sp.rej)};color:${c.k === 'ok' ? '#fff' : critInk(sp.k, sp.rej)}">${c.code}</span></td><td><b>${esc(c.l)}</b></td><td class="num">${c.k === 'ok' ? '0' : inp(`crit.${c.k}.rej`, S.crit?.[c.k]?.rej)}</td><td class="num">${c.k === 'ok' ? '' : inp(`crit.${c.k}.border`, S.crit?.[c.k]?.border)}</td></tr>`; }).join('')}</tbody></table></div>
  <details class="card defs"><summary><b>Definitions of the criteria</b></summary>${CRIT.map((c) => `<div class="defrow"><img src="assets/icons/c-${c.k}.png" alt=""><div><b>${c.code} · ${esc(c.l)}</b><p>${esc(c.d)}</p>${c.diff ? `<p class="muted"><i>Main difference:</i> ${esc(c.diff)}</p>` : ''}</div></div>`).join('')}</details>
  <h4>• Defaults when weights are missing</h4><div class="tablewrap"><table class="t specs"><tbody><tr><td>Default drip loss DL (def) — used when FW or NTW is missing</td><td class="num">${inp('dripDefault', S.dripDefault)} %</td></tr><tr><td>Default extra weight ±W% (def) — used when IW, NW or NTW is missing</td><td class="num">${inp('extraDefault', S.extraDefault)} %</td></tr></tbody></table></div>
  <h4>• Calculation</h4><div class="calcbox small"><p><b>Share</b> of each criterion: pieces / total pieces (% pc/pc, when only pieces are counted) or weight / NW (fresh) · NTW (defrost) (% w/w, when category weights are recorded). Foreign matter counts in w/w only.</p><p><b>Unusable</b> = Σ share × rejection value · <b>Usable</b> = 1 − unusable</p><p><b>Drip loss</b> = 1 − NTW / FW (default when missing) · <b>Extra weight</b> = NW / IW − 1 (fresh), NTW / IW − 1 (defrost), default when missing</p><p><b>Recovery</b> = usable × (1 − drip) × (1 + extra weight)</p></div>
  <h4>• WR weight specs per cut type (g)</h4>${Object.keys(S.sizes).map((sp) => `<div class="card"><b style="color:var(--blue)">${esc(sp.toUpperCase())}</b><div class="tablewrap"><table class="t specs"><thead><tr><th>Cut type</th><th class="num">Min (g)</th><th class="num">Max (g)</th></tr></thead><tbody>
  ${Object.entries(S.sizes[sp]).map(([cut, r]) => `<tr><td>${esc(cut)}</td>${['wmin', 'wmax'].map((k) => `<td class="num">${inp(`sizes.${sp}.${cut}.${k}`, r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('')}`;
}

/* ---------- inspector signature (drawn with the finger, name and time added automatically) ----------
   styles are inline and the drawing is handled at document level, so it works even with an older app.css cached,
   and the page never scrolls while signing (touch-action none + touchmove prevented) */
const NC_CATS = ['Cold chain', 'Fish quality', 'Fish weight', 'Fish length', 'Mixed species of interest', 'Parasitism', 'Foreign matter', 'Documentation', 'Other'];
/* the signature seals the decision and the QC data: any later change makes it outdated and asks for a new one */
function lotSealHash(lot) {
  const skip = new Set(['signature', 'signatures', 'updated', 'updatedAt', 'modified', 'sentAt', 'decidedAt', 'decidedBy']);
  const str = JSON.stringify(lot, (k, v) => (skip.has(k) ? undefined : v));
  let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
const sigValid = (lot) => !!(lot.signature?.img && lot.signature.hash && lot.signature.hash === lotSealHash(lot));
function sigHistory(lot) {
  const H = (lot.signatures || []).slice().reverse(); if (!H.length) return '';
  return `<div class="sighist" style="margin-top:10px"><div style="font-size:12px;font-weight:700;color:#6B7A93;margin-bottom:4px">Signature history</div>${H.map((h, n) => { const cur = n === 0 && sigValid(lot); return `<div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;border-top:1px solid #EEF2F7"><span><b>${esc(h.name)}</b> · ${fdt(h.at)} · ${esc(statusLabel(h.status || 'in_progress'))}</span><span style="font-weight:700;color:${cur ? '#16A34A' : '#94A3B8'}">${cur ? 'valid' : 'superseded'}</span></div>`; }).join('')}</div>`;
}
function sigBlock(lot) {
  const S = lot.signature, valid = sigValid(lot);
  const warn = S?.img && !valid ? `<div style="background:#FFF1F2;border:1.5px solid #FDA4AF;color:#9F1239;border-radius:10px;padding:8px 10px;font-size:13px;margin-bottom:8px"><b>Signature outdated</b> — the decision or the QC data changed after ${esc(S.name)} signed on ${fdt(S.at)}. Sign again to seal the lot.</div>` : '';
  return warn + (valid ? `<div class="sigdone" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><img src="${S.img}" alt="Signature" style="height:80px;max-width:60%;background:#fff;border-bottom:1.5px solid #CBD5E1"><div style="display:flex;flex-direction:column;flex:1;min-width:140px"><b style="font-size:15px">${esc(S.name)}</b><span style="font-size:12px;color:#6B7A93">QC inspector · signed ${fdt(S.at)}</span></div><button class="btn light" data-act="sigredo">Sign again</button></div>`
    : `<div class="sigwrap" style="position:relative;border:2px dashed #94A3B8;border-radius:12px;background:#fff;touch-action:none;-webkit-user-select:none;user-select:none">
         <canvas class="sigpad" width="900" height="330" aria-label="Signature box" style="display:block;width:100%;height:190px;touch-action:none;cursor:crosshair"></canvas>
         <span style="position:absolute;left:16px;right:16px;bottom:26px;border-top:1.5px solid #CBD5E1;padding-top:3px;font-size:12px;color:#6B7A93;pointer-events:none">${esc(fullName(App.user))}</span>
         <span style="position:absolute;left:12px;top:8px;font-size:11px;color:#94A3B8;pointer-events:none">Sign here</span></div>
       <div class="row" style="gap:8px;margin-top:8px"><button class="btn light" data-act="sigclr">Clear</button><button class="btn sp" data-act="sigok">Validate signature</button></div>
       <p class="hint" style="margin:6px 0 0">Signed as <b>${esc(fullName(App.user))}</b> (inspector name, ⋮ menu on Home). Date and time are added automatically.</p>`) + sigHistory(lot);
}
/* the signature box blocks page scrolling only inside itself (a document-wide blocking touch listener slowed every tap) */
function sigInit() { $$('.sigwrap').forEach((w) => { if (w.dataset.ti) return; w.dataset.ti = 1; ['touchstart', 'touchmove'].forEach((t) => w.addEventListener(t, (e) => e.preventDefault(), { passive: false })); }); }
(() => {
  let cv = null, g = null, lx = 0, ly = 0, pid = null;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  document.addEventListener('pointerdown', (e) => {
    const c = e.target.closest?.('.sigpad'); if (!c) return;
    e.preventDefault(); cv = c; pid = e.pointerId; g = c.getContext('2d');
    g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#0F2A5C';
    [lx, ly] = pt(e); g.beginPath(); g.arc(lx, ly, 2.5, 0, 7); g.fill(); c.dataset.ink = '1';
    try { c.setPointerCapture(e.pointerId); } catch {}
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!cv || e.pointerId !== pid) return; e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) { const [x, y] = pt(ev); g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke(); lx = x; ly = y; }
  }, { capture: true, passive: false });
  const end = (e) => { if (cv && (e.pointerId === pid || e.type === 'pointercancel')) { cv = null; pid = null; } };
  document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
  /* stop the page from scrolling while the finger is in the signature box */
})();
/* crop the drawing to its ink and keep it small (PNG, transparent) */
function sigTrim(c) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return c.toDataURL('image/png');
  const p = 8, w = Math.min(c.width, x1 - x0 + 2 * p), h = Math.min(c.height, y1 - y0 + 2 * p), s = Math.min(1, 480 / w);
  const o = document.createElement('canvas'); o.width = Math.round(w * s); o.height = Math.round(h * s);
  o.getContext('2d').drawImage(c, Math.max(0, x0 - p), Math.max(0, y0 - p), w, h, 0, 0, o.width, o.height);
  return o.toDataURL('image/png');
}

/* ---------- audit before a lot decision: missing sections, then odd data ---------- */
function lotAudit(lot) {
  const out = [], L = lot.lotId || {}, Q = L.quantity || {};
  const miss = (sec, l, what) => out.push({ type: 'miss', sec, l, what, id: 'm-' + sec + '-' + what.length });
  const lotGaps = [[lot.lotNumber, 'lot number'], [L.producer, 'producer'], [L.fishType, 'fish type'], [num(Q.perUnit), 'weight per unit'], [num(Q.units), 'number of units']].filter(([v]) => v === null || v === undefined || v === '').map(([, l]) => l);
  if (lotGaps.length) miss('lotid', 'Lot', `Missing: ${lotGaps.join(', ')}`);
  const I = lot.inspections || [];
  if (!I.length) miss('inspection', 'Inspection', 'No inspection recorded');
  else { const open = I.map((x, i) => [x, i]).filter(([x]) => x.phase !== 'done'); if (open.length) miss('inspection', 'Inspection', `Not finished: #${open.map(([, i]) => i + 1).join(', #')}`); }
  if (!(lot.belly?.values || []).some((v) => v !== null && v !== undefined)) miss('belly', 'BR', 'No belly resistance recorded');
  if (!Object.values(lot.assessment?.scores || {}).some(Boolean)) miss('assessment', 'Visual', 'No visual assessment score');
  /* weights of each inspection: IW / NW / FW / NTW should stay within 20 % of each other */
  I.forEach((ins, i) => {
    const iw = lotBlockKg(lot) ? lotBlockKg(lot) * (num(ins.nBlocks) || 1) : null;
    const W = [['IW', iw], ['NW', num(ins.nw)], ['FW', num(ins.fw)], ['NTW', num(ins.ntw)]].filter(([, v]) => v > 0);
    const odd = [];
    for (let a = 0; a < W.length; a++) for (let b = a + 1; b < W.length; b++) { const d = (W[b][1] - W[a][1]) / Math.max(W[a][1], W[b][1]); if (Math.abs(d) > 0.2) odd.push(`${W[a][0]} ${fmt(W[a][1], 2)} kg vs ${W[b][0]} ${fmt(W[b][1], 2)} kg (${d > 0 ? '+' : ''}${fmt(d * 100, 0)}%)`); }
    if (odd.length) out.push({ type: 'warn', sec: 'inspection', l: `Inspection #${i + 1} weights`, what: `Difference above 20%: ${odd.join(' · ')}`, id: `w-${i}` });
  });
  /* fish weights far outside the bell curve (Tukey fences at 3 × IQR) */
  const ws = I.flatMap((ins) => (ins.fish || []).filter((f) => f.s === 0 && f.w > 0).map((f) => f.w)).sort((a, b) => a - b);
  if (ws.length >= 8) {
    const q = (p) => { const x = (ws.length - 1) * p, lo = Math.floor(x); return ws[lo] + (ws[Math.ceil(x)] - ws[lo]) * (x - lo); };
    const q1 = q(0.25), q3 = q(0.75), iqr = Math.max(q3 - q1, q(0.5) * 0.05), lo = q1 - 3 * iqr, hi = q3 + 3 * iqr;
    const o = ws.filter((w) => w < lo || w > hi);
    if (o.length) out.push({ type: 'warn', sec: 'inspection', l: 'Fish weights', what: `${o.length} fish outside the distribution (expected ${fmt(Math.max(0, lo), 0)}–${fmt(hi, 0)} g): ${o.slice(0, 8).map((w) => w + ' g').join(', ')}${o.length > 8 ? '…' : ''}`, id: 'w-fish' });
  }
  return out;
}
function auditGate(lot, decision, beforeModal) {
  const items = lotAudit(lot);
  if (items.length && beforeModal) beforeModal();
  if (!items.length) { lot.audit = { at: new Date().toISOString(), decision, clean: true }; return Promise.resolve(true); }
  return new Promise((res) => {
    const done = new Set();
    const body = () => `<p class="small" style="margin:0 0 10px">Before the decision <b>${esc(statusLabel(decision))}</b>, check these points. <b>Update</b> opens the section; <b>By-pass</b> / <b>Checked</b> keeps the data as it is.</p>
      ${items.map((it) => { const ok = done.has(it.id), warn = it.type === 'warn'; return `<div style="border:1.5px solid ${ok ? '#16A34A' : warn ? '#F59E0B' : '#E11D48'};background:${ok ? '#F0FDF4' : warn ? '#FFFBEB' : '#FFF1F2'};border-radius:12px;padding:9px 10px;margin-bottom:8px">
        <div style="display:flex;gap:8px;align-items:flex-start"><b style="flex:1;font-size:14px;color:#0F2A5C">${ok ? '✓ ' : warn ? '⚠ ' : '✕ '}${esc(it.l)}<small style="display:block;font-weight:500;color:#3B4A63;margin-top:2px">${esc(it.what)}</small></b></div>
        <div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn light" style="flex:1;min-height:40px" data-act="aupd" data-sec="${it.sec}">Update →</button><button type="button" class="btn ${ok ? '' : 'light'}" style="flex:1;min-height:40px" data-act="abyp" data-id="${it.id}">${ok ? '✓ ' : ''}${warn ? 'Checked' : 'By-pass'}</button></div></div>`; }).join('')}`;
    const refresh = () => { Modal.refresh(); const b = $('#modal-root [data-act="aok"]'); if (b) b.disabled = done.size < items.length; };
    openModal({
      title: 'Data audit', dismiss: false, focus: false, body,
      actions: {
        abyp: (el) => { const id = el.dataset.id; done.has(id) ? done.delete(id) : done.add(id); refresh(); },
        aupd: (el) => { closeModal(); res(false); App.go(`lot-${lot.id}-${el.dataset.sec}`); },
      },
      buttons: [['Cancel', 'acancel', () => { closeModal(); res(false); }, 'light'], ['Confirm decision', 'aok', () => {
        lot.audit = { at: new Date().toISOString(), decision, by: fullName(App.user), bypassed: items.map((it) => ({ section: it.l, issue: it.what, type: it.type === 'warn' ? 'checked' : 'by-passed' })) };
        closeModal(); res(true); }, '']],
    });
    refresh();
  });
}
QCS.assessment.actions = { ...(QCS.assessment.actions || {}), fvoice: () => Voice.toggle(FeedVoice) };
