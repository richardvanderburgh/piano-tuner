// Keeps a copy of the app on the device so it works without a connection.
const CACHE = 'piano-tuner-v5';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/audio.js', 'js/capture-worklet.js', 'js/catalog.js', 'js/dsp.js', 'js/findpiano.js', 'js/i18n.js', 'js/models.js', 'js/panels.js',
  'js/piano3d.js', 'js/report.js', 'js/samples.js', 'js/store.js', 'js/synth.js', 'js/tuning.js', 'js/wav.js',
  'vendor/three.module.min.js', 'vendor/THREE-LICENSE.txt',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...Array.from({ length: 88 }, (_, i) => `samples/${i + 21}.m4a`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('piano-tuner-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Fresh copy when online, saved copy when not.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request, { cache: 'no-cache' });
      if (fresh.ok) cache.put(e.request, fresh.clone());
      return fresh;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
