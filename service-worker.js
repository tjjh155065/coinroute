const CACHE_NAME = 'coinroute-cache-v1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// Cache core assets on service worker install
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('PWA Assets Cached successfully');
      return cache.addAll(ASSETS);
    })
  );
});

// Activate handler clears old cache versions
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('Clearing old service worker cache:', key);
            return caches.delete(key);
          }
        })
      );
    })
  );
});

// Cache dynamic request handler (Network-first, fallback to cache)
self.addEventListener('fetch', (e) => {
  // Ignore external API endpoints (always query network or handle locally in app.js for API failure)
  if (e.request.url.includes('open.er-api.com')) {
    return;
  }
  
  e.respondWith(
    fetch(e.request)
      .then((response) => {
        // Cache the latest response if success
        if (response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(e.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        // Offline fallback
        return caches.match(e.request);
      })
  );
});
