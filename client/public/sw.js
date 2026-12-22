// Fairway Finder service worker: lets the installed app open on a course with no signal.
// It keeps only the app itself (the page and its hashed files). /api and /graphql are never touched,
// so no account data is stored here.
const SHELL = 'ff-shell-v1';
const ASSETS = 'ff-assets-v1';
const MAX_ASSETS = 120;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.add('/')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== SHELL && n !== ASSETS).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Every address in the app is the same page, so one saved copy answers them all.
const openPage = async (request) => {
  try {
    const response = await fetch(request);
    if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) {
      const cache = await caches.open(SHELL);
      await cache.put('/', response.clone());
    }
    return response;
  } catch (error) {
    const saved = await caches.match('/', { cacheName: SHELL, ignoreVary: true });
    if (saved) return saved;
    throw error;
  }
};

const keepAsset = async (request) => {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request, { ignoreVary: true }); // hashed files are the same for everyone
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key)));
  }
  return response;
};

const isAsset = (url) => url.origin === self.location.origin && url.pathname.startsWith('/assets/');

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (isAsset(new URL(request.url))) event.respondWith(keepAsset(request));
});

// The first visit loads its files before this worker is in charge; the page sends the list over.
self.addEventListener('message', (event) => {
  if (event.origin !== self.location.origin || !Array.isArray(event.data?.keep)) return;
  const wanted = event.data.keep.filter((url) => isAsset(new URL(url, self.location.origin)));
  event.waitUntil(Promise.allSettled(wanted.map((url) => keepAsset(new Request(url)))));
});
