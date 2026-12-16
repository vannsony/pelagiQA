/* DENIS QA — core: storage, routing, binding, dialogs, shared widgets */
'use strict';
const APP_NAME = 'pelagiQA';
const APP_VERSION = 'v4.29';

/* ================= utilities ================= */
/* single-file build: images are embedded in window.ASSETS and swapped in after each render */
function fixAssets(root) { if (root && typeof zoneInitAll === 'function') zoneInitAll(root); if (!window.ASSETS || !root) return; root.querySelectorAll('img[src^="assets/"]').forEach((i) => { const d = window.ASSETS[i.getAttribute('src')]; if (d) i.src = d; }); }
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const sum = (a) => a.reduce((s, x) => s + (num(x) || 0), 0);
const avg = (a) => { const v = a.map(num).filter((x) => x !== null); return v.length ? sum(v) / v.length : null; };
const median = (a) => { const v = a.map(num).filter((x) => x !== null).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const stdev = (a) => { const v = a.map(num).filter((x) => x !== null); if (v.length < 2) return null; const m = sum(v) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)); };
const fmt = (v, d = 1, unit = '') => (v === null || v === undefined || !Number.isFinite(v)) ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + unit;
const pct = (v, d = 1) => fmt(v, d, '%');
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const set = (o, path, v) => { const ks = path.split('.'); let a = o; ks.slice(0, -1).forEach((k, i) => { if (a[k] == null || typeof a[k] !== 'object') a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const today = () => nowLocal().slice(0, 10);
const fdate = (s) => { if (!s) return '–'; const d = new Date(s); if (isNaN(d)) return esc(s); return d.toLocaleDateString('en-GB'); };
const fdt = (s) => { if (!s) return '–'; const d = new Date(s); if (isNaN(d)) return esc(s); return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
const hoursBetween = (a, b) => { if (!a || !b) return null; const h = (new Date(b) - new Date(a)) / 3600000; return Number.isFinite(h) && h >= 0 ? h : null; };
const fdur = (h) => h === null ? '–' : `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const initials = (u) => ((u?.firstName?.[0] || u?.username?.[0] || '?') + (u?.lastName?.[0] || '')).toUpperCase();
const fullName = (u) => u ? ([u.firstName, u.lastName].filter(Boolean).join(' ') || u.username) : '';

async function sha256(t) {
  try {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  } catch { // very old browsers / insecure context: simple fallback hash
    let h = 2166136261; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
  }
}

/* ================= icons ================= */
const I = {
  home: '<svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><path d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M3 18h18v-2H3zm0-5h18v-2H3zm0-7v2h18V6z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>',
  user: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm0 14.2a7.2 7.2 0 0 1-6-3.2c0-2 4-3.1 6-3.1s6 1.1 6 3.1a7.2 7.2 0 0 1-6 3.2z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M18 8h-1V6A5 5 0 0 0 7 6v2H6a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm3.1-9H8.9V6a3.1 3.1 0 0 1 6.2 0z"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.2 4H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.2L15 2zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/></svg>',
  comment: '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>',
  status: '<svg viewBox="0 0 24 24"><path d="M20 10h-3V8.9c1.7-.5 3-2 3-3.9h-3V4a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1H4c0 1.9 1.3 3.4 3 3.9V10H4c0 1.9 1.3 3.4 3 3.9V15H4c0 1.9 1.3 3.4 3 3.9V20a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1.1c1.7-.5 3-2 3-3.9h-3v-1.1c1.7-.5 3-2 3-3.9zm-8 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm0-5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm0-5a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>',
  report: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2V8zm2 16H8v-2h8zm0-4H8v-2h8zm-3-5V3.5L18.5 9z"/></svg>',
  del: '<svg viewBox="0 0 44 28"><path d="M14 0h28a2 2 0 0 1 2 2v24a2 2 0 0 1-2 2H14L0 14z"/><path d="m22 8 12 12m0-12L22 20" stroke="#fff" stroke-width="3"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.2 3.2.8-1.3-4.5-2.7z"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14zM7 11h5v5H7z"/></svg>',
  /* small pelagic with a thermoprobe in its back + camera badge */
  probe: '<svg viewBox="0 0 64 40"><path d="M3 24c8-9 21-12 35-8l10-7v23l-10-7c-14 4-27 2-35-1z" fill="#dce8fb" stroke="#173a7a" stroke-width="2.4" stroke-linejoin="round"/><circle cx="11" cy="21.5" r="2" fill="#173a7a"/><path d="M17 26c5 2 12 2 18 0" stroke="#173a7a" stroke-width="1.4" fill="none" opacity=".5"/><path d="M27 23 40 6" stroke="#c0322b" stroke-width="2.6" stroke-linecap="round"/><rect x="36" y="-1" width="11" height="8" rx="2" transform="rotate(38 41 3)" fill="#173a7a"/><text x="42" y="6" font-size="5" fill="#fff" text-anchor="middle" transform="rotate(38 41 3)">°C</text><circle cx="54" cy="31" r="8" fill="#173a7a"/><path d="M50.5 29h1.4l.9-1.2h2.4l.9 1.2h1.4v5h-7z" fill="#fff"/><circle cx="54" cy="31.4" r="1.4" fill="#173a7a"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-3a15.7 15.7 0 0 0-1.3-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.4 1.1-2.8 1.9-4zM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4zm.8 2h3a15.7 15.7 0 0 0 1.3 3.6A8 8 0 0 1 5.1 16zm3-8h-3a8 8 0 0 1 4.3-3.6C8.8 5.5 8.4 6.7 8.1 8zM12 20c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.4-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4zm.3 5.6c.6-1.1 1-2.3 1.3-3.6h3a8 8 0 0 1-4.3 3.6zm1.8-5.6a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4z"/></svg>',
};

/* ================= storage (IndexedDB with fallbacks) ================= */
const DB = (() => {
  const NAME = 'denis-qa', VER = 1, STORES = ['users', 'lots', 'inspections', 'cold', 'meta'];
  let idb = null, mode = 'idb';
  const mem = {}; STORES.forEach((s) => (mem[s] = {}));
  const lsKey = (s) => `denisqa:${s}`;
  function lsLoad(s) { try { return JSON.parse(localStorage.getItem(lsKey(s)) || '{}'); } catch { return {}; } }
  function lsSave(s, o) { try { localStorage.setItem(lsKey(s), JSON.stringify(o)); return true; } catch { return false; } }

  async function open() {
    try {
      if (!('indexedDB' in window)) throw 0;
      idb = await new Promise((res, rej) => {
        const r = indexedDB.open(NAME, VER);
        r.onupgradeneeded = () => STORES.forEach((s) => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    } catch {
      try { localStorage.setItem('denisqa:test', '1'); localStorage.removeItem('denisqa:test'); mode = 'ls'; } catch { mode = 'mem'; }
    }
    return mode;
  }
  const tx = (s, m, fn) => new Promise((res, rej) => { const t = idb.transaction(s, m); const st = t.objectStore(s); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); });
  return {
    open, get mode() { return mode; },
    async all(s) {
      if (mode === 'idb') return (await tx(s, 'readonly', (st) => st.getAll())) || [];
      return Object.values(mode === 'ls' ? lsLoad(s) : mem[s]);
    },
    async get(s, id) {
      if (mode === 'idb') return tx(s, 'readonly', (st) => st.get(id));
      return (mode === 'ls' ? lsLoad(s) : mem[s])[id];
    },
    async put(s, o) {
      if (mode === 'idb') return tx(s, 'readwrite', (st) => st.put(o));
      if (mode === 'ls') { const a = lsLoad(s); a[o.id] = o; if (!lsSave(s, a)) throw new Error('Storage full'); return; }
      mem[s][o.id] = o;
    },
    async del(s, id) {
      if (mode === 'idb') return tx(s, 'readwrite', (st) => st.delete(id));
      if (mode === 'ls') { const a = lsLoad(s); delete a[id]; lsSave(s, a); return; }
      delete mem[s][id];
    },
    async clear(s) {
      if (mode === 'idb') return tx(s, 'readwrite', (st) => st.clear());
      if (mode === 'ls') { lsSave(s, {}); return; }
      mem[s] = {};
    },
    STORES,
  };
})();

/* ================= reference data ================= */
const REF = {
  fishTypes: ['Sardine', 'Mackerel', 'Indian mackerel'],
  productTypes: ['WR', 'HG', 'HGT'],
  fishingTypes: ['Artisanal', 'Industrial'],
  fishingTechniques: ['Purse seining', 'Pelagic trawling', 'Set netting', 'Other'],
  unitTypes: ['Block', 'Tote', 'Carton', 'Other'],
  freezeTech: ['Blast freezing', 'Plate freezing', 'Vertical plate freezing', 'Horizontal plate freezing', 'Brine freezing', 'Shelf plate freezing', 'IQF', 'Other'],
  sizes: ['CLUB', 'JITNEY', 'SO & TOWER', 'TALL', 'BO', 'BUFFET DC', 'OCEAN RUN', 'GRADED'],
  grading: ['P', 'A', 'B', 'C', 'D', 'E'],
  packing: ['Cartons', 'Bags', 'Totes', 'Nude Blocks', 'Other'],
  issueTypes: ['Hole', 'Dirty', 'Foreign matter', 'Old label', 'Smell', 'Broken', 'Dent', 'Missing', 'Blood', 'Fat', 'Other'],
  issueSides: ['Interior', 'Exterior'],
  issueLocations: ['Left', 'Right', 'Top', 'Bottom', 'Front', 'Back'],
  thermoTypes: ['Analogic', 'Digital'],
  bundleTypes: ['Pallets', 'Totes', 'Slip sheets'],
  otherSpecies: ['Mackerel', 'Horse mackerel', 'Sardine', 'Sprat', 'Other species'],
  parasiteNames: ['Anisakis', 'Nematode', 'Copepode', 'Other'],
  // defects: key, label, icon, used in online QC (pcs) and/or thawing (g)
  defects: [
    { k: 'ox', l: 'Oxidized', ic: 'c-ox', thaw: 1 },
    { k: 'fm', l: 'Foreign matter', ic: 'c-fm', qc: 1, thaw: 1 },
    { k: 'fs', l: 'Foreign species', ic: 'c-os', qc: 1, thaw: 1 },
    { k: 'fb', l: 'Freezer burn', ic: 'c-fb', thaw: 1 },
    { k: 'hd', l: 'Heavy damage', ic: 'c-hd', qc: 1, thaw: 1 },
    { k: 'soft', l: 'Soft', ic: 'c-soft', qc: 1, thaw: 1 },
    { k: 'mash', l: 'Mashed', ic: 'c-mash', qc: 1, thaw: 1 },
    { k: 'brk', l: 'Broken', ic: 'c-brk', qc: 1, thaw: 1 },
    { k: 'bb', l: 'Broken belly', ic: 'c-bb', qc: 1, thaw: 1 },
    { k: 'lbb', l: 'Light broken belly', ic: 'c-lbb', qc: 1, thaw: 1 },
    { k: 'ld', l: 'Light damage', ic: 'c-ld', qc: 1, thaw: 1 },
    { k: 'xs', l: 'Small (XS)', ic: 'c-xs', qc: 1, thaw: 1 },
    { k: 'oc', l: 'Oblique cut', ic: 'f-oc', qc: 1, thaw: 1, cut: 1 },
    { k: 'tails', l: 'Tails', ic: 'f-tails', qc: 1, thaw: 1, cut: 1 },
    { k: 't1', l: 'Tail Ø <1cm', ic: 'f-t1', qc: 1, thaw: 1, cut: 1 },
    { k: 'gc', l: 'Gill cut', ic: 'f-gc', qc: 1, thaw: 1, cut: 1 },
    { k: 'fwg', l: 'Fish with guts', ic: 'f-fwg', qc: 1, thaw: 1, cut: 1 },
  ],
};

/* Container loading inspection is switched off for now: set cli to true (and load js/cli.js in index.html) to bring it back */
/* wait window with a progress bar, so a slow screen never looks frozen */
const BUSY_ROUTES = /^(lotreport-|lot-\w+-status$|qc-summary$)/;
const BUSY_LABEL = (r) => (/^lotreport-/.test(r) ? 'Preparing the lot report…' : /-status$/.test(r) ? 'Checking the lot data…' : 'Compiling the lots…');
const Busy = {
  on: false, p: 0, t: null, k: 0,
  el() {
    let e = document.getElementById('busy');
    if (!e) {
      e = document.createElement('div'); e.id = 'busy'; e.setAttribute('role', 'progressbar'); e.setAttribute('aria-valuemin', '0'); e.setAttribute('aria-valuemax', '100');
      e.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,42,92,.35);display:flex;align-items:center;justify-content:center;opacity:1';
      e.innerHTML = '<div style="background:#fff;border-radius:16px;padding:18px 20px;width:min(300px,80vw);box-shadow:0 10px 30px rgba(15,42,92,.3);font-family:inherit"><div class="busy-l" style="font-weight:700;color:#0F2A5C;font-size:15px;margin-bottom:10px"></div><div style="height:12px;border-radius:6px;background:#E6EDF8;overflow:hidden"><i class="busy-b" style="display:block;height:100%;width:0;background:#2567CF;border-radius:6px;transition:width .25s"></i></div><div class="busy-p" style="text-align:right;font-size:13px;font-weight:700;color:#2567CF;margin-top:6px">0%</div></div>';
      document.body.appendChild(e);
    }
    return e;
  },
  show(label = 'Please wait…') {
    const e = this.el(); this.k++; e.querySelector('.busy-l').textContent = label; this.on = true; this.p = 0; this.set(8);
    e.style.transition = 'none'; e.style.opacity = '1';
    clearInterval(this.t); this.t = setInterval(() => { if (this.p < 90) this.set(this.p + Math.max(1, (90 - this.p) / 12)); }, 120);
  },
  set(p) { if (!this.on) return; this.p = Math.max(this.p, Math.min(100, p)); const e = this.el(); e.querySelector('.busy-b').style.width = this.p + '%'; e.querySelector('.busy-p').textContent = Math.round(this.p) + '%'; e.setAttribute('aria-valuenow', Math.round(this.p)); },
  /* two animation frames: the window is really painted before the heavy work blocks the phone */
  frame: () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))),
  done() { if (!this.on) return; clearInterval(this.t); this.set(100); const e = this.el(), k = this.k; setTimeout(() => { if (k !== this.k) return; e.style.transition = 'opacity .15s'; e.style.opacity = '0'; this.on = false; setTimeout(() => { if (k === this.k && e.style.opacity === '0') e.remove(); }, 160); }, 180); },
  async run(label, fn) { this.show(label); await this.frame(); try { return await fn((p) => this.set(p)); } finally { this.done(); } },
};
(() => {
  const st = document.createElement('style');
  st.textContent = '.tap-down{filter:brightness(.88);transform:scale(.97);transition:none!important}.sheet .opts button.tap-down,.tabbar button.tap-down,.drawer button.tap-down{background:#DCE6F7!important}';
  document.head.appendChild(st);
  let el = null; const up = () => { if (el) { const e = el; el = null; setTimeout(() => e.classList.remove('tap-down'), 120); } };
  document.addEventListener('pointerdown', (e) => { const b = e.target.closest?.('button, [data-act], .btn, a'); if (b && !b.closest('.sigpad, .keypad')) { el = b; b.classList.add('tap-down'); } }, { passive: true });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => document.addEventListener(t, up, { passive: true }));
})();
/* keep the screen on while the app is open (setting "pq-awake", on by default) */
const Awake = {
  lock: null,
  want: () => localStorage.getItem('pq-awake') !== '0',
  async get() { if (!this.want() || !('wakeLock' in navigator) || document.hidden || (this.lock && !this.lock.released)) return; try { this.lock = await navigator.wakeLock.request('screen'); } catch {} },
  rel() { try { this.lock?.release(); } catch {} this.lock = null; },
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) Awake.get(); });
document.addEventListener('pointerdown', () => { if (!Awake.lock || Awake.lock.released) Awake.get(); }, { passive: true });
window.addEventListener('load', () => Awake.get());
const FEATURES = { cli: false, parasite: false, histamine: false, legacyQC: false, cutDefects: false, login: false, freezing: false, lotExtras: false, allocation: false }; /* legacyQC: old Distribution / Online QC / Defrost tabs (replaced by Inspection) */
/* ---------- inspection criteria (calculation sheet): code, icon, description, default rejection value (% of the category that is unusable) and border value (% above which the lot is pre-classified as rejected) ---------- */
const CRIT = [
 {
  "k": "ok",
  "code": "OK",
  "l": "Good fish",
  "d": "Fish in good physical condition, with intact bodies, firm flesh, natural skin color, and no significant signs of deterioration, oxidation, or mechanical damage.",
  "diff": "",
  "rej": 0,
  "border": null
 },
 {
  "k": "hd",
  "code": "HD",
  "l": "Heavy damage",
  "d": "Fish showing severe physical damage, such as extensive bruising, crushed bodies, torn flesh, missing parts, or major skin damage. The fish may have lost its original shape and structural integrity.",
  "diff": "Extensive physical damage affecting the fish's appearance and integrity.",
  "rej": 100,
  "border": null
 },
 {
  "k": "bb",
  "code": "BB",
  "l": "Broken belly",
  "d": "Fish with a ruptured or split abdominal area, exposing the internal organs or abdominal cavity. This may result from handling, pressure, processing, or deterioration of the belly tissue.",
  "diff": "More extensive rupture of the abdominal area.",
  "rej": 100,
  "border": 5.0
 },
 {
  "k": "lbb",
  "code": "LBB",
  "l": "Light broken belly",
  "d": "Fish with minor splitting or damage to the abdominal area. The belly is slightly opened or torn, but the damage is limited and most of the body remains intact.",
  "diff": "Small or partial rupture of the abdominal area.",
  "rej": 30.0,
  "border": 10.0
 },
 {
  "k": "soft",
  "code": "S",
  "l": "Soft",
  "d": "Fish with flesh that has lost its natural firmness and elasticity. When touched or pressed, the body feels unusually soft or mushy. This may indicate freshness loss, enzymatic degradation, or poor handling and temperature control.",
  "diff": "Loss of flesh firmness, rather than necessarily visible physical damage.",
  "rej": 100,
  "border": null
 },
 {
  "k": "ox",
  "code": "O2",
  "l": "Oxidized",
  "d": "Fish showing signs of oxidation, usually visible as yellowish, brownish, or reddish discoloration, particularly on the skin, belly, or flesh. Oxidation may cause rancid odors and flavors due to the deterioration of fish lipids.",
  "diff": "Chemical deterioration, mainly involving fat oxidation.",
  "rej": 100,
  "border": null
 },
 {
  "k": "ld",
  "code": "LD",
  "l": "Light damage",
  "d": "Fish with minor physical damage, such as small bruises, superficial cuts, slight skin abrasions, or limited deformation. The overall body structure remains mostly intact.",
  "diff": "Minor external physical damage; body remains intact.",
  "rej": 5.0,
  "border": 15.0
 },
 {
  "k": "xs",
  "code": "XS",
  "l": "Small (XS)",
  "d": "Fish weight below the weight range indicated for the lot.",
  "diff": "Only the size is out of range: the fish itself is in good condition (usable).",
  "rej": 0,
  "border": null
 },
 {
  "k": "mash",
  "code": "M",
  "l": "Mashed",
  "d": "Fish that have been crushed or compressed, resulting in a flattened, deformed, or shapeless appearance. The flesh may be broken down due to excessive pressure during harvesting, handling, transportation, or storage.",
  "diff": "Fish has been crushed or compressed and lost its original shape.",
  "rej": 100,
  "border": null
 },
 {
  "k": "brk",
  "code": "BRK",
  "l": "Broken",
  "d": "Fish with a broken body structure, such as a fractured backbone, separated body sections, or significant tears. Unlike a fish with minor damage, the fish has lost part of its structural integrity.",
  "diff": "Structural damage, such as a fractured or separated body.",
  "rej": 100,
  "border": null
 },
 {
  "k": "fb",
  "code": "FB",
  "l": "Freezer burn",
  "d": "Fish showing dehydration and surface damage caused by exposure to air during frozen storage. Typical signs include dry, whitish, pale, or discolored patches on the skin or flesh, often associated with prolonged or inadequate frozen storage or packaging.",
  "diff": "Physical dehydration and surface deterioration during frozen storage.",
  "rej": 100,
  "border": null
 },
 {
  "k": "os",
  "code": "OS",
  "l": "Other species",
  "d": "Fish belonging to species different from the target species being evaluated or purchased. These are considered species contamination or bycatch within the inspected lot.",
  "diff": "",
  "rej": 100,
  "border": null
 },
 {
  "k": "fm",
  "code": "FM",
  "l": "Foreign matter",
  "d": "Any unwanted material that is not fish or an accepted component of the raw material. Examples include plastic, ropes, wood, stones, metal, seaweed, sand, hooks, or other non-fish materials.",
  "diff": "",
  "rej": 100,
  "border": null
 }
];
const critOf = (k) => CRIT.find((c) => c.k === k);
/* colour of a criterion chip: green for good fish, yellow for usable criteria (rejection 0, e.g. XS), then by rejection value */
const critColor = (k, rej) => (k === 'ok' ? '#12A150' : rej <= 0 ? '#FACC15' : rejColor(rej));
const critInk = (k, rej) => (k === 'ok' ? '#fff' : rej <= 0 ? '#422006' : rejInk(rej));
/* memory of previous inputs for open text fields, proposed as buttons (not for lot numbers, comments, passwords…) */
const Hist = {
  NO: /^(lotNumber|lot|webhook|pw2?|username|email|phone|first|last|firstName|lastName|q|search)$|comment|conditions|desc|approval/i,
  ALIASN: { n: 'otherSpecies' },
  /* number fields that are recurrent: proposed as buttons too (with built-in values where useful) */
  NUM: /^(lotId\.quantity\.perUnit|roomT|fishT)$/, /* units, temperatures and weights of an inspection are one-time inputs: no buttons */
  BASE: { 'lotId.quantity.perUnit': ['10', '12', '12.5', '15', '20'] },
  data: null,
  ALIAS: { 'lotId.producer': 'producer', 'inspections.nw': 'nw', 'inspections.fw': 'fw', 'inspections.ntw': 'ntw', 'inspections.temp': 'temp' },
  key(path) { const k = path.replace(/\.\d+(?=\.|$)/g, ''); return this.ALIAS[k] || this.ALIASN[k] || k; },
  on(path) { return !this.NO.test(path.split('.').pop()) && !this.NO.test(path); },
  numOn(path) { return this.NUM.test(this.key(path)); },
  load() { if (!this.data) { try { this.data = JSON.parse(localStorage.getItem('dqa-hist') || '{}'); } catch { this.data = {}; } } return this.data; },
  save() { try { localStorage.setItem('dqa-hist', JSON.stringify(this.data)); } catch {} },
  /* custom values first (most recent first), then the built-in ones not already there */
  get(path) { const k = this.key(path), c = this.load()[k] || [], b = (this.BASE[k] || []).filter((x) => !c.some((y) => y.toLowerCase() === x.toLowerCase())); return [...c, ...b]; },
  custom(path, v) { return (this.load()[this.key(path)] || []).some((x) => x === v); },
  add(path, v) {
    v = String(v ?? '').trim(); if (!v || v.length > 60) return;
    const d = this.load(), k = this.key(path);
    if ((this.BASE[k] || []).includes(v)) return; /* built-in buttons are always there */
    d[k] = [v, ...(d[k] || []).filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 12);
    this.save();
  },
  remove(key, v) { const d = this.load(); d[key] = (d[key] || []).filter((x) => x !== v); this.save(); },
  chips(path, cur, all) {
    const k = this.key(path), list = (all ? this.get(path) : this.get(path).filter((x) => x !== String(cur ?? ''))).slice(0, all ? 12 : 8);
    return list.length ? `<div class="hchips">${list.map((x) => { const own = this.custom(path, x); return `<button type="button" class="${own ? 'own' : 'base'} ${all && x === String(cur ?? '') ? 'on' : ''}" data-act="hpick" data-val="${esc(x)}" ${own ? `data-hk="${esc(k)}"` : ''}>${esc(x)}</button>`; }).join('')}</div>` : '';
  },
  /* first start: learn from the lots and readings already on the phone */
  async seed() {
    if (Object.keys(this.load()).length) return;
    const lots = await DB.all('lots'), cold = await DB.all('cold');
    const add = (k, v) => v !== null && v !== undefined && v !== '' && this.add(k, v);
    [...lots].reverse().forEach((l) => { add('lotId.producer', l.lotId?.producer); add('lotId.boat', l.lotId?.boat); add('lotId.plant', l.lotId?.plant); add('lotId.quantity.perUnit', l.lotId?.quantity?.perUnit); });
    [...cold].reverse().forEach((r) => { add('producer', r.producer || r.company); add('room', r.room); add('location', r.location); });
  },
};
document.addEventListener('change', (e) => {
  const el = e.target; if (!el?.dataset?.hist) return;
  if (el.dataset.type === 'neg') { const n = num(el.value); if (n !== null) Hist.add(el.dataset.hist, String((el.dataset.sign === '1' ? 1 : -1) * Math.abs(n))); }
  else Hist.add(el.dataset.hist, el.value);
});
/* long press on a custom button → it turns red "Delete?", one tap deletes it, a tap elsewhere cancels */
(() => {
  let t = null, armed = null, swallow = false;
  const disarm = () => { if (armed) { armed.classList.remove('del'); armed.textContent = armed.dataset.val; armed = null; } };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('.hchips button[data-hk]');
    if (armed && b !== armed) disarm();
    if (!b || b === armed) return;
    clearTimeout(t); x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(() => { armed = b; swallow = true; b.classList.add('del'); b.textContent = `✕ Delete “${b.dataset.val}”?`; if (navigator.vibrate) try { navigator.vibrate(30); } catch {} }, 550);
  });
  let x0 = 0, y0 = 0;
  document.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 12) clearTimeout(t); }, true);
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => clearTimeout(t), true));
  document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('.hchips button')) e.preventDefault(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.hchips button');
    if (swallow && b === armed) { swallow = false; e.stopPropagation(); e.preventDefault(); return; } /* the click that ends the long press */
    if (b && b === armed) { e.stopPropagation(); e.preventDefault(); Hist.remove(b.dataset.hk, b.dataset.val); const row = b.parentNode; b.remove(); armed = null; if (!row.children.length) row.remove(); toast('Button deleted'); return; }
    swallow = false; disarm();
  }, true);
})();
/* cut-fish defects (oblique cut, gill cut, fish with guts, tails, tail Ø <1cm) are hidden while cutDefects is false */
const activeDefects = () => REF.defects.filter((d) => FEATURES.cutDefects || !d.cut);
/* access sections, as in "Access to sections" of the account management prototype */
const SECTIONS = [
  { k: 'newLot', l: 'New lot' }, { k: 'lotStatus', l: 'Lot status' }, { k: 'thawing', l: 'Defrost inspection' },
  { k: 'lotSummary', l: 'Lot summary' }, { k: 'allocation', l: 'Allocation' }, { k: 'weightCal', l: 'Weight calibration' },
  { k: 'coldChain', l: 'Cold chain storage' },
  { k: 'cli', l: 'Container loading inspection', cli: 1 }, { k: 'validation', l: 'Validation status', cli: 1 },
  { k: 'inspSummary', l: 'Inspection summary', cli: 1 }, { k: 'cicl', l: 'CICL report', cli: 1 },
].filter((s) => FEATURES.cli || !s.cli);

/* default online specs (values from the "Customization" screen of the prototype) */
function defaultSpecs() {
  const disc = {
    ox: [95, 1.5, null], fm: [0, 0, null], fs: [100, 0, null], fb: [100, 3, null], hd: [100, 3, null], soft: [100, 2, null],
    mash: [null, null, null], brk: [null, null, null], bb: [100, 3, 1], lbb: [40, 5, 1], ld: [0, 15, 15], oc: [80, 3, null], tails: [9, 10, null], t1: [5, 8, null], gc: [24, 3, null], fwg: [14, 5, null],
  };
  /* weight specs (g) per cut type — v2 */
  const sardine = () => ({ 'CLUB': { wmin: 30, wmax: 70 }, 'JITNEY': { wmin: 46, wmax: 75 }, 'SO & TOWER': { wmin: 55, wmax: 80 }, 'TALL': { wmin: 70, wmax: 120 }, 'BO': { wmin: 90, wmax: 135 }, 'BUFFET DC': { wmin: 120, wmax: 200 } });
  return {
    id: 'specs',
    minSetTemp: -25,
    netThawed: { std: 100, border: 98 }, dripLoss: { std: 3, border: 5 }, gutsWeight: { std: 3, border: 5 },
    discrepancies: Object.fromEntries(Object.entries(disc).map(([k, v]) => [k, { reject: v[0], hgt: v[1], wr: v[2] }])),
    sizes: { Sardine: sardine(), Mackerel: { 'MACKEREL': { wmin: 120, wmax: 450 } } }, sizesV: 2,
    fishTempMax: -18, coldV: 1,
    br: { ok: 4, good: 7, exc: 10 },
    crit: Object.fromEntries(CRIT.map((c) => [c.k, { rej: c.rej, border: c.border }])), dripDefault: 3, extraDefault: 3,
    inspWeighN: 30,
    /* report thresholds (visual management): std = in spec, border = warning limit */
    kpi: { score: { std: 4, border: 3 }, parasitePrev: { std: 10, border: 25 }, meatPrev: { std: 2, border: 5 }, histamine: { std: 100, border: 200 }, qcDefects: { std: 5, border: 10 }, inSize: { std: 90, border: 80 } },
  };
}
function mergeDefaults(d, s) { if (!s || typeof s !== 'object') return d; for (const k of Object.keys(d)) { if (s[k] === undefined) s[k] = d[k]; else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) mergeDefaults(d[k], s[k]); } return s; }

/* ================= app state ================= */
const App = {
  user: null, specs: null, view: null, routes: [], saveTimer: null, embedded: false,
  route(re, fn) { this.routes.push([re, fn]); },
  go(r) { if (location.hash.slice(1) === r) this.render(); else location.hash = r; },
  back(r) { this.go(r); },
  async render() {
    const r0 = location.hash.slice(1) || 'home', heavy = BUSY_ROUTES.test(r0);
    /* heavy screens (report, status, summary) get a wait window at once; any other screen only if it takes > 300 ms */
    const bt = heavy ? (Busy.on ? null : (Busy.show(BUSY_LABEL(r0)), null)) : Busy.on ? null : setTimeout(() => Busy.show('Loading…'), 300);
    if (heavy) await Busy.frame();
    try { return await this._render(); } finally { clearTimeout(bt); Busy.done(); }
  },
  async _render() {
    await this.flush(); /* save pending edits before the next screen reads the record */
    Busy.set(35); if (Busy.on) await Busy.frame();
    closeModal(); closePop(); document.getElementById('floatbar')?.remove();
    const r = location.hash.slice(1) || 'home';
    if (r !== this.cur) { this.prev = this.cur; this.cur = r; }
    if (!FEATURES.login && (r === 'login' || r === 'setup' || r === 'password')) { location.replace('#home'); return; }
    if (!this.user && r !== 'login' && r !== 'setup') { location.hash = 'login'; return; }
    for (const [re, fn] of this.routes) {
      const m = r.match(re);
      if (m) {
        try { const v = await fn(...m.slice(1)); Busy.set(65); if (Busy.on) await Busy.frame(); if (v) this.mount(v); }
        catch (e) { console.error(e); this.mount(errorView(e)); }
        return;
      }
    }
    this.go('home');
  },
  mount(v) {
    this.flush();
    this.view = v;
    const el = $('#app');
    const y = v.keepScroll ? window.scrollY : 0;
    el.innerHTML = v.render();
    fixAssets(el);
    if (v.after) v.after(el);
    this.calc();
    window.scrollTo(0, y);
  },
  rerender() { if (!this.view) return; const y = window.scrollY; const open = $$('details[data-k]').filter((d) => d.open).map((d) => d.dataset.k); $('#app').innerHTML = this.view.render(); fixAssets($('#app')); $$('details[data-k]').forEach((d) => { if (open.includes(d.dataset.k)) d.open = true; }); if (this.view.after) this.view.after($('#app')); this.calc(); window.scrollTo(0, y); },
  calc() {
    const v = this.view; if (!v || !v.calc) return;
    const out = v.calc() || {};
    for (const [k, val] of Object.entries(out)) $$(`[data-calc="${k}"]`).forEach((e) => { e.innerHTML = val; });
  },
  dirty() {
    const v = this.view; if (!v || !v.save) return;
    setSaveState('Saving…');
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 450);
  },
  async flush() {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer); this.saveTimer = null;
    const v = this.view; if (!v || !v.save) return;
    try { await v.save(); setSaveState('Saved'); } catch (e) { setSaveState('Not saved'); toast('Could not save: ' + e.message); }
  },
  can(section, w = false) {
    const u = this.user; if (!u) return false; if (u.admin) return true;
    const a = u.access?.[section]; return !!(a && (w ? a.write : a.read || a.write));
  },
};
function setSaveState(t) { $$('.savestate').forEach((e) => (e.textContent = t)); }
function errorView(e) { return { render: () => `<div class="screen"><div class="pad"><h3>Something went wrong</h3><p class="muted">${esc(e.message || e)}</p><button class="btn" data-act="go" data-to="home">Home</button></div></div>` }; }

/* ================= events (delegation) ================= */
const GlobalActions = {
  go: (el) => App.go(el.dataset.to),
  menu: (el) => openPop(el.dataset.menu),
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) { if (!ev.target.closest('.menu-pop')) closePop(); return; }
  if (el.closest('fieldset[disabled]') && !el.dataset.ro) return;
  const act = el.dataset.act;
  /* the modal panel itself (noop) must not swallow clicks: labels inside it open the camera / gallery */
  if (act === 'noop' || (act === 'bgclose' && ev.target !== el)) return;
  const inModal = el.closest('#modal-root');
  const h = (inModal && Modal.actions?.[act]) || App.view?.actions?.[act] || EditActions[act] || GlobalActions[act];
  if (h) { ev.preventDefault(); h(el, ev); }
});
function bindEvent(ev) {
  const el = ev.target; if (!el.dataset || !el.dataset.bind) return;
  const inModal = el.closest('#modal-root');
  const tgt = inModal ? Modal.rec : App.view?.rec;
  if (!tgt) return;
  let v;
  if (el.type === 'checkbox') v = el.checked;
  else if (el.dataset.type === 'neg') { const n = el.value === '' ? null : num(el.value); v = n === null ? null : (el.dataset.sign === '1' ? 1 : -1) * Math.abs(n); }
  else if (el.dataset.type === 'num' || el.type === 'number') v = el.value === '' ? null : num(el.value);
  else v = el.value;
  set(tgt, el.dataset.bind, v);
  if (inModal) { Modal.onChange && Modal.onChange(el.dataset.bind, v); Modal.calc && Modal.calc(Modal.rec); }
  else { App.view.onChange && App.view.onChange(el.dataset.bind, v, el); App.dirty(); App.calc(); }
}
document.addEventListener('input', bindEvent);
document.addEventListener('change', (ev) => { if (ev.target.type === 'checkbox' || ev.target.tagName === 'SELECT' || ev.target.type === 'radio') bindEvent(ev); if (ev.target.dataset?.rerender) App.rerender(); });
window.addEventListener('hashchange', () => App.render());
window.addEventListener('beforeunload', () => App.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) App.flush(); });

/* ================= field builders ================= */
const F = {
  text(path, label, rec, o = {}) {
    const v = get(rec, path) ?? '';
    const h = o.hist !== false && (o.num ? Hist.numOn(path) : Hist.on(path));
    const f = `<label class="f ${o.cls || ''}"><span>${esc(label)}${o.req ? ' *' : ''}</span><input ${o.type ? `type="${o.type}"` : ''} ${o.num ? 'inputmode="decimal" data-type="num"' : ''} data-bind="${path}" value="${esc(v)}" ${h ? `data-hist="${Hist.key(path)}"` : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.attrs || ''}></label>`;
    if (!h) return f;
    return `<div class="fh">${f}${Hist.chips(path, v, o.histAll)}${o.histAll && Hist.get(path).length ? '<p class="hint" style="margin:2px 0 0">Each new entry becomes a button. Hold a button to delete it.</p>' : ''}</div>`;
  },
  num(path, label, rec, o = {}) { return F.text(path, label, rec, { ...o, num: true }); },
  /* temperature that is normally below zero: the minus sign is already there (tap it to switch to +) */
  neg(path, label, rec, o = {}) {
    const v = num(get(rec, path)), pos = v !== null && v > 0;
    const h = Hist.numOn(path);
    return `${h ? '<div class="fh">' : ''}<label class="f negf ${o.cls || ''}"><span>${esc(label)}</span><div class="negw"><button type="button" class="sign" data-act="negflip" data-path="${path}" aria-label="Switch sign">${pos ? '+' : '−'}</button><input inputmode="decimal" ${h ? `data-hist="${Hist.key(path)}"` : ''} data-type="neg" data-sign="${pos ? 1 : -1}" data-bind="${path}" value="${v === null ? '' : Math.abs(v)}" placeholder="0" autocomplete="off"><em>${esc(o.unit || '°C')}</em></div></label>${h ? Hist.chips(path, v === null ? '' : String(v)) + '</div>' : ''}`;
  },
  pick(path, label, rec, mode, o = {}) {
    const v = get(rec, path);
    return `<div class="f ${o.cls || ''}"><span>${esc(label)}${o.req ? ' *' : ''}</span><button type="button" class="dtbtn ${v ? '' : 'empty'}" data-act="dtp" data-path="${path}" data-mode="${mode}" data-label="${esc(label)}">${v ? esc(dtDisplay(v, mode)) : 'Tap to set'}${mode === 'date' ? I.cal : I.clock}</button></div>`;
  },
  date(path, label, rec, o = {}) { return F.pick(path, label, rec, 'date', o); },
  dt(path, label, rec, o = {}) { return F.pick(path, label, rec, 'datetime', o); },
  time(path, label, rec, o = {}) { return F.pick(path, label, rec, 'time', o); },
  area(path, label, rec, o = {}) { return `<label class="f ${o.cls || ''}"><span>${esc(label)}</span><textarea data-bind="${path}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}>${esc(get(rec, path) ?? '')}</textarea></label>`; },
  select(path, label, rec, opts, o = {}) {
    const v = get(rec, path) ?? '';
    return `<label class="f ${o.cls || ''}"><span>${esc(label)}</span><select data-bind="${path}" ${o.rerender ? 'data-rerender="1"' : ''}><option value="">—</option>${opts.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
  },
  /* multiple choice as big buttons (faster than a drop-down) */
  choice(path, label, rec, opts, o = {}) {
    const v = get(rec, path);
    return `<div class="f ${o.cls || ''}"><span>${esc(label)}</span><div class="chips choice">${opts.map((x) => `<button type="button" class="chip ${x === v ? 'on' : ''}" data-act="setv" data-path="${path}" data-val="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`;
  },
  check(path, label, rec, o = {}) { return `<label class="toggle ${o.cls || ''}"><input type="checkbox" data-bind="${path}" ${get(rec, path) ? 'checked' : ''} ${o.rerender ? 'data-rerender="1"' : ''}><span>${esc(label)}</span></label>`; },
  /* segmented yes/no or options; clicking sets value and rerenders */
  seg(path, rec, opts, o = {}) {
    const v = get(rec, path);
    /* o.colors: colour of the selected button per value (inline, e.g. non-conformance: yes = red, no = green) */
    return `<div class="seg">${opts.map(([val, lab]) => { const on = String(v) === String(val), c = on && o.colors?.[val]; return `<button type="button" class="${on ? 'on' : ''}" ${c ? `style="background:${c}!important;color:#fff!important"` : ''} data-act="setv" data-path="${path}" data-val="${esc(val)}">${esc(lab)}</button>`; }).join('')}</div>`;
  },
  yesno(path, rec) { return F.seg(path, rec, [['yes', 'Yes'], ['no', 'No']]); },
  status(path, rec) {
    const v = get(rec, path);
    return `<div class="chips">${[['accepted', 'Accepted', 'acc'], ['rejected', 'Rejected', 'rej'], ['conditional', 'Conditionally accepted', 'con']].map(([k, l, c]) => `<button type="button" class="chip st-${c} ${v === k ? 'on' : ''}" data-act="setv" data-path="${path}" data-val="${k}">${l}</button>`).join('')}</div>`;
  },
  photo(path, rec, label = '', o = {}) {
    const v = get(rec, path);
    const id = 'ph' + uid();
    /* two ways in: the camera opens straight away (capture), the library opens the gallery / files */
    const cam = typeof LI !== 'undefined' ? LI.camera : I.camera, lib = typeof LI !== 'undefined' ? LI.image : '';
    const body = v
      ? `<div class="thumb" style="background-image:url(${v})" data-act="viewphoto" data-src="${path}"><button type="button" data-act="rmphoto" data-path="${path}" aria-label="Remove photo">×</button></div>`
      : `<label class="pbtn cam" for="${id}c">${o.icon ? `<span class="pi">${o.icon}</span>` : cam}<span>Camera</span></label><input id="${id}c" type="file" accept="image/*" capture="environment" data-photo="${path}"><label class="pbtn lib" for="${id}l">${lib}<span>Library</span></label><input id="${id}l" type="file" accept="image/*" data-photo="${path}">`;
    return `<div class="photo ${o.icon ? 'probe' : ''}">${label ? `<span class="small muted plab">${esc(label)}</span>` : ''}${body}</div>`;
  },
};
const sec = (k, title, body, open = true, extra = '') => `<details class="sec" data-k="${k}" ${open ? 'open' : ''}><summary><span>${esc(title)}</span>${extra ? `<span class="sum-x">${extra}</span>` : ''}</summary><div class="body">${body}</div></details>`;

/* common view actions mixed into editable views */
const EditActions = {
  setv(el) { const tgt = el.closest('#modal-root') ? Modal.rec : App.view.rec; const raw = el.dataset.val; let v = raw; if (raw === 'true') v = true; else if (raw === 'false') v = false; else if (/^-?\d+(\.\d+)?$/.test(raw)) v = Number(raw); if (get(tgt, el.dataset.path) === v && el.dataset.toggle) v = null; set(tgt, el.dataset.path, v); if (el.closest('#modal-root')) { Modal.refresh(); } else { App.view.onChange && App.view.onChange(el.dataset.path, v, el); App.dirty(); App.rerender(); } },
  negflip(el) { const inM = el.closest('#modal-root'); const tgt = inM ? Modal.rec : App.view.rec; const i = el.parentNode.querySelector('input'); const sg = i.dataset.sign === '1' ? -1 : 1; i.dataset.sign = String(sg); el.textContent = sg > 0 ? '+' : '−'; const n = num(i.value); set(tgt, el.dataset.path, n === null ? null : sg * Math.abs(n)); if (inM) Modal.calc && Modal.calc(Modal.rec); else { App.dirty(); App.calc(); } },
  hpick(el) { const i = el.closest('.fh').querySelector('input'); if (i.dataset.type === 'neg') { const n = num(el.dataset.val); i.dataset.sign = n > 0 ? '1' : '-1'; const sg = i.parentNode.querySelector('.sign'); if (sg) sg.textContent = n > 0 ? '+' : '−'; i.value = Math.abs(n); } else i.value = el.dataset.val; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); el.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); },
  rmphoto(el, ev) { ev.stopPropagation(); const inM = el.closest('#modal-root'); const tgt = inM ? Modal.rec : App.view.rec; set(tgt, el.dataset.path, null); if (inM) Modal.refresh(); else { App.dirty(); App.rerender(); } },
  viewphoto(el) { const inM = el.closest('#modal-root'); const tgt = inM ? Modal.rec : App.view.rec; const src = get(tgt, el.dataset.src); if (!src || inM) return; openModal({ title: 'Photo', body: () => `<img src="${src}" style="width:100%;border-radius:6px">`, buttons: [['Close', 'close']] }); },
};
document.addEventListener('change', async (ev) => {
  const el = ev.target; if (!el.dataset?.photo || !el.files?.[0]) return;
  try {
    const data = await compressImage(el.files[0]);
    const inM = el.closest('#modal-root'); const tgt = inM ? Modal.rec : App.view.rec;
    set(tgt, el.dataset.photo, data);
    if (inM) Modal.refresh(); else { App.dirty(); App.rerender(); }
  } catch (e) { toast('Could not read the photo'); }
});
/* every photo is stored at VGA size: fits 640 × 480 (480 × 640 for portrait) */
function compressImage(file, max = 640, q = 0.8) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height), (max * 0.75) / Math.min(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; img.onerror = rej; img.src = r.result; };
    r.onerror = rej; r.readAsDataURL(file);
  });
}

