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
      return ins.phase === 'count' ? countView(lot, ins, st) : ins.phase === 'photo' ? photoView(lot, ins, st) : ins.phase === 'weights' ? weightsView(lot, ins, st) : ins.phase === 'final' ? finalView(lot, ins, st) : analysisView(lot, ins, st);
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
    if (Voice.on && !(insC && insC.phase === 'count' && (!isCounting(insC) || v.st.sp === 2))) Voice.stop(false);
    if (v.st.flashRec) { v.st.flashRec = false; const rb = $('.recbtn'); if (rb) { rb.classList.remove('strobe'); void rb.offsetWidth; rb.classList.add('strobe'); } }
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
        buttons: [['Start', 'istart', () => { const R = Modal.rec, ins = newInspection(lot, R.type); Object.assign(ins, { temp: num(R.temp), nBlocks: num(R.nBlocks) || 1, nw: R.type === 'defrost' ? null : num(R.nw), fw: R.type === 'defrost' ? num(R.fw) : null, weighN: Math.max(0, num(R.weighN) ?? 30), defrostStart: R.type === 'defrost' ? R.defrostStart || nowLocal() : null }); lot.inspections.push(ins); App.view.st.edit = lot.inspections.length - 1; Object.assign(App.view.st, { sp: 0, cat: 'ok', buf: '' }); closeModal(); App.dirty(); App.rerender(); window.scrollTo(0, 0); }, '']],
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
    icnext: (el) => { const st = App.view.st, ins = App.view.rec.inspections[st.edit]; if (!st.cat) return toast('Tap good or the defect first'); ins.fish.push({ s: 0, c: st.cat }); bump(); st.pulse = '.cbig'; App.dirty(); App.rerender(); },
    icdel: (el) => { const st = App.view.st, ins = App.view.rec.inspections[st.edit]; for (let i = ins.fish.length - 1; i >= 0; i--) if (ins.fish[i].s === 0 && ins.fish[i].c === st.cat && ins.fish[i].w == null) { ins.fish.splice(i, 1); bump(); st.pulse = '.cdel'; App.dirty(); App.rerender(); return; } toast('Nothing to remove for this criterion'); },
    ivoice: () => Voice.toggle(),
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
function bump(el) { if (navigator.vibrate) try { navigator.vibrate(15); } catch {} if (el?.animate) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); }
const INSP_CSS = `.insp.count .kp2 .keypad button{transition:transform .08s}.insp.count .kp2 .keypad button:active{transform:scale(.92)}
.insp.count .kp2 .keypad .enter{box-shadow:0 4px 0 #0B7A3B;transform:translateY(-2px)}.insp.count .kp2 .keypad .enter:active{box-shadow:0 1px 0 #0B7A3B;transform:translateY(1px) scale(.96)}
.cbig{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;border-radius:14px;background:#12A150;color:#fff;font:inherit;font-weight:800;font-size:22px;box-shadow:0 5px 0 #0B7A3B;cursor:pointer;transition:transform .08s,box-shadow .08s;min-height:96px}
.cbig small{font-size:13px;font-weight:600;opacity:.9}.cbig:active{transform:translateY(3px) scale(.97);box-shadow:0 1px 0 #0B7A3B}
.cdel{border:1.5px solid #E1E7F0;border-radius:12px;background:#fff;color:#BE123C;font:inherit;font-weight:700;font-size:15px;min-height:48px;cursor:pointer}.cdel:active{transform:scale(.96)}.cdel[disabled]{opacity:.4}
.vmic{border:0;border-radius:50%;width:38px;height:38px;flex:none;background:#E6EDF8;color:#2567CF;display:flex;align-items:center;justify-content:center;cursor:pointer;margin-left:6px}.vmic.on{background:#E11D48;color:#fff;animation:vpulse 1.2s infinite}
.insp.count .dval{display:flex!important;align-items:center;gap:8px!important}
.insp.count .dval .dv-l{flex:1 1 auto!important;min-width:0!important}.insp.count .dval .dv-l b{font-size:17px!important;line-height:1.2!important;white-space:normal!important;overflow:hidden;display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.insp.count .dval input{flex:0 0 104px!important;width:104px!important;height:50px!important;padding:2px 6px!important;text-align:right!important}
.insp.count .dval .unit{display:block!important;flex:none;font-size:20px!important;font-weight:800;color:#2567CF!important;margin-left:-2px}
.insp.count .dval .vmic{margin-left:2px;width:44px;height:44px}
.insp.count .dval input.vheard{border-color:#F59E0B!important;background:#FEF3C7!important;color:#92400E!important;animation:vheard .6s ease-out}
.insp.count .dval input.vinterim{color:#94A3B8!important;font-style:italic}
@keyframes vheard{0%{transform:scale(1)}30%{transform:scale(1.12)}100%{transform:scale(1)}}
.recbtn.strobe{animation:strobe 1.1s steps(1,end)}
@keyframes strobe{0%,20%,40%,60%{background:#FACC15;border-color:#F59E0B;box-shadow:0 0 0 4px rgba(250,204,21,.6)}10%,30%,50%,70%{background:#fff;box-shadow:none}80%,100%{background:#FEF9C3;box-shadow:0 0 0 2px rgba(245,158,11,.5)}}
@keyframes vpulse{0%{box-shadow:0 0 0 0 rgba(225,29,72,.5)}100%{box-shadow:0 0 0 12px rgba(225,29,72,0)}}`;
const inspWeighedCat = (ins, c) => (ins.fish || []).filter((f) => f.s === 0 && f.c === c && f.w != null).length;
/* voice input of the weights: say the grams, the fish is recorded with the selected criterion and the next one starts */
const Voice = {
  on: false, rec: null,
  ok: () => !!(window.SpeechRecognition || window.webkitSpeechRecognition),
  toggle() { this.on ? this.stop() : this.start(); },
  start() {
    if (!this.ok()) return alertBox('Voice input', 'Voice dictation is not available in this browser. Use Chrome on Android or Safari on iPhone, and allow the microphone.');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, r = new SR();
    r.lang = App.specs?.voiceLang || navigator.language || 'en-US'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) this.handle(t); else this.interim(t); } };
    r.onerror = (e) => { if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) { this.on = false; toast('Microphone not available'); App.rerender(); } };
    r.onend = () => { if (this.on && this.rec === r) { try { r.start(); } catch {} } };
    this.rec = r; this.on = true;
    try { r.start(); toast('Say each weight in grams, e.g. "72". Say "delete" to undo.'); } catch {}
    App.rerender();
  },
  stop(re = true) { this.on = false; const r = this.rec; this.rec = null; try { r?.stop(); } catch {} if (re && App.view) App.rerender(); },
  /* while speaking: show the digits heard so far, greyed, in the weight box */
  interim(t) { const n = (t.replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?/g) || []).pop(), i = $('#iwt'); if (n && i && !this.busy) { i.value = n; i.classList.add('vinterim'); } },
  busy: false, q: [],
  async play() {
    if (this.busy) return; this.busy = true;
    while (this.q.length) {
      const n = this.q.shift(), v = App.view, st = v?.st, lot = v?.rec, ins = lot?.inspections?.[st?.edit];
      if (!ins || ins.phase !== 'count' || (isCounting(ins) && st.sp !== 2)) { this.q = []; break; }
      /* 1 · show the heard weight in the blue box, highlighted */
      st.buf = n; const i = $('#iwt'); if (i) { i.value = n; i.classList.remove('vinterim', 'vheard'); void i.offsetWidth; i.classList.add('vheard'); }
      await new Promise((r) => setTimeout(r, 750));
      /* 2 · record it: the Records box strobes with the new fish */
      st.flashRec = true; recordFish(lot, ins, st);
      await new Promise((r) => setTimeout(r, 250));
    }
    this.busy = false;
    const v = App.view, ins = v?.rec?.inspections?.[v?.st?.edit];
    if (this.on && ins && isCounting(ins) && v.st.sp !== 2) { toast('Weighing done — voice input off'); this.stop(); }
  },
  handle(t) {
    const v = App.view, st = v?.st, lot = v?.rec, ins = lot?.inspections?.[st?.edit];
    if (!ins || ins.phase !== 'count' || (isCounting(ins) && st.sp !== 2)) { this.stop(); return; }
    const txt = t.toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
    if (/\b(delete|remove|undo|cancel|effacer|supprimer|annuler|hapus|borrar)\b/.test(txt)) {
      for (let i = ins.fish.length - 1; i >= 0; i--) if (ins.fish[i].w != null) { const f = ins.fish.splice(i, 1)[0]; toast(`Removed ${f.w} g`); App.dirty(); App.rerender(); return; }
      return;
    }
    const nums = txt.match(/\d+(?:\.\d+)?/g) || [];
    if (!nums.length) { toast(`Heard "${t}" — say a weight in grams`); return; }
    this.q.push(...nums); this.play();
  },
};
window.addEventListener('hashchange', () => { if (Voice.on) Voice.stop(false); });
function inspCss() { if (!document.getElementById('insp-css')) { const e = document.createElement('style'); e.id = 'insp-css'; e.textContent = INSP_CSS; document.head.appendChild(e); } }
function recordFish(lot, ins, st, fromInput) {
  const counting = isCounting(ins) && st.sp !== 2;
  if (counting) { toast('Count only now — tap good or a defect'); return; }
  const w = num(st.buf);
  if (st.sp === 0 && !st.cat) { toast('Tap good or the defect first'); return; }
  if (!(w >= 1 && w <= 2000)) { toast('Enter the weight in grams'); return; }
  const f = { s: st.sp, w }; if (st.sp === 0) f.c = st.cat; if (st.sp === 1 || st.sp === 3) f.n = spName(lot, st.sp);
  ins.fish.push(f); st.buf = ''; st.refocus = !!fromInput; bump();
  if (isCounting(ins) && weighedN(ins) === ins.weighN) toast(`${ins.weighN} fish weighed — now count only`);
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
  const cols = 5, rows = Math.ceil(tiles.length / cols), place = (j) => `grid-row:${rows - Math.floor(j / cols)};grid-column:${cols - (j % cols)}`;
  const bubbles = `<div class="ctiles">${tiles.map((d, j) => { const rej = d.k === 'ok' ? 0 : critSpec(d.k).rej; return `<div class="ct s-${sev(rej, d.k)} ${st.cat === d.k ? (sp === 0 ? 'sel' : 'sel dim') : ''}" style="${place(j)}"><button type="button" class="ct-b" aria-pressed="${st.cat === d.k}" aria-label="${esc(d.l)}" title="${esc(d.l)} · rejection ${fmt(rej, 0)}%" data-act="icat" data-k="${d.k}"><span class="ct-top"><b>${d.k === 'ok' ? 'OK' : SHORT[d.k] || ''}</b><em>${x.cnt[d.k] || 0}</em></span><img src="assets/icons/c-${d.k}.png" alt=""></button></div>`; }).join('')}</div>`;
  return `<div class="insp count">${inspHead(ins, i, `<span class="ih-n"><b>${x.all}</b> fish</span><button type="button" class="ih-w ${counting ? 'done' : ''}" data-act="iwn">⚖ ${ins.weighN === 0 ? 'skip' : ins.weighN >= 9999 ? `${wn}/all` : `${wn}/${ins.weighN}`}</button>`)}${strip}
    <div class="dval"><span class="dv-l"><small>${counting && sp !== 2 ? 'Counting' : 'Weight'}</small><b>${label}</b></span><input id="iwt" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="${counting && sp !== 2 ? '—' : '0'}" value="${esc(st.buf || '')}" ${counting && sp !== 2 ? 'disabled' : ''} aria-label="Weight"><span class="unit">g</span>${!counting || sp === 2 ? `<button type="button" class="vmic ${Voice.on ? 'on' : ''}" data-act="ivoice" aria-label="${Voice.on ? 'Stop voice input' : 'Dictate the weights'}" title="Dictate the weights (say the grams, the fish is recorded)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>` : ''}</div>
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
