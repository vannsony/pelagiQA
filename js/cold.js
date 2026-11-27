/* DENIS QA — Cold chain storage (v3.5: producer, cold store ID, location; full-screen entry saved as you type) */
'use strict';

const coldProducer = (r) => r.producer || r.company || '';
const coldKey = (r) => `${coldProducer(r) || '?'} · ${r.room || '?'}`;
const coldRag = (t) => { const lim = App.specs.fishTempMax; const v = num(t); return v === null ? null : v <= lim ? 'g' : v <= lim + 2 ? 'a' : 'r'; };
const tChip = (l, t) => { const v = num(t), g = coldRag(t); return `<span class="tchip ${g ? 'r-' + g : ''}"><small>${l}</small>${v === null ? '–' : fmt(v, 1)}<i>°C</i></span>`; };

/* ---------- list + dashboard ---------- */
App.route(/^cold$/, async () => {
  if (!App.can('coldChain')) { toast('No access to cold chain storage'); App.go('home'); return; }
  const canW = App.can('coldChain', true);
  const all = (await DB.all('cold')).filter((r) => !(r.isNew && num(r.roomT) === null && num(r.fishT) === null && !r.photo && !r.comment)).sort((a, b) => (b.dt || '').localeCompare(a.dt || ''));
  const st = (App._ccState = App._ccState || { q: '', view: 'list' });
  const lim = App.specs.fishTempMax;
  return {
    render() {
      const q = st.q.toLowerCase();
      const rows = all.filter((r) => !q || [r.userName, coldProducer(r), r.room, r.location, r.lot].join(' ').toLowerCase().includes(q));
      const toggle = `<div class="vfilters">${F.seg('view', st, [['list', 'Readings'], ['dash', 'Dashboard']]).replace(/data-act="setv"/g, 'data-act="ccview"')}</div>`;
      let body;
      if (st.view === 'dash') {
        const fish = rows.filter((r) => num(r.fishT) !== null), out = fish.filter((r) => num(r.fishT) > lim);
        const keys = [...new Set(rows.map(coldKey))];
        const latest = keys.map((k) => rows.find((r) => coldKey(r) === k));
        const outPct = fish.length ? out.length / fish.length * 100 : null;
        body = `<div class="vtiles">${Charts.tile('Readings', String(rows.length), null, `${keys.length} cold store(s)`)}${Charts.tile(`Fish above ${lim} °C`, pct(outPct, 0), outPct === null ? null : outPct === 0 ? 'g' : outPct <= 10 ? 'a' : 'r', `${out.length}/${fish.length}`)}</div>
        <h3 class="h3">Latest reading per cold store</h3><div class="list">${latest.map((r) => row(r)).join('')}</div>
        ${keys.map((k, i) => { const pts = rows.filter((r) => coldKey(r) === k && num(r.fishT) !== null).reverse(); return pts.length > 1 ? sec('ccr' + i, `Fish T — ${k}`, Charts.line(pts.map((r) => ({ x: fdate(r.dt).slice(0, 5), tip: fdt(r.dt), y: num(r.fishT), rag: coldRag(r.fishT) })), { unit: ' °C', zero: false, refs: [{ v: lim, s: 'r', l: `${lim}°C` }] }), i < 2) : ''; }).join('')}`;
      } else {
        body = `<div class="list">${rows.map((r) => row(r)).join('') || '<p class="muted center pad">No reading yet</p>'}</div>
        <div class="legend pad"><span>${ragBadge('g')} ≤ ${lim} °C</span><span>${ragBadge('a')} up to ${lim + 2} °C</span><span>${ragBadge('r')} warmer</span></div>`;
      }
      return `<div class="screen">${topbar('Cold storage', { more: 'ccmore' })}${searchbar('Search producer, cold store, location…', st.q)}${toggle}${body}
        <div style="height:96px"></div>${canW ? `<div class="dock"><button class="btn block big" data-act="ccnew">${LI.plus} New reading</button></div>` : ''}</div>`;
    },
    onSearch: (q) => { st.q = q; const pos = $('[data-search]').selectionStart; App.rerender(); const i = $('[data-search]'); i.focus(); i.setSelectionRange(pos, pos); },
    actions: {
      ccview: (el) => { st.view = el.dataset.val; App.rerender(); },
      ccnew: async () => {
        const last = all.find((r) => r.userId === App.user.id) || all[0] || {};
        const r = { id: uid(), isNew: true, userId: App.user.id, userName: fullName(App.user), producer: coldProducer(last), room: last.room || '', location: last.location || '', dt: nowLocal(), roomT: null, fishT: null };
        await DB.put('cold', r); App.go('cold-' + r.id);
      },
      ccopen: (el) => App.go('cold-' + el.dataset.id),
      ccmore: () => openPop([
        { label: 'Export this view (HTML)', fn: () => exportHtml(`Cold storage — ${st.view === 'dash' ? 'Dashboard' : 'Readings'}`, st.q ? `Search “${st.q}”` : 'All readings') },
        { label: 'Export readings (CSV)', fn: () => downloadText(`cold_storage_${today()}.csv`, csv([['User', 'Producer', 'Cold store ID', 'Location', 'Date & time', 'Room T°C', 'Fish T°C', 'Lot', 'Comment'], ...all.map((r) => [r.userName, coldProducer(r), r.room, r.location, r.dt, r.roomT, r.fishT, r.lot, r.comment])]), 'text/csv') },
      ]),
    },
  };
  function row(r) {
    return `<button class="lotrow ccrow" data-act="ccopen" data-id="${r.id}"><span class="lr-main"><b>${esc(coldProducer(r) || '—')} <span class="muted">· ${esc(r.room || '—')}</span></b><small>${esc([r.location, fdt(r.dt)].filter(Boolean).join(' · '))}${r.photo ? ' · 📷' : ''}${r.comment ? ' · 💬' : ''}</small></span>${tChip('Room', r.roomT)}${tChip('Fish', r.fishT)}</button>`;
  }
});

