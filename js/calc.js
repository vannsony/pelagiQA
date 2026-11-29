/* DENIS QA — inspection calculation (from the Maison Denis calculation sheet)

   Inputs per inspection (all optional): IW invoice weight, NW net weight (fresh), FW frozen weight, NTW net thawed weight (kg)
   Settings (online specs): rejection value per criterion (% of the category that is unusable), border value,
                            default drip loss DL(def), default extra weight +/-W%(def)

   Method                       apply when                          share of each criterion
   Fresh   % pc/pc              only piece count recorded           pieces / total pieces (good + defects + other species)
   Defrost % pc/pc              only piece count recorded           pieces / total pieces
   Fresh   % w/w                category weights recorded           weight / NW
   Defrost % w/w                category weights recorded           weight / NTW
   (foreign matter only counts in w/w)

   UNUSABLE = Σ share × rejection value          USABLE = 1 − UNUSABLE
   DL (effective) = 1 − NTW / FW                 DL used = effective, else default
   EXTRA WEIGHT  fresh: NW / IW − 1   defrost: NTW / IW − 1   (default when missing)
   RECOVERY = USABLE × (1 − DL) × (1 + EXTRA)
   Pre-classified rejected when a criterion's share is above its border value. */
'use strict';

const CALC_KEYS = ['ok', 'hd', 'bb', 'lbb', 'soft', 'ox', 'ld', 'xs', 'mash', 'brk', 'fb', 'os', 'fm'];
const critSpec = (k) => { const s = App.specs.crit?.[k] || {}; const c = critOf(k) || {}; return { rej: num(s.rej) ?? c.rej ?? 100, border: s.border === '' ? null : num(s.border) ?? null }; };
/* colour of a criterion from its rejection value: 0 % green, small = pale amber, 100 % = deep red */
function rejColor(rej) {
  if (rej === null || rej === undefined) return '#8a96ab';
  if (rej <= 0) return '#12A150';
  const t = Math.max(0, Math.min(1, rej / 100)) ** 0.6;
  const A = [253, 216, 120], B = [240, 120, 60], C = [150, 18, 26];
  const mix = (p, q, u) => p.map((x, i) => Math.round(x + (q[i] - x) * u));
  const c = t < 0.5 ? mix(A, B, t / 0.5) : mix(B, C, (t - 0.5) / 0.5);
  return `rgb(${c.join(',')})`;
}
const rejInk = (rej) => (rej > 0 && rej < 45 ? '#3b2a00' : '#fff');

/* the 4 weights of an inspection (kg); older inspections kept NW/FW in "weight" and NTW in "defrosted" */
/* invoiced weight of one block = invoiced weight per unit ÷ blocks per unit (a 20 kg carton with 2 blocks → 10 kg / block) */
function lotBlockKg(lot) {
  const q = lot?.lotId?.quantity || {}, per = num(q.perUnit), b = Math.max(1, num(q.blocksPerUnit) || 1);
  return per ? per / b : null;
}
function inspW(ins, lot) {
  const D = ins.type === 'defrost', bk = lotBlockKg(lot);
  /* IW of the inspection = block invoiced weight (Lot ID) × blocks inspected; older inspections may hold their own IW */
  return { IW: num(ins.iw) ?? (bk ? bk * Math.max(1, num(ins.nBlocks) || 1) : null), NW: num(ins.nw ?? (D ? null : ins.weight)), FW: num(ins.fw ?? (D ? ins.weight : null)), NTW: num(ins.ntw ?? ins.defrosted) };
}
/* category weights in kg (older inspections stored grams in catW / spW) */
function inspKg(ins) {
  if (ins.catKg || ins.spKg || ins.fmKg != null) return { cat: ins.catKg || {}, sp: ins.spKg || {}, fm: num(ins.fmKg) };
  const g2kg = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => num(v) !== null).map(([k, v]) => [k, num(v) / 1000]));
  return { cat: g2kg(ins.catW), sp: g2kg(ins.spW), fm: null };
}

