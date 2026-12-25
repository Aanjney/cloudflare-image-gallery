export const SERVICE_WORKER_PATH = '/sw.js';

/**
 * The kill switch. Deploy with `false` and every browser that visits deletes its saved page and
 * removes the worker. Leave the route in place: browsers look for the new script there.
 */
export const SERVICE_WORKER_ON = true;

/** Waits so the photos on screen download first. */
const REFRESH_DELAY_MS = 2000;

/**
 * Keeps one thing, the last gallery page, and answers visits to `/` with it at once, also offline.
 * Every visit replaces it for the next one, and the page itself asks for the current photo list.
 * Images and fonts stay in the browser's own cache. No other request is touched.
 */
const WORKER = `const CACHE = 'gallery-page-v1';

async function refresh() {
  const response = await fetch('/', { cache: 'no-store' });
  if (!response.ok || response.redirected) return;
  const html = await response.text();
  /* A cut off page, or one sent without photos, must not replace a good one. */
  if (!html.trimEnd().endsWith('</html>') || html.includes('const FIRST_PAGE = null;')) return;
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  /* The saved page starts with photos this browser has already, so it needs no preloads. */
  const page = html.replace(/<link rel="preload" as="image"[^>]*>\\n?/g, '');
  await (await caches.open(CACHE)).put('/', new Response(page, { headers }));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(refresh());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.mode !== 'navigate' || request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname !== '/' || url.search) return;
  if (navigator.connection && navigator.connection.saveData) return;
  const saved = caches.open(CACHE).then((cache) => cache.match('/')).catch(() => undefined);
  event.respondWith(saved.then((page) => page || fetch(request)));
  event.waitUntil(
    new Promise((resolve) => setTimeout(resolve, ${REFRESH_DELAY_MS})).then(refresh).catch(() => {}),
  );
});
`;

const REMOVER = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.map((name) => caches.delete(name))))
      .then(() => self.registration.unregister()),
  );
});
`;

export const serviceWorkerScript = (on = SERVICE_WORKER_ON): string => (on ? WORKER : REMOVER);
