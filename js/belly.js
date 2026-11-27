/* DENIS QA — Belly resistance: a 0–15 value for each of 10 fish, with average, median and standard deviation */
'use strict';
const BELLY_MAX = 15;
function bellyStats(lot) {
  const v = (lot.belly?.values || []).map(num).filter((x) => x !== null);
  return { n: v.length, avg: avg(v), median: median(v), std: stdev(v), min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null };
}
QCS.belly = {
  render(lot, v) {
    const B = (lot.belly = lot.belly || { n: 10, values: [] });
    while (B.values.length < B.n) B.values.push(null);
    const st = v.st;
    if (st.cur === undefined || st.cur >= B.n) { const e = B.values.findIndex((x) => x === null || x === undefined); st.cur = e < 0 ? 0 : e; }
    const cur = st.cur, val = B.values[cur];
    const x = bellyStats(lot);
    const strip = `<div class="bstrip">${B.values.map((x2, i) => `<button type="button" class="${i === cur ? 'cur' : ''} ${x2 !== null && x2 !== undefined ? 'has' : ''}" data-act="bfish" data-i="${i}"><small>Fish ${i + 1}</small><b>${x2 ?? '–'}</b></button>`).join('')}</div>`;
    const grid = `<div class="bgrid">${Array.from({ length: BELLY_MAX + 1 }, (_, n) => `<button type="button" class="${val === n ? 'on' : ''}" data-act="bval" data-n="${n}">${n}</button>`).join('')}</div>`;
    const bars = x.n ? bellyHist(B.values) : '';
    return `<div class="fishno"><span>FISH</span><b>${cur + 1}</b><span>of ${B.n}</span></div>
      ${strip}
      <p class="hint pad" style="margin:0 0 4px">Tap the belly resistance value (0 to ${BELLY_MAX}). The next fish is selected automatically.</p>
      ${grid}
      <div class="row pad" style="padding-top:6px"><button class="btn light" style="flex:1" data-act="bclr" ${val === null || val === undefined ? 'disabled' : ''}>Clear fish ${cur + 1}</button><button class="btn light" style="flex:1" data-act="badd">＋ Add a fish</button></div>
      ${sec('bst', `Results — ${x.n} of ${B.n} fish`, `<div class="vtiles" style="padding:0">${Charts.tile('Average', fmt(x.avg, 1), null, `of ${x.n} fish`)}${Charts.tile('Median', fmt(x.median, 1), null)}${Charts.tile('Standard deviation', fmt(x.std, 2), null, x.avg ? `CV ${pct(x.std / x.avg * 100, 0)}` : '')}${Charts.tile('Min – max', x.n ? `${fmt(x.min, 0)} – ${fmt(x.max, 0)}` : '–', null)}</div>${bars}`)}`;
  },
  actions: {
    bfish: (el) => { App.view.st.cur = +el.dataset.i; App.rerender(); },
    bval: (el) => {
      const lot = App.view.rec, st = App.view.st, B = lot.belly;
      B.values[st.cur] = +el.dataset.n;
      const next = B.values.findIndex((y, i) => i > st.cur && (y === null || y === undefined));
      if (next >= 0) st.cur = next; else if (st.cur < B.n - 1) st.cur++;
      if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
      App.dirty(); App.rerender();
    },
    bclr: () => { const lot = App.view.rec; lot.belly.values[App.view.st.cur] = null; App.dirty(); App.rerender(); },
    badd: () => { const lot = App.view.rec; lot.belly.n++; lot.belly.values.push(null); App.view.st.cur = lot.belly.n - 1; App.dirty(); App.rerender(); },
  },
};

/* histogram: x = resistance value 0–15, y = number of fish at that value */
function bellyHist(values) {
  const c = Array(16).fill(0);
  (values || []).forEach((v) => { const n = num(v); if (n !== null) c[Math.max(0, Math.min(15, Math.round(n)))]++; });
  return Charts.vbars(c.map((v, i) => ({ label: String(i), v })), { title: 'Belly resistance distribution', int: 1, labels: 1, dec: 0, unit: ' fish', xt: 'Belly resistance (0–15)', yt: 'Fish', pr: 8 });
}
