// Service worker: funciona sin conexión. Cambia VERSION al publicar cambios.
const VERSION = 'workout-v21';
const ARCHIVOS = [
  './', './index.html', './css/app.css?v=21', './js/data.js?v=21', './js/db.js?v=21', './js/progresion.js?v=21', './js/app.js?v=21', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  "./img/gv/0011.gif", "./img/gv/0011.jpg", "./img/gv/0129.gif", "./img/gv/0129.jpg", "./img/gv/0276.gif", "./img/gv/0276.jpg", "./img/gv/0279.gif", "./img/gv/0279.jpg", "./img/gv/0292.gif", "./img/gv/0292.jpg", "./img/gv/0410.gif", "./img/gv/0410.jpg", "./img/gv/0413.gif", "./img/gv/0413.jpg", "./img/gv/0459.gif", "./img/gv/0459.jpg", "./img/gv/0472.gif", "./img/gv/0472.jpg", "./img/gv/0493.gif", "./img/gv/0493.jpg", "./img/gv/0499.gif", "./img/gv/0499.jpg", "./img/gv/0620.gif", "./img/gv/0620.jpg", "./img/gv/0630.gif", "./img/gv/0630.jpg", "./img/gv/0652.gif", "./img/gv/0652.jpg", "./img/gv/0662.gif", "./img/gv/0662.jpg", "./img/gv/0688.gif", "./img/gv/0688.jpg", "./img/gv/0705.gif", "./img/gv/0705.jpg", "./img/gv/1326.gif", "./img/gv/1326.jpg", "./img/gv/1757.gif", "./img/gv/1757.jpg", "./img/gv/1759.gif", "./img/gv/1759.jpg", "./img/gv/1761.gif", "./img/gv/1761.jpg", "./img/gv/1771.gif", "./img/gv/1771.jpg", "./img/gv/2135.gif", "./img/gv/2135.jpg", "./img/gv/3019.gif", "./img/gv/3019.jpg", "./img/gv/3224.gif", "./img/gv/3224.jpg", "./img/gv/3433.gif", "./img/gv/3433.jpg", "./img/gv/3645.gif", "./img/gv/3645.jpg", "./img/gv/3662.gif", "./img/gv/3662.jpg"
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Red primero para el código (para recibir actualizaciones), caché si no hay conexión
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const esImagen = e.request.url.includes('/img/') || e.request.url.includes('/icons/');
  if (esImagen) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: 'no-store' }).then(r => {
      const copia = r.clone();
      caches.open(VERSION).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