function inspCalc(lot, ins) {
  const x = inspStats(lot, ins), D = ins.type === 'defrost';
  const { IW, NW, FW, NTW } = inspW(ins, lot);
  const KG = inspKg(ins);
  const fmKgItems = x.fm.reduce((s, f) => s + (num(f.w) || 0), 0) / 1000;
  const kg = {};
  CALC_KEYS.forEach((k) => { kg[k] = k === 'os' ? (num(KG.sp[1]) ?? 0) + (num(KG.sp[3]) ?? 0) : k === 'fm' ? (KG.fm ?? (fmKgItems || null)) : num(KG.cat[k]); });
  const pcs = {}; CALC_KEYS.forEach((k) => { pcs[k] = k === 'os' ? (x.sp[1] || 0) + (x.sp[3] || 0) : k === 'fm' ? x.fm.length : x.cnt[k] || 0; });
  /* % w/w only when every criterion that has fish also has its weight; otherwise % pc/pc */
  const withFish = CALC_KEYS.filter((k) => k !== 'fm' && pcs[k] > 0);
  const hasW = withFish.length > 0 && withFish.every((k) => num(kg[k]) > 0);
  const partialW = !hasW && CALC_KEYS.some((k) => k !== 'fm' && num(kg[k]) > 0);
  const totPcs = CALC_KEYS.filter((k) => k !== 'fm').reduce((s, k) => s + pcs[k], 0);
  const method = hasW ? 'ww' : 'pc';
  const sumKg = CALC_KEYS.reduce((s, k) => s + (num(kg[k]) || 0), 0);
  const base = method === 'ww' ? (D ? NTW : NW) || sumKg : totPcs;
  const baseSrc = method === 'ww' ? ((D ? NTW : NW) ? (D ? 'NTW' : 'NW') : 'sum of category weights') : 'total pieces';
  const keys = CALC_KEYS.filter((k) => (k === 'fb' ? D || pcs.fb || kg.fb : true));
  const rows = keys.map((k) => {
    const c = critOf(k), sp = critSpec(k);
    const amount = method === 'ww' ? num(kg[k]) || 0 : k === 'fm' ? 0 : pcs[k];
    const share = base ? amount / base : null;
    return { k, code: c.code, l: c.l, pcs: pcs[k], kg: num(kg[k]), share: share === null ? null : share * 100, rej: sp.rej, border: sp.border,
      unusable: share === null ? null : share * sp.rej, over: sp.border !== null && share !== null && share * 100 > sp.border };
  });
  const unusable = base ? rows.reduce((s, r) => s + (r.unusable || 0), 0) : null;
  const dlEff = FW && NTW !== null ? (1 - NTW / FW) * 100 : null;
  const dl = dlEff ?? num(App.specs.dripDefault) ?? 3;
  const extraMeas = IW && (D ? NTW : NW) ? ((D ? NTW : NW) / IW - 1) * 100 : null;
  const extra = extraMeas ?? num(App.specs.extraDefault) ?? 3;
  const usable = unusable === null ? null : 100 - unusable;
  const recovery = usable === null ? null : usable * (1 - dl / 100) * (1 + extra / 100);
  return {
    method, partialW, methodLabel: `${D ? 'Defrost' : 'Fresh'} · % ${method === 'ww' ? 'w/w' : 'pc/pc'}`, base, baseSrc, totPcs, sumKg,
    IW, NW, FW, NTW, rows, unusable, usable, dl, dlEff, dlSrc: dlEff !== null ? 'measured' : 'default', extra, extraSrc: extraMeas !== null ? 'measured' : 'default', recovery,
    over: rows.filter((r) => r.over), preReject: rows.some((r) => r.over),
  };
}
/* the same calculation for the whole lot (average of the inspections that have fish) */
function lotCalc(lot) {
  const C = (lot.inspections || []).filter((i) => i.fish.length).map((i) => inspCalc(lot, i)).filter((c) => c.usable !== null);
  if (!C.length) return null;
  const A = (k) => avg(C.map((c) => c[k]).filter((v) => v !== null));
  return { n: C.length, usable: A('usable'), unusable: A('unusable'), dl: A('dl'), extra: A('extra'), recovery: A('recovery'), preReject: C.some((c) => c.preReject), over: [...new Set(C.flatMap((c) => c.over.map((r) => r.code)))] };
}

