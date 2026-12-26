// Internet yo'q joyda ham ochiladi. Radar ilovasi bilan domen bitta: faqat "epica-" keshlariga tegamiz.
const C = 'epica-v1';
const FILES = ['./', './index.html', './style.css', './data.js', './app.js', './manifest.json', './icon.svg', './icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('epica-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cl = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, cl))); } return r; }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
