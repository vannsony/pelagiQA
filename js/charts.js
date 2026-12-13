/* Small dependency-free SVG charts */
'use strict';
const Charts = {
  /* donut: parts [{v,c,l}] */
  donut(parts, centre = '', size = 96) {
    const tot = parts.reduce((s, p) => s + (p.v || 0), 0);
    const r = 36, cx = 50, cy = 50, C = 2 * Math.PI * r;
    let off = 0;
    const segs = tot ? parts.filter((p) => p.v > 0).map((p) => {
      const len = (p.v / tot) * C; const mid = (off + len / 2) / C * 2 * Math.PI - Math.PI / 2;
      const s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.c}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"/>`
        + (p.v / tot > 0.07 ? `<text x="${cx + Math.cos(mid) * r}" y="${cy + Math.sin(mid) * r + 3}" font-size="9" text-anchor="middle" fill="#111">${Math.round(p.v / tot * 100)}%</text>` : '');
      off += len; return s;
    }).join('') : `<circle cx="50" cy="50" r="${r}" fill="none" stroke="#e3e6eb" stroke-width="22"/>`;
    return `<svg class="chart" viewBox="0 0 100 100" style="width:${size}px" role="img" aria-label="Donut chart">${segs}<text x="50" y="55" font-size="14" font-weight="700" text-anchor="middle" fill="#333">${centre}</text></svg>`;
  },
  /* histogram: values, step; spec bands optional [{min,max,label}] */
  histogram(values, step, o = {}) {
    const v = values.map(num).filter((x) => x !== null);
    if (!v.length) return '<p class="muted small">No values yet.</p>';
    const lo = Math.floor(Math.min(...v) / step) * step, hi = Math.floor(Math.max(...v) / step) * step;
    const bins = []; for (let b = lo; b <= hi + 1e-9; b += step) bins.push({ b, n: 0 });
    v.forEach((x) => { const i = Math.min(bins.length - 1, Math.floor((x - lo) / step + 1e-9)); bins[i].n++; });
    const W = 320, H = 150, pl = 28, pb = 26, pt = 8, max = Math.max(...bins.map((b) => b.n));
    const bw = (W - pl - 6) / bins.length;
    const y = (n) => H - pb - (n / max) * (H - pb - pt);
    const bands = (o.bands || []).map((bd, i) => {
      const x1 = pl + ((bd.min - lo) / step) * bw, x2 = pl + ((bd.max - lo) / step) * bw;
      if (x2 < pl || x1 > W) return '';
      const a = Math.max(pl, x1), b = Math.min(W - 6, x2);
      return `<rect x="${a}" y="${pt}" width="${Math.max(0, b - a)}" height="${H - pb - pt}" fill="${['#ffe7b8', '#d8ecd9', '#d7e3fa', '#f3d9f1'][i % 4]}" opacity=".7"/><text x="${(a + b) / 2}" y="${pt + 9}" font-size="8" text-anchor="middle" fill="#555">${esc(bd.label)}</text>`;
    }).join('');
    const bars = bins.map((b, i) => `<rect x="${pl + i * bw + 1}" y="${y(b.n)}" width="${Math.max(1, bw - 2)}" height="${H - pb - y(b.n)}" fill="#3c71cd"><title>${fmt(b.b, step < 1 ? 1 : 0)}–${fmt(b.b + step, step < 1 ? 1 : 0)}: ${b.n}</title></rect>`).join('');
    const every = Math.ceil(bins.length / 8);
    const xl = bins.map((b, i) => i % every ? '' : `<text x="${pl + i * bw + bw / 2}" y="${H - pb + 12}" font-size="8.5" text-anchor="middle" fill="#555">${fmt(b.b, step < 1 ? 1 : 0)}</text>`).join('');
    const yl = [0, max].map((n) => `<text x="${pl - 4}" y="${y(n) + 3}" font-size="8.5" text-anchor="end" fill="#555">${n}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Histogram">${bands}<line x1="${pl}" y1="${H - pb}" x2="${W - 4}" y2="${H - pb}" stroke="#999"/>${bars}${xl}${yl}<text x="${W - 4}" y="${H - 4}" font-size="8.5" text-anchor="end" fill="#555">${esc(o.unit || '')}</text></svg>`;
  },
  /* horizontal mini bar inside a table cell */
  bar(v, max, label) { const w = max ? Math.max(0, Math.min(100, (v / max) * 100)) : 0; return `<div style="position:relative;min-width:80px"><div style="position:absolute;inset:2px auto 2px 0;width:${w}%;background:#6f97d6;border-radius:2px"></div><span style="position:relative;display:block;text-align:right;padding-right:4px">${label}</span></div>`; },
};

/* ===== v1.3 visual-management components (dataviz method: status palette for state, one hue for magnitude) ===== */
const VZ = {
  series: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100'],
  status: { g: '#0ca30c', a: '#fab219', r: '#d03b3b' },
  tint: { g: '#e4f4e4', a: '#fff3d1', r: '#fbe1e1' },
  icon: { g: '✓', a: '!', r: '✕' },
  word: { g: 'In spec', a: 'Border', r: 'Out of spec' },
  bar: '#2a78d6',
};
/* traffic-light helpers: lower is better / higher is better */
const ragLo = (v, s) => (v === null || v === undefined || !s ? null : v <= s.std ? 'g' : v <= s.border ? 'a' : 'r');
const ragHi = (v, s) => (v === null || v === undefined || !s ? null : v >= s.std ? 'g' : v >= s.border ? 'a' : 'r');
const ragBadge = (r) => (r ? `<span class="rag rag-${r}" title="${VZ.word[r]}">${VZ.icon[r]}</span>` : '');