/* ================= modal / sheet / popup / toast ================= */
const Modal = { rec: null, actions: null, opts: null, refresh() { if (!this.opts) return; const m = $('#modal-root .modal-body'); if (m) m.innerHTML = this.opts.body(this.rec); if (this.opts.calc) this.opts.calc(this.rec); } };
function openModal(o) {
  Modal.opts = o; Modal.rec = o.rec || {}; Modal.onChange = o.onChange; Modal.calc = o.calc;
  Modal.actions = { ...EditActions, close: () => closeModal(), ...(o.actions || {}) };
  (o.buttons || []).forEach(([, act, fn]) => { if (fn) Modal.actions[act] = fn; });
  $('#modal-root').innerHTML = `<div class="backdrop" data-act="${o.dismiss === false ? 'noop' : 'bgclose'}"><div class="modal ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" data-act="noop"><h3><span>${o.title || ''}</span>${o.dismiss === false ? '' : `<button class="iconbtn" style="color:var(--blue)" data-act="close" aria-label="Close">${I.close}</button>`}</h3><div class="modal-body">${o.body(Modal.rec)}</div><div class="actions">${(o.buttons || []).map(([l, act, , cls]) => `<button class="btn ${cls === undefined ? 'light' : cls}" data-act="${act}">${l}</button>`).join('')}</div></div></div>`;
  Modal.actions.noop = () => {}; Modal.actions.bgclose = (el, ev) => { if (ev.target === el) closeModal(); };
  if (o.calc) o.calc(Modal.rec);
  const f = $('#modal-root input:not([type=file]):not([type=checkbox]), #modal-root select, #modal-root textarea'); if (f && o.focus !== false) setTimeout(() => f.focus(), 60);
}
function closeModal() { $('#modal-root').innerHTML = ''; Modal.opts = null; }
function confirmBox(msg, okLabel = 'OK', danger = false) {
  return new Promise((res) => openModal({ title: 'Please confirm', body: () => `<p>${msg}</p>`, focus: false, buttons: [['Cancel', 'cno', () => { closeModal(); res(false); }], [okLabel, 'cyes', () => { closeModal(); res(true); }, danger ? 'danger' : '']] }));
}
function alertBox(title, msg) { return new Promise((res) => openModal({ title, body: () => `<p>${msg}</p>`, focus: false, buttons: [['OK', 'aok', () => { closeModal(); res(); }, '']] })); }
function promptBox(title, label, val = '', o = {}) {
  return new Promise((res) => openModal({ title, rec: { v: val }, body: (r) => `<label class="f"><span>${esc(label)}</span><input data-bind="v" value="${esc(r.v ?? '')}" ${o.num ? 'inputmode="decimal" data-type="num"' : ''} ${o.type ? `type="${o.type}"` : ''}></label>`, buttons: [['Cancel', 'pno', () => { closeModal(); res(null); }], ['OK', 'pyes', () => { const v = Modal.rec.v; closeModal(); res(v); }, '']] }));
}
function openSheet(items) {
  Modal.opts = { body: () => '' }; Modal.actions = { close: closeModal, bgclose: (el, ev) => { if (ev.target === el) closeModal(); }, noop() {} };
  items.forEach((it, i) => (Modal.actions['s' + i] = async () => { if (it.busy) { Busy.show(it.busy); closeModal(); await Busy.frame(); } else closeModal(); it.fn(); }));
  $('#modal-root').innerHTML = `<div class="backdrop sheet-wrap" data-act="bgclose"><div class="sheet" data-act="noop"><div class="opts">${items.map((it, i) => `<button data-act="s${i}"><span class="ic" style="background:${it.color}">${it.icon}</span>${esc(it.label)}</button>`).join('')}</div><button class="cancel" data-act="close">Cancel</button></div></div>`;
}
function openDrawer(title, items, current) {
  Modal.opts = { body: () => '' }; Modal.actions = { close: closeModal, bgclose: (el, ev) => { if (ev.target === el) closeModal(); }, noop() {} };
  items.forEach((it, i) => (Modal.actions['d' + i] = () => { closeModal(); it.fn(); }));
  $('#modal-root').innerHTML = `<div class="backdrop drawer-wrap" data-act="bgclose"><div class="drawer" data-act="noop"><h4>${esc(title)}</h4>${items.map((it, i) => it.sep ? '<hr>' : `<button data-act="d${i}" class="${current === i ? 'on' : ''}">${it.n ? `<span class="n">${it.n}</span>` : ''}${esc(it.label)}</button>`).join('')}</div></div>`;
}
let popItems = [];
function openPop(items) {
  closePop(); popItems = items;
  const d = document.createElement('div'); d.className = 'menu-pop'; d.id = 'pop';
  d.innerHTML = items.map((it, i) => it.sep ? '<hr>' : `<button data-pop="${i}">${esc(it.label)}</button>`).join('');
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-pop]'); if (b) { closePop(); popItems[+b.dataset.pop].fn(); } });
  document.body.appendChild(d);
  setTimeout(() => document.addEventListener('click', closePopOutside, { once: true }), 0);
}
function closePopOutside(e) { if (!e.target.closest('.menu-pop')) closePop(); }
function closePop() { $('#pop')?.remove(); }
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

