/* Caches only public static files and the public menu. Orders, bills, payments and dashboards are never cached. */
const CACHE = 'smartcafe-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;

  const immutable = /^\/(_next\/static|demo|icons)\//.test(url.pathname) || url.pathname.startsWith('/api/v1/files/images/');
  const menu = url.pathname === '/api/v1/public/menu';
  const page = request.mode === 'navigate' && url.pathname.startsWith('/menu/');
  if (!immutable && !menu && !page) return;

  const store = (response) => {
    if (response.ok) caches.open(CACHE).then((c) => c.put(request, response.clone()));
    return response.clone();
  };
  event.respondWith(
    immutable
      ? caches.match(request).then((hit) => hit || fetch(request).then(store))
      : fetch(request).then(store).catch(() => caches.match(request).then((hit) => hit || Response.error())),
  );
});
