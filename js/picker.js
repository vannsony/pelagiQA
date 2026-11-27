/* DENIS QA — Android-style date & time picker (opens on the current date/time) */
'use strict';
const DTP = (() => {
  let S = null; // {mode, d:Date, view:'hours'|'minutes'|'cal', calY, calM, onSet}
  const pad = (n) => String(n).padStart(2, '0');
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function parse(v, mode) {
    const d = new Date(); d.setSeconds(0, 0);
    if (!v) return d;
    if (mode === 'time') { const [h, m] = v.split(':').map(Number); d.setHours(h || 0, m || 0); return d; }
    const x = new Date(mode === 'date' ? v + 'T00:00' : v); return isNaN(x) ? d : x;
  }
  function out() {
    const d = S.d, D = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, T = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return S.mode === 'date' ? D : S.mode === 'time' ? T : `${D}T${T}`;
  }
  function open(o) {
    S = { mode: o.mode, d: parse(o.value, o.mode), onSet: o.onSet, label: o.label || '' };
    S.view = o.mode === 'date' ? 'cal' : 'hours';
    S.calY = S.d.getFullYear(); S.calM = S.d.getMonth();
    render();
  }
  function close() { $('#picker-root').innerHTML = ''; S = null; }
  function head() {
    const d = S.d;
    const date = `<button type="button" class="pk-date ${S.view === 'cal' ? 'on' : ''}" data-pk="cal">${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}</button>`;
    const time = `<div class="pk-time"><button type="button" class="${S.view === 'hours' ? 'on' : ''}" data-pk="hours">${pad(d.getHours())}</button>:<button type="button" class="${S.view === 'minutes' ? 'on' : ''}" data-pk="minutes">${pad(d.getMinutes())}</button></div>`;
    return `<div class="pk-head"><div class="pk-lbl">${esc(S.label)}</div>${S.mode !== 'time' ? date : ''}${S.mode !== 'date' ? time : ''}</div>`;
  }
  function dial() { return `<svg id="pk-dial" viewBox="0 0 260 260">${dialInner()}</svg><div class="pk-hint">${hint()}</div>`; }
  const hint = () => (S.view === 'hours' ? 'Tap or slide to the hour — outer ring 1–12, inner ring 13–00' : 'Slide to the exact minute');
  function dialInner() {
    const C = 130, R1 = 104, R2 = 68, cur = S.view === 'hours' ? S.d.getHours() : S.d.getMinutes();
    let labels = '', hand = '';
    const pos = (i, n, r) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
    if (S.view === 'hours') {
      for (let h = 0; h < 24; h++) {
        const inner = h === 0 || h > 12; const [x, y] = pos(h % 12, 12, inner ? R2 : R1);
        const on = h === cur;
        labels += `<circle cx="${x}" cy="${y}" r="19" class="${on ? 'pk-sel' : 'pk-dot'}"/><text x="${x}" y="${y + 5}" class="${inner ? 'pk-in' : 'pk-out'} ${on ? 'on' : ''}">${h === 0 ? '00' : h}</text>`;
      }
      const inner = cur === 0 || cur > 12; const [x, y] = pos(cur % 12, 12, inner ? R2 : R1);
      hand = `<line x1="${C}" y1="${C}" x2="${x}" y2="${y}" class="pk-hand"/><circle cx="${C}" cy="${C}" r="4" class="pk-c"/>`;
    } else {
      const [hx, hy] = pos(cur, 60, R1);
      hand = `<line x1="${C}" y1="${C}" x2="${hx}" y2="${hy}" class="pk-hand"/><circle cx="${C}" cy="${C}" r="4" class="pk-c"/><circle cx="${hx}" cy="${hy}" r="19" class="pk-sel"/>`;
      for (let m = 0; m < 60; m += 5) { const [x, y] = pos(m, 60, R1); labels += `<text x="${x}" y="${y + 5}" class="pk-out ${m === cur ? 'on' : ''}">${pad(m)}</text>`; }
      if (cur % 5) { labels += `<circle cx="${hx}" cy="${hy}" r="3" fill="#fff"/>`; }
    }
    return `<circle cx="${C}" cy="${C}" r="128" class="pk-face"/>${hand}${labels}`;
  }
  function refreshDial(svg) { svg.innerHTML = dialInner(); const h = $('#picker-root .pk-head'); if (h) h.outerHTML = head(); const t = $('#picker-root .pk-hint'); if (t) t.textContent = hint(); }
  function cal() {
    const y = S.calY, m = S.calM, first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    const t = new Date(), sel = S.d;
    let cells = ''; for (let i = 0; i < first; i++) cells += '<span></span>';
    for (let d = 1; d <= days; d++) {
      const isT = t.getFullYear() === y && t.getMonth() === m && t.getDate() === d, isS = sel.getFullYear() === y && sel.getMonth() === m && sel.getDate() === d;
      cells += `<button type="button" data-day="${d}" class="${isS ? 'sel' : ''} ${isT ? 'today' : ''}">${d}</button>`;
    }
    return `<div class="pk-cal"><div class="pk-mh"><button type="button" data-pk="pm" aria-label="Previous month">‹</button><b>${MONTHS[m]} ${y}</b><button type="button" data-pk="nm" aria-label="Next month">›</button></div>
      <div class="pk-wd">${DAYS.map((d) => `<span>${d[0]}</span>`).join('')}</div><div class="pk-days">${cells}</div>
      <div class="pk-quick"><button type="button" data-pk="d0">Today</button><button type="button" data-pk="d1">Yesterday</button><button type="button" data-pk="d2">2 days ago</button></div></div>`;
  }
  function render() {
    $('#picker-root').innerHTML = `<div class="backdrop pk-wrap" data-pk="bg"><div class="pk" role="dialog" aria-modal="true">${head()}<div class="pk-body">${S.view === 'cal' ? cal() : dial()}</div>
      <div class="pk-act"><button type="button" data-pk="now">Now</button><button type="button" data-pk="clear">Clear</button><span style="flex:1"></span><button type="button" data-pk="cancel">Cancel</button><button type="button" class="ok" data-pk="ok">OK</button></div></div></div>`;
    const svg = $('#pk-dial'); if (svg) bindDial(svg);
  }
  function bindDial(svg) {
    let dragging = false;
    const pick = (ev, final) => {
      const r = svg.getBoundingClientRect(); const x = (ev.clientX - r.left) * 260 / r.width - 130, y = (ev.clientY - r.top) * 260 / r.height - 130;
      const ang = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI), dist = Math.hypot(x, y);
      if (S.view === 'hours') { let h = Math.round(ang / (2 * Math.PI) * 12) % 12; const inner = dist < 86; if (inner) h = h === 0 ? 0 : h + 12; else h = h === 0 ? 12 : h; S.d.setHours(h); }
      else { const m = Math.round(ang / (2 * Math.PI) * 60) % 60; S.d.setMinutes(m); }
      if (final && S.view === 'hours') { S.view = 'minutes'; }
      refreshDial(svg);
    };
    svg.addEventListener('pointerdown', (e) => { dragging = true; try { svg.setPointerCapture(e.pointerId); } catch {} pick(e, false); });
    svg.addEventListener('pointermove', (e) => { if (dragging) pick(e, false); });
    svg.addEventListener('pointerup', (e) => { if (dragging) { dragging = false; pick(e, true); } });
  }
  document.addEventListener('click', (ev) => {
    if (!S || !ev.target.closest('#picker-root')) return;
    const b = ev.target.closest('[data-pk],[data-day]'); if (!b) return;
    ev.stopPropagation();
    const k = b.dataset.pk;
    if (b.dataset.day) { S.d.setFullYear(S.calY, S.calM, +b.dataset.day); if (S.mode === 'datetime') S.view = 'hours'; render(); return; }
    if (k === 'bg') { if (ev.target === b) close(); return; }
    if (k === 'cal' || k === 'hours' || k === 'minutes') { S.view = k; S.calY = S.d.getFullYear(); S.calM = S.d.getMonth(); render(); return; }
    if (k === 'pm' || k === 'nm') { S.calM += k === 'pm' ? -1 : 1; if (S.calM < 0) { S.calM = 11; S.calY--; } if (S.calM > 11) { S.calM = 0; S.calY++; } render(); return; }
    if (/^d\d$/.test(k)) { const t = new Date(); t.setDate(t.getDate() - +k[1]); S.d.setFullYear(t.getFullYear(), t.getMonth(), t.getDate()); S.calY = S.d.getFullYear(); S.calM = S.d.getMonth(); if (S.mode === 'datetime') S.view = 'hours'; render(); return; }
    if (k === 'now') { const n = new Date(); n.setSeconds(0, 0); S.d = n; S.calY = n.getFullYear(); S.calM = n.getMonth(); render(); return; }
    if (k === 'cancel') { close(); return; }
    if (k === 'clear') { const f = S.onSet; close(); f(null); return; }
    if (k === 'ok') { const v = out(), f = S.onSet; close(); f(v); }
  }, true);
  return { open, close };
})();

/* field button + action */
function dtDisplay(v, mode) { if (!v) return ''; if (mode === 'time') return v; if (mode === 'date') return fdate(v); return fdt(v); }
EditActions.dtp = (el) => {
  const inM = !!el.closest('#modal-root'); const tgt = inM ? Modal.rec : App.view.rec; const path = el.dataset.path;
  DTP.open({
    mode: el.dataset.mode, value: get(tgt, path), label: el.dataset.label || '',
    onSet: (v) => {
      set(tgt, path, v);
      if (inM) { Modal.onChange && Modal.onChange(path, v); Modal.refresh(); }
      else { App.view.onChange && App.view.onChange(path, v, el); App.dirty(); App.rerender(); }
    },
  });
};
