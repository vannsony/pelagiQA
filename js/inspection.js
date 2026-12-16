/* DENIS QA — Inspection (fresh or defrost): defect count + weight distribution in one pass */
'use strict';

const INSP_ORDER = ['ld', 'xs', 'lbb', 'bb', 'hd', 'soft', 'ox', 'mash', 'brk', 'fb', 'oc', 'gc', 'fwg', 'tails', 't1']; /* tiles start bottom-right with OK, then LD, XS, LBB, BB… leftwards and upwards */
function inspCats(lot, type) {
  const keys = new Set(['hd', ...qcDefectKeys(lot), 'ox', 'xs', ...(type === 'defrost' ? ['fb'] : [])]);
  return INSP_ORDER.filter((k) => keys.has(k)).map((k) => REF.defects.find((d) => d.k === k));
}
const catLabel = (k) => (k === 'ok' ? 'good' : (REF.defects.find((d) => d.k === k)?.l || k).toLowerCase());
const SHORT = { hd: 'HD', bb: 'BB', lbb: 'LBB', soft: 'S', ox: 'O2', ld: 'LD', xs: 'XS', mash: 'M', brk: 'BRK', fb: 'FB', oc: 'OC', gc: 'GC', fwg: 'FwG', tails: 'T', t1: 'T<1', ok: 'OK' };
const SP_ORDER = [0, 1, 3, 2];

function newInspection(lot, type) {
  const D = lot.distribution;
  if (!D.otherName) D.otherName = /mackerel/i.test(lotSpecies(lot, 0)) ? 'Sardine' : 'Mackerel';
  if (!D.otherName2) D.otherName2 = 'Other species';
  return { id: uid(), type, weight: null, weighN: App.specs.inspWeighN || 30, start: nowLocal(), defrostStart: type === 'defrost' ? nowLocal() : null, phase: 'count', fish: [], catW: {}, spW: {}, defrosted: null, end: null, by: fullName(App.user) };
}
const weighedN = (ins) => ins.fish.filter((f) => f.s !== 2 && f.w != null).length;
const isCounting = (ins) => weighedN(ins) >= (ins.weighN ?? 30);

function inspStats(lot, ins) {
  const T = ins.fish.filter((f) => f.s === 0 && f.c);
  const cats = [...inspCats(lot, ins.type).map((d) => d.k), 'ok'];
  const cnt = Object.fromEntries(cats.map((k) => [k, T.filter((f) => f.c === k).length]));
  const tot = T.length;
  const p = Object.fromEntries(cats.map((k) => [k, tot ? cnt[k] / tot * 100 : null]));
  const gw = cats.reduce((s, k) => s + (num(ins.catW?.[k]) || 0), 0);
  const pg = Object.fromEntries(cats.map((k) => [k, gw && num(ins.catW?.[k]) !== null ? (num(ins.catW?.[k]) || 0) / gw * 100 : null]));
  const W4 = inspW(ins, lot);
  const drip = W4.FW && W4.NTW !== null ? (1 - W4.NTW / W4.FW) * 100 : null;
  const sp = Object.fromEntries([0, 1, 3].map((s) => [s, ins.fish.filter((f) => f.s === s).length]));
  const fm = ins.fish.filter((f) => f.s === 2);
  return { tot, cnt, p, pg, hasG: gw > 0, good: p.ok, defects: tot ? 100 - p.ok : null, drip, sp, fm, all: sp[0] + sp[1] + sp[3],
    wT: ins.fish.filter((f) => f.s === 0 && f.w != null).map((f) => f.w), cats };
}
const inspWeights = (lot) => (lot.inspections || []).flatMap((i) => i.fish.filter((f) => f.s === 0 && f.w != null).map((f) => f.w));