Object.assign(Charts, {
  /* hero tile: label, big number, status icon + word */
  tile(label, value, rag, sub = '') {
    return `<div class="vtile ${rag ? 'vt-' + rag : ''}"><div class="vt-l">${esc(label)}</div><div class="vt-v">${value}</div><div class="vt-s">${rag ? `${ragBadge(rag)}<span>${VZ.word[rag]}</span>` : ''}${sub ? `<span class="muted">${sub}</span>` : ''}</div></div>`;
  },
  /* horizontal bars (Pareto): one hue, value as text, optional border marker per row */
  hbars(items, o = {}) {
    if (!items.length) return '<p class="muted small">No data yet.</p>';
    const max = o.max || Math.max(...items.map((i) => Math.max(i.v || 0, i.ref || 0)), 0.0001);
    return `<div class="hbars">${items.map((i) => `<div class="hb" data-tip="${esc(i.label)}: ${fmt(i.v, o.dec ?? 1, o.unit || '')}${i.ref != null ? ` (border ${fmt(i.ref, 1, o.unit || '')})` : ''}">
      <span class="hb-l">${esc(i.label)}</span><span class="hb-t"><i style="width:${Math.max(0.5, (i.v || 0) / max * 100)}%"></i>${i.ref != null ? `<b class="hb-ref" style="left:${Math.min(100, i.ref / max * 100)}%"></b>` : ''}</span><span class="hb-v">${fmt(i.v, o.dec ?? 1, o.unit || '')}${ragBadge(i.rag)}</span></div>`).join('')}</div>${o.refNote ? `<div class="legend"><span><i class="lg-ref"></i>${esc(o.refNote)}</span></div>` : ''}`;
  },
  /* segmented status bar with 2px gaps + legend with counts */
  segbar(parts) {
    const tot = parts.reduce((s, p) => s + p.v, 0);
    if (!tot) return '';
    return `<div class="segbar">${parts.filter((p) => p.v).map((p) => `<i style="flex:${p.v};background:${p.c}" data-tip="${esc(p.l)}: ${p.v}"></i>`).join('')}</div><div class="legend">${parts.map((p) => `<span><i style="background:${p.c}"></i>${esc(p.l)} <b>${p.v}</b></span>`).join('')}</div>`;
  },
  /* one series over lots/time: 2px line, ≥8px markers coloured by status, reference lines solid & thin */
  line(points, o = {}) {
    const pts = points.filter((p) => p.y !== null && p.y !== undefined);
    if (!pts.length) return '<p class="muted small">No data yet.</p>';
    const W = 340, H = 170, pl = 34, pr = 58, pt = 10, pb = 30;
    const refs = o.refs || [];
    let lo = Math.min(...pts.map((p) => p.y), ...refs.map((r) => r.v)), hi = Math.max(...pts.map((p) => p.y), ...refs.map((r) => r.v));
    if (o.zero !== false) lo = Math.min(0, lo);
    if (hi === lo) hi = lo + 1;
    const pad = (hi - lo) * 0.08; hi += pad; if (o.zero === false) lo -= pad;
    const n = points.length, x = (i) => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), y = (v) => H - pb - (v - lo) / (hi - lo) * (H - pb - pt);
    const grid = [lo, (lo + hi) / 2, hi].map((g) => `<line x1="${pl}" x2="${W - pr}" y1="${y(g)}" y2="${y(g)}" class="vz-grid"/><text x="${pl - 5}" y="${y(g) + 3}" class="vz-ax" text-anchor="end">${fmt(g, Math.abs(hi - lo) < 10 ? 1 : 0)}</text>`).join('');
    const refL = refs.map((r) => `<line x1="${pl}" x2="${W - pr}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="${VZ.status[r.s]}" stroke-width="1.5"/><text x="${W - pr + 4}" y="${y(r.v) + 3}" class="vz-ax">${esc(r.l)}</text>`).join('');
    let path = ''; points.forEach((p, i) => { if (p.y === null || p.y === undefined) return; path += (path ? 'L' : 'M') + x(i) + ' ' + y(p.y); });
    const every = Math.max(1, Math.ceil(n / 5));
    const showX = (i) => i % every === 0 || (i === n - 1 && (n - 1) % every >= every / 2 + 0.5);
    const xl = points.map((p, i) => (!showX(i) ? '' : `<text x="${x(i)}" y="${H - pb + 13}" class="vz-ax" text-anchor="middle">${esc(p.x)}</text>`)).join('');
    const dots = points.map((p, i) => (p.y === null || p.y === undefined ? '' : `<g data-tip="${esc(p.tip || p.x)}: ${fmt(p.y, o.dec ?? 1, o.unit || '')}${p.rag ? ' — ' + VZ.word[p.rag] : ''}"><circle cx="${x(i)}" cy="${y(p.y)}" r="12" fill="transparent"/><circle cx="${x(i)}" cy="${y(p.y)}" r="5" fill="${p.rag ? VZ.status[p.rag] : VZ.bar}" stroke="#fff" stroke-width="2"/></g>`)).join('');
    const last = pts[pts.length - 1];
    return `<svg class="chart vz" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'Trend')}">${grid}${refL}<path d="${path}" fill="none" stroke="${VZ.bar}" stroke-width="2" stroke-linejoin="round"/>${dots}${xl}</svg>
      <div class="small muted">Latest: <b class="ink">${fmt(last.y, o.dec ?? 1, o.unit || '')}</b>${refs.length ? ' · lines: ' + refs.map((r) => `<span style="color:${VZ.status[r.s]}">━</span> ${esc(r.l)}`).join(' ') : ''}</div>`;
  },
  /* vertical bars with reference lines (per block / per batch) */
  vbars(items, o = {}) {
    if (!items.length) return '<p class="muted small">No data yet.</p>';
    const W = 340, H = o.xt ? 180 : 160, pl = 34, pr = o.pr ?? 58, pt = o.labels ? 20 : 10, pb = o.xt ? 40 : 26, refs = o.refs || [];
    const vals = items.map((i) => i.v || 0);
    let lo = Math.min(0, ...vals, ...refs.map((r) => r.v)), hi = Math.max(0, ...vals, ...refs.map((r) => r.v)); if (hi === lo) hi = lo + 1; hi = o.int ? Math.max(1, Math.ceil(hi)) : hi + (hi - lo) * 0.08;
    const y = (v) => H - pb - (v - lo) / (hi - lo) * (H - pb - pt), bw = Math.min(42, (W - pl - pr) / items.length - 6);
    const cx = (i) => pl + (i + 0.5) * (W - pl - pr) / items.length;
    const bars = items.map((it, i) => { if (o.labels && !it.v) return `<text x="${cx(i)}" y="${H - pb + 13}" class="vz-ax" text-anchor="middle">${esc(it.label)}</text>`; const y0 = y(0), y1 = y(it.v || 0), top = Math.min(y0, y1), h = Math.max(1, Math.abs(y1 - y0)); const neg = (it.v || 0) < 0;
      return `<g data-tip="${esc(it.label)}: ${fmt(it.v, o.dec ?? 1, o.unit || '')}${it.rag ? ' — ' + VZ.word[it.rag] : ''}"><rect x="${cx(i) - bw / 2}" y="${top}" width="${bw}" height="${h}" rx="4" fill="${it.col || (it.rag ? VZ.status[it.rag] : VZ.bar)}"/>${neg ? `<rect x="${cx(i) - bw / 2}" y="${top}" width="${bw}" height="${Math.min(4, h)}" fill="${it.col || (it.rag ? VZ.status[it.rag] : VZ.bar)}"/>` : `<rect x="${cx(i) - bw / 2}" y="${top + h - Math.min(4, h)}" width="${bw}" height="${Math.min(4, h)}" fill="${it.col || (it.rag ? VZ.status[it.rag] : VZ.bar)}"/>`}<text x="${cx(i)}" y="${H - pb + 13}" class="vz-ax" text-anchor="middle">${esc(it.label)}</text></g>`; }).join('');
    const refL = refs.map((r) => `<line x1="${pl}" x2="${W - pr}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="${VZ.status[r.s]}" stroke-width="1.5"/><text x="${W - pr + 4}" y="${y(r.v) + 3}" class="vz-ax">${esc(r.l)}</text>`).join('');
    const step = o.int ? Math.max(1, Math.ceil(hi / 5)) : 0;
    const grid = o.int ? Array.from({ length: Math.floor(hi / step) }, (_, k) => (k + 1) * step).map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#E1E7F0" stroke-width="1"/><text x="${pl - 5}" y="${y(v) + 3}" class="vz-ax" text-anchor="end">${v}</text>`).join('') : `<text x="${pl - 5}" y="${y(hi) + 8}" class="vz-ax" text-anchor="end">${fmt(hi, 0)}</text>`;
    const vlab = o.labels ? items.map((it, i) => it.v ? `<text x="${cx(i)}" y="${y(it.v) - 3}" class="vz-ax" text-anchor="middle" style="font-weight:700;fill:var(--ink,#14213D)">${fmt(it.v, o.dec ?? 0)}</text>` : '').join('') : '';
    const at = (o.xt ? `<text x="${(pl + W - pr) / 2}" y="${H - 4}" class="vz-ax" text-anchor="middle" style="font-weight:600">${esc(o.xt)}</text>` : '') + (o.yt ? `<text transform="translate(10 ${(pt + H - pb) / 2}) rotate(-90)" class="vz-ax" text-anchor="middle" style="font-weight:600">${esc(o.yt)}</text>` : '');
    return `<svg class="chart vz" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'Bars')}">${grid}<line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" class="vz-base"/>${bars}${vlab}${refL}${at}</svg>`;
  },
});