/* ================= layout helpers ================= */
/* topbar(): see ui.js */
function searchbar(ph, val, act = 'search') { return `<div class="searchbar">${I.search}<input type="search" placeholder="${esc(ph)}" value="${esc(val || '')}" data-search="${act}"></div>`; }
document.addEventListener('input', (ev) => { const a = ev.target.dataset?.search; if (a && App.view?.onSearch) { App.view.onSearch(ev.target.value); } });

/* sortable/filterable table */
function sortRows(rows, key, dir) { if (!key) return rows; return [...rows].sort((a, b) => { const x = a[key], y = b[key]; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * dir; }); }
function th(label, key, st, cls = '') { const on = st.sort === key; return `<th class="sortable ${cls}" data-act="sort" data-key="${key}">${label}<span class="arrow">${on ? (st.dir > 0 ? '▲' : '▼') : '⇅'}</span></th>`; }

/* ================= file export (works when hosted; falls back to copy) ================= */
function downloadText(name, text, type = 'application/json') {
  try {
    const b = new Blob([text], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    if (App.embedded) copyFallback(name, text);
  } catch { copyFallback(name, text); }
}
function copyFallback(name, text) {
  openModal({ title: 'Copy data', wide: true, focus: false, body: () => `<p class="small muted">Downloads are blocked in this preview. Copy the content below and save it as <b>${esc(name)}</b>.</p><textarea style="width:100%;height:240px;font-size:11px" readonly>${esc(text.slice(0, 2_000_000))}</textarea>`, buttons: [['Copy', 'cp', async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Select the text and copy it manually'); } }, ''], ['Close', 'close']] });
}
function printPage() { try { window.print(); } catch { toast('Printing is not available here — open the app in a browser tab'); } if (App.embedded) toast('Printing is blocked in this preview; it works once the app is hosted'); }
function csv(rows) { return rows.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n'); }

/* ================= auth ================= */
const Auth = {
  async login(username, password) {
    const users = await DB.all('users');
    const u = users.find((x) => (x.username || '').toLowerCase() === username.trim().toLowerCase() || (x.email || '').toLowerCase() === username.trim().toLowerCase());
    if (!u || u.disabled) return null;
    if (u.passHash !== await sha256(u.id + ':' + password)) return null;
    u.connections = [...(u.connections || []), new Date().toISOString()].slice(-100);
    await DB.put('users', u);
    return u;
  },
  async setPassword(u, pw) { u.passHash = await sha256(u.id + ':' + pw); u.mustChange = false; await DB.put('users', u); },
  start(u) { App.user = u; try { sessionStorage.setItem('denisqa:uid', u.id); localStorage.setItem('denisqa:uid', u.id); } catch {} },
  async restore() { let id; try { id = localStorage.getItem('denisqa:uid'); } catch {} if (!id) return null; const u = await DB.get('users', id); if (u && !u.disabled && !u.mustChange) App.user = u; return App.user; },
  logout() { App.flush(); App.user = null; try { localStorage.removeItem('denisqa:uid'); sessionStorage.removeItem('denisqa:uid'); } catch {} App.go('login'); },
};
function genPassword() { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; let s = ''; const r = new Uint32Array(10); (crypto.getRandomValues ? crypto.getRandomValues(r) : r.forEach((_, i) => (r[i] = Math.random() * 1e9))); r.forEach((x) => (s += c[x % c.length])); return s; }

async function loadSpecs() {
  const stored = await DB.get('meta', 'specs');
  if (stored && !stored.coldV) { stored.fishTempMax = -18; stored.coldV = 1; } /* cold room benchmark */
  if (stored && stored.sizesV !== 2) { stored.sizes = defaultSpecs().sizes; stored.sizesV = 2; } /* weight-only size specs replace the old weight & length table */
  App.specs = mergeDefaults(defaultSpecs(), stored); return App.specs;
}
/* allocation names used before the v2 specs */
const SIZE_ALIAS = { 'TOWER': 'SO & TOWER', 'S/O': 'SO & TOWER', 'B/O': 'BO', 'BUFFET': 'BUFFET DC', '1/4 CLUB': 'CLUB' };
async function saveSpecs() { await DB.put('meta', App.specs); }

/* fresh fish temperature: blue at 2 °C and below, gradient to red at 10 °C and above */
function chillColor(t) {
  if (t === null || t === undefined) return '';
  const f = Math.max(0, Math.min(1, (t - 2) / 8));
  const a = [31, 111, 209], b = [208, 49, 45];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * f)).join(',')})`;
}
/* colour scale for frozen product temperatures */
function tempColor(t) {
  if (t === null || t === undefined) return '#d6d6d6';
  const lim = App.specs?.fishTempMax ?? -18;
  if (t > lim + 2) return '#e0201f';
  if (t > lim) return '#a14560';
  if (t > lim - 2) return '#68618a';
  if (t > lim - 4) return '#4a76a8';
  return '#1a9ad6';
}
