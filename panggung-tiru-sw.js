// Panggung Tiru: the page always comes fresh from the network when there is one; the sounds never change, so they are kept.
const CACHE = 'panggung-tiru-v13', SOUNDS = 'panggung-tiru-suara-1';
const PAGE = 'panggung-tiru.html';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([PAGE, 'panggung-tiru-192.png', 'panggung-tiru-512.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('panggung-tiru-') && k !== CACHE && k !== SOUNDS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.includes('panggung-tiru')) return;
  if (u.pathname.includes('/panggung-tiru-suara/')) {
    e.respondWith(caches.open(SOUNDS).then(async c => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request); if (r.ok && r.status === 200) c.put(e.request, r.clone()).catch(() => {}); return r;
    }));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
