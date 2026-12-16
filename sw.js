// Service worker: funciona sin conexión. Cambia VERSION al publicar cambios.
const VERSION = 'workout-v6';
const ARCHIVOS = [
  './', './index.html', './css/app.css', './js/data.js', './js/db.js', './js/progresion.js', './js/app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  "./img/ej/0021a.webp",  "./img/ej/0021b.webp",  "./img/ej/0024a.webp",  "./img/ej/0024b.webp",  "./img/ej/0075a.webp",  "./img/ej/0075b.webp",  "./img/ej/0077a.webp",  "./img/ej/0077b.webp",  "./img/ej/0086a.webp",  "./img/ej/0086b.webp",  "./img/ej/0087a.webp",  "./img/ej/0087b.webp",  "./img/ej/0090a.webp",  "./img/ej/0090b.webp",  "./img/ej/0105a.webp",  "./img/ej/0105b.webp",  "./img/ej/0109a.webp",  "./img/ej/0109b.webp",  "./img/ej/0113a.webp",  "./img/ej/0113b.webp",  "./img/ej/0118a.webp",  "./img/ej/0118b.webp",  "./img/ej/0122a.webp",  "./img/ej/0122b.webp",  "./img/ej/0132a.webp",  "./img/ej/0132b.webp",  "./img/ej/0162a.webp",  "./img/ej/0162b.webp",  "./img/ej/0284a.webp",  "./img/ej/0284b.webp",  "./img/ej/0287a.webp",  "./img/ej/0287b.webp",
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
    fetch(e.request).then(r => {
      const copia = r.clone();
      caches.open(VERSION).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
