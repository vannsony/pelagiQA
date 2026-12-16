/* DENIS QA — send the lot data (JSON) when the lot status is decided
   1. Cloud folder: automatic POST to a web-app URL (e.g. a Google Apps Script that saves the file in a Drive folder). Queued and retried when offline.
   2. WhatsApp / Drive / e-mail…: the phone share sheet opens with the JSON file attached (one tap to pick the chat or folder). */
'use strict';

const SEND_DEFAULT = { webhook: '', share: true, photos: true, auto: true };
const sendCfg = () => (App.specs.send = Object.assign({}, SEND_DEFAULT, App.specs.send || {}));

/* shared file names: YYYY-MM-DD_plant_lot number_status (date = production date, plant = producer) */
const fnPart = (s) => String(s || '').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-') || 'NA';
function lotFileBase(lot) {
  const d = (lot.productionDate || today()).slice(0, 10);
  const st = { in_progress: 'In-progress', accepted: 'Accepted', rejected: 'Rejected', conditional: 'Conditional' }[lot.status || 'in_progress'] || lot.status;
  return `${d}_${fnPart(lot.lotId?.producer || lot.lotId?.plant)}_${fnPart(lot.lotNumber)}_${st}`;
}
/* ---------- the JSON ---------- */
function lotJson(lot, o = {}) {
  const ph = !!o.photos;
  /* complete lot record; every picture is stored once in "photos" and referenced as "photo:N" */
  const photos = [], ids = new Map();
  const walk = (v, path) => {
    if (typeof v === 'string' && v.startsWith('data:image')) {
      if (!ph) return null;
      if (!ids.has(v)) { ids.set(v, 'photo:' + (photos.length + 1)); photos.push({ id: 'photo:' + (photos.length + 1), where: [path], data: v }); } else photos.find((x) => x.id === ids.get(v)).where.push(path);
      return ids.get(v);
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]));
    return v;
  };
  const record = walk(clone(lot), '');
  const P = (x) => (ph && x ? ids.get(x) || null : undefined);
  const r1 = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
  const kp = Object.fromEntries(lotKpis(lot).filter((k) => !k.hidden).map((k) => [k.key, { label: k.l, value: r1(k.v, 2), unit: (k.unit || '').trim(), status: { g: 'in spec', a: 'border', r: 'out of spec' }[k.rag] || null }]));
  const grades = (l) => Object.entries(App.specs.sizes[fishSpecName(l, lotSpecies(l, 0))] || {});
  const b = bellyStats(lot);
  const data = {
    app: APP_NAME, appVersion: APP_VERSION, format: 'lot-inspection', formatVersion: 1, exported: new Date().toISOString(), exportedBy: fullName(App.user),
    lot: {
      id: lot.id, lotNumber: lot.lotNumber || null, productionDate: lot.productionDate || null,
      producer: lot.lotId?.producer || null, fishType: lot.lotId?.fishType || null, productType: lot.lotId?.productType || null,
      boat: lot.lotId?.boat || null, fishing: lot.lotId?.fishing || null, quantityKg: lotQtyKg(lot) || null,
      unitType: lot.lotId?.quantity?.unitType || null, invoicedKgPerUnit: num(lot.lotId?.quantity?.perUnit), blocksPerUnit: Math.max(1, num(lot.lotId?.quantity?.blocksPerUnit) || 1), invoicedKgPerBlock: lotBlockKg(lot), units: num(lot.lotId?.quantity?.units),
    },
    decision: {
      status: lot.status || 'in_progress', decidedAt: lot.decidedAt || null, decidedBy: lot.decidedBy || null,
      conditions: lot.allocation?.conditions || null, commentsForFactory: lot.allocation?.factoryComments || null,
      nonConformance: lot.allocation?.nc || null, nonConformanceDescription: lot.allocation?.ncDesc || null, approval: lot.allocation?.approval || null,
    },
    keyIndicators: kp,
    calculation: (() => { const c = lotCalc(lot); return c && { inspections: c.n, usablePct: r1(c.usable, 2), dripLossPct: r1(c.dl, 2), extraWeightPct: r1(c.extra, 2), recoveryPct: r1(c.recovery, 2), preClassifiedRejected: c.preReject, aboveBorder: c.over }; })(),
    specsUsed: { criteria: Object.fromEntries(CRIT.map((c) => [c.code, critSpec(c.k)])), defaultDripLossPct: num(App.specs.dripDefault), defaultExtraWeightPct: num(App.specs.extraDefault) },
    assessment: { scores: lot.assessment?.scores || {}, visualScoreAvg: kp.score?.value ?? null, fatPct: num(lot.assessment?.fatPct), feed: lot.assessment?.feed || {} },
    bellyResistance: { values: (lot.belly?.values || []).map(num), n: b.n, average: r1(b.avg, 2), median: r1(b.median, 2), std: r1(b.std, 2), min: b.min ?? null, max: b.max ?? null },
    inspections: (lot.inspections || []).map((ins, i) => {
      const x = inspStats(lot, ins), w = x.wT.map(num).filter((v) => v !== null);
      return {
        no: i + 1, type: ins.type, start: ins.start || null, phase: ins.phase, fishTempStartC: num(ins.temp),
        weightsKg: (({ IW, NW, FW, NTW }) => ({ IW, NW, FW, NTW }))(inspW(ins, lot)), blocksInspected: Math.max(1, num(ins.nBlocks) || 1), defrostStart: ins.defrostStart || null, defrostEnd: ins.end || null,
        sizeDistribution: ins.weighN === 0 ? 'by-passed' : { fishToWeigh: ins.weighN, weighed: weighedN(ins) },
        calculation: (({ method, methodLabel, base, baseSrc, rows, unusable, usable, dl, dlSrc, extra, extraSrc, recovery, preReject, over }) => ({ method: methodLabel, base: r1(base, 3), baseSource: baseSrc, criteria: rows.map((r) => ({ code: r.code, criterion: r.l, pieces: r.pcs, kg: r.kg, sharePct: r1(r.share, 2), rejectionPct: r.rej, unusablePct: r1(r.unusable, 3), borderPct: r.border, aboveBorder: r.over })), unusablePct: r1(unusable, 2), usablePct: r1(usable, 2), dripLossPct: r1(dl, 2), dripLossSource: dlSrc, extraWeightPct: r1(extra, 2), extraWeightSource: extraSrc, recoveryPct: r1(recovery, 2), preClassifiedRejected: preReject, aboveBorder: over.map((r) => r.code) }))(inspCalc(lot, ins)),
        fishCounted: x.all, fishWeighed: weighedN(ins), goodPct: r1(x.good), defectsPct: r1(x.defects),
        otherSpecies: [1, 3].filter((s) => x.sp[s]).map((s) => ({ name: spName(lot, s), count: x.sp[s] })),
        foreignMatter: x.fm.map((f) => ({ type: f.type || null, weightG: num(f.w), comment: f.comment || null, photo: P(f.photo) })),
        weights: { unit: 'g', values: w, average: r1(avg(w)), median: r1(median(w)), std: r1(stdev(w)), min: w.length ? Math.min(...w) : null, max: w.length ? Math.max(...w) : null },
        sizeGrades: grades(lot).map(([g, s]) => ({ grade: g, minG: s.wmin, maxG: s.wmax, pct: w.length ? r1(w.filter((v) => v >= s.wmin && v <= s.wmax).length / w.length * 100) : null })),
        fish: ins.fish.map((f) => ({ species: f.s === 2 ? 'Foreign matter' : spName(lot, f.s), category: f.c || null, weightG: f.w ?? null })),
        criterionWeightsKg: (({ cat, sp, fm }) => ({ ...cat, OS: sp, FM: fm }))(inspKg(ins)),
        blockPhoto: P(ins.blockPhoto), photos: ph ? (ins.photos || []).filter((p) => p?.img).map((p) => ({ img: P(p.img), comment: p.comment || '' })) : undefined,
      };
    }),
    comments: (lot.comments || []).map((c) => ({ user: c.user, at: c.ts, text: c.text, attachment: P(c.file) })),
    record,
    photos: ph ? photos : undefined,
    photoCount: photos.length,
  };
  data.fileName = `${lotFileBase(lot)}.json`;
  return data;
}

