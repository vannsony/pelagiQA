/* DENIS QA service worker — caches the app shell so the app opens and works offline. */
const VERSION = 'pelagiqa-v4.23';
const SHELL = [
  './', './index.html', './app.css', './manifest.webmanifest',
  './js/core.js', './js/ui.js', './js/charts.js', './js/qc.js', './js/inspection.js', './js/calc.js', './assets/icons/c-ok.png','./assets/icons/c-hd.png','./assets/icons/c-bb.png','./assets/icons/c-lbb.png','./assets/icons/c-soft.png','./assets/icons/c-ox.png','./assets/icons/c-ld.png','./assets/icons/c-mash.png','./assets/icons/c-brk.png','./assets/icons/c-fb.png','./assets/icons/c-os.png','./assets/icons/c-fm.png', './assets/icons/c-xs.png', './js/belly.js', './js/reports.js', './js/send.js', './js/pdf.js', './js/cold.js', './js/picker.js', './js/admin.js', './js/main.js',
  './assets/logo.png',
  './assets/fonts/Roboto-Regular.ttf', './assets/fonts/Roboto-Medium.ttf', './assets/fonts/Roboto-Bold.ttf', './assets/fonts/Roboto-Light.ttf',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/icon-maskable.png', './assets/icons/apple-touch-icon.png',
  './assets/icons/nav-lotid.png', './assets/icons/nav-assessment.png', './assets/icons/nav-parasite.png', './assets/icons/nav-distribution.png',
  './assets/icons/nav-onlineqc.png', './assets/icons/nav-freezing.png', './assets/icons/nav-thawing.png', './assets/icons/nav-belly.png',
  './assets/icons/bundle.png', './assets/icons/loose.png', './assets/icons/status.png', './assets/icons/thermo.png', './assets/icons/weight.png',
  './assets/icons/d-ox.png', './assets/icons/d-hd.png', './assets/icons/d-fs.png', './assets/icons/d-soft.png', './assets/icons/d-bb.png',
  './assets/icons/d-lbb.png', './assets/icons/d-ld.png', './assets/icons/d-oc.png', './assets/icons/d-tails.png', './assets/icons/d-t1.png',
  './assets/icons/d-gc.png', './assets/icons/d-fwg.png', './assets/icons/d-fb.png', './assets/icons/d-fm.png', './assets/icons/f-bb.png', './assets/icons/f-brk.png', './assets/icons/f-fb.png', './assets/icons/f-fs.png', './assets/icons/f-fwg.png', './assets/icons/f-gc.png', './assets/icons/f-hd.png', './assets/icons/f-lbb.png', './assets/icons/f-ld.png', './assets/icons/f-mash.png', './assets/icons/f-oc.png', './assets/icons/f-ok.png', './assets/icons/f-ox.png', './assets/icons/f-soft.png', './assets/icons/f-t1.png', './assets/icons/f-tails.png', './assets/icons/d-mash.png', './assets/icons/d-brk.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  // Cache first, then network; refresh the cache in the background.
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res && res.ok) caches.open(VERSION).then((c) => c.put(e.request, res.clone()));
        return res;
      }).catch(() => hit || caches.match('./index.html'));
      return hit || net;
    })
  );
});
