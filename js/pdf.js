/* DENIS QA — one-page A4 PDF of a lot, written directly (no library, very light):
   vector text and charts with the PDF standard Helvetica fonts, photos passed through as VGA JPEG,
   compressed streams, and the lot JSON attached inside the PDF (embedded file). */
'use strict';

const PDFW = 595.28, PDFH = 841.89;
const _cv = document.createElement('canvas').getContext('2d');
const pdfTw = (s, size, bold) => { _cv.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`; return _cv.measureText(String(s)).width / 100 * size; };
const PDF_MAP = { '−': '-', '–': '-', '—': '-', '≥': '>=', '≤': '<=', '▲': '^', '◆': '*', '✓': 'v', '→': '->', '…': '...', '×': 'x', 'Đ': 'D', '’': "'", '“': '"', '”': '"', 'Ø': 'Ø' };
function pdfStr(s) {
  let o = '';
  for (const ch of String(s ?? '')) {
    let c = PDF_MAP[ch] ?? ch;
    for (const d of c) { const n = d.charCodeAt(0); o += n === 0x28 || n === 0x29 || n === 0x5c ? '\\' + d : n === 0xb7 || (n >= 32 && n < 127) || (n >= 160 && n < 256) ? d : '?'; }
  }
  return o;
}
function pdfCol(c) {
  if (!c) return [0, 0, 0];
  let m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(c);
  if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255];
  c = c.replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
}
const f3 = (n) => (Math.round(n * 1000) / 1000).toString();

class PdfPage {
  constructor() { this.o = []; this.imgs = []; }
  fill(c) { const [r, g, b] = pdfCol(c); this.o.push(`${f3(r)} ${f3(g)} ${f3(b)} rg`); return this; }
  stroke(c) { const [r, g, b] = pdfCol(c); this.o.push(`${f3(r)} ${f3(g)} ${f3(b)} RG`); return this; }
  /* top-left coordinates */
  rect(x, y, w, h, fill, stroke, r = 0, lw = 0.6) {
    if (w <= 0 || h <= 0) return this;
    if (fill) this.fill(fill); if (stroke) { this.stroke(stroke); this.o.push(`${f3(lw)} w`); }
    const X = x, Y = PDFH - y - h;
    if (r > 0) {
      r = Math.min(r, w / 2, h / 2); const k = r * 0.5523;
      this.o.push(`${f3(X + r)} ${f3(Y)} m ${f3(X + w - r)} ${f3(Y)} l ${f3(X + w - r + k)} ${f3(Y)} ${f3(X + w)} ${f3(Y + r - k)} ${f3(X + w)} ${f3(Y + r)} c ${f3(X + w)} ${f3(Y + h - r)} l ${f3(X + w)} ${f3(Y + h - r + k)} ${f3(X + w - r + k)} ${f3(Y + h)} ${f3(X + w - r)} ${f3(Y + h)} c ${f3(X + r)} ${f3(Y + h)} l ${f3(X + r - k)} ${f3(Y + h)} ${f3(X)} ${f3(Y + h - r + k)} ${f3(X)} ${f3(Y + h - r)} c ${f3(X)} ${f3(Y + r)} l ${f3(X)} ${f3(Y + r - k)} ${f3(X + r - k)} ${f3(Y)} ${f3(X + r)} ${f3(Y)} c h`);
    } else this.o.push(`${f3(X)} ${f3(Y)} ${f3(w)} ${f3(h)} re`);
    this.o.push(fill && stroke ? 'B' : fill ? 'f' : 'S'); return this;
  }
  line(x1, y1, x2, y2, c = '#E1E7F0', lw = 0.6) { this.stroke(c); this.o.push(`${f3(lw)} w ${f3(x1)} ${f3(PDFH - y1)} m ${f3(x2)} ${f3(PDFH - y2)} l S`); return this; }
  circle(x, y, r, fill) { const k = r * 0.5523, X = x, Y = PDFH - y; this.fill(fill); this.o.push(`${f3(X + r)} ${f3(Y)} m ${f3(X + r)} ${f3(Y + k)} ${f3(X + k)} ${f3(Y + r)} ${f3(X)} ${f3(Y + r)} c ${f3(X - k)} ${f3(Y + r)} ${f3(X - r)} ${f3(Y + k)} ${f3(X - r)} ${f3(Y)} c ${f3(X - r)} ${f3(Y - k)} ${f3(X - k)} ${f3(Y - r)} ${f3(X)} ${f3(Y - r)} c ${f3(X + k)} ${f3(Y - r)} ${f3(X + r)} ${f3(Y - k)} ${f3(X + r)} ${f3(Y)} c f`); return this; }
  /* y = baseline from the top; align l/c/r; maxW trims with an ellipsis */
  text(x, y, s, size = 8, o = {}) {
    s = String(s ?? ''); const b = !!o.bold;
    if (o.maxW && pdfTw(s, size, b) > o.maxW) { while (s.length > 1 && pdfTw(s + '…', size, b) > o.maxW) s = s.slice(0, -1); s += '…'; }
    const w = pdfTw(s, size, b), X = o.align === 'r' ? x - w : o.align === 'c' ? x - w / 2 : x;
    this.fill(o.color || '#14213D');
    this.o.push(`BT /${b ? 'F2' : 'F1'} ${f3(size)} Tf ${o.cs ? f3(o.cs) + ' Tc ' : ''}${f3(X)} ${f3(PDFH - y)} Td (${pdfStr(s)}) Tj ${o.cs ? '0 Tc ' : ''}ET`);
    return w;
  }
  poly(pts, fill, stroke, lw = 0.6) { if (fill) this.fill(fill); if (stroke) this.stroke(stroke); this.o.push(`${f3(lw)} w ` + pts.map(([x, y], i) => `${f3(x)} ${f3(PDFH - y)} ${i ? 'l' : 'm'}`).join(' ') + ` h ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`); return this; }
  image(jpeg, x, y, w, h) { const n = this.imgs.push(jpeg); this.o.push(`q ${f3(w)} 0 0 ${f3(h)} ${f3(x)} ${f3(PDFH - y - h)} cm /Im${n} Do Q`); return this; }
}

/* JPEG data URL → bytes + size (re-encoded at VGA / quality 0.6 to stay light) */
async function pdfJpeg(dataUrl, maxW = 640, q = 0.6) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  const s = Math.min(1, maxW / Math.max(img.width, img.height) * (img.width >= img.height ? 1 : 0.75));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  const b64 = c.toDataURL('image/jpeg', q).split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return { bytes: u, w: c.width, h: c.height };
}
async function pdfDeflate(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  try { const cs = new CompressionStream('deflate'); const out = new Response(new Blob([u8]).stream().pipeThrough(cs)); return new Uint8Array(await out.arrayBuffer()); } catch { return null; }
}
const latin1 = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };

async function pdfBuild(page, attach, title) {
  const chunks = [], offs = []; let len = 0;
  const put = (x) => { const u = typeof x === 'string' ? latin1(x) : x; chunks.push(u); len += u.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); for (const b of [].concat(body)) put(b); put('\nendobj\n'); };
  const stream = async (dict, data, compress = true) => { const d = typeof data === 'string' ? latin1(data) : data; const z = compress ? await pdfDeflate(d) : null; const body = z || d; return [`<< ${dict}${z ? ' /Filter /FlateDecode' : ''} /Length ${body.length} >>\nstream\n`, body, '\nendstream']; };
  put('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n');
  const nImg = page.imgs.length, imgBase = 7, attBase = imgBase + nImg;
  const now = new Date(), pd = `D:${now.toISOString().replace(/[-:T]/g, '').slice(0, 14)}`;
  obj(1, `<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(${pdfStr(attach.name)}) ${attBase + 1} 0 R] >> >> /PageMode /UseAttachments >>`);
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  const xo = page.imgs.map((_, i) => `/Im${i + 1} ${imgBase + i} 0 R`).join(' ');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDFW} ${PDFH}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /XObject << ${xo} >> >> /Contents 6 0 R >>`);
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  obj(6, await stream('', page.o.join('\n')));
  for (let i = 0; i < nImg; i++) { const im = page.imgs[i]; obj(imgBase + i, await stream(`/Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, im.bytes, false)); }
  const ab = new TextEncoder().encode(attach.text);
  obj(attBase, await stream(`/Type /EmbeddedFile /Subtype /application#2Fjson /Params << /Size ${ab.length} /ModDate (${pd}) >>`, ab));
  obj(attBase + 1, `<< /Type /Filespec /F (${pdfStr(attach.name)}) /UF (${pdfStr(attach.name)}) /EF << /F ${attBase} 0 R >> /Desc (Lot inspection data, JSON) /AFRelationship /Data >>`);
  obj(attBase + 2, `<< /Title (${pdfStr(title)}) /Author (pelagiQA) /Producer (${APP_NAME} ${APP_VERSION}) /CreationDate (${pd}) >>`);
  const n = attBase + 3, xref = len;
  put(`xref\n0 ${n}\n0000000000 65535 f \n`); for (let i = 1; i < n; i++) put(`${String(offs[i]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${n} /Root 1 0 R /Info ${attBase + 2} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

/* ---------- the one-page lot report ---------- */
async function lotPdf(lot) {
  const P = new PdfPage(), M = 28, W = PDFW - 2 * M;
  const L = lot.lotId || {}, A = lot.assessment || {}, st = lot.status || 'in_progress';
  const kp = lotKpis(lot), g = (k) => kp.find((x) => x.key === k) || { v: null };
  const RAG = { g: ['#ECFDF3', '#16A34A', '#166534'], a: ['#FFFBEB', '#F59E0B', '#92400E'], r: ['#FFF1F2', '#E11D48', '#9F1239'] };
  const head = (x, y, t, note, w) => { w = w || (x < 300 ? 262 : W - (x - M)); P.text(x, y, t, 9.5, { bold: true, color: '#0F2A5C' }); if (note) P.text(x + w, y, note, 7, { align: 'r', color: '#6B7A93' }); P.line(x, y + 3, x + w, y + 3, '#2567CF', 0.8); };
  /* header: ĐENIS wordmark */
  P.text(M, M + 22, 'DENIS', 26, { bold: true, color: '#2567CF', cs: 2 }); P.rect(M - 2.5, M + 9.5, 9.5, 2.6, '#2567CF');
  P.text(M + 1, M + 31, 'MAISON FONDÉE EN 1862', 5.4, { color: '#2567CF', cs: 1.1 });
  P.text(PDFW - M, M + 14, 'Lot inspection report', 14, { bold: true, align: 'r', color: '#0F2A5C' });
  P.text(PDFW - M, M + 25, `${fdt(new Date().toISOString())} · ${fullName(App.user)}`, 7.5, { align: 'r', color: '#6B7A93' });
  P.rect(M, M + 36, W, 1.6, '#2567CF');
  /* banner */
  let y = M + 44; const sc = STATUS_COL[st] || '#8a93a3';
  P.rect(M, y, W, 34, '#F3F6FB', null, 6); P.rect(M, y, 5, 34, sc);
  P.text(M + 12, y + 14, statusLabel(st), 12, { bold: true, color: sc });
  P.text(M + 12, y + 27, `${lot.lotNumber || 'Lot without number'}`, 9, { bold: true });
  const info1 = [L.producer, fdate(lot.productionDate), [L.fishType, L.productType].filter(Boolean).join(' '), L.size ? 'size ' + L.size : '', L.grade ? 'grade ' + L.grade : '', L.boat, L.fishing].filter(Boolean).join(' · ');
  const q = L.quantity || {}, info2 = [lotQtyKg(lot) ? `${fmt(lotQtyKg(lot), 0)} kg` : '', num(q.perUnit) ? `${q.unitType || 'unit'} ${fmt(num(q.perUnit), 1)} kg${(num(q.blocksPerUnit) || 1) > 1 ? ` / ${q.blocksPerUnit} blocks` : ''}` : '', lotBlockKg(lot) ? `IW ${fmt(lotBlockKg(lot), 2)} kg/block` : ''].filter(Boolean).join(' · ');
  P.text(M + 150, y + 14, info1, 8, { maxW: W - 160 }); P.text(M + 150, y + 27, info2, 8, { color: '#6B7A93', maxW: W - 160 });
  /* key tiles */
  y += 42; const tiles = [['Visual', g('score'), '/5'], ['Usable', g('use'), ''], ['Recovery', g('rec'), ''], ['BR', g('belly'), '/15'], ['Avg weight', g('wavg'), 'g']];
  const tw = (W - 4 * 6) / 5;
  tiles.forEach(([l, k, u], i) => { const x = M + i * (tw + 6), c = RAG[k.rag] || ['#FFFFFF', '#E1E7F0', '#14213D']; P.rect(x, y, tw, 34, c[0], c[1], 5, 0.8); P.text(x + tw / 2, y + 10, l, 7, { align: 'c', color: '#6B7A93', bold: true }); P.text(x + tw / 2, y + 26, k.v === null ? '-' : `${fmt(k.v, k.dec)}${k.unit === '%' ? '%' : ''}${u ? ' ' + u : ''}`, 13, { align: 'c', bold: true, color: c[2] }); });
  y += 40;
  const LC = lotCalc(lot);
  if (LC?.preReject) { P.rect(M, y, W, 14, '#FFF1F2', '#FDA4AF', 4); P.text(M + 6, y + 10, `PRE-CLASSIFIED REJECTED - above border value: ${LC.over.join(', ')}`, 7.5, { bold: true, color: '#9F1239' }); y += 18; }
  const top = y + 6, LX = M, RX = M + 277, CW = 262;
  /* ===== left column: defects Pareto + inspections ===== */
  y = top + 8; head(LX, y, 'Quality performance', LC ? `usable ${pct(LC.usable, 1)} · recovery ${pct(LC.recovery, 1)}` : '');
  const D = lotDefects(lot), Q = qualityPerf(D); y += 10;
  if (Q) {
    const seg = [[Q.good, '#16A34A', 'Good'], [Q.usD, '#F97316', 'Usable discrepancies'], [Q.unus, '#E11D48', 'Unusable discrepancies']];
    let x = LX; seg.forEach(([v, c]) => { const w = v / 100 * CW; if (w <= 0) return; P.rect(x, y, Math.max(0.5, w - 0.6), 14, c); if (w > 30) P.text(x + w / 2, y + 10, `${fmt(v, 1)}%`, 7.5, { bold: true, align: 'c', color: '#fff' }); x += w; });
    y += 18; let lx = LX; seg.forEach(([v, c, l]) => { const t = `${l} ${fmt(v, 1)}%`; P.rect(lx, y + 1.5, 7, 7, c, null, 1.5); P.text(lx + 10, y + 8, t, 6.5, { bold: true }); lx += pdfTw(t, 6.5, true) + 20; });
    y += 14;
    P.text(LX, y + 6, `Pareto of discrepancies (${Q.basis})`, 7, { bold: true, color: '#3B4A63' }); P.text(LX + CW, y + 6, 'cum.', 6, { align: 'r', color: '#6B7A93' }); y += 9;
    const totD = sum(Q.dis.map((r) => r.cons)) || 1, maxD = Q.dis.length ? Q.dis[0].cons : 1; let cum = 0;
    Q.dis.forEach((r) => {
      cum += r.cons; const over = r.level === 'over', bx = LX + 30, bw = CW - 30 - 70;
      if (over) P.rect(LX - 2, y - 1.5, CW + 4, 14, '#FFF1F2', '#E11D48', 3, 1.4);
      P.rect(LX, y, 24, 11, critColor(r.k, r.rej), null, 3); P.text(LX + 12, y + 8, r.code, 6.5, { bold: true, align: 'c', color: critInk(r.k, r.rej) });
      P.text(bx, y + 5, r.l, 5.8, { bold: true, color: '#3B4A63', maxW: bw + 8 });
      P.rect(bx, y + 7, bw + 8, 4, '#EEF2F8', null, 1.5); P.rect(bx, y + 7, Math.max(1, r.cons / maxD * (bw + 8)), 4, critColor(r.k, r.rej), null, 1.5);
      P.text(LX + CW - 26, y + 8, `${fmt(r.cons, 1)}%`, 7.5, { bold: true, align: 'r', color: over ? '#9F1239' : '#14213D' }); P.text(LX + CW, y + 8, `${fmt(cum / totD * 100, 0)}%`, 6.5, { align: 'r', color: '#6B7A93' });
      y += 14;
    });
    if (!Q.dis.length) { P.text(LX, y + 7, 'No discrepancy recorded.', 7.5, { color: '#166534' }); y += 10; }
    P.text(LX, y + 6, `${D.n} inspection(s): ${D.nWW} in weight, ${D.nPC} in pieces. Red frame = above border value.`, 5.8, { color: '#6B7A93', maxW: CW }); y += 10;
  } else { P.text(LX, y + 8, 'No inspection recorded.', 8, { color: '#6B7A93' }); y += 14; }
  /* inspections */
  y += 14; head(LX, y, 'Inspections'); y += 6;
  (lot.inspections || []).filter((i) => i.fish.length).forEach((i, n) => {
    const c = inspCalc(lot, i), x = inspStats(lot, i), W4 = inspW(i, lot);
    P.rect(LX, y, CW, 30, n % 2 ? '#FFFFFF' : '#F8FAFD', null, 3);
    P.text(LX + 4, y + 9, `#${n + 1} ${i.type === 'defrost' ? 'Defrost' : 'Fresh'}`, 8, { bold: true });
    P.rect(LX + 58, y + 2.5, 26, 9, '#0F2A5C', null, 2); P.text(LX + 71, y + 9, c.method === 'ww' ? 'w/w' : 'pc/pc', 6, { bold: true, align: 'c', color: '#fff' });
    P.text(LX + CW - 4, y + 9, `${fdate(i.start)} · ${x.all} fish · ${weighedN(i)} weighed${num(i.temp) !== null ? ` · ${fmt(num(i.temp), 1)} °C` : ''}`, 6.5, { align: 'r', color: '#6B7A93' });
    const vals = [['usable', pct(c.usable, 1)], ['drip', `${pct(c.dl, 1)}${c.dlSrc === 'default' ? '*' : ''}`], ['extra', `${c.extra >= 0 ? '+' : ''}${fmt(c.extra, 1)}%${c.extraSrc === 'default' ? '*' : ''}`], ['recovery', pct(c.recovery, 1)], ['IW/NW/FW/NTW', [W4.IW, W4.NW, W4.FW, W4.NTW].map((v) => (v === null ? '-' : fmt(v, 2))).join('/')]];
    vals.forEach(([l, v], k) => { const vx = LX + 4 + k * 46; P.text(vx, y + 21, v, k === 4 ? 6 : 8.5, { bold: true, color: k === 3 ? '#2567CF' : '#14213D' }); P.text(vx, y + 27.5, l, 5.5, { color: '#6B7A93' }); });
    y += 33;
  });
  P.text(LX, y + 5, '* default value used (drip loss / extra weight)', 5.5, { color: '#6B7A93' });
  const leftEnd = y + 8;
  /* ===== right column: size distribution, assessment, BR ===== */
  y = top + 8; head(RX, y, `Size distribution - ${spName(lot, 0)}`, 'all inspections');
  const fish = (lot.inspections || []).flatMap((i) => i.fish.filter((f) => f.s === 0 && num(f.w) !== null).map((f) => [num(f.w), f.c || 'ok']));
  y += 8;
  if (fish.length) {
    const v = fish.map((f) => f[0]), step = 5, lo = Math.floor(Math.min(...v) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...v) / step) * step);
    const nb = Math.round((hi - lo) / step), bins = Array.from({ length: nb }, () => ({}));
    fish.forEach(([w, c]) => { const i = Math.min(nb - 1, Math.floor((w - lo) / step)); bins[i][c] = (bins[i][c] || 0) + 1; });
    const topN = Math.max(1, ...bins.map((b) => sum(Object.values(b)))), H = 70, bw = W - 277, cw = CW / nb;
    const cats = ['ok', ...Object.keys(CAT_COL).filter((k) => k !== 'ok')];
    P.line(RX, y + H, RX + CW, y + H, '#94A3B8', 0.6); P.text(RX, y + 6, `${topN} fish`, 5.8, { color: '#6B7A93' });
    bins.forEach((b, i) => { let yy = y + H; cats.forEach((k) => { const n = b[k]; if (!n) return; const h = n / topN * (H - 6); yy -= h; P.rect(RX + i * cw + 0.4, yy, Math.max(0.4, cw - 0.8), h, CAT_COL[k] || '#999'); }); });
    const tick = Math.max(step, Math.ceil((hi - lo) / 5 / step) * step);
    for (let t = Math.ceil(lo / tick) * tick; t <= hi; t += tick) if ((t - lo) / (hi - lo) * CW < CW - 12) P.text(RX + (t - lo) / (hi - lo) * CW, y + H + 8, String(t), 5.8, { align: 'c', color: '#6B7A93' });
    P.text(RX + CW, y + H + 8, 'g', 5.8, { align: 'r', color: '#6B7A93' });
    y += H + 13;
    const ds = distStats(v);
    P.text(RX, y + 6, `${ds.n} fish · avg ${fmt(ds.avg, 0)} g · median ${fmt(ds.median, 0)} g · ${fmt(ds.min, 0)}-${fmt(ds.max, 0)} g · CV ${pct(ds.stdPct, 0)}`, 7, { maxW: CW }); y += 10;
    const grades = Object.entries(App.specs.sizes[fishSpecName(lot, lotSpecies(lot, 0))] || {}).filter(([, s]) => s.wmin != null && s.wmax != null);
    let gx = RX; grades.forEach(([l, s2]) => { const p = v.filter((w) => w >= s2.wmin && w <= s2.wmax).length / v.length * 100; const t = `${l} ${s2.wmin}-${s2.wmax}: ${fmt(p, 0)}%`; const w = pdfTw(t, 6.2, true) + 8; if (gx + w > RX + CW) { gx = RX; y += 12; } P.rect(gx, y + 1, w, 10, p >= 50 ? '#EAF1FD' : '#F3F6FB', null, 3); P.text(gx + 4, y + 8.3, t, 6.2, { bold: true, color: p >= 50 ? '#2567CF' : '#14213D' }); gx += w + 3; });
    y += 15;
  } else { P.text(RX, y + 8, 'Size distribution by-passed (no fish weighed).', 7.5, { color: '#6B7A93' }); y += 14; }
  /* assessment */
  y += 12; head(RX, y, 'Visual assessment', g('score').v !== null ? `visual ${fmt(g('score').v, 1)} /5` : ''); y += 8;
  const GRADE = { 1: '#E11D48', 2: '#F97316', 3: '#EAB308', 4: '#84CC16', 5: '#16A34A' };
  const items = SCORE_ITEMS.filter(([k]) => A.scores?.[k]);
  const feedTot = sum(Object.values(A.feed || {}));
  if (items.length >= 3) {
    const n = items.length, cx = RX + 66, cy = y + 52, Rr = 38, pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    for (let lv = 5; lv >= 1; lv--) P.poly(items.map((_, i) => pt(i, Rr * lv / 5)), lv === 5 ? '#F4F7FC' : null, '#D5DEEC', 0.5);
    items.forEach((_, i) => { const [x2, y2] = pt(i, Rr); P.line(cx, cy, x2, y2, '#D5DEEC', 0.5); });
    P.poly(items.map(([k], i) => pt(i, Rr * A.scores[k] / 5)), '#C9DAF5', '#2567CF', 1.4);
    items.forEach(([k, l], i) => { const v = A.scores[k], [px, py] = pt(i, Rr * v / 5), [lx, ly] = pt(i, Rr + 8); P.circle(px, py, 2.6, GRADE[v]); const al = Math.abs(lx - cx) < 4 ? 'c' : lx > cx ? 'l' : 'r'; P.text(lx, ly + 2.5, `${l} ${v}`, 5.8, { bold: true, align: al, color: '#0F2A5C' }); });
    let ry2 = y + 14; const fx0 = RX + 142, fw = CW - 142;
    if (num(A.fatPct) !== null) { P.text(fx0, ry2, 'Fat content', 6.5, { color: '#6B7A93', bold: true }); P.text(fx0, ry2 + 13, `${fmt(num(A.fatPct), 1)}%`, 13, { bold: true, color: '#2567CF' }); ry2 += 24; }
    if (feedTot) { P.text(fx0, ry2, 'Feed', 6.5, { color: '#6B7A93', bold: true }); ry2 += 4; let fx = fx0; ['S', 'M', 'L', 'XL'].filter((k) => A.feed[k]).forEach((k) => { const p = A.feed[k] / feedTot, w = p * fw; P.rect(fx, ry2, Math.max(0.5, w - 1), 11, FEED_COL[k]); if (w > 22) P.text(fx + w / 2, ry2 + 8, `${k} ${fmt(p * 100, 0)}%`, 6, { bold: true, align: 'c', color: '#fff' }); fx += w; }); }
    y += 104;
  } else {
    let ax = RX;
    items.forEach(([k, l]) => { const w = pdfTw(l, 6.5) + 18; if (ax + w > RX + CW) { ax = RX; y += 12; } P.circle(ax + 5, y + 5.5, 5, GRADE[A.scores[k]]); P.text(ax + 5, y + 7.8, String(A.scores[k]), 6.5, { bold: true, align: 'c', color: '#fff' }); P.text(ax + 12, y + 7.8, l, 6.5); ax += w; });
    if (num(A.fatPct) !== null) { const t = `Fat content ${fmt(num(A.fatPct), 1)}%`, w = pdfTw(t, 6.5, true) + 8; if (ax + w > RX + CW) { ax = RX; y += 12; } P.rect(ax, y, w, 11, '#2567CF', null, 5); P.text(ax + 4, y + 7.8, t, 6.5, { bold: true, color: '#fff' }); }
    y += items.length || num(A.fatPct) !== null ? 15 : 0;
    if (feedTot) { P.text(RX, y + 8, 'Feed', 7, { bold: true, color: '#3B4A63' }); let fx = RX + 26; const fw = CW - 26; ['S', 'M', 'L', 'XL'].filter((k) => A.feed[k]).forEach((k) => { const p = A.feed[k] / feedTot, w = p * fw; P.rect(fx, y, Math.max(0.5, w - 1), 11, FEED_COL[k]); if (w > 30) P.text(fx + w / 2, y + 8, `${k} ${fmt(p * 100, 0)}%`, 6.5, { bold: true, align: 'c', color: '#fff' }); fx += w; }); y += 16; }
    if (!items.length && !feedTot && num(A.fatPct) === null) { P.text(RX, y + 6, 'Not assessed.', 7, { color: '#6B7A93' }); y += 10; }
  }
  /* BR */
  y += 12; const b = bellyStats(lot); head(RX, y, 'Belly resistance (BR)', 'scale 0-15'); y += 8;
  if (b.n) {
    const Z = brZoneShares(lot.belly.values).filter((z) => z.n); let zx = RX;
    Z.forEach((z) => { const w = z.p / 100 * CW; P.rect(zx, y, Math.max(0.5, w - 1), 11, z.c); if (w > 34) P.text(zx + w / 2, y + 8, `${z.l} ${fmt(z.p, 0)}%`, 6.3, { bold: true, align: 'c', color: '#fff' }); zx += w; });
    y += 15;
    P.text(RX, y + 7, `avg ${fmt(b.avg, 1)} · median ${fmt(b.median, 1)} · std ${fmt(b.std, 2)} · range ${fmt(b.min, 0)}-${fmt(b.max, 0)} · ${b.n} fish`, 7, { bold: true }); y += 10;
    const c = Array(16).fill(0); lot.belly.values.forEach((v2) => { const n2 = num(v2); if (n2 !== null) c[Math.max(0, Math.min(15, Math.round(n2)))]++; });
    const mx = Math.max(1, ...c), H = 34, cw = CW / 16;
    c.forEach((n2, i) => { if (n2) P.rect(RX + i * cw + 1, y + H - n2 / mx * H, cw - 2, n2 / mx * H, brColor(i)); P.text(RX + i * cw + cw / 2, y + H + 7, i === 15 ? '>=15' : String(i), 5.3, { align: 'c', color: '#6B7A93' }); });
    P.line(RX, y + H, RX + CW, y + H, '#94A3B8', 0.6); y += H + 11;
  } else { P.text(RX, y + 6, 'Not measured.', 7, { color: '#6B7A93' }); y += 10; }
  /* ===== bottom: photos, comments, signatures, attachment note ===== */
  y = Math.max(leftEnd, y) + 16;
  const photos = lotPhotos(lot), main = photos.find((p) => /blockPhoto$/.test(p.path));
  const others = photos.filter((p) => p !== main);
  /* main block photo large on the left; other photos, comments and the inspector signature on the right — all kept on this page */
  const bottom = PDFH - M - 14, avail = bottom - y - 10;
  head(M, y, 'Photos', photos.length ? `${photos.length} photo(s)` : '', W); y += 7;
  const ph = Math.max(90, Math.min(212, avail - 6)), pw = ph * 4 / 3, RXb = M + pw + 12, RW = W - pw - 12;
  if (main) { try { const j = await pdfJpeg(main.src, 800, 0.62); const s = Math.min(pw / j.w, ph / j.h); P.image(j, M, y, j.w * s, j.h * s); } catch {} }
  else { P.rect(M, y, pw, ph, '#F3F6FB', '#E1E7F0', 4); P.text(M + pw / 2, y + ph / 2, 'No block photo', 8, { align: 'c', color: '#6B7A93' }); }
  if (main) P.text(M + 3, y + ph + 7, main.cap, 5.8, { color: '#6B7A93', maxW: pw });
  let ry = y;
  /* every other picture as captioned thumbnails above the comments and the signature */
  if (others.length) {
    const cols = others.length > 4 ? 3 : 2, ew = (RW - (cols - 1) * 6) / cols, eh = ew * 0.75, room = ph - 64 - ((lot.comments || []).length ? 30 : 0), rows = Math.max(1, Math.floor(room / (eh + 10)));
    const fit = others.slice(0, cols * rows);
    for (let k = 0; k < fit.length; k++) { const cx2 = RXb + (k % cols) * (ew + 6), cy2 = ry + Math.floor(k / cols) * (eh + 10); try { const j = await pdfJpeg(fit[k].src, 400, 0.55); const s = Math.min(ew / j.w, eh / j.h); P.image(j, cx2, cy2, j.w * s, j.h * s); } catch {} P.text(cx2, cy2 + eh + 6, fit[k].cap, 5, { color: '#3B4A63', maxW: ew }); }
    ry += Math.ceil(fit.length / cols) * (eh + 10) + 2;
    if (others.length > fit.length) { P.text(RXb, ry + 4, `+${others.length - fit.length} more picture(s) in the app / lot report`, 5.8, { color: '#6B7A93' }); ry += 8; }
  }
  const cm = (lot.comments || []).slice(-3);
  if (cm.length) { P.text(RXb, ry + 8, 'Comments', 8, { bold: true, color: '#0F2A5C' }); ry += 10; cm.forEach((c) => { if (ry > y + ph - 60) return; P.text(RXb, ry + 8, `${c.user} · ${fdt(c.ts)}: ${c.text}`, 6.8, { maxW: RW }); ry += 10; }); }
  /* signature */
  const sy = y + ph - 48;
  P.text(RXb, sy, 'QC inspector', 7, { bold: true, color: '#6B7A93' });
  const S = sigValid(lot) ? lot.signature : null;
  if (S?.img) { try { const j = await pdfJpeg(S.img, 360, 0.7); const sh = 30, s = Math.min(RW * 0.7 / j.w, sh / j.h); P.image(j, RXb, sy + 4, j.w * s, j.h * s); } catch {} }
  P.line(RXb, sy + 36, RXb + RW, sy + 36, '#94A3B8', 0.6);
  P.text(RXb, sy + 45, S?.img ? `${S.name} · ${statusLabel(S.status || lot.status)} · signed ${fdt(S.at)}` : lot.signature?.img ? 'Signature outdated - data changed after signing' : 'Not signed', 7.5, { bold: !!S?.img, color: S?.img ? '#14213D' : '#B45309' });
  if (lot.audit?.bypassed?.length) P.text(RXb, sy - 6, `Audit by-passed: ${lot.audit.bypassed.map((b) => `${b.section} (${b.type})`).join(', ')}`, 5.8, { color: '#B45309', maxW: RW });
  const data = lotJson(lot, { photos: false });
  P.text(PDFW / 2, PDFH - M + 6, `${APP_NAME} ${APP_VERSION} · data attached in this PDF: ${data.fileName}`, 6, { align: 'c', color: '#6B7A93' });
  const blob = await pdfBuild(P, { name: data.fileName, text: JSON.stringify(data, null, 1) }, `Lot ${lot.lotNumber || ''} - inspection report`);
  return { blob, name: `${lotFileBase(lot)}.pdf` };
}
async function lotPdfOut(lot) {
  try {
    const { blob, name } = await Busy.run('Building the PDF…', () => lotPdf(lot)), file = new File([blob], name, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast(`PDF ready · ${fmt(blob.size / 1024, 0)} kB`);
  } catch (e) { console.error(e); toast('Could not build the PDF'); }
}