/* ---------- cloud folder (web-app URL), with an outbox for offline ---------- */
async function postJson(url, data) {
  /* text/plain + no-cors: no pre-flight, works with Google Apps Script / Power Automate web hooks; the answer is not readable, a network error throws */
  await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
}
async function outbox() { return (await DB.get('meta', 'outbox')) || { id: 'outbox', items: [] }; }
async function sendCloud(data) {
  const url = sendCfg().webhook; if (!url) return 'off';
  try { await postJson(url, data); return 'sent'; }
  catch { const ob = await outbox(); ob.items.push({ url, data, queued: new Date().toISOString() }); await DB.put('meta', ob); return 'queued'; }
}
async function flushOutbox(silent) {
  const ob = await outbox(); if (!ob.items.length) return 0;
  const left = []; let n = 0;
  for (const it of ob.items) { try { await postJson(it.url, it.data); n++; } catch { left.push(it); } }
  ob.items = left; await DB.put('meta', ob);
  if (n && !silent) toast(`${n} queued lot file(s) sent to the cloud folder`);
  return n;
}
window.addEventListener('online', () => flushOutbox());

/* ---------- share sheet (WhatsApp, Drive, mail…) ---------- */
async function shareJson(data) {
  const text = JSON.stringify(data, null, 1);
  const file = new File([text], data.fileName, { type: 'application/json' });
  const title = data.lot ? `Lot ${data.lot.lotNumber || ''} — ${statusLabel(data.decision.status)}` : `${APP_NAME} — ${data.lots.length} lots`;
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title, text: data.lot ? `${title} · ${data.lot.producer || ''} · ${fdate(data.lot.productionDate)}` : title }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  downloadText(data.fileName, text); toast('Sharing is not available here — the file was downloaded'); return true;
}

