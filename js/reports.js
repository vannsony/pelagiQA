/* DENIS QA — visual reports: lot dashboard, scorecard, lot report (visual management) */
'use strict';

const statusLabel = (s) => ({ in_progress: 'In progress', accepted: 'Accepted', rejected: 'Rejected', conditional: 'Cond. accepted', draft: 'Draft' }[s] || s);
const STATUS_RAG = { accepted: 'g', conditional: 'a', rejected: 'r' };
const STATUS_COL = { accepted: VZ.status.g, conditional: VZ.status.a, rejected: VZ.status.r, in_progress: '#8a93a3' };

async function duplicateLot(lot) {
  // "Duplicate = only fishing and distribution raw material" (prototype note)
  const n = newLot();
  n.lotId = clone(lot.lotId); n.lotNumber = (lot.lotNumber || '') + ' (copy)';
  n.distribution.target = lot.distribution.target; n.distribution.otherName = lot.distribution.otherName; n.distribution.otherName2 = lot.distribution.otherName2; n.distribution.entries.raw = clone(lot.distribution.entries.raw);
  await DB.put('lots', n); toast('Lot duplicated (lot information + raw material distribution)'); App.go(`lot-${n.id}-lotid`);
}

/* ---------- indicators per lot ---------- */
function inSizePct(lot) {
  const sizes = lot.allocation?.sizes || []; const spec = App.specs.sizes[fishSpecName(lot, lotSpecies(lot, 0))] || {};
  const ranges = (/mackerel/i.test(fishSpecName(lot, lotSpecies(lot, 0))) ? Object.keys(spec) : sizes.map((s) => SIZE_ALIAS[s] || s)).map((s) => spec[s]).filter(Boolean);
  const v = [...dv(lot, 'raw', 0), ...inspWeights(lot)]; if (!ranges.length || !v.length) return null;
  return v.filter((x) => ranges.some((r) => x >= r.wmin && x <= r.wmax)).length / v.length * 100;
}
function lotKpis(lot) {
  const K = App.specs.kpi, SP = App.specs;
  const sc = Object.values(lot.assessment?.scores || {}).filter(Boolean);
  const par = parasiteStats(lot, lot.parasite?.types?.[0] || 'Anisakis');
  const hist = [num(lot.assessment?.histamine?.reception), num(lot.assessment?.histamine?.finished)].filter((x) => x !== null);
  const qc = (lot.onlineqc?.samples || []).map(qcSampleStats).filter((x) => x.tot);
  const IS = (lot.inspections || []).map((i) => [i, inspStats(lot, i)]).filter(([, x]) => x.tot);
  const fr = IS.filter(([i]) => i.type !== 'defrost').map(([, x]) => x), df = IS.filter(([i]) => i.type === 'defrost').map(([, x]) => x);
  const th = (lot.thawing?.blocks || []).map(thawStats);
  const frz = [...(lot.freezing?.batches || []), ...(lot.freezing?.readings || [])].map((b) => num(b.temp)).filter((x) => x !== null);
  const A = (a) => avg(a.filter((x) => x !== null && x !== undefined));
  const k = (key, l, v, dec, unit, rag) => ({ key, l, v: v ?? null, dec, unit, rag: v === null || v === undefined ? null : rag });
  const score = A(sc), prev = par?.prevalence ?? null, meat = par?.meatPrev ?? null, hmax = hist.length ? Math.max(...hist) : null;
  const qcd = A([...qc.map((x) => x.defects), ...fr.map((x) => x.defects)]), dfd = A(df.map((x) => x.defects));
  const LC = lotCalc(lot);
  const drip = A([...th.map((x) => x.drip), ...df.map((x) => x.drip)]), ntw = A(th.map((x) => x.ntwInv)), use = LC ? LC.usable : A(th.map((x) => x.usable)), rec = LC ? LC.recovery : null;
  const wavg = A([...dv(lot, 'raw', 0), ...inspWeights(lot)]);
  const fmax = frz.length ? Math.max(...frz) : null, size = inSizePct(lot);
  const hide = (key) => (key === 'par' || key === 'meat' ? !FEATURES.parasite && prev === null : key === 'hist' ? !FEATURES.histamine && hmax === null : key === 'ntw' ? !FEATURES.legacyQC && ntw === null : key === 'frz' ? !FEATURES.freezing && fmax === null : key === 'size' ? !FEATURES.allocation : false);
  const bs = bellyStats(lot);
  return [
    k('score', 'Visual score', score, 1, ' /5', ragHi(score, K.score)),
    k('par', 'Parasite prevalence', prev, 0, '%', ragLo(prev, K.parasitePrev)),
    k('meat', 'Parasites in meat', meat, 0, '%', ragLo(meat, K.meatPrev)),
    k('hist', 'Histamine (max)', hmax, 0, ' ppm', ragLo(hmax, K.histamine)),
    k('wavg', 'Average fish weight', wavg, 0, ' g', null),
    k('size', 'In allocated sizes', size, 0, '%', ragHi(size, K.inSize)),
    k('qcd', 'Fresh defects', qcd, 1, '%', ragLo(qcd, K.qcDefects)),
    k('dfd', 'Defrost defects', dfd, 1, '%', ragLo(dfd, K.qcDefects)),
    k('belly', 'Belly resistance BR (avg /15)', bs.avg, 1, '', bs.avg === null ? null : { weak: 'r', ok: 'a', good: 'g', exc: 'g' }[brZone(bs.avg)]),
    k('use', 'Usable fish', use, 1, '%', use === null ? null : use >= 95 ? 'g' : use >= 90 ? 'a' : 'r'),
    k('rec', 'Recovery', rec, 1, '%', rec === null ? null : LC.preReject ? 'r' : rec >= 95 ? 'g' : rec >= 90 ? 'a' : 'r'),
    k('frz', 'Freezing temp (warmest)', fmax, 1, ' °C', fmax === null ? null : fmax <= SP.fishTempMax ? 'g' : fmax <= SP.fishTempMax + 2 ? 'a' : 'r'),
    k('drip', 'Drip loss', drip, 1, '%', ragLo(drip, SP.dripLoss)),
    k('ntw', 'Net thawed / invoiced', ntw, 1, '%', ragHi(ntw, SP.netThawed)),
  ].map((x) => ({ ...x, hidden: hide(x.key) }));
}
/* pooled discrepancy rates across lots */
function qcPareto(lots) {
  const keys = [...new Set(lots.flatMap((l) => qcDefectKeys(l)))]; const allWR = lots.every((l) => isWR(l));
  let tot = 0; const c = {};
  lots.forEach((l) => (l.onlineqc?.samples || []).forEach((s) => { tot += sum(Object.values(s.counts || {})); keys.forEach((k) => (c[k] = (c[k] || 0) + (num(s.counts?.[k]) || 0))); }));
  lots.forEach((l) => (l.inspections || []).filter((i) => i.type !== 'defrost').forEach((i) => { const t = i.fish.filter((f) => f.s === 0 && f.c); tot += t.length; t.forEach((f) => { if (f.c !== 'ok') { if (!keys.includes(f.c)) keys.push(f.c); c[f.c] = (c[f.c] || 0) + 1; } }); }));
  if (!tot) return [];
  return keys.map((k) => { const d = REF.defects.find((x) => x.k === k); const s = App.specs.discrepancies[k] || {}; const ref = allWR ? s.wr : s.hgt; const v = c[k] / tot * 100; return { label: d.l, v, ref: ref ?? null, rag: ref != null ? (v > ref ? 'r' : null) : null }; }).sort((a, b) => b.v - a.v);
}
function defrostPareto(lots) {
  const ins = lots.flatMap((l) => (l.inspections || []).filter((i) => i.type === 'defrost').map((i) => [l, i]));
  if (ins.length) {
    const allWR = lots.every((l) => isWR(l)); let tot = 0; const c = {};
    ins.forEach(([, i]) => { const t = i.fish.filter((f) => f.s === 0 && f.c); tot += t.length; t.forEach((f) => { if (f.c !== 'ok') c[f.c] = (c[f.c] || 0) + 1; }); });
    if (tot) { const keys = [...new Set(ins.flatMap(([l, i]) => inspCats(l, i.type).map((d) => d.k)))]; return keys.map((k) => { const d = REF.defects.find((x) => x.k === k); const s = App.specs.discrepancies[k] || {}; const ref = allWR ? s.wr : s.hgt; const v = (c[k] || 0) / tot * 100; return { label: d.l, v, ref: ref ?? null, rag: ref != null ? (v > ref ? 'r' : null) : null }; }).sort((a, b) => b.v - a.v); }
  }
  const keys = [...new Set(lots.flatMap((l) => defrostDefects(l).map((d) => d.k)))]; const allWR = lots.every((l) => isWR(l));
  let base = 0; const c = {};
  lots.forEach((l) => (l.thawing?.blocks || []).forEach((b) => { if (!num(b.netThawed)) return; base += num(b.netThawed) * 1000; keys.forEach((k) => (c[k] = (c[k] || 0) + (num(b.defects?.[k]) || 0))); }));
  if (!base) return [];
  return keys.map((k) => { const d = REF.defects.find((x) => x.k === k); const s = App.specs.discrepancies[k] || {}; const ref = allWR ? s.wr : s.hgt; const v = c[k] / base * 100; return { label: d.l, v, ref: ref ?? null, rag: ref != null ? (v > ref ? 'r' : null) : null }; }).sort((a, b) => b.v - a.v);
}
const cellRag = (k) => (k.v === null ? '<td class="hm hm-na">–</td>' : `<td class="hm ${k.rag ? 'hm-' + k.rag : ''}" data-tip="${esc(k.l)}: ${fmt(k.v, k.dec, k.unit)}${k.rag ? ' — ' + VZ.word[k.rag] : ''}">${ragBadge(k.rag)}${fmt(k.v, k.dec)}</td>`);