/* ---------- one reading: full screen, saved as you type ---------- */
App.route(/^cold-(.+)$/, async (id) => {
  const r = await DB.get('cold', id);
  if (!r) { App.go('cold'); return; }
  const canW = App.can('coldChain', true);
  const known = [...new Set((await DB.all('cold')).map(coldProducer).filter(Boolean))].slice(0, 8);
  const isEmpty = () => num(r.roomT) === null && num(r.fishT) === null && !r.photo && !r.comment;
  return {
    rec: r,
    save: async () => { if (!isEmpty()) delete r.isNew; await DB.put('cold', r); },
    render: () => `<div class="screen">${topbar(r.isNew ? 'New reading' : 'Cold storage reading', { homeTo: 'cold', save: true })}
      <fieldset class="pad" ${canW ? '' : 'disabled'} style="border:0;margin:0">
      <div class="card">
        ${F.text('producer', 'Producer', r)}
        <div class="grid2">${F.text('room', 'Cold store ID', r)}${F.text('location', 'Location', r)}</div>
        ${F.dt('dt', 'Reading date & time', r)}
      </div>
      <div class="card"><div class="grid2">${F.neg('roomT', 'Room T', r)}${F.neg('fishT', 'Fish T', r)}</div>
        <p class="small muted" style="margin:6px 0 0">Limit ${App.specs.fishTempMax} °C. Tap the sign to switch − / +.</p></div>
      <div class="card bigphoto">${F.photo('photo', r, 'Photo')}</div>
      <div class="card">${F.text('lot', 'Lot number(s) stored (optional)', r)}${F.area('comment', 'Comment', r, { ph: 'Comments' })}</div>
      ${canW && !r.isNew ? '<button class="btn light block danger-t" data-act="ccdel" style="margin-top:6px">Delete this reading</button>' : ''}
      </fieldset><div style="height:96px"></div>
      ${canW ? '<div class="dock"><button class="btn block big" data-act="ccdone">Done</button></div>' : ''}</div>`,
    actions: {
      ccdone: async () => { await App.flush(); if (r.isNew && isEmpty()) await DB.del('cold', r.id); else toast('Reading saved'); App.go('cold'); },
      ccdel: async () => { if (!(await confirmBox('Delete this reading?', 'Delete', true))) return; await DB.del('cold', r.id); App.go('cold'); },
    },
  };
});