/* ---------- section ---------- */
QCS.inspection = {
  focus: (lot, v) => v.st.edit !== undefined,
  fab: (lot, v) => (v.st.edit === undefined ? 'inew' : null),
  render(lot, v) {
    lot.inspections = lot.inspections || [];
    const st = v.st, I = lot.inspections;
    if (st.edit !== undefined && I[st.edit]) {
      const ins = I[st.edit];
      return ins.phase === 'pre' ? preView(lot, ins, st) : ins.phase === 'count' ? countView(lot, ins, st) : ins.phase === 'photo' ? photoView(lot, ins, st) : ins.phase === 'weights' ? weightsView(lot, ins, st) : ins.phase === 'final' ? finalView(lot, ins, st) : analysisView(lot, ins, st);
    }
    const rows = I.map((ins, i) => [ins, inspStats(lot, ins), i]);
    const K = App.specs.kpi;
    return `<div class="pad"><div class="list">${rows.map(([ins, x, i]) => { const t = num(ins.temp), gr = x.good === null ? null : ragHi(x.good, { std: 100 - K.qcDefects.std, border: 100 - K.qcDefects.border }); return `<button class="lotrow irow" data-act="iopen" data-i="${i}"><span class="lr-main"><b>#${i + 1} ${ins.type === 'defrost' ? 'Defrost' : 'Fresh'} ${ins.phase === 'done' ? '' : `<span class="schip s-in_progress">${{ count: 'Counting', photo: 'Photos', weights: 'Weights', final: 'Defrosted wt' }[ins.phase]}</span>`}</b><small>${fdt(ins.start)} · ${x.all} fish · ${weighedN(ins)} weighed${t !== null ? ` · ${fmt(t, 1)} °C` : ''}${ds(x)}</small></span>${(() => { const c = inspCalc(lot, ins), g = c.usable === null ? '' : c.usable >= 95 ? 'g' : c.usable >= 90 ? 'a' : 'r'; return `<span class="tchip r-${g}"><small>Usable</small>${pct(c.usable, 0)}</span><span class="tchip r-${c.preReject ? 'r' : g}"><small>${c.preReject ? 'Pre-rej.' : 'Recov.'}</small>${pct(c.recovery, 0)}</span>`; })()}</button>`; }).join('') || '<p class="muted">No inspection yet.</p>'}</div>
    <p class="hint">Tap + to start. Each fish: species on the left, good or defect below, weight on the keypad. After ${App.specs.inspWeighN || 30} weighed fish: counting only.</p></div>${I.length ? nextSecBtn('inspection') : ''}`;
    function ds(x) { const a = avg(x.wT); return a === null ? '' : ` · avg ${fmt(a, 0)} g`; }
  },
  after(lot, v) {
    inspCss();
    const insC = v.st.edit !== undefined ? lot.inspections?.[v.st.edit] : null;
    if (Voice.on && Voice.h === InspVoice && !(insC && insC.phase === 'count')) Voice.stop(false);
    if (v.st.flashRec) { v.st.flashRec = false; flash($('.recbtn')); }
    if (Voice.on && Voice.h === InspVoice) InspVoice.showPend();
    if (v.st.pulse) { const pe = $(v.st.pulse); v.st.pulse = null; if (pe?.animate) pe.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); }
    const st = v.st; const inp = $('#iwt');
    if (inp) {
      inp.addEventListener('input', () => { st.buf = inp.value.replace(',', '.'); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); QCS.inspection.actions.key({ dataset: { k: 'enter' } }, null, true); } });
      if (st.refocus) { st.refocus = false; inp.focus(); }
    }
    const s = $('#dstrip'); if (s) s.scrollLeft = s.scrollWidth;
  },
  actions: {
    inew: () => {
      const lot = App.view.rec;
      openModal({
        title: `Inspection #${(lot.inspections || []).length + 1}`, rec: { type: 'fresh', nBlocks: 1, nw: null, fw: null, weighN: App.specs.inspWeighN ?? 30, defrostStart: nowLocal() },
        body: (r) => `<div class="f"><span>1 · Type of inspection</span><div class="seg wide4">${[['fresh', 'Fresh'], ['defrost', 'Defrost']].map(([k, l]) => `<button type="button" class="${r.type === k ? 'on' : ''}" data-act="setv" data-path="type" data-val="${k}">${l}</button>`).join('')}</div></div>
          ${F.num('temp', '2 · Fish temperature at start (°C)', r)}
          <div class="f"><span>3 · Inspected block</span><div class="seg wnseg">${[1, 2, 3, 4].map((n) => `<button type="button" class="${(num(r.nBlocks) || 1) === n ? 'on' : ''}" data-act="setv" data-path="nBlocks" data-val="${n}">${n} block${n > 1 ? 's' : ''}</button>`).join('')}</div></div>
          <div class="grid2"><div class="f iwinfo"><span>IW · Invoiced weight</span><b>${lotBlockKg(lot) ? fmt(lotBlockKg(lot) * (num(r.nBlocks) || 1), 2) + ' kg' : '–'}</b><small>${lotBlockKg(lot) ? `${fmt(lotBlockKg(lot), 2)} kg / block (Lot ID)` : 'set the invoiced weight/unit in Lot ID'}</small></div>${r.type === 'defrost' ? F.num('fw', 'FW · Frozen weight (kg)', r) : F.num('nw', 'NW · Net weight (kg)', r)}</div>
          ${r.type === 'defrost' ? F.dt('defrostStart', 'Defrost start', r) : ''}
          <div class="f"><span>4 · Size distribution — fish to weigh, then count only</span><div class="seg wnseg">${[[0, 'Skip'], [10, '10'], [30, '30'], [50, '50'], [100, '100'], [9999, 'All']].map(([n, l]) => `<button type="button" class="${num(r.weighN) === n ? 'on' : ''}" data-act="setv" data-path="weighN" data-val="${n}">${l}</button>`).join('')}</div></div>
          <p class="hint" style="margin:4px 0 0">You can change it during the count with the ⚖ button.</p>`,
        buttons: [['Start', 'istart', () => { const R = Modal.rec, ins = newInspection(lot, R.type); Object.assign(ins, { temp: num(R.temp), nBlocks: num(R.nBlocks) || 1, nw: R.type === 'defrost' ? null : num(R.nw), fw: R.type === 'defrost' ? num(R.fw) : null, weighN: Math.max(0, num(R.weighN) ?? 30), defrostStart: R.type === 'defrost' ? R.defrostStart || nowLocal() : null }); ins.phase = 'pre'; lot.inspections.push(ins); App.view.st.edit = lot.inspections.length - 1; Object.assign(App.view.st, { sp: 0, cat: 'ok', buf: '' }); closeModal(); App.dirty(); App.rerender(); window.scrollTo(0, 0); }, '']],
      });
    },
    iopen: (el) => { const st = App.view.st; st.edit = +el.dataset.i; Object.assign(st, { sp: 0, cat: st.cat || 'ok', buf: '' }); App.rerender(); window.scrollTo(0, 0); },
    iback: () => { delete App.view.st.edit; App.flush(); App.rerender(); },
    isp: (el) => { const st = App.view.st, i = +el.dataset.i, lot = App.view.rec, D = lot.distribution;
      if ((i === 1 || i === 3) && st.sp === i) { const nk = i === 1 ? 'otherName' : 'otherName2'; openModal({ title: i === 1 ? 'Other species 1' : 'Other species 2', rec: { n: D[nk] || '' }, body: (r) => `${F.choice('n', 'Species', r, REF.otherSpecies.filter((x) => spFamily(x) !== spFamily(lotSpecies(lot, 0))))}${F.text('n', 'or type another species', r)}`, buttons: [['OK', 'ok', () => { D[nk] = (Modal.rec.n || '').trim() || null; closeModal(); App.dirty(); App.rerender(); }, '']] }); return; }
      st.sp = i; if (i === 2) st.cat = null; App.rerender(); },
    icat: (el) => {
      const lot = App.view.rec, st = App.view.st, ins = lot.inspections[st.edit], k = el.dataset.k;
      if (st.sp !== 0) { st.sp = 0; }
      st.cat = k;
      bump(el); App.rerender();
    },
    /* count only: the big Next adds one fish of the selected criterion, Remove takes the last one away */
    icnext: (el) => { const st = App.view.st, ins = App.view.rec.inspections[st.edit]; if (!st.cat) return toast('Tap good or the defect first'); ins.fish.push({ s: 0, c: st.cat }); Haptic.count(); st.pulse = '.cbig'; App.dirty(); App.rerender(); },
    icdel: (el) => { const st = App.view.st, ins = App.view.rec.inspections[st.edit]; for (let i = ins.fish.length - 1; i >= 0; i--) if (ins.fish[i].s === 0 && ins.fish[i].c === st.cat && ins.fish[i].w == null) { ins.fish.splice(i, 1); Haptic.undo(); st.pulse = '.cdel'; App.dirty(); App.rerender(); return; } toast('Nothing to remove for this criterion'); },
    ivoice: () => Voice.toggle(InspVoice),
    idec: (el) => { const ins = App.view.rec.inspections[App.view.st.edit], k = el.dataset.k; for (let i = ins.fish.length - 1; i >= 0; i--) if (ins.fish[i].s === 0 && ins.fish[i].c === k) { ins.fish.splice(i, 1); break; } App.dirty(); App.rerender(); },
    key: (el, ev, fromInput) => {
      const lot = App.view.rec, st = App.view.st, ins = lot.inspections[st.edit], k = el.dataset.k;
      if (k === 'enter') { st.pulse = '.keypad .enter'; st.flashRec = true; recordFish(lot, ins, st, fromInput); return; }
      st.buf = k === 'del' ? (st.buf || '').slice(0, -1) : ((st.buf || '') + k).replace(/^0+(?=\d)/, '').slice(0, 5);
      const i = $('#iwt'); if (i) i.value = st.buf;
    },
    inext: () => { const st = App.view.st; recordFish(App.view.rec, App.view.rec.inspections[st.edit], st); },
    iplus: (el) => { const st = App.view.st, ins = App.view.rec.inspections[st.edit]; ins.fish.push({ s: st.sp }); App.dirty(); App.rerender(); },
    iminus: () => { const st = App.view.st, ins = App.view.rec.inspections[st.edit]; for (let i = ins.fish.length - 1; i >= 0; i--) if (ins.fish[i].s === st.sp) { ins.fish.splice(i, 1); break; } App.dirty(); App.rerender(); },
    iwn: () => { const ins = App.view.rec.inspections[App.view.st.edit], wn = weighedN(ins), set = (n) => { ins.weighN = Math.max(wn, n); App.dirty(); App.rerender(); };
      openPop([{ label: `Size distribution: ${wn} weighed of ${ins.weighN}`, fn: () => {} }, { label: 'Stop weighing now — count only', fn: () => set(wn) }, { label: '+10 fish to weigh', fn: () => set(ins.weighN + 10) }, { label: '−10 fish to weigh', fn: () => set(ins.weighN - 10) }, { label: 'Weigh every fish', fn: () => set(9999) }]); },
    imore: () => { const ins = App.view.rec.inspections[App.view.st.edit]; ins.weighN = weighedN(ins) + 10; App.dirty(); App.rerender(); toast('Weigh 10 more fish'); },
    iwskip: () => { const ins = App.view.rec.inspections[App.view.st.edit]; ins.catKg = {}; ins.spKg = {}; ins.fmKg = null; ins.wSkipped = true; QCS.inspection.actions.iphase({ dataset: { p: 'final' } }); toast('Weights skipped — calculation in % pieces'); },
    icam: () => blockCamera(App.view.rec, App.view.rec.inspections[App.view.st.edit]),
    ifinish: async (el) => { const lot = App.view.rec, ins = lot.inspections[App.view.st.edit]; await App.flush();
      if (ins.type === 'defrost' && num(ins.ntw) === null) { const f = $('.ntwf input'); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } if (!(await confirmBox('<b>NTW (net thawed weight) is empty.</b><br>Without it the drip loss and extra weight use the default values. Finish anyway?', 'Finish anyway'))) return; }
      QCS.inspection.actions.iphase({ dataset: { p: 'done' } }); },
    irecs: () => { const lot = App.view.rec; recordsModal(lot, lot.inspections[App.view.st.edit]); },
    iprev: () => { const lot = App.view.rec, ins = lot.inspections[App.view.st.edit]; if (ins.fish.length) editFish(lot, ins, ins.fish.length - 1); },
    iedit: (el) => { const lot = App.view.rec, ins = lot.inspections[App.view.st.edit]; editFish(lot, ins, +el.dataset.i); },
    iphase: (el) => {
      const ins = App.view.rec.inspections[App.view.st.edit]; ins.phase = el.dataset.p; if (ins.phase === 'final' && !ins.end) ins.end = nowLocal(); if (ins.phase === 'done' && !ins.end) ins.end = nowLocal();
      App.dirty(); App.rerender(); window.scrollTo(0, 0);
      if (ins.phase === 'photo' && !ins.blockPhoto && el.dataset.auto !== '0') blockCamera(App.view.rec, ins);
    },
    idel: async () => { const lot = App.view.rec, st = App.view.st; if (!(await confirmBox('Delete this inspection and all its fish?', 'Delete', true))) return; lot.inspections.splice(st.edit, 1); delete st.edit; App.dirty(); App.rerender(); },
  },
};
/* acknowledgment: vibration (Android) + short beep (all phones, also iPhone which has no vibration API) */
const Haptic = {
  ctx: null,
  sound: () => localStorage.getItem('pq-beep') !== '0',
  beep(f, d, v = 0.22) {
    if (!this.sound()) return;
    try {
      const C = this.ctx || (this.ctx = new (window.AudioContext || window.webkitAudioContext)()); if (C.state === 'suspended') C.resume();
      const o = C.createOscillator(), g = C.createGain(), t = C.currentTime; o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(C.destination); o.start(t); o.stop(t + d + 0.02);
    } catch {}
  },
  vib(p) { try { navigator.vibrate?.(p); } catch {} },
  ok() { this.vib(40); this.beep(1760, 0.07); },
  count() { this.vib(25); this.beep(1320, 0.045); },
  undo() { this.vib([30, 40, 30]); this.beep(660, 0.09); },
  done() { setTimeout(() => { this.vib([60, 60, 60, 60, 120]); this.beep(1175, 0.1); setTimeout(() => this.beep(1568, 0.16), 130); }, 120); },
  err() { this.vib([90, 60, 90]); this.beep(196, 0.22, 0.3); },
};
function bump(el) { if (navigator.vibrate) try { navigator.vibrate(15); } catch {} if (el?.animate) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); }
const INSP_CSS = `.insp.count .kp2 .keypad button{transition:transform .08s}.insp.count .kp2 .keypad button:active{transform:scale(.92)}
.insp.count .kp2 .keypad .enter{box-shadow:0 4px 0 #0B7A3B;transform:translateY(-2px)}.insp.count .kp2 .keypad .enter:active{box-shadow:0 1px 0 #0B7A3B;transform:translateY(1px) scale(.96)}
.cbig{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-radius:14px;background:#12A150;color:#fff;font:inherit;font-weight:800;font-size:22px;box-shadow:0 5px 0 #0B7A3B;cursor:pointer;transition:transform .08s,box-shadow .08s;min-height:96px}
.cbig small{font-size:13px;font-weight:600;opacity:.9}.cbig:active{transform:translateY(3px) scale(.97);box-shadow:0 1px 0 #0B7A3B}
.cdel{border:1.5px solid #E1E7F0;border-radius:12px;background:#fff;color:#BE123C;font:inherit;font-weight:700;font-size:15px;min-height:48px;cursor:pointer}.cdel:active{transform:scale(.96)}.cdel[disabled]{opacity:.4}
.vmic{border:0;border-radius:50%;width:38px;height:38px;flex:none;background:#E6EDF8;color:#2567CF;display:flex;align-items:center;justify-content:center;cursor:pointer;margin-left:6px}.vmic.on{background:#E11D48;color:#fff;animation:vpulse 1.2s infinite}.vmic.on.wait{background:#F59E0B;animation:none}
.insp.count .dval{display:flex!important;align-items:center;gap:8px!important}
.insp.count .dval .dv-l{flex:1 1 auto!important;min-width:0!important}.insp.count .dval .dv-l b{font-size:17px!important;line-height:1.2!important;white-space:normal!important;overflow:hidden;display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.insp.count .dval input{flex:0 0 104px!important;width:104px!important;height:50px!important;padding:2px 6px!important;text-align:right!important}
.insp.count .dval .unit{display:block!important;flex:none;font-size:20px!important;font-weight:800;color:#2567CF!important;margin-left:-2px}
.insp.count .dval .vmic{margin-left:2px;width:44px;height:44px}
.insp.count .dval input.vheard{border-color:#F59E0B!important;background:#FEF3C7!important;color:#92400E!important;animation:vheard .15s ease-out}
.insp.count .dval input.vinterim{color:#94A3B8!important;padding-right:10px!important}
@keyframes vheard{0%{transform:scale(1)}30%{transform:scale(1.12)}100%{transform:scale(1)}}
.recbtn.strobe{animation:strobe 1.1s steps(1,end)}
@keyframes strobe{0%,20%,40%,60%{background:#FACC15;border-color:#F59E0B;box-shadow:0 0 0 4px rgba(250,204,21,.6)}10%,30%,50%,70%{background:#fff;box-shadow:none}80%,100%{background:#FEF9C3;box-shadow:0 0 0 2px rgba(245,158,11,.5)}}
.insp.count .ctiles{grid-template-columns:repeat(4,minmax(0,1fr))!important}
.insp.count .ct-b{display:flex!important;flex-direction:column;align-items:stretch;justify-content:flex-start;min-height:74px!important;height:auto!important;padding:4px 6px 5px!important}
.insp.count .ct-b img{height:22px!important;width:auto!important;max-width:100%;object-fit:contain;margin:1px auto 0}
.ct-l{display:block;font-size:11.5px;font-weight:700;line-height:1.1;text-align:center;color:inherit;margin-top:2px;overflow-wrap:anywhere}
.fishno{align-items:center!important}
@keyframes vpulse{0%{box-shadow:0 0 0 0 rgba(225,29,72,.5)}100%{box-shadow:0 0 0 12px rgba(225,29,72,0)}}`;
const inspWeighedCat = (ins, c) => (ins.fish || []).filter((f) => f.s === 0 && f.c === c && f.w != null).length;
/* ---------- voice input (shared by inspection, BR and feed) ---------- */
/* Malayalam: number words, and the English words as Malayalam speech recognition writes them (transliterated) */
const NUMW_ML = { 'പൂജ്യം': 0, 'ഒന്ന്': 1, 'ഒന്നു': 1, 'രണ്ട്': 2, 'രണ്ടു': 2, 'മൂന്ന്': 3, 'മൂന്നു': 3, 'നാല്': 4, 'നാലു': 4, 'അഞ്ച്': 5, 'അഞ്ചു': 5, 'ആറ്': 6, 'ആറു': 6, 'ഏഴ്': 7, 'ഏഴു': 7, 'എട്ട്': 8, 'എട്ടു': 8, 'ഒമ്പത്': 9, 'ഒൻപത്': 9, 'പത്ത്': 10, 'പത്തു': 10, 'പതിനൊന്ന്': 11, 'പന്ത്രണ്ട്': 12, 'പതിമൂന്ന്': 13, 'പതിനാല്': 14, 'പതിനഞ്ച്': 15, 'പതിനാറ്': 16, 'പതിനേഴ്': 17, 'പതിനെട്ട്': 18, 'പത്തൊമ്പത്': 19, 'ഇരുപത്': 20 };
/* 20–99 in Malayalam: tens alone (എഴുപത് = 70) and fused with the unit (എഴുപത്തിരണ്ട് = 72, ഇരുപത്തിയൊന്ന് = 21) */
(() => {
  const T = [[20, 'ഇരുപത്', 'ഇരുപത്തി'], [30, 'മുപ്പത്', 'മുപ്പത്തി'], [40, 'നാല്പത്', 'നാല്പത്തി'], [40, 'നാൽപ്പത്', 'നാൽപ്പത്തി'], [50, 'അമ്പത്', 'അമ്പത്തി'], [60, 'അറുപത്', 'അറുപത്തി'], [70, 'എഴുപത്', 'എഴുപത്തി'], [80, 'എൺപത്', 'എൺപത്തി'], [90, 'തൊണ്ണൂറ്', 'തൊണ്ണൂറ്റി']];
  const U = [[1, 'യൊന്ന്'], [1, 'ഒന്ന്'], [2, 'രണ്ട്'], [3, 'മൂന്ന്'], [4, 'നാല്'], [5, 'യഞ്ച്'], [5, 'അഞ്ച്'], [6, 'യാറ്'], [6, 'ആറ്'], [7, 'യേഴ്'], [7, 'ഏഴ്'], [8, 'യെട്ട്'], [8, 'എട്ട്'], [9, 'യൊമ്പത്'], [9, 'ഒമ്പത്']];
  T.forEach(([n, w, st]) => { NUMW_ML[w] = n; U.forEach(([u, uw]) => { NUMW_ML[st + uw] = n + u; }); });
  NUMW_ML['നൂറ്'] = 100; NUMW_ML['നൂറു'] = 100;
})();
const NUMW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  ...NUMW_ML, zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5 };
const voiceNorm = (t) => ` ${t.toLowerCase().replace(/[\u0D66-\u0D6F]/g, (c) => c.charCodeAt(0) - 0x0D66).replace(/[\u0660-\u0669]/g, (c) => c.charCodeAt(0) - 0x0660).replace(/(\d),(\d)/g, '$1.$2').replace(/[^\p{L}\p{M}\p{N}.+ ]/gu, ' ').replace(/\s+/g, ' ').trim()} `;
function voiceNums(T) {
  const out = []; let m; const re = /\d+(?:\.\d+)?/g;
  while ((m = re.exec(T))) out.push({ i: m.index, len: m[0].length, t: 'n', v: +m[0] });
  for (const [w, v] of Object.entries(NUMW)) { const r2 = new RegExp(` ${w}(?= )`, 'g'); while ((m = r2.exec(T))) out.push({ i: m.index + 1, len: w.length, t: 'n', v, w }); }
  return mergeTens(out);
}
/* longest non-overlapping matches of the vocabulary [{k, words:[…]}] in the normalised text */
function voiceFind(T, dict) {
  const hits = [];
  dict.forEach((d) => d.words.forEach((w) => { const ww = ` ${w} `; let i = T.indexOf(ww); while (i >= 0) { hits.push({ i: i + 1, len: w.length, t: 'c', k: d.k }); i = T.indexOf(ww, i + 1); } }));
  hits.sort((x, y) => x.i - y.i || y.len - x.len);
  const out = []; let end = -1; hits.forEach((h) => { if (h.i >= end) { out.push(h); end = h.i + h.len; } });
  return out;
}
const mergeTens = (ns) => ns.sort((x, y) => x.i - y.i).reduce((o, n) => { const p0 = o[o.length - 1]; if (p0 && p0.v >= 20 && p0.v % 10 === 0 && p0.v < 100 && n.v >= 1 && n.v <= 9 && Number.isInteger(n.v) && n.i - (p0.i + p0.len) <= 1 && /[^\x00-\x7F]/.test(p0.w || '')) { p0.v += n.v; p0.len = n.i + n.len - p0.i; return o; } o.push(n); return o; }, []);
const voiceEvents = (T, dict) => { const c = voiceFind(T, dict), inC = (n) => c.some((h) => n.i >= h.i && n.i < h.i + h.len); return [...c, ...voiceNums(T).filter((n) => !inC(n))].sort((x, y) => x.i - y.i); };
const VOICE_UNDO = / (delete|remove|undo|cancel|effacer|supprimer|annuler|hapus|borrar|ഡിലീറ്റ്|ഡിലീറ്റ|മായ്ക്കുക|റദ്ദാക്കുക|ക്യാൻസൽ) /;
const VOICE_LANGS = [['', 'Phone language'], ['en-US', 'English'], ['fr-FR', 'Français'], ['ms-MY', 'Bahasa Melayu'], ['ml-IN', 'മലയാളം Malayalam']];
const Voice = {
  on: false, rec: null, h: null, q: [], busy: false, fails: 0, local: false, live: false, t0: 0, wd: null,
  ok: () => !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  lang: () => localStorage.getItem('pq-vlang') || App.specs?.voiceLang || navigator.language || 'en-US',
  toggle(h) { this.on ? this.stop() : this.start(h); },
  start(h) {
    if (!this.ok()) return alertBox('Voice input', 'Voice dictation is not available in this browser. Use Chrome on Android or Safari on iPhone, and allow the microphone.');
    this.h = h; this.on = true; this.q = []; this.fails = 0; if (h.mult) h.mult = 1; this.kick();
    this.checkLocal(); this.session();
    clearInterval(this.wd); this.wd = setInterval(() => this.watch(), 1500);
    toast(`${VOICE_LANGS.find(([k]) => k === localStorage.getItem('pq-vlang'))?.[1] || 'Phone language'} — ${h.hint || 'Listening…'}`); App.rerender();
  },
  /* on-device recognition when the phone offers it: faster, works without network */
  async checkLocal() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, o = { langs: [this.lang()], processLocally: true };
    try { if (typeof SR.available !== 'function') return; const a = await SR.available(o); if (a === 'available') this.local = true; else if (a === 'downloadable' && typeof SR.install === 'function') { toast('Downloading the offline voice pack…'); if (await SR.install(o)) { this.local = true; toast('Offline voice ready'); } } } catch {}
  },
  /* one recognition session; a fresh recogniser is made for each restart (re-using one is what made voice stop on some phones) */
  session() {
    if (!this.on || this.rec) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let r;
    try { r = new SR(); } catch { return this.retry(); }
    r.lang = this.lang(); r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    try { if (this.local && 'processLocally' in r) r.processLocally = true; } catch {}
    try { if (window.SpeechRecognitionPhrase && this.h.words) r.phrases = this.h.words().map((w) => new SpeechRecognitionPhrase(w, 4)); } catch {}
    const S = { done: {}, prefix: '', lastFin: -1, finAt: 0 };
    r.onstart = () => { if (this.rec !== r) return; this.live = true; this.fails = 0; this.state('live'); };
    /* words are acted on while still speaking: every event already followed by another word is committed at once,
       the last one waits for the next word (a "7" may still become "72") or for the end of the phrase */
    r.onresult = (e) => {
      if (this.rec !== r) return; this.live = true; this.state('live');
      for (let i = e.resultIndex; i < e.results.length; i++) {
        this.kick();
        const t = e.results[i][0].transcript, fin = e.results[i].isFinal, h = this.h; if (!h) return;
        let T = voiceNorm(t);
        /* some Android phones repeat everything already said in each new result: keep only the new words */
        if (i > S.lastFin && S.prefix) { const a = T.trim(), p0 = S.prefix.trim(); if (a.startsWith(p0 + ' ')) T = ` ${a.slice(p0.length).trim()} `; else if (a === p0 && Date.now() - S.finAt < 1200) continue; }
        if (VOICE_UNDO.test(T)) { if (fin && !S.done[i + '/u']) { S.done[i + '/u'] = 1; this.q = []; h.undo?.(); } if (fin) { S.lastFin = i; S.prefix = voiceNorm(t); S.finAt = Date.now(); } continue; }
        const ev = h.parse(T); if (ev === null) { this.stop(); return; }
        const n0 = S.done[i] || 0, upto = fin ? ev.length : Math.max(n0, ev.length - 1);
        if (upto > n0) { this.push(ev.slice(n0, upto)); S.done[i] = upto; }
        if (!fin) h.interim?.(t); else { S.lastFin = i; S.prefix = voiceNorm(t); S.finAt = Date.now(); if (!ev.length && T.trim()) { Haptic.err(); toast(`Heard "${t}"`); } }
      }
    };
    r.onerror = (e) => {
      if (this.rec !== r) return;
      if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) { this.on = false; this.state('off'); toast('Microphone blocked — allow it for this site in the browser settings'); App.rerender(); }
      else if (e.error === 'network') { this.fails++; toast(this.local ? 'Voice error — restarting' : 'Voice needs internet on this phone — restarting'); }
      else if (e.error === 'language-not-supported') { this.on = false; toast(`Voice: language ${this.lang()} not supported`); App.rerender(); }
    };
    r.onend = () => { if (this.rec !== r) return; this.rec = null; this.live = false; if (this.on) { this.state('wait'); setTimeout(() => this.session(), this.fails > 2 ? 700 : 80); } };
    this.rec = r; this.live = false; this.t0 = Date.now(); this.state('wait');
    try { r.start(); } catch { this.rec = null; this.retry(); }
  },
  retry() { this.fails++; if (this.fails > 8) { this.stop(); toast('Voice input stopped — the microphone could not restart'); return; } setTimeout(() => this.session(), 250 * this.fails); },
  /* watchdog: a recogniser that never really started is replaced */
  watch() {
    if (!this.on) { clearInterval(this.wd); return; }
    if (!this.rec) { this.session(); return; }
    if (!this.live && Date.now() - this.t0 > 3500) { const r = this.rec; this.rec = null; try { r.abort(); } catch {} this.fails++; this.session(); }
  },
  /* microphone colour: red pulsing = listening, amber = (re)starting */
  state(s) { $$('.vmic.on').forEach((b) => { b.classList.toggle('wait', s === 'wait'); b.title = s === 'wait' ? 'Starting the microphone…' : 'Listening'; }); },
  /* the microphone keeps the phone awake: it switches itself off after 30 s without speech, or when the screen goes off / app is left */
  idle: 120000, it: null,
  kick() { clearTimeout(this.it); this.it = setTimeout(() => { if (this.on) { this.stop(); toast('Voice input off — no speech for 2 min'); } }, this.idle); },
  stop(re = true) { clearTimeout(this.it); clearInterval(this.wd); this.on = false; this.live = false; this.q = []; const r = this.rec; this.rec = null; try { r?.abort(); } catch {} if (re && App.view) App.rerender(); },
  /* events are played one by one, with a very short visual step so the screen keeps up with ~1.5 fish / s */
  push(evts) { this.q.push(...evts); this.play(); },
  async play() {
    if (this.busy) return; this.busy = true;
    while (this.q.length && this.on) { const ev = this.q.shift(); const wait = await this.h?.step(ev); if (wait) await new Promise((r) => setTimeout(r, wait)); }
    this.busy = false;
  },
};
const micBtn = (act, h) => `<button type="button" class="vmic ${Voice.on && Voice.h === h ? 'on' : ''}" data-act="${act}" aria-label="${Voice.on ? 'Stop voice input' : 'Voice input'}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>`;
const flash = (el, c = '#FACC15') => { if (el?.animate) el.animate([{ background: c, boxShadow: `0 0 0 4px ${c}` }, { background: c, boxShadow: `0 0 0 4px ${c}` }, {}], { duration: 200, easing: 'steps(1,end)' }); };
const VOICE_CAT_SYN = { ok: ['good', 'ok', 'okay', 'good fish', 'bon', 'bonne', 'bagus', 'ഗുഡ്', 'ഓക്കെ', 'ഓക്കേ', 'നല്ലത്', 'നല്ല'], ox: ['oxidised', 'oxidized', 'oxidation', 'oxide', 'o2', 'ഓക്സിഡൈസ്ഡ്', 'ഓക്സിഡൈസ്', 'ഓക്സൈഡ്'], xs: ['small', 'extra small', 'xs', 'x s', 'too small', 'സ്മോൾ', 'ചെറുത്', 'ചെറിയ'], ld: ['ld', 'l d', 'എൽ ഡി'], lbb: ['lbb', 'l b b', 'light broken belly', 'light broken', 'light belly', 'ലൈറ്റ് ബ്രോക്കൺ ബെല്ലി', 'ലൈറ്റ് ബെല്ലി', 'എൽ ബി ബി'], bb: ['bb', 'b b', 'broken belly', 'ബ്രോക്കൺ ബെല്ലി', 'ബി ബി', 'വയർ പൊട്ടിയ', 'പൊട്ടിയ വയർ'], hd: ['hd', 'h d', 'head damage', 'damaged head', 'ഹെഡ് ഡാമേജ്', 'എച്ച് ഡി', 'തല പൊട്ടിയ'], soft: ['soft', 'mou', 'molle', 'സോഫ്റ്റ്', 'മൃദു', 'മൃദുവായ'], mash: ['mashed', 'mash', 'crushed', 'മാഷ്ഡ്', 'ചതഞ്ഞ'], brk: ['broken', 'broken fish', 'brk', 'ബ്രോക്കൺ', 'പൊട്ടിയ'], fb: ['freezer burn', 'freeze burn', 'fb', 'ഫ്രീസർ ബേൺ', 'എഫ് ബി'] };
/* inspection: "good 72", "oxidised 68", "light broken belly"; count only: "good", "3 good"; "delete" undoes the last fish */
const InspVoice = {
  hint: 'Say the criterion and/or the weight: "good 72", "oxidised 68". Say "delete" to undo.',
  ctx() { const v = App.view, st = v?.st, lot = v?.rec, ins = lot?.inspections?.[st?.edit]; return ins && ins.phase === 'count' ? { st, lot, ins } : null; },
  words() { const c = this.ctx(); return c ? [...new Set(this.dict(c.lot, c.ins).flatMap((d) => d.words).filter((w) => w.length > 2))] : []; },
  dict(lot, ins) { return [{ k: 'ok', l: 'Good' }, ...inspCats(lot, ins.type)].map((d) => ({ k: d.k, words: [...new Set([d.l.toLowerCase().replace(/\(.*?\)/g, '').trim(), (SHORT[d.k] || '').toLowerCase(), ...(VOICE_CAT_SYN[d.k] || [])].filter(Boolean))] })); },
  pend: null,
  interim(t) { const n = voiceNums(voiceNorm(t)).pop(); this.pend = n ? n.v : null; this.showPend(); },
  showPend() { const i = $('#iwt'); if (i && this.pend != null && Voice.on) { i.value = this.pend; i.classList.add('vinterim'); } },
  undo() { const c = this.ctx(); if (!c) return; const f = c.ins.fish.pop(); if (f) { Haptic.undo(); toast(`Removed: ${fishTag(c.lot, f)}${f.w != null ? ' ' + f.w + ' g' : ''}`); c.st.flashRec = true; App.dirty(); App.rerender(); } },
  parse(T) {
    const c = this.ctx(); if (!c) return null;
    const ev = voiceEvents(T, this.dict(c.lot, c.ins));
    return ev.map((e, j) => ({ ...e, h: 'insp', qty: e.t === 'n' && ev[j + 1]?.t === 'c' && Number.isInteger(e.v) && e.v <= 50 }));
  },
  mult: 1,
  step(e) {
    if (e.h !== 'insp') return 0;
    const c = this.ctx(); if (!c) { Voice.stop(); return 0; }
    const { st, lot, ins } = c, counting = isCounting(ins) && st.sp !== 2;
    if (e.t === 'c') {
      if (st.sp !== 0 && st.sp !== 2) st.sp = 0;
      st.cat = e.k;
      if (counting) { const q = this.mult; this.mult = 1; for (let n = 0; n < q; n++) ins.fish.push({ s: 0, c: e.k }); Haptic.count(); st.flashRec = true; st.pulse = `.ct-b[data-k="${e.k}"]`; App.dirty(); App.rerender(); return 30; }
      App.rerender(); return 0;
    }
    /* count only: a number before a criterion is a quantity ("3 good") */
    if (counting) { if (e.qty) this.mult = e.v; return 0; }
    this.pend = null; st.buf = String(e.v); const i = $('#iwt'); if (i) { i.value = e.v; i.classList.remove('vinterim'); i.classList.add('vheard'); }
    return new Promise((r) => setTimeout(() => { st.flashRec = true; recordFish(lot, ins, st); r(20); }, 120));
  },
};
/* BR: "12", "15 plus" / "above 15" = 15+ ; "delete" clears the previous fish */
const BellyVoice = {
  hint: 'Say the belly resistance of each fish: "7", "12", "15 plus". Say "delete" to undo.',
  undo() { const v = App.view, lot = v?.rec; if (!lot?.belly) return; const st = v.st, B = lot.belly; const j = Math.max(0, st.cur - 1); if (B.values[st.cur] == null && j !== st.cur) st.cur = j; B.values[st.cur] = null; App.dirty(); App.rerender(); },
  parse(T) {
    const lot = App.view?.rec; if (!lot?.belly || !/-belly$/.test(location.hash)) return null;
    const plus = / ((?:[^ +]+ ?)?\+|(?:[^ ]+ )?(?:plus|പ്ലസ്)|(?:above|over|more than|au dessus de|au dessus|plus de|lebih|മുകളിൽ|കൂടുതൽ)(?: [^ ]+)?) /;
    const evs = []; let rest = T;
    let m; while ((m = plus.exec(rest))) { evs.push({ i: m.index + (T.length - rest.length), v: BELLY_MAX, h: 'br' }); rest = rest.slice(0, m.index) + ' ' + '#'.repeat(m[0].length - 2) + ' ' + rest.slice(m.index + m[0].length); }
    voiceNums(rest).forEach((n) => { if (Number.isInteger(n.v) && n.v >= 0) evs.push({ i: n.i, v: Math.min(BELLY_MAX, n.v), h: 'br' }); });
    return evs.sort((a, b) => a.i - b.i);
  },
  step(e) { const v = App.view; if (e.h !== 'br' || !v?.actions?.bval) return 0; const at = v.st.cur; v.actions.bval({ dataset: { n: e.v } }); Haptic.ok(); flash($$('.bstrip button')[at]); return 30; },
};
/* feed: "small", "3 large", "extra large" */
const FeedVoice = {
  hint: 'Say the feed size: "small", "medium", "3 large", "extra large". Say "delete" to undo.',
  dict: [{ k: 'S', words: ['small', 's', 'petit', 'kecil', 'സ്മോൾ', 'ചെറുത്', 'ചെറിയ'] }, { k: 'M', words: ['medium', 'm', 'moyen', 'sedang', 'മീഡിയം', 'ഇടത്തരം'] }, { k: 'L', words: ['large', 'l', 'big', 'grand', 'besar', 'ലാർജ്', 'വലുത്', 'വലിയ'] }, { k: 'XL', words: ['extra large', 'xl', 'x l', 'very large', 'très grand', 'എക്സ്ട്രാ ലാർജ്', 'എക്സ് എൽ', 'വളരെ വലുത്'] }],
  last: null,
  undo() { const lot = App.view?.rec; if (this.last && lot?.assessment?.feed?.[this.last] > 0) { lot.assessment.feed[this.last]--; App.dirty(); App.rerender(); } },
  parse(T) {
    const lot = App.view?.rec; if (!lot?.assessment || !/-assessment$/.test(location.hash)) return null;
    const ev = voiceEvents(T, this.dict), out = []; let mult = 1;
    ev.forEach((e) => { if (e.t === 'n') { if (Number.isInteger(e.v) && e.v <= 50) mult = e.v; return; } out.push({ k: e.k, mult, h: 'feed' }); mult = 1; });
    return out;
  },
  step(e) { if (e.h !== 'feed') return 0; const A = App.view.rec.assessment; A.feed[e.k] = (A.feed[e.k] || 0) + e.mult; this.last = e.k; Haptic.count(); App.dirty(); App.rerender(); flash($$('.feedrow')[['S', 'M', 'L', 'XL'].indexOf(e.k)]); return 30; },
};
window.addEventListener('hashchange', () => { if (Voice.on) Voice.stop(false); });
document.addEventListener('visibilitychange', () => { if (document.hidden && Voice.on) Voice.stop(); });
function inspCss() { if (!document.getElementById('insp-css')) { const e = document.createElement('style'); e.id = 'insp-css'; e.textContent = INSP_CSS; document.head.appendChild(e); } }
function recordFish(lot, ins, st, fromInput) {
  const counting = isCounting(ins) && st.sp !== 2;
  if (counting) { Haptic.err(); toast('Count only now — tap good or a defect'); return; }
  const w = num(st.buf);
  if (st.sp === 0 && !st.cat) { Haptic.err(); toast('Tap good or the defect first'); return; }
  if (!(w >= 1 && w <= 2000)) { Haptic.err(); toast('Enter the weight in grams'); return; }
  const f = { s: st.sp, w }; if (st.sp === 0) f.c = st.cat; if (st.sp === 1 || st.sp === 3) f.n = spName(lot, st.sp);
  ins.fish.push(f); st.buf = ''; st.refocus = !!fromInput; Haptic.ok();
  if (isCounting(ins) && weighedN(ins) === ins.weighN) { Haptic.done(); toast(`${ins.weighN} fish weighed — now count only`); }
  App.dirty(); App.rerender();
  if (f.s === 2) fmItemModal(f);
}
function fmItemModal(f) {
  openModal({ title: `Foreign matter — ${f.w} g`, rec: { type: f.type || '', photo: f.photo || null, comment: f.comment || '' }, focus: false,
    body: (r) => `${F.photo('photo', r, 'Photo of the foreign matter')}${F.choice('type', 'Type of foreign matter', r, FM_TYPES)}${F.text('type', 'or another type', r)}${F.area('comment', 'Comment', r)}`,
    buttons: [['Save', 'fms', () => { Object.assign(f, Modal.rec); closeModal(); App.dirty(); App.rerender(); }, '']] });
  const fi = $('#modal-root input[type=file]'); if (fi && !f.photo) try { fi.click(); } catch {}
}
function editFish(lot, ins, i) {
  const f = ins.fish[i];
  if (f.s === 2) { openModal({ title: `Foreign matter #${i + 1}`, rec: { ...f }, body: (r) => `${F.num('w', 'Weight (g)', r)}${F.photo('photo', r, 'Photo')}${F.select('type', 'Type', r, FM_TYPES)}${F.area('comment', 'Comment', r)}`, buttons: [['Delete', 'fd', () => { ins.fish.splice(i, 1); closeModal(); App.dirty(); App.rerender(); }, 'danger'], ['Save', 'fs', () => { Object.assign(f, Modal.rec, { w: num(Modal.rec.w) }); closeModal(); App.dirty(); App.rerender(); }, '']] }); return; }
  const cats = [...inspCats(lot, ins.type), { k: 'ok', l: 'Good' }];
  openModal({ title: `Fish #${i + 1}`, focus: false, rec: { s: String(f.s), c: f.c || '', w: f.w ?? null },
    body: (r) => `<div class="f"><span>Species</span>${F.seg('s', r, [['0', lotSpecies(lot, 0)], ['1', spName(lot, 1)], ['3', spName(lot, 3)]])}</div>${r.s === '0' ? `<div class="f"><span>Good or defect</span><div class="critpick">${[cats.find((d) => d.k === 'ok'), ...cats.filter((d) => d.k !== 'ok')].map((d) => `<button type="button" class="${r.c === d.k ? 'on' : ''}" style="--c:${fishCol({ s: 0, c: d.k })}" data-act="setv" data-path="c" data-val="${d.k}"><img src="assets/icons/c-${d.k}.png" alt=""><b>${d.k === 'ok' ? 'OK' : SHORT[d.k]}</b></button>`).join('')}</div></div>` : ''}${F.num('w', 'Weight (g) — empty if counted only', r)}`,
    buttons: [['Delete', 'fd', () => { ins.fish.splice(i, 1); closeModal(); App.dirty(); App.rerender(); }, 'danger'], ['Save', 'fs', () => { const r = Modal.rec; f.s = +r.s; f.w = num(r.w); if (f.s === 0) f.c = r.c || 'ok'; else { delete f.c; f.n = spName(lot, f.s); } closeModal(); App.dirty(); App.rerender(); }, '']] });
}