/* results block used in the inspection screen and the lot report */
function calcBlock(lot, ins) {
  const c = inspCalc(lot, ins);
  const kt = (l, v, cls, sub) => `<div class="kt ${cls || ''}"><small>${l}</small><b>${v}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
  const usRag = c.usable === null ? '' : c.usable >= 95 ? 'r-g' : c.usable >= 90 ? 'r-a' : 'r-r';
  const rows = c.rows.filter((r) => r.k === 'ok' || r.pcs || r.kg).map((r) => `<tr class="${r.over ? 'over' : ''}" title="${esc(r.l)}${r.over ? ` — above border value ${fmt(r.border, 0)}%` : ''}" ${r.over ? 'style="outline:2.5px solid #E11D48;outline-offset:-2px;background:#FFF1F2"' : ''}><td><span class="ccode" style="background:${critColor(r.k, r.rej)};color:${r.k === 'ok' ? '#fff' : critInk(r.k, r.rej)}">${r.code}</span></td>    <td class="num">${c.method === 'ww' ? (r.kg !== null ? fmt(r.kg, 3) : '–') : r.k === 'fm' ? '–' : r.pcs}</td><td class="num"><b>${r.share === null ? '–' : fmt(r.share, 1)}</b></td><td class="num muted">${fmt(r.rej, 0)}</td><td class="num">${r.unusable ? fmt(r.unusable, 2) : '–'}</td></tr>`).join('');
  const inp = [['IW', c.IW], ['NW', c.NW], ['FW', c.FW], ['NTW', c.NTW]].filter(([l, v]) => v !== null || l === 'IW' || (l === 'NW' ? ins.type !== 'defrost' : ins.type === 'defrost')).map(([l, v]) => `${l} <b>${v === null ? '–' : fmt(v, 2) + ' kg'}</b>`).join(' · ');
  return `${c.preReject ? `<div class="prerej">${ragBadge('r')} <b>Pre-classified rejected</b> — above border value: ${c.over.map((r) => `${r.code} ${fmt(r.share, 1)}% &gt; ${fmt(r.border, 0)}%`).join(', ')}</div>` : ''}
    <div class="ktiles">${kt('Usable', pct(c.usable, 1), usRag, `unusable ${pct(c.unusable, 1)}`)}${kt('Drip', pct(c.dl, 1), '', c.dlSrc)}${kt('Extra wt', `${c.extra >= 0 ? '+' : ''}${fmt(c.extra, 1)}%`, '', c.extraSrc)}${kt('Recovery', pct(c.recovery, 1), usRag, 'U×(1−DL)×(1+W)')}</div>
    <div class="kvline small"><span class="mtag">${c.methodLabel}</span>${c.partialW ? '<span class="muted">(weights incomplete → pieces)</span> ' : ''} base: ${c.method === 'ww' ? `${fmt(c.base, 3)} kg (${c.baseSrc})` : `${c.totPcs} pieces`} · ${inp}</div>
    <div class="tablewrap"><table class="t ctab"><thead><tr><th></th><th class="num">${c.method === 'ww' ? 'kg' : 'pcs'}</th><th class="num">%</th><th class="num">Rej.</th><th class="num">Unus.</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* ---------- lot defects consolidated over all inspections ----------
   w/w (category weights) is the reference; inspections counted in pieces only add their pc/pc share,
   each inspection weighted by its sample mass (NW / NTW, else IW, else pieces × average fish weight). */
function lotDefects(lot) {
  const C = (lot.inspections || []).filter((i) => i.fish.length).map((i) => [i, inspCalc(lot, i)]).filter(([, c]) => c.base);
  if (!C.length) return null;
  const mass = C.map(([i, c]) => { if (c.method === 'ww') return c.base; const w = inspStats(lot, i).wT.map(num).filter((v) => v !== null); return c.IW || (w.length ? c.totPcs * avg(w) / 1000 : null); });
  const useMass = mass.every((m) => m), wts = C.map(([, c], k) => (useMass ? mass[k] : c.totPcs)), W = sum(wts);
  const ww = C.filter(([, c]) => c.method === 'ww'), wwBase = sum(ww.map(([, c]) => c.base));
  const pcTot = sum(C.map(([, c]) => c.totPcs));
  const keys = CALC_KEYS.filter((k) => C.some(([, c]) => c.rows.some((r) => r.k === k)));
  const rows = keys.map((k) => {
    const cr = critOf(k), sp = critSpec(k);
    const R = (c) => c.rows.find((r) => r.k === k);
    const wwS = ww.length ? sum(ww.map(([, c]) => R(c)?.kg || 0)) / wwBase * 100 : null;
    const pcS = k === 'fm' ? null : pcTot ? sum(C.map(([, c]) => R(c)?.pcs || 0)) / pcTot * 100 : null;
    const cons = sum(C.map(([, c], n) => (R(c)?.share || 0) * wts[n])) / W;
    const impact = cons * sp.rej / 100;
    const ratio = sp.border ? cons / sp.border : null;
    const level = k === 'ok' ? 'good' : !cons ? 'none' : ratio !== null ? (ratio >= 1 ? 'over' : ratio >= 0.75 ? 'close' : 'ok') : impact >= 2 ? 'high' : impact >= 0.5 ? 'medium' : 'low';
    return { k, code: cr.code, l: cr.l, rej: sp.rej, border: sp.border, ww: wwS, pc: pcS, cons, impact, ratio, level };
  });
  return { n: C.length, nWW: ww.length, nPC: C.length - ww.length, basis: useMass ? 'sample mass' : 'pieces', rows };
}
