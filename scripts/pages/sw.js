const scope = new URL(self.registration.scope);
const cachePrefix = 'radhelper-offline:' + scope.pathname + ':';
const cacheName = cachePrefix + VERSION;
const assets = new Map();
for (const [path, digest, ...aliases] of RESOURCES) {
  const key = new URL('.offline/' + encodeURIComponent(path) + '/' + encodeURIComponent(digest), scope).href;
  for (const name of [path, ...aliases]) assets.set(new URL(name, scope).pathname, key);
}
const assetDirectories = [...new Set([...assets.keys()].map(path => {
  const relative = path.slice(scope.pathname.length);
  return relative.includes('/') ? new URL(relative.split('/')[0] + '/', scope).pathname : null;
}).filter(Boolean))];
async function installVersion() {
  const active = self.registration.active;
  if (active?.state === 'activating') {
    // Let the previous activation finish cleaning up before creating our cache.
    await new Promise(resolve => active.addEventListener('statechange', resolve, { once: true }));
  }
  const cache = await caches.open(cacheName);
  // A rollback can have the same version as an already complete cache.
  if ((await cache.keys()).length === RESOURCES.length) return;

  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 120_000);
  const pending = RESOURCES.values();
  async function download() {
    try {
      for (const [path, digest] of pending) {
        const key = assets.get(new URL(path, scope).pathname);
        const previous = await caches.match(key);
        if (previous) {
          await cache.put(key, previous);
          continue;
        }
        const url = new URL(path, scope);
        url.searchParams.set('rh-revision', digest);
        const response = await fetch(url, {
          cache: 'no-store',
          priority: 'low',
          redirect: 'error',
          integrity: 'sha256-' + digest,
          signal: abort.signal,
        });
        if (response.status !== 200) throw new Error('Не удалось загрузить ' + path);
        await cache.put(key, response);
      }
    } catch (error) {
      abort.abort();
      throw error;
    }
  }

  try {
    const results = await Promise.allSettled(Array.from({ length: 6 }, download));
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

self.addEventListener('install', event => {
  event.waitUntil(installVersion());
});

self.addEventListener('activate', event => {
  // The browser activates an update once the previous worker has no clients.
  event.waitUntil((async () => {
    await self.clients.claim();
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  let path = url.pathname;
  if (path.endsWith('/')) path += 'index.html';
  const key = assets.get(path);
  if (key) {
    // All requests for this build use its own cache, including online visits.
    event.respondWith(caches.match(key, { cacheName }).then(response => response || Response.error()));
  } else if (request.mode === 'navigate' && assets.has(path + '/index.html')) {
    url.pathname += '/';
    event.respondWith(Response.redirect(url.href, 301));
  } else if (assetDirectories.some(directory => path.startsWith(directory))) {
    // Files added in a later release become visible when that release activates.
    event.respondWith(new Response(null, { status: 404 }));
  }
});

self.addEventListener('message', event => {
  if (event.data !== 'offline-ready' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    event.ports[0].postMessage((await cache.keys()).length === RESOURCES.length);
  })());
});