/* tap / hover tooltip for any [data-tip] mark */
(function () {
  let tip;
  const show = (el, x, y) => { if (!tip) { tip = document.createElement('div'); tip.className = 'viztip'; document.body.appendChild(tip); } tip.textContent = el.dataset.tip; tip.style.display = 'block'; const w = tip.offsetWidth; tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px'; tip.style.top = Math.max(6, y - 44) + 'px'; };
  const hide = () => { if (tip) tip.style.display = 'none'; };
  document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('[data-tip]'); if (el && e.pointerType === 'mouse') show(el, e.clientX, e.clientY); else if (!el) hide(); });
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest?.('[data-tip]'); if (el && e.pointerType !== 'mouse') show(el, e.clientX, e.clientY); else if (!el) hide(); });
  window.addEventListener('scroll', hide, { passive: true });
})();

/* time–temperature chain: x = hours since the first event, phase bands labelled directly, points coloured by status */
Charts.chain = function (pts, phases, o = {}) {
  if (pts.length < 1) return '<p class="muted small">Enter catch, unloading, transport, online QC or freezing times with temperatures to see the chain.</p>';
  const W = 340, H = 220, pl = 34, pr = 44, pt = 36, pb = 30;
  const t0 = Math.min(...pts.map((p) => p.t), ...phases.map((p) => p.a)), t1 = Math.max(...pts.map((p) => p.t), ...phases.map((p) => p.b));
  const span = Math.max(1, t1 - t0);
  const refs = o.refs || [];
  let lo = Math.min(...pts.map((p) => p.v), ...refs.map((r) => r.v)), hi = Math.max(...pts.map((p) => p.v), ...refs.map((r) => r.v));
  const pad = Math.max(1, (hi - lo) * 0.08); lo -= pad; hi += pad;
  const x = (t) => pl + (t - t0) / span * (W - pl - pr), y = (v) => H - pb - (v - lo) / (hi - lo) * (H - pb - pt);
  let lastLx = -1e9, row = 0;
  const bands = phases.map((p, i) => { const a = x(p.a), b = Math.max(x(p.b), a + 3), mid = (a + b) / 2, lab = p.short || p.l, w = lab.length * 5.2;
    if (mid - w / 2 < lastLx + 4) row = row ? 0 : 1; else row = 0; lastLx = mid + w / 2;
    return `<rect x="${a}" y="${pt}" width="${b - a}" height="${H - pb - pt}" fill="${i % 2 ? '#eef1f6' : '#e3e8f0'}" data-tip="${esc(p.l)}: ${fdurD((p.b - p.a) / 36e5)}"/><text x="${mid}" y="${pt - 6 - row * 11}" class="vz-ax" text-anchor="middle">${esc(lab)}</text>`; }).join('');
  const grid = [lo, (lo + hi) / 2, hi].map((g) => `<line x1="${pl}" x2="${W - pr}" y1="${y(g)}" y2="${y(g)}" class="vz-grid"/><text x="${pl - 5}" y="${y(g) + 3}" class="vz-ax" text-anchor="end">${fmt(g, 0)}</text>`).join('');
  const refL = refs.map((r) => `<line x1="${pl}" x2="${W - pr}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="${VZ.status[r.s]}" stroke-width="1.5"/><text x="${W - pr + 4}" y="${y(r.v) + 3}" class="vz-ax">${esc(r.l)}</text>`).join('');
  const sorted = [...pts].sort((a, b) => a.t - b.t);
  const path = sorted.map((p, i) => (i ? 'L' : 'M') + x(p.t) + ' ' + y(p.v)).join('');
  const hrs = span / 36e5, step = [1, 2, 3, 6, 12, 24, 48, 72, 168].find((s) => hrs / s <= 6) || 336;
  let xl = ''; for (let h = 0; h <= hrs + 1e-9; h += step) xl += `<text x="${x(t0 + h * 36e5)}" y="${H - pb + 13}" class="vz-ax" text-anchor="middle">+${h}h</text>`;
  const dots = sorted.map((p) => `<g data-tip="${esc(p.l)} · ${fdt(new Date(p.t).toISOString())}: ${fmt(p.v, 1)} °C${p.rag ? ' — ' + VZ.word[p.rag] : ''}"><circle cx="${x(p.t)}" cy="${y(p.v)}" r="12" fill="transparent"/><circle cx="${x(p.t)}" cy="${y(p.v)}" r="5" fill="${p.rag ? VZ.status[p.rag] : VZ.bar}" stroke="#fff" stroke-width="2"/></g>`).join('');
  return `<svg class="chart vz" viewBox="0 0 ${W} ${H}" role="img" aria-label="Time–temperature chain">${bands}${grid}${refL}<path d="${path}" fill="none" stroke="${VZ.bar}" stroke-width="2" stroke-linejoin="round"/>${dots}${xl}</svg>`;
};