const fishTag = (lot, f) => (f.s === 0 ? (f.c === 'ok' ? 'good' : SHORT[f.c] || '?') : f.s === 2 ? 'FM' : (f.n || spName(lot, f.s)));
const fishCol = (f) => (f.s === 0 ? (f.c === 'ok' ? '#12A150' : (critSpec(f.c).rej >= 60 ? '#E11D48' : critSpec(f.c).rej >= 15 ? '#F97316' : '#EAB308')) : f.s === 2 ? '#14213D' : '#2567CF');
/* all fish of the inspection, newest first — tap one to correct or delete it */
function recordsModal(lot, ins) {
  const rows = (flt) => ins.fish.map((f, k) => [f, k]).reverse().filter(([f]) => flt === 'def' ? f.s === 0 && f.c && f.c !== 'ok' : flt === 'w' ? f.w != null : flt === 'os' ? f.s === 1 || f.s === 3 : flt === 'fm' ? f.s === 2 : true);
  const n = (flt) => rows(flt).length;
  openModal({
    title: `All records · ${ins.fish.length}`, wide: true, focus: false, rec: { f: 'all' },
    body: (r) => `<div class="chips recf">${[['all', 'All'], ['def', 'Defects'], ['w', 'Weighed'], ['os', 'Other species'], ['fm', 'Foreign matter']].filter(([k]) => k === 'all' || n(k)).map(([k, l]) => `<button type="button" class="chip ${r.f === k ? 'on' : ''}" data-act="setv" data-path="f" data-val="${k}">${l} ${n(k)}</button>`).join('')}</div>
      <div class="reclist">${rows(r.f).map(([f, k]) => `<button type="button" class="recrow" data-act="redit" data-i="${k}"><b>#${k + 1}</b><i style="background:${fishCol(f)}"></i><span>${esc(f.s === 0 ? spName(lot, 0) : f.s === 2 ? 'Foreign matter' : f.n || spName(lot, f.s))}${f.s === 0 ? ` · ${esc(f.c === 'ok' ? 'good' : SHORT[f.c] || '?')}` : f.s === 2 && f.type ? ` · ${esc(f.type)}` : ''}</span><em>${f.w != null ? f.w + ' g' : '–'}</em>${LI.chev}</button>`).join('') || '<p class="muted">No fish.</p>'}</div>`,
    actions: { redit: (el) => { closeModal(); editFish(lot, ins, +el.dataset.i); } },
    buttons: [['Close', 'close', null, 'light']],
  });
}
function inspHead(ins, i, right = '') {
  const lot = App.view?.rec || {};
  return `<div class="ihead"><button class="iconbtn" data-act="iback" aria-label="Back">${I.back}</button><span class="ih-t"><b>${ins.type === 'defrost' ? 'Defrost' : 'Fresh'} #${i + 1}</b><small>${esc(lot.lotNumber || '')} · ${esc(spName(lot, 0))}</small></span>${right}</div>`;
}
function countView(lot, ins, st) {
  const i = st.edit, x = inspStats(lot, ins), wn = weighedN(ins), counting = isCounting(ins);
  const sp = st.sp ?? 0, cats = inspCats(lot, ins.type);
  const label = `${esc(sp === 2 ? 'Foreign matter' : spName(lot, sp))}${sp === 0 ? '/' + (st.cat ? catLabel(st.cat) : '…') : ''}`;
  const side0 = SP_ORDER.map((s) => `<button type="button" class="opt sp${s} ${sp === s ? 'on' : ''}" data-act="isp" data-i="${s}">${s ? `<img class="spi" src="assets/icons/c-${s === 2 ? 'fm' : 'os'}.png" alt="">` : ''}<span class="spt">${esc(s === 2 ? 'Foreign matter' : spName(lot, s)).toUpperCase()}<small>${s === 2 ? x.fm.length + ' item(s)' : x.sp[s] + ' fish'}</small></span></button>`).join('');
  /* last 2 fish recorded, under the species list (tap one to correct it) */
  const lf = ins.fish.length ? ins.fish[ins.fish.length - 1] : null;
  const recent = `<button type="button" class="opt recbtn" data-act="irecs" ${lf ? '' : 'disabled'}><svg class="reci" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg><span class="spt">Records<small>${lf ? `#${ins.fish.length} ${esc(fishTag(lot, lf))}${lf.w != null ? ' · ' + lf.w + ' g' : ''}` : 'no fish yet'}</small></span></button>`;
  const side = side0 + recent;
  const strip = '';
  let right;
  if (!counting || sp === 2) right = keypad({ enter: 'Next ›' });
  else if (sp === 0) { const cn = st.cat ? (x.cnt[st.cat] || 0) - inspWeighedCat(ins, st.cat) : 0; right = `<div class="cntpanel" style="display:flex;flex-direction:column;gap:8px;justify-content:flex-end;height:100%"><button class="btn light" style="min-height:40px" data-act="imore">Weigh 10 more</button><button type="button" class="cdel" data-act="icdel" ${st.cat && cn > 0 ? '' : 'disabled'}>⌫ Remove input${st.cat ? ' · ' + esc(SHORT[st.cat] || 'OK') : ''}</button><button type="button" class="cbig" style="flex:1 1 auto;min-height:120px" data-act="icnext" ${st.cat ? '' : 'disabled'}>Next ›<small>+1 ${esc(st.cat ? catLabel(st.cat) : 'select a criterion')}</small></button></div>`; }
  else right = `<div class="cntpanel"><b>${esc(spName(lot, sp))}</b><div class="row" style="gap:8px"><button class="btn light" style="flex:1;font-size:22px" data-act="iminus">−1</button><button class="btn" style="flex:2;font-size:22px" data-act="iplus">+1</button></div><span>${x.sp[sp]} counted</span></div>`;
  const tiles = [{ k: 'ok', l: 'Good fish' }, ...cats];
  /* criteria tiles: colour = rejection value (green for good, pale amber → deep red at 100 %) */
  const sev = (rej, k) => (k === 'ok' ? 'ok' : rej < 15 ? 'y' : rej < 60 ? 'o' : 'r');
  const cols = 4, rows = Math.ceil(tiles.length / cols), place = (j) => `grid-row:${rows - Math.floor(j / cols)};grid-column:${cols - (j % cols)}`;
  const bubbles = `<div class="ctiles">${tiles.map((d, j) => { const rej = d.k === 'ok' ? 0 : critSpec(d.k).rej; return `<div class="ct s-${sev(rej, d.k)} ${st.cat === d.k ? (sp === 0 ? 'sel' : 'sel dim') : ''}" style="${place(j)}"><button type="button" class="ct-b" aria-pressed="${st.cat === d.k}" aria-label="${esc(d.l)}" title="${esc(d.l)} · rejection ${fmt(rej, 0)}%" data-act="icat" data-k="${d.k}"><span class="ct-top"><b>${d.k === 'ok' ? 'OK' : SHORT[d.k] || ''}</b><em>${x.cnt[d.k] || 0}</em></span><img src="assets/icons/c-${d.k}.png" alt=""><span class="ct-l">${esc(d.k === 'ok' ? 'Good' : d.l.replace(/\s*\(.*?\)/g, ''))}</span></button></div>`; }).join('')}</div>`;
  return `<div class="insp count">${inspHead(ins, i, `<span class="ih-n"><b>${x.all}</b> fish</span><button type="button" class="ih-w ${counting ? 'done' : ''}" data-act="iwn">⚖ ${ins.weighN === 0 ? 'skip' : ins.weighN >= 9999 ? `${wn}/all` : `${wn}/${ins.weighN}`}</button>`)}${strip}
    <div class="dval"><span class="dv-l"><small>${counting && sp !== 2 ? 'Counting' : 'Weight'}</small><b>${label}</b></span><input id="iwt" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="${counting && sp !== 2 ? '—' : '0'}" value="${esc(st.buf || '')}" ${counting && sp !== 2 ? 'disabled' : ''} aria-label="Weight"><span class="unit">g</span>${micBtn('ivoice', InspVoice)}</div>
    <div class="kp2"><div class="side">${side}</div>${right}</div>
    ${bubbles}
    <div class="ifin"><button class="btn block" data-act="iphase" data-p="photo">Finish count ✓</button></div></div>`;
}
function weightsView(lot, ins, st) {
  const x = inspStats(lot, ins), i = st.edit, K = inspKg(ins);
  if (!ins.catKg && !ins.spKg) { ins.catKg = K.cat; ins.spKg = K.sp; }
  const keys = ['ok', ...inspCats(lot, ins.type).map((d) => d.k)].filter((k) => x.cnt[k]);
  const row = (k, path, v, sub, code, label, rej) => `<div class="wrow"><span class="ccode" style="background:${rejColor(rej)};color:${k === 'ok' ? '#fff' : rejInk(rej)}">${code}</span><img src="assets/icons/c-${k}.png" alt=""><span><b>${esc(label)}</b><small>${sub}</small></span><input inputmode="decimal" data-type="num" data-bind="${path}" value="${esc(v ?? '')}" placeholder="kg"></div>`;
  const rows = keys.map((k) => { const c = critOf(k); return row(k, `inspections.${i}.catKg.${k}`, ins.catKg?.[k], `${x.cnt[k]} pcs`, c.code, c.l, critSpec(k).rej); }).join('');
  const os = [1, 3].filter((s2) => x.sp[s2]).map((s2) => row('os', `inspections.${i}.spKg.${s2}`, ins.spKg?.[s2], `${x.sp[s2]} pcs`, 'OS', spName(lot, s2), critSpec('os').rej)).join('');
  const fm = x.fm.length ? row('fm', `inspections.${i}.fmKg`, ins.fmKg, `${x.fm.length} item(s)`, 'FM', 'Foreign matter', critSpec('fm').rej) : '';
  return `${inspHead(ins, i)}<div class="pad"><h3 style="margin:4px 0;color:var(--blue)">Weight per criterion <span class="small muted">(kg, optional)</span></h3>
    <p class="hint">Weigh all the fish of each criterion together → calculation in % weight/weight (on ${ins.type === 'defrost' ? 'NTW' : 'NW'}). Leave empty → calculation in % pieces/pieces.</p>${rows || '<p class="muted">No fish counted.</p>'}${os}${fm}
    <div class="row" style="margin-top:14px"><button class="btn light" data-act="iphase" data-p="photo">◀ Photos</button><button class="btn light" data-act="iwskip">Skip ▶</button><button class="btn sp" data-act="iphase" data-p="final">Next: IW · ${ins.type === 'defrost' ? 'FW · NTW' : 'NW'}</button></div></div>`;
}
/* photo of the inspected block: good fish on one side, discrepancies grouped by category on the other */
const BLOCK_SKETCH = `<svg viewBox="0 0 220 110" class="sketch" aria-hidden="true"><rect x="2" y="2" width="216" height="106" rx="8" fill="#f7f9fc" stroke="#9fb3d6" stroke-width="2"/><line x1="110" y1="8" x2="110" y2="102" stroke="#9fb3d6" stroke-dasharray="4 4"/>
  ${[0, 1, 2, 3, 4].map((i) => `<path d="M14 ${20 + i * 17} c6 -6 30 -7 52 -4 l10 -5 l-2 7 l2 7 l-10 -5 c-22 3 -46 2 -52 0 z" fill="#c8e6c9" stroke="#2e9a47" stroke-width="1.5"/>`).join('')}
  <text x="56" y="104" font-size="10" text-anchor="middle" fill="#2e9a47" font-weight="700">GOOD</text>
  ${[['HD', 14], ['BB', 44], ['LD', 74]].map(([t, y]) => `<text x="120" y="${y + 6}" font-size="9" fill="#c0322b" font-weight="700">${t}</text><path d="M142 ${y} c5 -5 24 -6 40 -3 l8 -4 l-2 6 l2 6 l-8 -4 c-16 3 -35 2 -40 0 z" fill="#fbe1e1" stroke="#c0322b" stroke-width="1.5"/>`).join('')}
  <text x="164" y="104" font-size="10" text-anchor="middle" fill="#c0322b" font-weight="700">DISCREPANCIES</text></svg>`;
