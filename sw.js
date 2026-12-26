const CACHE_NAME = 'fl-coach-pwa-v1.8.7';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).catch(() => {})
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

function fetchWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    fetch(req).then(res => {
      clearTimeout(timer);
      resolve(res);
    }).catch(err => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Bypass cache ONLY for live API calls (Firebase & GitHub Gist API) — NEVER bypass github.io app shell!
  if (
    url.hostname.includes('firebaseio.com') ||
    url.hostname.includes('firebasedatabase.app') ||
    url.hostname === 'api.github.com' ||
    url.hostname.includes('githubusercontent.com') ||
    url.hostname === 'translate.googleapis.com'
  ) {
    return;
  }

  // Only handle same-origin app assets
  if (url.origin !== self.location.origin) return;

  // Navigation / HTML shell (including personal ?g=...&c=... links):
  // Try network with 2.5s fast timeout so updates arrive immediately when online,
  // and open INSTANTLY from offline cache when there is no internet or weak signal!
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetchWithTimeout(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }), 4000).then(res => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put('./index.html', clone)).catch(() => {});
        }
        return res;
      }).catch(() =>
        caches.match('./index.html', { ignoreSearch: true })
          .then(r => r || caches.match('./', { ignoreSearch: true }))
          .then(r => r || caches.match(req, { ignoreSearch: true }))
      )
    );
    return;
  }

  // Cache-First for static icons/manifest
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => cached || fetch(req).then(res => {
      if (res && res.ok) {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
      }
      return res;
    }))
  );
});