const fdurD = (h) => (h === null || h === undefined ? '–' : h >= 24 ? `${Math.floor(h / 24)} d ${Math.round(h % 24)} h` : fdur(h));

/* ---------- size distribution + zone tool ----------
   stacked histogram of the target fish (good fish green at the bottom, defects stacked above), bin step 1–50 g,
   axis from the lightest to the heaviest fish; two cursors select a zone → share of fish inside it */
const ZSTEPS = [1, 5, 10, 25, 50, 100];
/* count zone in pieces per kg, remembered on the phone (same for every lot) */
const pkGet = () => { try { return JSON.parse(localStorage.getItem('dqa-pkzone') || '{}'); } catch { return {}; } };
const pkSet = (o) => { try { localStorage.setItem('dqa-pkzone', JSON.stringify(o)); } catch {} };
const CAT_COL = { ok: '#12A150', xs: '#EAB308', hd: '#2a78d6', bb: '#eb6834', lbb: '#f2a541', soft: '#8e3fb0', ox: '#b58900', ld: '#d03b3b', mash: '#6d4c41', brk: '#00897b', fb: '#5c6bc0', oc: '#9e9e9e', gc: '#9e9e9e', fwg: '#9e9e9e', tails: '#9e9e9e', t1: '#9e9e9e' };
Charts.zoneMem = {};
Charts.zone = function (fish, o = {}) {
  const f = (fish || []).map((x) => (Array.isArray(x) ? [num(x[0]), x[1] || 'ok'] : [num(x), 'ok'])).filter((x) => x[0] !== null);
  if (!f.length) return '<p class="muted small">No fish weighed yet.</p>';
  const keep = (o.key && Charts.zoneMem[o.key]) || {};
  const cats = ['ok', ...Object.keys(CAT_COL).filter((k) => k !== 'ok')].filter((k) => f.some((x) => x[1] === k));
  const lab = Object.fromEntries(cats.map((k) => [k, k === 'ok' ? 'Good' : (typeof SHORT !== 'undefined' && SHORT[k]) || k]));
  const v = f.map((x) => x[0]), med = median(v), mn = Math.min(...v), mx = Math.max(...v);
  const grades = (o.grades || []).filter((g) => g.b >= mn && g.a <= mx);
  const g0 = grades.find((g) => med >= g.a && med <= g.b);
  const cfg = { a: keep.a ?? o.a ?? g0?.a ?? null, b: keep.b ?? o.b ?? g0?.b ?? null, step: keep.step ?? o.step ?? 5, mode: keep.mode ?? o.mode ?? 'pc' };
  if (!ZSTEPS.includes(cfg.step)) cfg.step = ZSTEPS.reduce((b, s2) => (Math.abs(s2 - cfg.step) < Math.abs(b - cfg.step) ? s2 : b), 5);
  return `<div class="zt" data-key="${esc(o.key || '')}" data-f="${esc(JSON.stringify(f))}" data-cats="${esc(JSON.stringify(cats.map((k) => [k, lab[k]])))}" data-a="${cfg.a ?? ''}" data-b="${cfg.b ?? ''}" data-mode="${cfg.mode}">
    <div class="zt-res"></div>
    <div class="zt-plot"><span class="zt-ymax"></span><svg viewBox="0 0 300 120" preserveAspectRatio="none" aria-label="Size distribution"></svg>
      <div class="zt-rng"><input type="range" class="za" step="1" aria-label="Lower limit (g)"><input type="range" class="zb2" step="1" aria-label="Upper limit (g)"></div></div>
    <div class="zt-ax"></div>
    <div class="zt-pick small" style="min-height:18px;margin:4px 0 2px;color:#0F2A5C">Tap a bar to see its values.</div>
    <div class="zt-leg"></div>
    <div class="zt-ctl" style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:6px">
      <div class="seg zt-mode" role="group" aria-label="Bars in" style="display:flex;border:1.5px solid #2567CF;border-radius:9px;overflow:hidden">${[['pc', 'Pcs'], ['wt', 'Weight %']].map(([k, l]) => `<button type="button" data-zm="${k}" style="border:0;padding:6px 10px;font:inherit;font-size:12px;font-weight:700;cursor:pointer">${l}</button>`).join('')}</div>
      <div class="zt-steps" style="flex:1 1 240px;display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#3B4A63"><span>Step</span>
        <div class="zstep" role="slider" tabindex="0" aria-label="Step (g)" aria-valuemin="1" aria-valuemax="100" style="position:relative;flex:1;height:44px;touch-action:none;cursor:pointer;outline:none">
          <div style="position:absolute;left:14px;right:14px;top:0;bottom:0">
            <i style="position:absolute;left:0;right:0;top:15px;height:4px;border-radius:2px;background:#D5DEEC"></i><i class="zs-fill" style="position:absolute;left:0;top:15px;height:4px;border-radius:2px;background:#2567CF;width:0"></i>
            ${ZSTEPS.map((n, i) => `<span class="zs-dot" data-i="${i}" style="position:absolute;left:${i / (ZSTEPS.length - 1) * 100}%;top:17px;transform:translate(-50%,-50%);width:16px;height:16px;border-radius:50%;border:2.5px solid #2567CF;background:#fff;box-sizing:border-box;transition:all .12s"></span><b style="position:absolute;left:${i / (ZSTEPS.length - 1) * 100}%;top:30px;transform:translateX(-50%);font-size:10.5px;color:#6B7A93">${n}</b>`).join('')}
          </div></div><b class="zsv" style="min-width:42px;text-align:right;color:#2567CF">${cfg.step} g</b></div>
      <input type="hidden" class="zs" value="${cfg.step}"></div>
    <div class="zt-pk" style="margin-top:10px;border-top:1px dashed #c9d6ee;padding-top:8px">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;font-weight:700;color:#0F2A5C"><span style="display:inline-block;width:14px;height:10px;border:2px dashed #7C3AED;border-radius:2px"></span>Count zone <span style="font-weight:500;color:#6B7A93">pcs/kg</span>
        <input class="pkmin" inputmode="decimal" placeholder="min" value="${pkGet().min ?? ''}" aria-label="Minimum pieces per kg" style="width:62px;padding:6px 8px;border:1.5px solid #c9d6ee;border-radius:8px;font:inherit;font-size:14px">–<input class="pkmax" inputmode="decimal" placeholder="max" value="${pkGet().max ?? ''}" aria-label="Maximum pieces per kg" style="width:62px;padding:6px 8px;border:1.5px solid #c9d6ee;border-radius:8px;font:inherit;font-size:14px"></div>
      <div class="pk-res" style="margin-top:6px"></div></div>
    ${grades.length ? `<div class="zt-g">${grades.map((g) => `<button type="button" data-a="${g.a}" data-b="${g.b}">${esc(g.l)}<small>${g.a}–${g.b} g</small></button>`).join('')}<button type="button" data-all="1">All</button></div>` : ''}
  </div>`;
};
function zoneUpdate(z, src) {
  const f = JSON.parse(z.dataset.f), cats = JSON.parse(z.dataset.cats);
  const v = f.map((x) => x[0]), mn = Math.min(...v), mx = Math.max(...v);
  const zs = z.querySelector('.zs'), step = Math.max(1, Math.min(100, +zs.value || 5)), mode = z.dataset.mode === 'wt' ? 'wt' : 'pc';
  const lo = Math.floor(mn / step) * step; let hi = Math.ceil(mx / step) * step; if (hi <= lo) hi = lo + step;
  const ia = z.querySelector('.za'), ib = z.querySelector('.zb2');
  if (!z._init || src === zs) {
    const pa = z._init ? +ia.value : (z.dataset.a === '' ? lo : +z.dataset.a), pb = z._init ? +ib.value : (z.dataset.b === '' ? hi : +z.dataset.b);
    [ia, ib].forEach((i) => { i.min = lo; i.max = hi; });
    ia.value = Math.max(lo, Math.min(hi, pa)); ib.value = Math.max(lo, Math.min(hi, pb)); z._init = 1;
  }
  const a = Math.min(+ia.value, +ib.value), b = Math.max(+ia.value, +ib.value);
  if (z.dataset.key) Charts.zoneMem[z.dataset.key] = { a, b, step, mode };
  /* stacked bars */
  const nb = Math.round((hi - lo) / step), bins = Array.from({ length: nb }, () => ({}));
  f.forEach(([w, c]) => { const i = Math.min(nb - 1, Math.max(0, Math.floor((w - lo) / step))); bins[i][c] = (bins[i][c] || 0) + (mode === 'wt' ? w : 1); });
  const wAll = f.reduce((s2, x) => s2 + x[0], 0), unit = (n) => (mode === 'wt' ? `${(n / wAll * 100).toFixed(1)}% wt` : `${n} fish`);
  const tot = bins.map((bn) => Object.values(bn).reduce((s, n) => s + n, 0)), top = Math.max(1, ...tot);
  const W = 300, H = 120, bw = W / nb, gap = nb > 60 ? 0 : nb > 30 ? 0.5 : 1.5, xs = (x) => (x - lo) / (hi - lo) * W;
  let svg = `<rect class="zz" x="${xs(a)}" y="0" width="${Math.max(0, xs(b) - xs(a))}" height="${H}"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="zgrid"/>`;
  bins.forEach((bn, i) => {
    const x0 = lo + i * step, x1 = x0 + step, inZ = x1 > a && x0 < b; let y = H;
    cats.forEach(([k, l]) => { const n = bn[k]; if (!n) return; const h = n / top * (H - 4); y -= h; svg += `<rect x="${i * bw + gap / 2}" y="${y}" width="${Math.max(0.4, bw - gap)}" height="${h}" fill="${CAT_COL[k] || '#999'}" opacity="${inZ ? 1 : 0.25}"><title>${x0}–${x1} g · ${l}: ${unit(n)}</title></rect>`; });
  });
  if (z._lastStep !== step) { z._lastStep = step; z._sel = null; const pk = z.querySelector('.zt-pick'); if (pk) pk.textContent = 'Tap a bar to see its values.'; }
  const sel = z._sel; z._bins = { bins, lo, step, cats, f, wAll, n: f.length };
  bins.forEach((bn, i) => { svg += `<rect class="zhit" data-bin="${i}" x="${i * bw}" y="0" width="${bw}" height="${H}" fill="${i === sel ? 'rgba(15,42,92,.10)' : 'transparent'}" ${i === sel ? 'stroke="#0F2A5C" stroke-width="1.5" vector-effect="non-scaling-stroke"' : ''} style="cursor:pointer"/>`; });
  const pkz = pkGet(), pmin = num(pkz.min), pmax = num(pkz.max), ga = pmax > 0 ? 1000 / pmax : null, gb = pmin > 0 ? 1000 / pmin : null;
  if (ga !== null || gb !== null) { const x1 = xs(Math.max(lo, ga ?? lo)), x2 = xs(Math.min(hi, gb ?? hi)); if (x2 > x1) svg += `<rect x="${x1}" y="1" width="${x2 - x1}" height="${H - 2}" fill="rgba(124,58,237,.06)" stroke="#7C3AED" stroke-width="1.4" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`; }
  z.querySelector('svg').innerHTML = svg + `<line x1="0" x2="${W}" y1="${H - 0.5}" y2="${H - 0.5}" class="vz-base"/>`;
  z.querySelector('.zt-ymax').textContent = `highest bar ${unit(top)}`;
  /* x ticks every "nice" multiple of the step */
  const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), nice = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || raw;
  const ts = Math.max(step, Math.round(nice / step) * step), ticks = [];
  for (let t = Math.ceil(lo / ts) * ts; t <= hi; t += ts) ticks.push(t);
  z.querySelector('.zt-ax').innerHTML = ticks.map((t) => `<span style="left:${(t - lo) / (hi - lo) * 100}%">${t}</span>`).join('') + '<em>g</em>';
  const si = ZSTEPS.indexOf(step); z.querySelectorAll('.zs-dot').forEach((d) => { const i = +d.dataset.i, cur = i === si; d.style.width = d.style.height = cur ? '28px' : '16px'; d.style.background = cur ? '#2567CF' : i < si ? '#2567CF' : '#fff'; d.style.boxShadow = cur ? '0 0 0 4px rgba(37,103,207,.2)' : 'none'; d.style.borderColor = cur ? '#fff' : '#2567CF'; if (cur) d.style.borderWidth = '3px'; else d.style.borderWidth = '2.5px'; });
  const sf = z.querySelector('.zs-fill'); if (sf) sf.style.width = `${si / (ZSTEPS.length - 1) * 100}%`; const sx = z.querySelector('.zstep'); if (sx) sx.setAttribute('aria-valuenow', step);
  z.querySelectorAll('.zt-steps b:not(.zsv)').forEach((t, i) => { t.style.color = i === si ? '#2567CF' : '#6B7A93'; t.style.fontWeight = i === si ? '800' : '600'; }); const zsv = z.querySelector('.zsv'); if (zsv) zsv.textContent = `${step} g`;
  z.querySelectorAll('[data-zm]').forEach((e) => { const on = e.dataset.zm === mode; e.style.background = on ? '#2567CF' : '#fff'; e.style.color = on ? '#fff' : '#2567CF'; });
  /* legend with counts in the zone */
  const inF = f.filter(([w]) => w >= a && w <= b);
  z.querySelector('.zt-leg').innerHTML = cats.map(([k, l]) => `<span><i style="background:${CAT_COL[k] || '#999'}"></i>${esc(l)} <b>${mode === 'wt' ? (inF.filter((x) => x[1] === k).reduce((s2, x) => s2 + x[0], 0) / wAll * 100).toFixed(1) + '%' : inF.filter((x) => x[1] === k).length}</b></span>`).join('');
  z.querySelectorAll('.zt-g button').forEach((e) => { if (e.dataset.all) { e.dataset.a = lo; e.dataset.b = hi; } e.classList.toggle('on', Math.max(lo, +e.dataset.a) === a && Math.min(hi, +e.dataset.b) === b); });
  /* result */
  const wsum = v.reduce((s2, x) => s2 + x, 0), wz = inF.reduce((s2, x) => s2 + x[0], 0), WT = mode === 'wt';
  const share = (arr) => (WT ? (wsum ? arr.reduce((s2, x) => s2 + x[0], 0) / wsum * 100 : 0) : arr.length / f.length * 100);
  const good = inF.filter((x) => x[1] === 'ok'), goodP = inF.length ? (WT ? good.reduce((s2, x) => s2 + x[0], 0) / (wz || 1) * 100 : good.length / inF.length * 100) : null;
  const unitL = WT ? 'of the weight' : 'of fish';
  z.querySelector('.zt-res').innerHTML = `<div class="zr-big"><b>${share(inF).toFixed(1)}%</b><span>${unitL} between<br><b>${a} and ${b} g</b></span></div><div class="zr-sub"><span>${inF.length} / ${f.length} fish</span><span>good ${goodP === null ? '–' : goodP.toFixed(1)}%${WT ? ' wt' : ''}</span><span>avg ${inF.length ? (wz / inF.length).toFixed(0) : '–'} g</span><span>${WT ? `${(inF.length / f.length * 100).toFixed(1)}% pcs` : `${wsum ? (wz / wsum * 100).toFixed(0) : '–'}% wt`}</span></div><div class="zr-sub"><span>◀ below ${share(f.filter((x) => x[0] < a)).toFixed(1)}%</span><span>above ${share(f.filter((x) => x[0] > b)).toFixed(1)}% ▶</span></div>`;
  /* count zone (pcs/kg): fish weight = 1000 / (pcs/kg); fewer pcs/kg = bigger fish */
  const pr = z.querySelector('.pk-res'); if (pr) {
    const lotPk = wsum ? f.length / (wsum / 1000) : null;
    if (ga === null && gb === null) pr.innerHTML = `<span class="small muted">Lot average <b>${lotPk ? lotPk.toFixed(1) : '–'} pcs/kg</b>. Key in min and/or max pcs/kg to see the share within the count.</span>`;
    else {
      const big = f.filter((x) => gb !== null && x[0] > gb), small = f.filter((x) => ga !== null && x[0] < ga), inn = f.filter((x) => (gb === null || x[0] <= gb) && (ga === null || x[0] >= ga));
      const cell = (l, sub, arr, c) => `<div style="flex:1;min-width:0;border-radius:10px;padding:6px 4px;text-align:center;background:${c}14;border:1.5px solid ${c}"><b style="display:block;font-size:20px;color:${c}">${share(arr).toFixed(1)}%</b><small style="display:block;font-size:11px;font-weight:700;color:#0F2A5C">${l}</small><small style="display:block;font-size:10px;color:#6B7A93">${sub}</small></div>`;
      pr.innerHTML = `<div style="display:flex;gap:6px">${cell('Below min', `< ${fmt(pmin, 1)} pcs/kg · bigger`, big, '#2567CF')}${cell('Within', `${pmin ? fmt(pmin, 1) : '…'}–${pmax ? fmt(pmax, 1) : '…'} pcs/kg`, inn, '#7C3AED')}${cell('Above max', `> ${fmt(pmax, 1)} pcs/kg · smaller`, small, '#F97316')}</div><div class="small muted" style="margin-top:4px">= ${ga !== null ? ga.toFixed(0) : '…'}–${gb !== null ? gb.toFixed(0) : '…'} g per fish · ${WT ? '% of the weight' : '% of the fish'} · lot average ${lotPk ? lotPk.toFixed(1) : '–'} pcs/kg</div>`;
    }
  }
}
document.addEventListener('input', (e) => { const z = e.target.closest?.('.zt'); if (z && e.target.matches('.pkmin, .pkmax')) { pkSet({ min: z.querySelector('.pkmin').value.replace(',', '.') || null, max: z.querySelector('.pkmax').value.replace(',', '.') || null }); document.querySelectorAll('.zt').forEach((o) => { if (o !== z) { o.querySelector('.pkmin').value = z.querySelector('.pkmin').value; o.querySelector('.pkmax').value = z.querySelector('.pkmax').value; } zoneUpdate(o); }); return; } if (!z || e.target.type !== 'range') return; if (e.target.classList.contains('zsi')) { const zs = z.querySelector('.zs'); zs.value = ZSTEPS[+e.target.value] || 5; zoneUpdate(z, zs); } else zoneUpdate(z, e.target); });
document.addEventListener('click', (e) => { const z = e.target.closest?.('.zt'); if (!z) return; const m = e.target.closest('[data-zm]');
  if (m) { z.dataset.mode = m.dataset.zm; zoneUpdate(z); } });
