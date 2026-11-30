/* Service worker AMJB — agar app bisa dipasang & terbuka cepat/offline.
   Hanya menyimpan berkas statis sendiri. Panggilan ke Google (API) TIDAK pernah disentuh. */
const VERSI = 'amjb-v1';
const INTI = ['./', 'index.html', 'css/style.css', 'js/config.js', 'js/app.js', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // API Google, CDN, font: biarkan lewat
  // Jaringan dulu (selalu versi terbaru), cadangan dari cache saat offline
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok) { const salin = res.clone(); caches.open(VERSI).then(c => c.put(r, salin)); }
    return res;
  }).catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
});
