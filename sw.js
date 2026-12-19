const scope = new URL(self.registration.scope);
const appPage = new URL('index.html', scope).href;
const cachePrefix = `dienstplan-kilometer:${scope.pathname}:`;
const cacheName = `${cachePrefix}v2`;
const local = path => new URL(path, scope).href;

// Eigene Dateien: zuerst aus dem Netz, damit Updates sofort ankommen; offline aus dem Cache.
const appFiles = new Set(['parser.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'].map(local));

// Bibliotheken mit fester Version: aus dem Cache. Bei neuer Version cacheName erhöhen.
const vendorFiles = new Set(['vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'vendor/jspdf.umd.min.js'].map(local));

self.addEventListener('install', event => {
  const requests = [appPage, ...appFiles, ...vendorFiles].map(url => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(cacheKey, response.clone()).catch(() => {});
    }
    if (response.status < 500) return response;
  } catch {
    // Ohne Netz wird die gespeicherte Kopie verwendet.
  }
  return (await cache.match(cacheKey)) ?? Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  if (request.mode === 'navigate' && (url.href === scope.href || url.href === appPage)) {
    event.respondWith(networkFirst(request, appPage));
  } else if (appFiles.has(url.href)) {
    event.respondWith(networkFirst(request, url.href));
  } else if (vendorFiles.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(url.href)) ?? fetch(request)));
  }
});