/* ---------- called when the status changes ---------- */
async function onLotDecided(lot) {
  const cfg = sendCfg();
  if (!['accepted', 'rejected', 'conditional'].includes(lot.status)) return;
  lot.decidedAt = new Date().toISOString(); lot.decidedBy = fullName(App.user); App.dirty();
  if (!cfg.auto) return;
  const data = lotJson(lot, { photos: cfg.photos }), full = cfg.photos ? data : lotJson(lot, { photos: true });
  const cloud = await sendCloud(data);
  if (cloud === 'sent') { lot.sentAt = new Date().toISOString(); App.dirty(); }
  const cloudTxt = { sent: `${ragBadge('g')} Sent to the cloud folder`, queued: `${ragBadge('a')} No network — queued, it will be sent automatically`, off: '' }[cloud];
  if (!cfg.share) { if (cloudTxt) toast(cloud === 'sent' ? 'Lot data sent to the cloud folder' : 'Lot data queued for the cloud folder'); return; }
  openModal({
    title: `Lot ${statusLabel(lot.status).toLowerCase()}`, focus: false,
    body: () => `${cloudTxt ? `<p>${cloudTxt}</p>` : ''}<p>Send the complete lot file <b>${esc(full.fileName)}</b> to WhatsApp, Drive or e-mail?</p><p class="small muted">All lot data with ${full.photos.length} picture(s) · ${sizeTxt(full)}</p>`,
    buttons: [['Not now', 'close', null, 'light'], ['Send…', 'sjshare', async () => { closeModal(); await shareJson(full); }, '']],
  });
}
async function sendLotNow(lot) {
  const cfg = sendCfg(), full = lotJson(lot, { photos: true });
  if (cfg.webhook) { const r = await sendCloud(cfg.photos ? full : lotJson(lot, { photos: false })); toast(r === 'sent' ? 'Sent to the cloud folder' : 'No network — queued'); }
  await shareJson(full);
}
async function shareLots(lots) {
  const data = { app: APP_NAME, format: 'lots-inspection', formatVersion: 1, exported: new Date().toISOString(), exportedBy: fullName(App.user), lots: lots.map((l) => lotJson(l, { photos: true })) };
  data.fileName = `${today()}_${lots.length}-lots_pelagiQA.json`;
  await shareJson(data);
}
const sizeTxt = (d) => { const n = JSON.stringify(d).length; return n > 1e6 ? fmt(n / 1048576, 1, ' MB') : fmt(n / 1024, 0, ' kB'); };

