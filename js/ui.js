/* DENIS QA — design system v3: line icons, brand mark, app bar */
'use strict';

/* one consistent line-icon set (24px grid, 2px stroke, round caps) */
const LI = (() => {
  const s = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    home: s('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/>'),
    back: s('<path d="M15 18l-6-6 6-6"/>'),
    chev: s('<path d="M9 6l6 6-6 6"/>'),
    more: s('<circle cx="12" cy="5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>'),
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    tag: s('<path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="8.5" r="1.5"/>'),
    eye: s('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    check: s('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>'),
    gauge: s('<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/><path d="M4 18h16"/>'),
    snow: s('<path d="M12 2v20M4.9 6l14.2 12M19.1 6 4.9 18"/>'),
    clip: s('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 10h6M9 14h6M9 18h4"/>'),
    chart: s('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    thermo: s('<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>'),
    users: s('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.7.8 2.8 2.6 3 5.2"/>'),
    sliders: s('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    fish: s('<path d="M2 12c3-4 8-6 13-4l5-3-1.5 7 1.5 7-5-3c-5 2-10 0-13-4z"/><circle cx="7" cy="11" r=".8" fill="currentColor"/>'),
    camera: s('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    image: s('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>'),
    comment: s('<path d="M4 5h16v11H9l-5 4z"/>'),
    flag: s('<path d="M5 21V4h11l-2 4 2 4H5"/>'),
    report: s('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>'),
    search: s('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.5-4.5"/>'),
    logout: s('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
    trash: s('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    undo: s('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    x: s('<path d="M6 6l12 12M18 6 6 18"/>'),
  };
})();

/* ĐENIS wordmark: crossed D, "MAISON FONDÉE EN 1862" in spaced capitals underneath */
function brandMark(color = '#2567CF', cls = '') {
  const ff = "Montserrat,'Avenir Next','Century Gothic',Futura,'Segoe UI',Roboto,Arial,sans-serif";
  return `<svg class="brand ${cls}" viewBox="0 0 300 92" role="img" aria-label="ĐENIS — Maison fondée en 1862"><text x="36" y="60" textLength="228" lengthAdjust="spacing" font-family="${ff}" font-weight="600" font-size="62" fill="${color}">DENIS</text><rect x="29" y="35" width="27" height="6.5" fill="${color}"/><text x="36" y="86" textLength="228" lengthAdjust="spacing" font-family="${ff}" font-weight="500" font-size="12.5" fill="${color}">MAISON FONDÉE EN 1862</text></svg>`;
}

/* app bar: back/home on the left, title + subtitle, actions on the right */
function topbar(title, o = {}) {
  const left = o.left === 'menu' ? `<button class="iconbtn" data-act="${o.leftAct || 'drawer'}" aria-label="Menu">${I.menu}</button>`
    : o.left === 'back' ? `<button class="iconbtn" data-act="go" data-to="${o.backTo}" aria-label="Back">${LI.back}</button>`
      : `<button class="iconbtn" data-act="go" data-to="${o.homeTo || 'home'}" aria-label="${o.homeTo && o.homeTo !== 'home' ? 'Back' : 'Home'}">${o.homeTo && o.homeTo !== 'home' ? LI.back : LI.home}</button>`;
  return `<header class="topbar"><div class="tb-in">${left}<div class="tb-t"><h1>${esc(title)}</h1>${o.sub ? `<small>${o.sub}</small>` : ''}</div>${o.save ? '<span class="savestate"></span>' : ''}${o.right || ''}${o.more ? `<button class="iconbtn" data-act="${o.more}" aria-label="More">${LI.more}</button>` : ''}</div></header>`;
}
const statusChip = (s) => `<span class="schip s-${s || 'in_progress'}">${esc({ in_progress: 'In progress', accepted: 'Accepted', rejected: 'Rejected', conditional: 'Conditional' }[s || 'in_progress'] || s)}</span>`;