document.addEventListener('click', (e) => { const g = e.target.closest?.('.zt-g button'); if (!g) return; const z = g.closest('.zt'); z.querySelector('.za').value = g.dataset.a; z.querySelector('.zb2').value = g.dataset.b; zoneUpdate(z, g); });
const zoneInitAll = (root = document) => root.querySelectorAll('.zt').forEach((z) => zoneUpdate(z));
/* ---------- radar of the visual assessment scores (1–5) ---------- */
Charts.radar = function (items, o = {}) {
  const it = items.filter((x) => x.v); if (it.length < 3) return '';
  const max = o.max || 5, W = 300, H = 230, cx = 150, cy = 118, R = 82, n = it.length;
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const ring = (lv) => it.map((_, i) => pt(i, R * lv / max).map((v) => v.toFixed(1)).join(',')).join(' ');
  const GR = { 1: '#E11D48', 2: '#F97316', 3: '#EAB308', 4: '#84CC16', 5: '#16A34A' };
  let svg = '';
  for (let lv = 1; lv <= max; lv++) svg += `<polygon points="${ring(lv)}" fill="${lv === max ? '#F4F7FC' : 'none'}" stroke="#D5DEEC" stroke-width="1"/>`;
  it.forEach((_, i) => { const [x, y] = pt(i, R); svg += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#D5DEEC"/>`; });
  for (let lv = 1; lv <= max; lv++) svg += `<text x="${cx + 3}" y="${(cy - R * lv / max + 3).toFixed(1)}" font-size="8" fill="#94A3B8">${lv}</text>`;
  svg += `<polygon points="${it.map((x, i) => pt(i, R * x.v / max).map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="rgba(37,103,207,.22)" stroke="#2567CF" stroke-width="2.2" stroke-linejoin="round"/>`;
  it.forEach((x, i) => {
    const [px, py] = pt(i, R * x.v / max), [lx, ly] = pt(i, R + 16), anc = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
    svg += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5" fill="${GR[x.v] || '#2567CF'}" stroke="#fff" stroke-width="1.5"><title>${esc(x.l)}: ${x.v}/5</title></circle>`;
    svg += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" font-size="10.5" font-weight="700" fill="#0F2A5C" text-anchor="${anc}">${esc(x.l)} <tspan fill="${GR[x.v] || '#2567CF'}">${x.v}</tspan></text>`;
  });
  return `<svg class="radar" viewBox="-46 0 ${W + 92} ${H}" style="width:100%;max-width:460px;display:block;margin:0 auto" role="img" aria-label="Visual assessment radar">${svg}</svg>`;
};

/* step cursor: glide along the track, it snaps to the preset steps (round stops) */
(() => {
  let drag = null;
  const pick = (el, x) => { const r = el.firstElementChild.getBoundingClientRect(), i = Math.round(Math.max(0, Math.min(1, (x - r.left) / r.width)) * (ZSTEPS.length - 1)), z = el.closest('.zt'), zs = z.querySelector('.zs'); if (+zs.value !== ZSTEPS[i]) { zs.value = ZSTEPS[i]; zoneUpdate(z, zs); } };
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest?.('.zstep'); if (!el) return; e.preventDefault(); drag = el; try { el.setPointerCapture(e.pointerId); } catch {} pick(el, e.clientX); });
  document.addEventListener('pointermove', (e) => { if (drag) pick(drag, e.clientX); });
  document.addEventListener('pointerup', () => { drag = null; });
  document.addEventListener('pointercancel', () => { drag = null; });
  document.addEventListener('keydown', (e) => { const el = e.target.closest?.('.zstep'); if (!el || !/Arrow(Left|Right)/.test(e.key)) return; e.preventDefault(); const z = el.closest('.zt'), zs = z.querySelector('.zs'); const i = Math.max(0, Math.min(ZSTEPS.length - 1, ZSTEPS.indexOf(+zs.value) + (e.key === 'ArrowRight' ? 1 : -1))); zs.value = ZSTEPS[i]; zoneUpdate(z, zs); });
})();