/* ---------- settings screen ---------- */
const GAS_CODE = `// Google Apps Script — saves each lot file in a Drive folder
const FOLDER_ID = 'PASTE_THE_DRIVE_FOLDER_ID_HERE';
function doPost(e) {
  const body = e.postData.contents;
  let name = 'pelagiQA_' + new Date().toISOString() + '.json';
  try { name = JSON.parse(body).fileName || name; } catch (err) {}
  DriveApp.getFolderById(FOLDER_ID).createFile(name, body, 'application/json');
  return ContentService.createTextOutput('ok');
}`;
App.route(/^send-settings$/, async () => {
  const cfg = sendCfg(); const ob = await outbox();
  return {
    rec: cfg,
    save: async () => { await saveSpecs(); },
    render: () => `<div class="screen">${topbar('Settings & sending', { save: true })}<div class="pad">
      <div class="card"><h4 class="vh" style="margin-top:0">Phone</h4>${[['pq-awake', 'Keep the screen on while the app is open'], ['pq-beep', 'Beep on each fish recorded (vibration is always on where the phone allows it)']].map(([k, l]) => { const on = localStorage.getItem(k) !== '0'; return `<button type="button" class="chk ${on ? 'on' : ''}" data-act="pqtog" data-k="${k}" style="display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;background:none;padding:8px 0;font:inherit"><span style="flex:none;width:44px;height:26px;border-radius:13px;background:${on ? '#2567CF' : '#CBD5E1'};position:relative"><i style="position:absolute;top:3px;left:${on ? 21 : 3}px;width:20px;height:20px;border-radius:50%;background:#fff"></i></span><span>${l}</span></button>`; }).join('')}</div>
      <div class="card"><h4 class="vh" style="margin-top:0">Voice input language</h4><div class="chips choice">${VOICE_LANGS.map(([k, l]) => `<button type="button" class="chip ${(localStorage.getItem('pq-vlang') || '') === k ? 'on' : ''}" data-act="pqlang" data-k="${k}">${esc(l)}</button>`).join('')}</div><p class="hint">Numbers, criteria (good, small, broken belly…), feed sizes and "delete" are understood in English, French, Malay and Malayalam.</p></div>
      <div class="card">${F.check('auto', 'Send the lot data when the lot status is set (accepted, conditional or rejected)', cfg, { rerender: 1 })}</div>
      <div class="card"><h4 class="vh" style="margin-top:0">Cloud folder — fully automatic</h4>
        ${F.text('webhook', 'Web-app URL (Google Apps Script, Power Automate…)', cfg, { ph: 'https://script.google.com/macros/s/…/exec', attrs: 'inputmode="url" autocomplete="off"' })}
        <p class="small muted">The file is posted to this address as soon as the status is set. Without network it is queued and sent later${ob.items.length ? ` — <b>${ob.items.length}</b> file(s) waiting` : ''}.</p>
        <div class="chips"><button class="chip" data-act="sjtest">Send a test</button>${ob.items.length ? '<button class="chip" data-act="sjflush">Send queued files now</button>' : ''}<button class="chip" data-act="sjhelp">Set up a Google Drive folder</button></div></div>
      <div class="card"><h4 class="vh" style="margin-top:0">WhatsApp / Drive / e-mail — one tap</h4>
        ${F.check('share', 'Open the share sheet with the file after the status is set', cfg)}
        <p class="small muted">A web app cannot post into a WhatsApp chat by itself: the phone share sheet opens with the file attached, you pick the group or contact once (it then appears first in the list).</p></div>
      <div class="card">${F.check('photos', 'Cloud folder: include the pictures too (bigger file)', cfg)}<p class="small muted">The file shared to WhatsApp always holds all the lot data and every picture.</p></div>
    </div><div style="height:40px"></div></div>`,
    actions: {
      ...EditActions,
      pqlang: (el) => { localStorage.setItem('pq-vlang', el.dataset.k); if (Voice.on) Voice.stop(false); Voice.local = false; App.rerender(); toast(`Voice: ${VOICE_LANGS.find(([k]) => k === el.dataset.k)[1]}`); },
      pqtog: (el) => { const k = el.dataset.k, on = localStorage.getItem(k) === '0'; localStorage.setItem(k, on ? '1' : '0'); if (k === 'pq-awake') on ? Awake.get() : Awake.rel(); if (k === 'pq-beep' && on) Haptic.ok(); App.rerender(); },
      sjtest: async () => {
        await App.flush(); if (!cfg.webhook) return toast('Enter the web-app URL first');
        try { await postJson(cfg.webhook, { app: APP_NAME, format: 'test', fileName: `pelagiQA_test_${today()}.json`, sent: new Date().toISOString(), by: fullName(App.user) }); toast('Test sent — check the folder'); }
        catch { toast('Could not reach the URL (network or address)'); }
      },
      sjflush: async () => { const n = await flushOutbox(true); toast(n ? `${n} file(s) sent` : 'Still no network'); App.rerender(); },
      sjhelp: () => openModal({
        title: 'Google Drive folder', wide: true, focus: false,
        body: () => `<ol class="small" style="padding-left:18px;line-height:1.5"><li>In Google Drive, create the folder and copy its ID (the end of the folder address).</li><li>Go to script.google.com › New project, paste the code below and put the folder ID in it.</li><li>Deploy › New deployment › Web app — Execute as: <b>Me</b>, Who has access: <b>Anyone</b>.</li><li>Copy the web-app URL (ends with /exec) into this screen, then tap <b>Send a test</b>.</li></ol><pre class="code">${esc(GAS_CODE)}</pre>`,
        buttons: [['Copy the code', 'sjcopy', async () => { try { await navigator.clipboard.writeText(GAS_CODE); toast('Code copied'); } catch { toast('Select the code and copy it'); } }, 'light'], ['Close', 'close']],
      }),
    },
  };
});

/* try the outbox shortly after start */
setTimeout(() => { if (App.specs) flushOutbox(); }, 4000);
