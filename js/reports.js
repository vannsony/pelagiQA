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

/* ---------- visual lot report ---------- */
App.route(/^lotreport-(\w+)$/, async (id) => {
  const lot = await DB.get('lots', id); if (!lot) { App.go('qc-summary'); return; }
  migrateLot(lot);
  const L = lot.lotId, A = lot.assessment, SP = App.specs, K = SP.kpi;
  const kp = lotKpis(lot);
  const rs = (title, body, note = '') => `<section class="rsec"><h3>${esc(title)}${note ? `<span>${note}</span>` : ''}</h3>${body}</section>`;
  const st = lot.status || 'in_progress';
  const banner = `<div class="rbanner" style="--c:${STATUS_COL[st]}"><div class="rb-ic">${STATUS_RAG[st] ? VZ.icon[STATUS_RAG[st]] : '…'}</div><div><div class="rb-s">${statusLabel(st)}</div><div class="rb-d"><b>${esc(lot.lotNumber || 'Lot without number')}</b> · ${esc(L.producer || '–')} · ${fdate(lot.productionDate)}</div><div class="rb-d">${esc([L.fishType, L.productType, L.boat, L.fishing].filter(Boolean).join(' · '))}${lotQtyKg(lot) ? ' · ' + fmt(lotQtyKg(lot), 0, ' kg') : ''}</div></div></div>`;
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
  const LV = { over: ['Over border', '#E11D48'], close: ['Close to border', '#F59E0B'], ok: ['Under border', '#16A34A'], high: ['High impact', '#E11D48'], medium: ['Medium impact', '#F59E0B'], low: ['Low impact', '#94A3B8'] };
  const defRows = D ? D.rows.filter((r) => r.k !== 'ok' && r.cons > 0).sort((a, z) => (z.level === 'over') - (a.level === 'over') || z.impact - a.impact) : [];
  const good = D?.rows.find((r) => r.k === 'ok');
  const sevCol = (rej) => (rej >= 60 ? '#E11D48' : rej >= 15 ? '#F97316' : '#EAB308');
  const comp = D ? `<div class="compbar">${good ? `<i style="flex:${good.cons};background:#16A34A" title="Good ${fmt(good.cons, 1)}%">${good.cons >= 12 ? `Good ${fmt(good.cons, 1)}%` : ''}</i>` : ''}${defRows.map((r) => `<i style="flex:${r.cons};background:${sevCol(r.rej)}" title="${r.code} ${fmt(r.cons, 1)}%">${r.cons >= 6 ? r.code : ''}</i>`).join('')}</div>
    <div class="complab"><span><i style="background:#16A34A"></i>Good</span><span><i style="background:#EAB308"></i>rejection &lt;15%</span><span><i style="background:#F97316"></i>15–60%</span><span><i style="background:#E11D48"></i>≥60%</span></div>` : '';
  const bullet = (r) => {
    const max = Math.max(r.border ? r.border * 1.6 : 0, r.cons * 1.25, 2), w = Math.min(100, r.cons / max * 100), bx = r.border ? r.border / max * 100 : null, [lab, col] = LV[r.level];
    return `<div class="drow lv-${r.level}" title="${lab}"><span class="ccode" style="background:${rejColor(r.rej)};color:${rejInk(r.rej)}">${r.code}</span>
      <div class="dname"><b>${esc(r.l)}</b><small>${r.ww !== null ? `w/w ${fmt(r.ww, 1)}` : ''}${r.ww !== null && r.pc !== null ? ' · ' : ''}${r.pc !== null ? `pc ${fmt(r.pc, 1)}` : ''} · −${fmt(r.impact, 2)} pt</small></div>
      <div class="dtrack"><i class="dfill" style="width:${w}%;background:${col}"></i>${bx !== null ? `<i class="dborder" style="left:${bx}%"><em>${fmt(r.border, 0)}</em></i>` : ''}</div>
      <span class="dval" style="color:${r.level === 'over' ? '#BE123C' : r.level === 'close' ? '#B45309' : 'inherit'}">${fmt(r.cons, 1)}<small>%</small></span></div>`;
  };
  /* unusable-fish Pareto: points of usable lost per criterion (share × rejection value), largest first, with cumulative %; border status flagged */
  const par = defRows.filter((r) => r.impact > 0).sort((a, z) => z.impact - a.impact), totU = sum(par.map((r) => r.impact)), maxU = par.length ? par[0].impact : 1;
  let cum = 0;
  const parRows = par.map((r) => { cum += r.impact; const [lab, col] = LV[r.level]; return `<div class="prow" title="${esc(r.l)} · ${lab}"><span class="ccode" style="background:${rejColor(r.rej)};color:${rejInk(r.rej)}">${r.code}</span>
      <div class="pbar"><i style="width:${r.impact / maxU * 100}%;background:${col}"></i><span>${fmt(r.cons, 1)}%${r.border !== null ? ` <em class="${r.level}">/ ${fmt(r.border, 0)}%${r.level === 'over' ? ' ▲' : r.level === 'close' ? ' ◆' : ''}</em>` : ''}</span></div>
      <b>−${fmt(r.impact, 2)}</b><small>${fmt(cum / totU * 100, 0)}%</small></div>`; }).join('');
  const defects = D ? `${comp}<div class="dlegend">${['over', 'close', 'ok', 'high', 'medium', 'low'].filter((k) => par.some((r) => r.level === k)).map((k) => `<span><i style="background:${LV[k][1]}"></i>${LV[k][0]}</span>`).join('')}</div>
    ${par.length ? `<div class="pareto"><div class="phead"><span></span><span>share / border</span><span>usable pt</span><span>cum.</span></div>${parRows}<div class="ptot"><span>Unusable</span><b>−${fmt(totU, 2)} pt</b><span>usable ${pct(100 - totU, 1)}</span></div></div>` : `<p class="kvline">${ragBadge('g')} No defect recorded</p>`}
    <p class="small muted dnote">Consolidated over ${D.n} inspection(s): ${D.nWW} in weight (w/w, reference), ${D.nPC} in pieces (pc/pc), weighted by ${D.basis}. Bars = points of usable fish lost (share × rejection value); ▲ over border, ◆ close to border.</p>` : '';
  /* one size distribution with every fish weighed in every inspection */
  const allFish = (lot.inspections || []).flatMap((i) => i.fish.filter((f) => f.s === 0 && num(f.w) !== null).map((f) => [num(f.w), f.c || 'ok']));
  const grades = Object.entries(SP.sizes[fishSpecName(lot, lotSpecies(lot, 0))] || {}).map(([l, g2]) => ({ l, a: g2.wmin, b: g2.wmax })).filter((g2) => g2.a != null && g2.b != null);
  const ds = distStats(allFish.map((f) => f[0]));
  const dist = allFish.length ? `${Charts.zone(allFish, { grades, key: `${lot.id}:all` })}<div class="kvline small">${ds.n} fish weighed · avg <b>${fmt(ds.avg, 0)} g</b> · median ${fmt(ds.median, 0)} g · ${fmt(ds.min, 0)}–${fmt(ds.max, 0)} g · CV ${pct(ds.stdPct, 0)}</div>` : '';
  /* one line per inspection */
  const insRows = (lot.inspections || []).filter((i) => i.fish.length).map((i, n) => { const c = inspCalc(lot, i), x = inspStats(lot, i), v = (l, val, d) => `<span><b>${val}</b>${l}${d ? '<em>def.</em>' : ''}</span>`; return `<div class="irow2"><div class="ir-h"><b>#${n + 1} ${i.type === 'defrost' ? 'Defrost' : 'Fresh'}</b><span class="mtag">${c.method === 'ww' ? 'w/w' : 'pc/pc'}</span><small>${fdate(i.start)} · ${x.all} fish</small></div><div class="ir-v">${v('usable', pct(c.usable, 1))}${v('drip', pct(c.dl, 1), c.dlSrc === 'default')}${v('extra', `${c.extra >= 0 ? '+' : ''}${fmt(c.extra, 1)}%`, c.extraSrc === 'default')}${v('recovery', pct(c.recovery, 1))}</div></div>`; }).join('');
  const photos = (lot.inspections || []).flatMap((i) => [i.blockPhoto, ...(i.photos || []).map((p) => p?.img)]).filter(Boolean);
  const html = `<div class="report vreport r3 r4">
    <div class="rhead">${brandMark()}<div><h2>Lot report</h2><div class="small right">${fdt(new Date().toISOString())} · ${esc(fullName(App.user))}</div></div></div>
    ${banner}
    ${keyT}
    ${D ? rs('Defects', defects, LC ? `usable ${pct(LC.usable, 1)} · recovery ${pct(LC.recovery, 1)}` : '') : ''}
    ${insRows ? rs('Inspections', `<div class="ilist">${insRows}</div>`) : ''}
    ${dist ? rs(`Size distribution · ${spName(lot, 0)}`, dist, 'all inspections') : ''}
    ${hasA || feed ? rs('Raw material assessment', scores + feed, g('score').v !== null ? `visual ${fmt(g('score').v, 1)} /5` : '') : ''}
    ${b.n ? rs('Belly resistance (BR)', `${brBar(lot.belly.values)}<div class="bline"><span><b>${fmt(b.avg, 1)}</b>avg</span><span><b>${fmt(b.median, 1)}</b>median</span><span><b>${fmt(b.std, 2)}</b>std</span><span><b>${fmt(b.min, 0)}–${fmt(b.max, 0)}</b>range</span><span><b>${b.n}</b>fish</span></div>${bellyHist(lot.belly.values)}`, 'scale 0–15') : ''}
    ${photos.length ? rs('Photos', `<img class="mainph" src="${photos[0]}" alt="Inspected block">${photos.length > 1 ? `<div class="phgrid">${photos.slice(1).map((src) => `<img src="${src}" alt="">`).join('')}</div>` : ''}`) : ''}
    ${(lot.comments || []).length ? rs('Comments', lot.comments.map((c) => `<p class="small"><b>${esc(c.user)}</b> · ${fdt(c.ts)}<br>${esc(c.text)}</p>`).join('')) : ''}
    ${lot.signature?.img ? `<div class="rsig"><img src="${lot.signature.img}" alt="Signature"><div><b>${esc(lot.signature.name)}</b><span>QC inspector · signed ${fdt(lot.signature.at)}</span></div></div>` : `<div class="rsig none">Not signed yet — sign on the lot status page.</div>`}</div>`;
  const undecided = (lot.status || 'in_progress') === 'in_progress' && App.can('lotStatus', true);
  return { render: () => `<div class="screen" style="max-width:900px">${topbar('Lot report', { left: 'back', backTo: App.prev && !/^lotreport/.test(App.prev) ? App.prev : `lot-${id}-lotid`, right: `<button class="iconbtn" data-act="pr" aria-label="Print">${I.report}</button>` })}${html}<div class="pad no-print row" style="gap:8px"><button class="btn light sp" data-act="exh">Export HTML</button><button class="btn sp" data-act="pdf">PDF (A4)</button></div><div style="height:20px"></div>${undecided ? '<div style="height:110px"></div>' : ''}</div>`, after: () => { if (!undecided) return; document.getElementById('floatbar')?.remove(); const fb = document.createElement('div'); fb.id = 'floatbar';
    fb.setAttribute('style', 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom));width:min(560px,calc(100% - 20px));z-index:900;background:#0F2A5C;color:#fff;border-radius:16px;padding:10px;box-shadow:0 8px 24px rgba(15,42,92,.35);font-family:inherit');
    const b = (s2, l, bg, fg) => `<button type="button" data-s="${s2}" style="height:48px;border:0;border-radius:10px;font:inherit;font-weight:800;font-size:14px;color:${fg};background:${bg};cursor:pointer">${l}</button>`;
    fb.innerHTML = `<div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.8;margin:0 0 6px 4px">Lot decision</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${b('accepted', 'Accepted', '#16A34A', '#fff')}${b('conditional', 'Cond. accepted', '#F59E0B', '#422006')}${b('rejected', 'Rejected', '#E11D48', '#fff')}</div>`;
    fb.addEventListener('click', (e) => { const bt = e.target.closest('button[data-s]'); if (bt) App.view.actions.decide(bt); });
    document.body.appendChild(fb); },
    actions: { decide: async (el) => { const st2 = el.dataset.s; lot.allocation = lot.allocation || {}; lot.allocation.status = st2; lot.status = st2; await DB.put('lots', lot); App.go(`lot-${lot.id}-status`); setTimeout(() => { if (App.view?.rec?.id === lot.id) onLotDecided(App.view.rec); }, 500); }, pr: printPage, pdf: () => lotPdfOut(lot), exh: () => exportHtml(`Lot report ${lot.lotNumber || ''}`.trim()) } };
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