/* ---------- lot summary: dashboard + table ---------- */
App.route(/^qc-summary$/, async () => {
  if (!App.can('lotSummary')) { toast('No access to the lot summary'); App.go('qc'); return; }
  const lots = (await DB.all('lots')).map(migrateLot).sort((a, b) => (b.productionDate || '').localeCompare(a.productionDate || ''));
  const st = (App._ls3 = App._ls3 || { q: '', period: 'all', producer: '', status: '' });
  const producers = [...new Set(lots.map((l) => l.lotId?.producer).filter(Boolean))].sort();
  const K = App.specs.kpi, SP = App.specs;
  const goodSpec = { std: 100 - K.qcDefects.std, border: 100 - K.qcDefects.border };
  const filtered = () => {
    const q = st.q.toLowerCase(); const days = { '30': 30, '90': 90, '365': 365 }[st.period];
    const since = days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : '';
    return lots.filter((l) => (!st.status || (l.status || 'in_progress') === st.status) && (!st.producer || l.lotId?.producer === st.producer) && (!since || (l.productionDate || '') >= since)
      && (!q || [l.lotNumber, l.lotId?.producer, l.lotId?.fishType, l.lotId?.boat].join(' ').toLowerCase().includes(q)));
  };
  const chipRow = (act, cur, items) => `<div class="hscroll">${items.map(([k, l]) => `<button class="chip ${cur === k ? 'on' : ''}" data-act="${act}" data-k="${esc(k)}">${esc(l)}</button>`).join('')}</div>`;
  const kv = (k, key) => k.find((x) => x.key === key);
  const mc = (x, l, dec) => x && x.v !== null ? `<span class="mchip ${x.rag ? 'r-' + x.rag : ''}"><b>${fmt(x.v, dec ?? x.dec)}${x.unit === '%' ? '%' : ''}</b><small>${l}</small></span>` : '';
  function body(L) {
    if (!L.length) return '<p class="pad muted">No lot matches these filters.</p>';
    const KP = L.map((l) => [l, lotKpis(l)]);
    const agg = (key) => { const v = KP.map(([, k]) => kv(k, key).v).filter((x) => x !== null); return v.length ? avg(v) : null; };
    const cnt = (s) => L.filter((l) => (l.status || 'in_progress') === s).length; const dec = cnt('accepted') + cnt('conditional') + cnt('rejected'); const acc = dec ? cnt('accepted') / dec * 100 : null;
    const kt = (l, v, rag, sub) => `<div class="kt ${rag ? 'r-' + rag : ''}"><small>${l}</small><b>${v}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
    const tiles = `<div class="ktiles">${kt('Lots', String(L.length), null, `${cnt('in_progress')} open`)}${kt('Accepted', pct(acc, 0), acc === null ? null : acc >= 90 ? 'g' : acc >= 75 ? 'a' : 'r', `${cnt('accepted')}/${dec}`)}${kt('Usable', pct(agg('use'), 0), agg('use') === null ? null : agg('use') >= 95 ? 'g' : agg('use') >= 90 ? 'a' : 'r', 'average')}${kt('Recovery', pct(agg('rec'), 0), agg('rec') === null ? null : agg('rec') >= 95 ? 'g' : agg('rec') >= 90 ? 'a' : 'r', 'average')}</div>`;
    const par = [...qcPareto(L).map((d) => ({ ...d, label: 'Fresh · ' + d.label })), ...defrostPareto(L).map((d) => ({ ...d, label: 'Defrost · ' + d.label }))].filter((d) => d.v > 0).sort((a, b) => b.v - a.v).slice(0, 5);
    const rows = KP.map(([l, k]) => `<button class="lotrow sumrow" style="--c:${STATUS_COL[l.status || 'in_progress']}" data-act="go" data-to="lotreport-${l.id}"><span class="lr-main"><b>${esc(l.lotNumber || '—')}<span class="schip s-${l.status || 'in_progress'}">${statusLabel(l.status || 'in_progress')}</span></b><small>${esc([l.lotId?.producer, fdate(l.productionDate), l.lotId?.fishType, lotQtyKg(l) ? fmt(lotQtyKg(l) / 1000, 1, ' mt') : ''].filter(Boolean).join(' · '))}</small>
      <span class="mchips">${mc(kv(k, 'score'), 'visual /5')}${mc(kv(k, 'use'), 'usable', 0)}${mc(kv(k, 'rec'), 'recov.', 0)}${mc(kv(k, 'wavg'), 'avg g')}${mc(kv(k, 'belly'), 'BR /15')}</span></span>${LI.chev}</button>`).join('');
    const byProd = st.producer ? [] : producers.filter((p) => L.some((l) => l.lotId?.producer === p)).map((p) => { const PL = KP.filter(([l]) => l.lotId?.producer === p); const a = (key) => avg(PL.map(([, k]) => kv(k, key).v).filter((x) => x !== null)); const d = PL.filter(([l]) => STATUS_RAG[l.status]).length; const ok = PL.filter(([l]) => l.status === 'accepted').length; return { p, n: PL.length, acc: d ? ok / d * 100 : null, use: a('use'), w: a('wavg') }; });
    return `${tiles}
      ${par.length ? `<h4 class="vh pad0">Top defects <small>% of fish · all inspections</small></h4><div class="card cpad">${Charts.hbars(par, { unit: '%' })}</div>` : ''}
      <h4 class="vh pad0">Lots <small>tap for the report</small></h4><div class="list">${rows}</div>
      ${byProd.length > 1 ? `<h4 class="vh pad0">Producers</h4><div class="card cpad"><table class="t ptab"><thead><tr><th></th><th class="num">Lots</th><th class="num">Accepted</th><th class="num">Good</th><th class="num">Avg g</th></tr></thead><tbody>${byProd.map((r) => `<tr data-act="lsprod" data-k="${esc(r.p)}" class="click"><td><b>${esc(r.p)}</b></td><td class="num">${r.n}</td>${cellRag({ l: 'Accepted', v: r.acc, dec: 0, unit: '%', rag: r.acc === null ? null : r.acc >= 90 ? 'g' : r.acc >= 75 ? 'a' : 'r' })}${cellRag({ l: 'Good', v: r.use, dec: 0, unit: '%', rag: ragHi(r.use, goodSpec) })}<td class="num">${fmt(r.w, 0)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  return {
    render() {
      const L = filtered();
      return `<div class="screen sum3">${topbar('Lot summary', { homeTo: 'qc', more: 'lsmore' })}${searchbar('Search lot, producer, boat…', st.q)}
      <div class="sumf">${chipRow('lsper', st.period, [['30', '30 days'], ['90', '90 days'], ['365', '12 months'], ['all', 'All dates']])}
      ${producers.length > 1 ? chipRow('lsprod', st.producer, [['', 'All producers'], ...producers.map((p) => [p, p])]) : ''}
      ${chipRow('lsstat', st.status, [['', 'All statuses'], ['in_progress', 'In progress'], ['accepted', 'Accepted'], ['conditional', 'Conditional'], ['rejected', 'Rejected']])}</div>
      <div class="pad">${body(L)}</div><div style="height:90px"></div></div>`;
    },
    onSearch: (q) => { st.q = q; const pos = $('[data-search]').selectionStart; App.rerender(); const i = $('[data-search]'); i.focus(); i.setSelectionRange(pos, pos); },
    actions: {
      lsper: (el) => { st.period = el.dataset.k; App.rerender(); },
      lsprod: (el) => { st.producer = el.dataset.k; App.rerender(); window.scrollTo(0, 0); },
      lsstat: (el) => { st.status = el.dataset.k; App.rerender(); },
      lsmore: () => openPop([{ label: 'Send these lots (JSON with pictures)…', fn: () => shareLots(filtered()) }, { label: 'Export this view (HTML)', fn: () => exportHtml('Lot summary', [{ '30': 'Last 30 days', '90': 'Last 90 days', '365': 'Last 12 months', all: 'All dates' }[st.period], st.producer || 'All producers', st.status ? statusLabel(st.status) : 'All statuses'].join(' · ')) }]),
    },
  };
});

/* ---------- every picture of a lot, with a caption ---------- */
function lotPhotos(lot) {
  const out = [], seen = new Set();
  const insN = (p) => { const m = /^inspections\.(\d+)/.exec(p); return m ? `Inspection #${+m[1] + 1}` : ''; };
  const cap = (p, parent, root) => {
    if (/^inspections\.\d+\.prePhoto$/.test(p)) return `${insN(p)} · before inspection`;
    if (/^inspections\.\d+\.blockPhoto$/.test(p)) return `${insN(p)} · inspected block (good / discrepancies)`;
    if (/^inspections\.\d+\.photos\.\d+\.img$/.test(p)) return `${insN(p)} · picture ${+p.split('.')[3] + 1}${parent?.comment ? ' — ' + parent.comment : ''}`;
    if (/^inspections\.\d+\.fish\.\d+/.test(p)) return `${insN(p)} · foreign matter${parent?.type ? ' — ' + parent.type : ''}`;
    if (p === 'assessment.fatPhoto') return `Visual assessment — butterfly & section cuts${num(lot.assessment?.fatPct) !== null ? ' · fat ' + fmt(num(lot.assessment.fatPct), 1) + '%' : ''}`;
    if (p === 'assessment.feedPhoto') return `Feed${lot.assessment?.feedNature ? ' — ' + lot.assessment.feedNature : ''}`;
    if (/^assessment\.histamine/.test(p)) return 'Histamine analysis';
    if (/^comments\.\d+/.test(p)) return `Comment — ${parent?.user || ''}${parent?.text ? ': ' + parent.text.slice(0, 60) : ''}`;
    if (/^lotId\.unloading/.test(p)) return 'Fish temperature at unloading';
    if (/^parasite/.test(p)) return 'Parasites';
    if (/^allocation/.test(p)) return 'Lot status';
    return p.split('.').filter((x) => !/^\d+$/.test(x)).join(' · ');
  };
  const walk = (o, p, parent) => {
    if (typeof o === 'string') { if (o.startsWith('data:image') && !seen.has(o) && !/signature/.test(p)) { seen.add(o); out.push({ src: o, cap: cap(p, parent), path: p }); } return; }
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k, o);
  };
  walk(lot, '', null);
  const rank = (x) => (/blockPhoto$/.test(x.path) ? 0 : /prePhoto$/.test(x.path) ? 0.5 : /^inspections/.test(x.path) ? 1 : x.path === 'assessment.fatPhoto' ? 2 : x.path === 'assessment.feedPhoto' ? 3 : 4);
  return out.sort((a, b) => rank(a) - rank(b));
}
/* quality performance: good + usable discrepancies (share × (1 − rejection)) + unusable (share × rejection) */
function qualityPerf(D) {
  if (!D) return null;
  const good = D.rows.find((r) => r.k === 'ok')?.cons || 0, dis = D.rows.filter((r) => r.k !== 'ok' && r.cons > 0);
  const unus = sum(dis.map((r) => r.cons * r.rej / 100)), usD = sum(dis.map((r) => r.cons * (1 - r.rej / 100)));
  const tot = good + usD + unus || 1;
  return { good: good / tot * 100, usD: usD / tot * 100, unus: unus / tot * 100, dis: dis.sort((a, z) => z.cons - a.cons), basis: D.nPC === 0 ? '% weight' : D.nWW === 0 ? '% pieces' : '% weight + pieces' };
}

/* ---------- visual lot report ---------- */
App.route(/^lotreport-(\w+)$/, async (id) => {
  const lot = await DB.get('lots', id); if (!lot) { App.go('qc-summary'); return; }
  migrateLot(lot);
  const L = lot.lotId, A = lot.assessment, SP = App.specs, K = SP.kpi;
  const kp = lotKpis(lot);
  const rs = (title, body, note = '') => `<section class="rsec"><h3>${esc(title)}${note ? `<span>${note}</span>` : ''}</h3>${body}</section>`;
  const st = lot.status || 'in_progress';
  const banner = `<div class="rbanner" style="--c:${STATUS_COL[st]}"><div class="rb-ic">${STATUS_RAG[st] ? VZ.icon[STATUS_RAG[st]] : '…'}</div><div><div class="rb-s">${statusLabel(st)}</div><div class="rb-d"><b>${esc(lot.lotNumber || 'Lot without number')}</b> · ${esc(L.producer || '–')} · ${fdate(lot.productionDate)}</div><div class="rb-d">${esc([L.fishType, L.productType, L.size ? 'size ' + L.size : '', L.grade ? 'grade ' + L.grade : '', L.boat, L.fishing].filter(Boolean).join(' · '))}${lotQtyKg(lot) ? ' · ' + fmt(lotQtyKg(lot), 0, ' kg') : ''}</div>${L.comment ? `<div class="rb-d" style="font-style:italic">“${esc(L.comment)}”</div>` : ''}</div></div>`;
  /* essentials only: key figures, inspections, assessment, belly, comments */
  const g = (key) => kp.find((k) => k.key === key);
  const kt = (x, l, sub) => `<div class="kt ${x.rag ? 'r-' + x.rag : ''}"><small>${l}</small><b>${x.v === null ? '–' : fmt(x.v, x.dec, x.unit === '%' ? '%' : '')}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
  const keyT = `<div class="ktiles">${kt(g('score'), 'Visual', '/5')}${kt(g('use'), 'Usable')}${kt(g('rec'), 'Recovery')}${kt(g('belly'), 'BR', '/15')}</div>${lotCalc(lot)?.preReject ? `<div class="prerej">${ragBadge('r')} <b>Pre-classified rejected</b> — above border value: ${lotCalc(lot).over.join(', ')}</div>` : ''}`;
  const GRADE = { 1: '#E11D48', 2: '#F97316', 3: '#EAB308', 4: '#84CC16', 5: '#16A34A' };
  /* raw material assessment: one compact line of score chips + fat + feed as a 100 % stacked bar */
  const hasA = Object.values(A.scores || {}).some(Boolean);
  const scores = hasA ? `<div class="schips">${SCORE_ITEMS.map(([k, l]) => { const v = A.scores[k]; return v ? `<span class="sc" style="--g:${GRADE[v]}"><b>${v}</b>${esc(l)}</span>` : ''; }).join('')}${num(A.fatPct) !== null ? `<span class="sc fat"><b>${fmt(num(A.fatPct), 1)}%</b>Fat</span>` : ''}</div>` : '';
  const feedTot = sum(Object.values(A.feed || {}));
  const feed = feedTot ? `<div class="feedbar"><span class="fl">Feed</span><div class="fb">${['S', 'M', 'L', 'XL'].filter((k) => A.feed[k]).map((k) => { const p = A.feed[k] / feedTot * 100; return `<i style="flex:${p};background:${FEED_COL[k]}" title="${k} ${fmt(p, 0)}%">${p >= 9 ? `${k} ${fmt(p, 0)}%` : ''}</i>`; }).join('')}</div></div>` : '';
  const b = bellyStats(lot);
  /* defects consolidated (w/w reference, pc/pc added): bullet bars against the border value, sorted by impact */
  const D = lotDefects(lot), LC = lotCalc(lot);
  const Q = qualityPerf(D);
  const qbar = Q ? `<div class="qperf" style="display:flex;height:30px;border-radius:9px;overflow:hidden;background:#eef2f8;font-size:12px;font-weight:800;color:#fff">${[[Q.good, '#16A34A', 'Good'], [Q.usD, '#F97316', 'Usable disc.'], [Q.unus, '#E11D48', 'Unusable']].filter(([v]) => v > 0).map(([v, c, l]) => `<i title="${l} ${fmt(v, 1)}%" style="flex:${v};background:${c};display:flex;align-items:center;justify-content:center;font-style:normal;white-space:nowrap;overflow:hidden">${v >= 9 ? fmt(v, 1) + '%' : ''}</i>`).join('')}</div>
    <div class="complab" style="display:flex;flex-wrap:wrap;gap:4px 14px;margin:6px 0 10px;font-size:12px">${[[Q.good, '#16A34A', 'Good'], [Q.usD, '#F97316', 'Usable discrepancies'], [Q.unus, '#E11D48', 'Unusable discrepancies']].map(([v, c, l]) => `<span style="display:flex;align-items:center;gap:5px"><i style="width:11px;height:11px;border-radius:3px;background:${c};display:inline-block"></i>${l} <b>${fmt(v, 1)}%</b></span>`).join('')}</div>` : '';
  /* Pareto of the discrepancies by share of the total (weight, else pieces); red frame = above the border value */
  const totD = Q ? sum(Q.dis.map((r) => r.cons)) : 0, maxD = Q?.dis.length ? Q.dis[0].cons : 1;
  let cum = 0;
  const parRows = Q ? Q.dis.map((r) => { cum += r.cons; const over = r.level === 'over'; return `<div class="prow2" title="${esc(r.l)}${over ? ' — above border value' : ''}" style="display:grid;grid-template-columns:40px 1fr 54px 40px;gap:8px;align-items:center;padding:5px 6px;border-radius:9px;${over ? 'outline:2.5px solid #E11D48;background:#FFF1F2;' : ''}margin-bottom:3px">
      <span class="ccode" style="background:${critColor(r.k, r.rej)};color:${critInk(r.k, r.rej)}">${r.code}</span>
      <div style="min-width:0"><div style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.l)}${over ? ' <b style="color:#E11D48">▲</b>' : ''}</div><div style="height:9px;background:#eef2f8;border-radius:5px;overflow:hidden"><i style="display:block;height:100%;width:${r.cons / maxD * 100}%;background:${critColor(r.k, r.rej)}"></i></div></div>
      <b style="text-align:right;font-variant-numeric:tabular-nums;${over ? 'color:#BE123C' : ''}">${fmt(r.cons, 1)}%</b><small style="text-align:right;color:#64748B">${fmt(cum / totD * 100, 0)}%</small></div>`; }).join('') : '';
  const defects = D ? `${qbar}
    ${parRows ? `<h4 class="vh" style="margin:6px 0 4px">Pareto of discrepancies <small>${Q.basis} · cumulative</small></h4><div class="pareto2">${parRows}</div>` : `<p class="kvline">${ragBadge('g')} No discrepancy recorded</p>`}
    <p class="small muted dnote">Consolidated over ${D.n} inspection(s): ${D.nWW} in weight, ${D.nPC} in pieces. Usable discrepancies = share × (1 − rejection value); unusable = share × rejection value. Red frame = above the border value.</p>` : '';
  /* one size distribution with every fish weighed in every inspection */
  const allFish = (lot.inspections || []).flatMap((i) => i.fish.filter((f) => f.s === 0 && num(f.w) !== null).map((f) => [num(f.w), f.c || 'ok']));
  const grades = Object.entries(SP.sizes[fishSpecName(lot, lotSpecies(lot, 0))] || {}).map(([l, g2]) => ({ l, a: g2.wmin, b: g2.wmax })).filter((g2) => g2.a != null && g2.b != null);
  const ds = distStats(allFish.map((f) => f[0]));
  const dist = allFish.length ? `${Charts.zone(allFish, { grades, key: `${lot.id}:all` })}<div class="kvline small">${ds.n} fish weighed · avg <b>${fmt(ds.avg, 0)} g</b> · median ${fmt(ds.median, 0)} g · ${fmt(ds.min, 0)}–${fmt(ds.max, 0)} g · CV ${pct(ds.stdPct, 0)}</div>` : '';
  /* one line per inspection */
  const insRows = (lot.inspections || []).filter((i) => i.fish.length).map((i, n) => { const c = inspCalc(lot, i), x = inspStats(lot, i), v = (l, val, d) => `<span><b>${val}</b>${l}${d ? '<em>def.</em>' : ''}</span>`; return `<div class="irow2"><div class="ir-h"><b>#${n + 1} ${i.type === 'defrost' ? 'Defrost' : 'Fresh'}</b><span class="mtag">${c.method === 'ww' ? 'w/w' : 'pc/pc'}</span><small>${fdate(i.start)} · ${x.all} fish</small></div><div class="ir-v">${v('usable', pct(c.usable, 1))}${v('drip', pct(c.dl, 1), c.dlSrc === 'default')}${v('extra', `${c.extra >= 0 ? '+' : ''}${fmt(c.extra, 1)}%`, c.extraSrc === 'default')}${v('recovery', pct(c.recovery, 1))}</div></div>`; }).join('');
  const photos = lotPhotos(lot);
  const fig = (p, cls) => `<figure style="margin:0"><img class="${cls}" src="${p.src}" alt="${esc(p.cap)}"><figcaption class="small muted" style="margin:3px 2px 6px">${esc(p.cap)}</figcaption></figure>`;
  const undecided = (lot.status || 'in_progress') === 'in_progress' && App.can('lotStatus', true);
  const dbtn = (s2, l, bg, fg) => `<button type="button" data-act="decide" data-s="${s2}" style="height:48px;border:0;border-radius:10px;font:inherit;font-weight:800;font-size:14px;color:${fg};background:${bg};cursor:pointer">${l}</button>`;
  const decideBox = undecided ? `<div class="no-print decidebox" style="position:-webkit-sticky;position:sticky;top:64px;z-index:15;background:#0F2A5C;color:#fff;border-radius:14px;padding:10px;margin:10px 0;box-shadow:0 6px 18px rgba(15,42,92,.35)"><div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.8;margin:0 0 6px 4px">Lot decision <span style="text-transform:none;font-weight:500">— then sign on the status page</span></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${dbtn('accepted', 'Accepted', '#16A34A', '#fff')}${dbtn('conditional', 'Cond. accepted', '#F59E0B', '#422006')}${dbtn('rejected', 'Rejected', '#E11D48', '#fff')}</div></div>` : '';
  const html = `<div class="report vreport r3 r4">
    <div class="rhead">${brandMark()}<div><h2>Lot report</h2><div class="small right">${fdt(new Date().toISOString())} · ${esc(fullName(App.user))}</div></div></div>
    ${banner}
    ${decideBox}
    ${keyT}
    ${D ? rs('Quality performance', defects, LC ? `usable ${pct(LC.usable, 1)} · recovery ${pct(LC.recovery, 1)}` : '') : ''}
    ${insRows ? rs('Inspections', `<div class="ilist">${insRows}</div>`) : ''}
    ${dist ? rs(`Size distribution · ${spName(lot, 0)}`, dist, 'all inspections') : ''}
    ${hasA || feed ? rs('Visual assessment', (Charts.radar(SCORE_ITEMS.map(([k, l]) => ({ l, v: A.scores?.[k] }))) || scores) + (num(A.fatPct) !== null ? `<div class="kvline small" style="text-align:center">Fat content <b>${fmt(num(A.fatPct), 1)}%</b></div>` : '') + feed, g('score').v !== null ? `visual ${fmt(g('score').v, 1)} /5` : '') : ''}
    ${b.n ? rs('Belly resistance (BR)', `${brBar(lot.belly.values)}<div class="bline"><span><b>${fmt(b.avg, 1)}</b>avg</span><span><b>${fmt(b.median, 1)}</b>median</span><span><b>${fmt(b.std, 2)}</b>std</span><span><b>${fmt(b.min, 0)}–${fmt(b.max, 0)}</b>range</span><span><b>${b.n}</b>fish</span></div>${bellyHist(lot.belly.values)}`, 'scale 0–15') : ''}
    ${photos.length ? rs('Photos', `${fig(photos[0], 'mainph')}${photos.length > 1 ? `<div class="phgrid">${photos.slice(1).map((p) => fig(p, '')).join('')}</div>` : ''}`, `${photos.length}`) : ''}
    ${(lot.comments || []).length ? rs('Comments', lot.comments.map((c) => `<p class="small"><b>${esc(c.user)}</b> · ${fdt(c.ts)}<br>${esc(c.text)}</p>`).join('')) : ''}
    ${sigValid(lot) ? `<div class="rsig"><img src="${lot.signature.img}" alt="Signature"><div><b>${esc(lot.signature.name)}</b><span>QC inspector · ${esc(statusLabel(lot.signature.status))} · signed ${fdt(lot.signature.at)}</span></div></div>` : lot.signature?.img ? `<div class="rsig none" style="color:#9F1239;border-top:1.5px solid #FDA4AF"><b>Signature outdated</b> — decision or QC data changed after ${esc(lot.signature.name)} signed (${fdt(lot.signature.at)}).</div>` : `<div class="rsig none">Not signed yet — sign on the lot status page.</div>`}${sigHistory(lot)}${lot.audit?.bypassed?.length ? `<div class="small" style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#FFFBEB;border:1px solid #FCD34D"><b>Data audit before decision</b> (${esc(lot.audit.by || '')}, ${fdt(lot.audit.at)}):${lot.audit.bypassed.map((b) => `<div>• ${esc(b.section)} — ${b.type}: ${esc(b.issue)}</div>`).join('')}</div>` : lot.audit?.clean ? '<div class="small muted" style="margin-top:6px">Data audit before decision: no issue found.</div>' : ''}</div>`;
  return { after: () => { const tb = $('.topbar'), db = $('.decidebox'); if (tb && db) db.style.top = `${tb.offsetHeight + 6}px`; },
    render: () => `<div class="screen lotscreen" style="max-width:900px">${topbar('Lot report', { left: 'back', backTo: App.prev && !/^lotreport/.test(App.prev) ? App.prev : `lot-${id}-lotid`, right: `<button class="iconbtn" data-act="pr" aria-label="Print">${I.report}</button>` })}${html}<div class="pad no-print row" style="gap:8px"><button class="btn light sp" data-act="exh">Export HTML</button><button class="btn sp" data-act="pdf">PDF (A4)</button></div><div style="height:90px"></div>${tabbar(lot, 'report')}</div>`,
    actions: { decide: async (el) => { const st2 = el.dataset.s; Busy.show('Checking the lot data…'); await Busy.frame(); const okA = await auditGate(lot, st2, () => Busy.done()); Busy.done(); if (!okA) return; Busy.show('Opening the lot status…'); await Busy.frame(); $('.decidebox')?.remove(); lot.allocation = lot.allocation || {}; lot.allocation.status = st2; lot.status = st2; await DB.put('lots', lot); App.go(`lot-${lot.id}-status`); }, tab: (el) => App.go(`lot-${id}-${el.dataset.k}`), lotmenu: () => lotSheet(lot), pr: printPage, pdf: () => lotPdfOut(lot), exh: () => exportHtml(`Lot report ${lot.lotNumber || ''}`.trim()) } };
});