/* photo of the block / carton as received, before the inspection starts */
function preView(lot, ins, st) {
  const i = st.edit;
  return `${inspHead(ins, i)}<div class="pad">
    <h3 style="margin:4px 0;color:var(--blue)">Photo before inspection</h3>
    <p class="hint" style="margin-top:0">The block or carton as received, label and markings visible, before thawing or opening.</p>
    ${ins.prePhoto ? `<div class="blockshot"><img src="${ins.prePhoto}" alt="Before inspection" data-act="viewphoto" data-src="inspections.${i}.prePhoto"></div>` : ''}
    <div class="camrow"><label class="btn big" for="precam">${LI.camera} ${ins.prePhoto ? 'Retake' : 'Take the photo'}</label><input id="precam" type="file" accept="image/*" capture="environment" data-photo="inspections.${i}.prePhoto" hidden><label class="btn light" for="prelib">Library</label><input id="prelib" type="file" accept="image/*" data-photo="inspections.${i}.prePhoto" hidden></div>
    <div class="row" style="margin-top:16px"><button class="btn sp ${ins.prePhoto ? '' : 'light'}" data-act="iphase" data-p="count">${ins.prePhoto ? 'Start the count ▶' : 'Skip photo ▶'}</button></div></div>`;
}
function photoView(lot, ins, st) {
  const i = st.edit; ins.photos = ins.photos || [];
  const extras = ins.photos.map((p, j) => (p && p.img ? `<div class="xph">${F.photo(`inspections.${i}.photos.${j}.img`, lot)}${F.area(`inspections.${i}.photos.${j}.comment`, `Comment — picture ${j + 1}`, lot, { cls: 'sp' })}</div>` : '')).join('');
  return `${inspHead(ins, i)}<div class="pad">
    <h3 style="margin:4px 0;color:var(--blue)">Photo of the inspected block</h3>
    <p class="hint" style="margin-top:0">Arrange the fish: <b style="color:#2e9a47">good fish on one side</b>, <b style="color:#c0322b">discrepancies grouped by category</b> on the other side, then take the picture.</p>
    ${ins.blockPhoto ? `<div class="blockshot"><img src="${ins.blockPhoto}" alt="Block photo" data-act="viewphoto" data-src="inspections.${i}.blockPhoto"><button type="button" class="btn light" data-act="icam">${LI.camera} Retake</button></div>` : BLOCK_SKETCH}
    <div id="blockph" class="camrow">${ins.blockPhoto ? '' : `<button type="button" class="btn big" data-act="icam">${LI.camera} Open camera with guide</button>`}<label class="btn light" for="blklib">Library</label><input id="blklib" type="file" accept="image/*" data-photo="inspections.${i}.blockPhoto" hidden></div>
    <h4 class="vh">Extra pictures</h4>${extras || '<p class="muted small">None yet.</p>'}
    <div class="row" style="align-items:center;gap:8px">${F.photo(`inspections.${i}.photos.${ins.photos.length}.img`, lot, 'Add a picture')}</div>
    <div class="row" style="margin-top:14px"><button class="btn light" data-act="iphase" data-p="count">◀ Back to count</button><button class="btn sp" data-act="iphase" data-p="weights">${ins.blockPhoto ? 'Next: weights ▶' : 'Skip photo ▶'}</button></div></div>`;
}
function finalView(lot, ins, st) {
  const i = st.edit, D = ins.type === 'defrost', W = inspW(ins, lot);
  /* move older single fields to IW / NW / FW / NTW */
  if (ins.nw === undefined && ins.fw === undefined) { ins.nw = D ? null : W.NW; ins.fw = D ? W.FW : null; ins.ntw = W.NTW; }
  return `${inspHead(ins, i)}<div class="pad"><h3 style="margin:4px 0;color:var(--blue)">Weights of the inspected block (kg)</h3>
    <p class="hint">${D ? 'Key in the NTW before finishing. ' : ''}Missing values → default drip loss (${App.specs.dripDefault ?? 3}%) and default extra weight (${App.specs.extraDefault ?? 3}%).</p>
    ${D ? `<div class="ntwbox ${num(ins.ntw) === null ? 'todo' : 'done'}"><div class="ntw-h"><b>NTW · Net thawed weight</b><span>${num(ins.ntw) === null ? 'To fill in before finishing' : '✓ Recorded'}</span></div>${F.num(`inspections.${i}.ntw`, 'kg', lot, { cls: 'ntwf', hist: false })}<small>Weigh the whole block after defrosting (kg). Used for drip loss, extra weight and the % w/w.</small></div>` : ''}
    <div class="grid2"><div class="f iwinfo"><span>IW · Invoiced weight</span><b>${W.IW !== null ? fmt(W.IW, 2) + ' kg' : '–'}</b><small>${lotBlockKg(lot) ? `${fmt(lotBlockKg(lot), 2)} kg / block × ${Math.max(1, num(ins.nBlocks) || 1)}` : 'from Lot ID (not set)'}</small></div>${D ? F.num(`inspections.${i}.fw`, 'FW · Frozen weight', lot) : F.num(`inspections.${i}.nw`, 'NW · Net weight (fresh)', lot)}
</div>
    ${D ? `<div class="grid2">${F.dt(`inspections.${i}.defrostStart`, 'Defrost start', lot)}${F.dt(`inspections.${i}.end`, 'Defrost end / weighing', lot)}</div>` : ''}
    <div data-calc="icalc"></div>
    <div class="row" style="margin-top:10px"><button class="btn light" data-act="iphase" data-p="weights">◀ Back</button><button class="btn sp" data-act="ifinish">Finish inspection</button></div></div>`;
}
QCS.inspection.calc = (lot, v) => { const ins = lot.inspections?.[v.st.edit]; if (!ins || ins.phase !== 'final') return {}; const bx = $('.ntwbox'); if (bx) { const ok = num(ins.ntw) !== null; bx.classList.toggle('todo', !ok); bx.classList.toggle('done', ok); bx.querySelector('.ntw-h span').textContent = ok ? '✓ Recorded' : 'To fill in before finishing'; } return { icalc: calcBlock(lot, ins) }; };
function inspAnalysis(lot, ins, compact) {
  const x = inspStats(lot, ins), ds = distStats(x.wT), t = num(ins.temp);
  const grades = Object.entries(App.specs.sizes[fishSpecName(lot, lotSpecies(lot, 0))] || {}).map(([l, g]) => ({ l, a: g.wmin, b: g.wmax })).filter((g) => g.a != null && g.b != null);
  const others = [1, 3].filter((s) => x.sp[s]).map((s) => `${esc(spName(lot, s))} <b>${x.sp[s]}</b>`);
  const photos = [ins.blockPhoto, ...(ins.photos || []).map((p) => p?.img)].filter(Boolean);
  const dist = x.wT.length ? `<h4 class="vh">Size distribution · ${esc(spName(lot, 0))} <small>cursors · grades · step</small></h4>${Charts.zone(ins.fish.filter((f) => f.s === 0 && num(f.w) !== null).map((f) => [num(f.w), f.c || 'ok']), { grades, key: `${lot.id}:${ins.id || ins.start}` })}
    <div class="kvline small">${ds.n} weighed · avg <b>${fmt(ds.avg, 0)} g</b> · median ${fmt(ds.median, 0)} g · ${fmt(ds.min, 0)}–${fmt(ds.max, 0)} g · CV ${pct(ds.stdPct, 0)}</div>` : `<div class="kvline small muted">Size distribution by-passed (no fish weighed).</div>`;
  return `${calcBlock(lot, ins)}
    <div class="kvline small">${x.all} fish · temp. start <b>${t === null ? '–' : fmt(t, 1) + ' °C'}</b> · ${others.join(' · ') || 'no other species'} · ${x.fm.length ? `${ragBadge('r')}foreign matter <b>${x.fm.length}</b> (${x.fm.map((f) => esc(f.type || '?')).join(', ')})` : 'no foreign matter'}</div>
    ${compact ? '' : dist}
    ${photos.length ? `<div class="pstrip">${photos.map((src) => `<img src="${src}" alt="">`).join('')}</div>` : ''}`;
}
function analysisView(lot, ins, st) {
  return `${inspHead(ins, st.edit)}<div class="pad">${inspAnalysis(lot, ins)}
    <div class="chips iacts"><button class="chip" data-act="iphase" data-p="count">Continue counting</button><button class="chip" data-act="iphase" data-p="photo" data-auto="0">Photos</button><button class="chip" data-act="iphase" data-p="weights">Weights (kg)</button>${ins.type === 'defrost' ? '<button class="chip" data-act="iphase" data-p="final">Defrosted weight</button>' : ''}<button class="chip danger-t" data-act="idel">Delete</button></div></div><div class="pad" style="padding-top:0"><button class="btn light block" data-act="iback">◀ All inspections</button></div>${nextSecBtn('inspection')}`;
}

