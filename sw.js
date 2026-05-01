const CACHE_NAME = 'forest-measure-v2';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
});

self.addEventListener('fetch', event => {
  // Try network first, then cache for dynamic app logic, but for simple offline we can do cache-first.
  // Actually, Network First is better for an actively developing app.
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
