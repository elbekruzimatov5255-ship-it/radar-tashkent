// Ilova qobig'ini keshlaydi: internet yo'q joyda ham ochiladi (xarita plitalari bundan mustasno)
const C = 'radar-v2';
const FILES = ['./', './index.html', './style.css', './app.js', './manifest.json', './icon.svg',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.includes('overpass')) return;
  // O'z fayllarimiz: avval internetdan (yangi versiya darhol keladi), bo'lmasa keshdan
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then(res => { const cl = res.clone(); caches.open(C).then(c => c.put(e.request, cl)); return res; }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
    if (u.hostname.includes('tile.openstreetmap.org') && res.ok) { const cl = res.clone(); caches.open(C + '-tiles').then(c => c.put(e.request, cl)); }
    return res;
  })));
});