/* ---------- guided camera for the block photo ----------
   landscape 4:3 preview (exactly what is saved); good fish zone on the left, discrepancy zone on the right;
   one tag button per category found in the count, dragged onto its pile before shooting — tags are written on the photo */
/* camera styles live here (not only in app.css) so the camera always looks right, even if an older app.css is still cached */
const CAM_CSS = `
.gcam{position:fixed;inset:0;z-index:1000;background:#000;color:#fff;display:flex;flex-direction:row;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font-family:inherit}
.gcam *{box-sizing:border-box}
.gcam .gc-stage{flex:1 1 auto;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px;background:#000}
.gcam .gc-box{position:relative;aspect-ratio:4/3;height:100%;max-width:100%;max-height:100%;overflow:hidden;border-radius:10px;background:#1a1a1a}
.gcam video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.gcam .gc-zone{position:absolute;top:3%;bottom:3%;width:45.5%;border:2.5px dashed;border-radius:12px;pointer-events:none;display:flex;justify-content:center}
.gcam .gc-zone span{font-weight:800;font-size:13px;letter-spacing:.06em;margin-top:6px;text-shadow:0 1px 3px rgba(0,0,0,.85)}
.gcam .gc-zone.l{left:2%;border-color:#22C55E;background:rgba(34,197,94,.10);color:#BBF7D0}
.gcam .gc-zone.r{right:2%;border-color:#F43F5E;background:rgba(244,63,94,.08);color:#FECDD3}
.gcam .gc-tags{position:absolute;inset:0}
.gcam .gc-wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;color:#C7D6F2;font-size:14px;padding:20px;line-height:1.4}
.gcam .gc-tag{position:absolute;transform:translate(-50%,-50%);background:var(--c);color:#fff;border:2px solid #fff;border-radius:9px;padding:5px 10px;font-size:15px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.5);touch-action:none}
.gcam .gc-tag b{margin-right:5px}
.gcam .gc-tag.ghost{position:fixed;z-index:5;pointer-events:none;opacity:.95;transform:translate(-50%,-130%)}
.gcam .gc-panel{flex:none;width:140px;display:flex;flex-direction:column;gap:8px;padding:12px 10px;background:#0F2A5C;color:#fff}
.gcam .gc-x{position:absolute;top:12px;right:12px;z-index:3;width:44px;height:44px;border-radius:50%;border:0;background:rgba(0,0,0,.55);color:#fff;font-size:20px;line-height:44px;padding:0}
.gcam .gc-hint{font-size:12px;line-height:1.3;color:#C7D6F2}
.gcam .gc-list{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:6px}
.gcam .gc-chip{display:grid;grid-template-columns:1fr auto;align-items:center;gap:0 6px;background:#fff;color:#14213D;border:0;border-left:6px solid var(--c);border-radius:9px;padding:8px 9px;font:inherit;text-align:left;touch-action:none;-webkit-appearance:none;appearance:none}
.gcam .gc-chip b{font-size:15px;font-weight:800;color:var(--c)}
.gcam .gc-chip span{font-weight:800;font-size:15px;color:#14213D}
.gcam .gc-chip small{grid-column:1/3;font-size:10px;color:#6B7A93}
.gcam .gc-chip.placed{opacity:.4}
.gcam .gc-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
.gcam .gc-shot{width:68px;height:68px;flex:none;border-radius:50%;border:5px solid #fff;background:#fff;box-shadow:inset 0 0 0 4px #0F2A5C;padding:0;-webkit-appearance:none;appearance:none}
.gcam .gc-shot:active{background:#cfd8e6}
.gcam .gc-lib{border:1.5px solid rgba(255,255,255,.65);background:transparent;color:#fff;border-radius:9px;padding:7px 8px;font:inherit;font-size:12px;-webkit-appearance:none;appearance:none}
.gcam .gc-foot span{display:none}
.gcam .gc-side{display:flex;flex-direction:column;gap:6px;min-width:64px}
.gcam .gc-fl.on{background:#FACC15;color:#422006;border-color:#FACC15}
.gcam .gc-fl[disabled]{opacity:.4}
@media (orientation:landscape){.gcam .gc-x{left:12px;right:auto}.gcam .gc-foot{flex-direction:column-reverse;gap:6px}.gcam .gc-lib{width:100%}}
@media (orientation:portrait){
  .gcam{flex-direction:column}
  .gcam .gc-stage{flex:none;padding:6px}
  .gcam .gc-box{width:100%;height:auto}
  .gcam .gc-panel{flex:1 1 auto;width:auto;min-height:0;padding:10px 12px calc(12px + env(safe-area-inset-bottom))}
  .gcam .gc-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:min-content;align-content:start}
  .gcam .gc-shot{width:76px;height:76px}
  .gcam .gc-foot span{display:block;width:52px}
}`;
async function blockCamera(lot, ins) {
  if (!document.getElementById('cam-css')) { const st = document.createElement('style'); st.id = 'cam-css'; st.textContent = CAM_CSS; document.head.appendChild(st); }
  const x = inspStats(lot, ins);
  const sevC = (k) => (k === 'ok' ? '#16A34A' : critSpec(k).rej >= 60 ? '#E11D48' : critSpec(k).rej >= 15 ? '#F97316' : '#CA8A04');
  const tags = [
    ...(x.cnt.ok ? [{ id: 'ok', code: 'GOOD', n: x.cnt.ok, c: '#16A34A' }] : []),
    ...x.cats.filter((k) => k !== 'ok' && x.cnt[k]).map((k) => ({ id: k, code: SHORT[k], n: x.cnt[k], c: sevC(k) })),
    ...[1, 3].filter((s2) => x.sp[s2]).map((s2) => ({ id: 'os' + s2, code: 'OS', l: spName(lot, s2), n: x.sp[s2], c: '#2567CF' })),
    ...(x.fm.length ? [{ id: 'fm', code: 'FM', n: x.fm.length, c: '#14213D' }] : []),
  ];
  const pos = {}; /* every shot starts with the tags in the list: the piles are never in the same place */
  const fallback = () => { const f = $('#blklib'); if (f) f.click(); };
  if (!navigator.mediaDevices?.getUserMedia) { toast('Camera not available here — choose from the library'); return fallback(); }
  const root = document.createElement('div'); root.className = 'gcam';
  root.innerHTML = `<div class="gc-stage"><div class="gc-box"><video playsinline muted autoplay></video>
      <div class="gc-wait">Starting camera…</div><div class="gc-zone l"><span>GOOD FISH</span></div><div class="gc-zone r"><span>DISCREPANCIES</span></div><div class="gc-tags"></div></div></div>
    <button type="button" class="gc-x" aria-label="Close">✕</button><div class="gc-panel">
      <div class="gc-hint">Drag each tag onto its pile, then shoot. Works upright or sideways.</div>
      <div class="gc-list">${tags.map((t) => `<button type="button" class="gc-chip" data-id="${t.id}" style="--c:${t.c}"><b>${esc(t.code)}</b><span>${t.n}</span>${t.l ? `<small>${esc(t.l)}</small>` : ''}</button>`).join('')}</div>
      <div class="gc-foot"><div class="gc-side"><button type="button" class="gc-lib">Library</button><button type="button" class="gc-lib gc-skip">Skip ▶</button></div><button type="button" class="gc-shot" aria-label="Take the picture"></button><div class="gc-side"><button type="button" class="gc-lib gc-fl" disabled>⚡ Flash</button></div></div></div>`;
  document.body.appendChild(root);
  const box = root.querySelector('.gc-box'), layer = root.querySelector('.gc-tags');
  const drawTags = () => {
    layer.innerHTML = tags.filter((t) => pos[t.id]).map((t) => `<div class="gc-tag" data-id="${t.id}" style="left:${pos[t.id].x * 100}%;top:${pos[t.id].y * 100}%;--c:${t.c}"><b>${esc(t.code)}</b>${t.n}</div>`).join('');
    root.querySelectorAll('.gc-chip').forEach((c) => c.classList.toggle('placed', !!pos[c.dataset.id]));
  };
  drawTags();
  /* drag from the list or move a placed tag; dropping outside the picture takes the tag off */
  let drag = null;
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.gc-chip, .gc-tag'); if (!el) return;
    e.preventDefault(); const t = tags.find((g) => g.id === el.dataset.id);
    const ghost = document.createElement('div'); ghost.className = 'gc-tag ghost'; ghost.style.setProperty('--c', t.c); ghost.innerHTML = `<b>${esc(t.code)}</b>${t.n}`; root.appendChild(ghost);
    drag = { t, ghost }; move(e); try { root.setPointerCapture(e.pointerId); } catch {}
  });
  const move = (e) => { if (!drag) return; drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; };
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', (e) => {
    if (!drag) return; const r = box.getBoundingClientRect();
    const rx = (e.clientX - r.left) / r.width, ry = (e.clientY - r.top) / r.height;
    if (rx >= 0 && rx <= 1 && ry >= 0 && ry <= 1) pos[drag.t.id] = { x: Math.max(0.04, Math.min(0.96, rx)), y: Math.max(0.05, Math.min(0.95, ry)) }; else delete pos[drag.t.id];
    drag.ghost.remove(); drag = null; drawTags();
  });
  let stream = null;
  const close = async () => { try { stream && stream.getTracks().forEach((t) => t.stop()); } catch {} try { screen.orientation?.unlock?.(); } catch {} try { if (document.fullscreenElement) await document.exitFullscreen(); } catch {} root.remove(); };
  root.querySelector('.gc-x').onclick = close;
  root.querySelector('.gc-lib').onclick = async () => { await close(); fallback(); };
  root.querySelector('.gc-skip').onclick = async () => { await close(); ins.photoSkipped = true; ins.phase = 'weights'; App.dirty(); App.rerender(); window.scrollTo(0, 0); toast('Block photo skipped'); };
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }); }
  catch (e) { await close(); toast('Camera not allowed — choose from the library'); return fallback(); }
  const v = root.querySelector('video'); v.muted = true; v.setAttribute('playsinline', ''); v.srcObject = stream;
  /* flash = torch of the back camera, when the phone offers it */
  const track = stream.getVideoTracks()[0], fl = root.querySelector('.gc-fl'); let torch = false;
  const torchOk = () => { try { return !!track?.getCapabilities?.().torch; } catch { return false; } };
  const armFlash = () => { if (!torchOk()) { fl.textContent = 'No flash'; return; } fl.disabled = false; fl.textContent = '⚡ Flash off'; };
  fl.onclick = async () => { torch = !torch; try { await track.applyConstraints({ advanced: [{ torch }] }); fl.classList.toggle('on', torch); fl.textContent = torch ? '⚡ Flash on' : '⚡ Flash off'; } catch { torch = false; fl.textContent = 'No flash'; fl.disabled = true; } };
  setTimeout(armFlash, 600);
  v.addEventListener('playing', () => root.querySelector('.gc-wait')?.remove(), { once: true });
  try { await v.play(); } catch {}
  setTimeout(() => { if (root.isConnected && !v.videoWidth) { const w = root.querySelector('.gc-wait'); if (w) w.innerHTML = 'No camera image.<br>Close (✕) and use Library, or allow the camera for this site.'; } }, 6000);
  root.querySelector('.gc-shot').onclick = async () => {
    const vw = v.videoWidth, vh = v.videoHeight; if (!vw) return;
    /* VGA 640 × 480 = centre 4:3 crop of the camera image, exactly the preview box */
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
    const s2 = Math.max(640 / vw, 480 / vh); g.drawImage(v, (640 - vw * s2) / 2, (480 - vh * s2) / 2, vw * s2, vh * s2);
    /* category tags written on the photo */
    g.font = '700 17px system-ui, sans-serif'; g.textBaseline = 'middle';
    tags.filter((t) => pos[t.id]).forEach((t) => {
      const label = `${t.code} ${t.n}`, w = g.measureText(label).width + 18, h = 28, px = Math.max(2, Math.min(638 - w, pos[t.id].x * 640 - w / 2)), py = Math.max(2, Math.min(454, pos[t.id].y * 480 - h / 2));
      g.fillStyle = t.c; g.beginPath(); (g.roundRect ? g.roundRect(px, py, w, h, 6) : g.rect(px, py, w, h)); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.fillText(label, px + 8, py + h / 2 + 1);
    });
    g.fillStyle = 'rgba(15,42,92,.72)'; g.fillRect(0, 456, 640, 24); g.fillStyle = '#fff'; g.font = '600 13px system-ui, sans-serif'; g.textBaseline = 'alphabetic';
    g.fillText(`${lot.lotNumber || ''} · ${ins.type === 'defrost' ? 'Defrost' : 'Fresh'} · ${fdt(new Date().toISOString())} · good ${x.cnt.ok || 0} / ${x.all} fish`, 10, 473);
    ins.blockPhoto = c.toDataURL('image/jpeg', 0.82);
    ins.blockTags = tags.filter((t) => pos[t.id]).map((t) => ({ id: t.id, code: t.code, n: t.n, x: +pos[t.id].x.toFixed(3), y: +pos[t.id].y.toFixed(3) }));
    App.dirty(); await close(); App.rerender(); toast('Block photo saved');
  };
}
inspCss(); /* count-screen and microphone styles, injected so a stale app.css cannot break them */