/* ---------- HTML export: one self-contained file (styles, logo, icons and charts inline) ---------- */
const _dataUrlCache = {};
async function toDataURL(url) {
  if (window.ASSETS?.[url]) return window.ASSETS[url];
  if (_dataUrlCache[url]) return _dataUrlCache[url];
  const b = await (await fetch(url)).blob();
  return (_dataUrlCache[url] = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }));
}
async function exportHtml(title, subtitle = '') {
  const src = $('#app .screen'); if (!src) return;
  toast('Preparing HTML…');
  try {
    const node = src.cloneNode(true);
    node.querySelectorAll('.no-print,.topbar,.tabbar,.fab,.wizbar,.vfilters,.searchbar,.savestate').forEach((e) => e.remove());
    node.querySelectorAll('details').forEach((d) => d.setAttribute('open', ''));
    node.querySelectorAll('.ovt .muted').forEach((e) => e.remove());
    node.querySelectorAll('[data-act]').forEach((e) => { e.removeAttribute('data-act'); e.style.cursor = 'default'; });
    for (const img of node.querySelectorAll('img')) { const s = img.getAttribute('src'); if (s && !s.startsWith('data:')) img.setAttribute('src', await toDataURL(s)); }
    let css = window.__BUNDLE ? $('#appcss').textContent : await (await fetch('app.css')).text();
    css = css.replace(/@font-face\s*\{[^}]*\}/g, '');
    const logo = await toDataURL('assets/logo.png');
    const hasHead = !!node.querySelector('.rhead');
    const head = hasHead ? '' : `<div class="report" style="padding-bottom:0"><div class="rhead">${brandMark()}<div><h2>${esc(title)}</h2><div class="small right">${esc(subtitle)}${subtitle ? '<br>' : ''}Exported ${fdt(new Date().toISOString())} · ${esc(fullName(App.user))}</div></div></div></div>`;
    const tipJs = `(function(){var t=document.createElement('div');t.className='viztip';document.body.appendChild(t);function s(e,x,y){t.textContent=e.dataset.tip;t.style.display='block';var w=t.offsetWidth;t.style.left=Math.max(6,Math.min(innerWidth-w-6,x-w/2))+'px';t.style.top=Math.max(6,y-44)+'px'}document.addEventListener('pointerover',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(el&&e.pointerType==='mouse')s(el,e.clientX,e.clientY);else if(!el)t.style.display='none'});document.addEventListener('pointerdown',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(el)s(el,e.clientX,e.clientY);else t.style.display='none'});addEventListener('scroll',function(){t.style.display='none'},{passive:true})})();`;
    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="generator" content="pelagiQA">
<style>${css}
body{background:#f3f5f9}.screen{min-height:auto;margin:0 auto}.export-foot{text-align:center;font-size:11px;color:#5d6a80;padding:16px}
</style></head><body>
<div class="screen" style="max-width:900px">${head}${node.innerHTML}<div class="export-foot">ĐENIS · Maison fondée en 1862 — exported from pelagiQA</div></div>
<script>${tipJs}<\/script></body></html>`;
    const name = `${title.replace(/[^\w\-]+/g, '_').replace(/_+/g, '_')}_${today()}.html`;
    try {
      const file = new File([html], name, { type: 'text/html' });
      if (!App.embedded && navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) { await navigator.share({ files: [file], title }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    downloadText(name, html, 'text/html');
  } catch (e) { alertBox('Export failed', esc(e.message || String(e))); }
}
