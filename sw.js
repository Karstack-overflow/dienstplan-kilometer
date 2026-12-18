const scope = new URL(self.registration.scope);
const appPage = new URL('index.html', scope).href;
const cachePrefix = `dienstplan-kilometer:${scope.pathname}:`;
const cacheName = `${cachePrefix}v1`;

const assets = new Set([
  ...['manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']
    .map(path => new URL(path, scope).href),
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
]);

self.addEventListener('install', event => {
  const requests = [appPage, ...assets].map(url => new Request(url, { cache: 'reload' }));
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

async function loadApp(request) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(appPage, response.clone()).catch(() => {});
    }
    if (response.status < 500) return response;
  } catch {
    // The cached copy is used when the network is unavailable.
  }
  return (await cache.match(appPage)) ?? Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  if (request.mode === 'navigate' && (url.href === scope.href || url.href === appPage)) {
    event.respondWith(loadApp(request));
  } else if (assets.has(request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(request)) ?? fetch(request)));
  }
});