/* tap a bar of the size distribution: pieces, % pieces, % weight and the criteria in that class */
function zonePick(z, i) {
  const B = z._bins; if (!B) return; z._sel = i;
  const x0 = B.lo + i * B.step, x1 = x0 + B.step, inB = B.f.filter((x) => x[0] >= x0 && x[0] < x1), n = inB.length, w = inB.reduce((s2, x) => s2 + x[0], 0);
  const by = B.cats.map(([k, l]) => [l, inB.filter((x) => x[1] === k).length, CAT_COL[k]]).filter(([, c]) => c);
  const out = z.querySelector('.zt-pick');
  if (out) out.innerHTML = `<b>${x0}–${x1} g</b> · <b>${n}</b> fish (${(n / (B.n || 1) * 100).toFixed(1)}% pcs) · <b>${(w / (B.wAll || 1) * 100).toFixed(1)}%</b> wt${by.length ? ' — ' + by.map(([l, c, col]) => `<span style="white-space:nowrap"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${col};margin:0 3px 0 4px"></i>${esc(l)} ${c}</span>`).join(' ') : ''}`;
  zoneUpdate(z);
}
document.addEventListener('click', (e) => { const r = e.target.closest?.('.zt rect.zhit'); if (!r) return; zonePick(r.closest('.zt'), +r.dataset.bin); });
