// Keeps the app usable without a connection: what you have opened once opens
// again. Pages and data always come from the network first when there is one,
// so the weekly figures are never old by mistake; hashed files never change.
const NAME = 'drishti-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const keep = async (r) => {
    if (r.ok && r.status === 200) {
      const copy = r.clone();
      const c = await caches.open(NAME);
      await c.put(e.request, copy).catch(() => {}); // full storage: carry on without keeping it
    }
    return r;
  };
  if (/\/(assets|fonts)\//.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(keep)));
  } else {
    e.respondWith(fetch(e.request).then(keep).catch(async () => (await caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' })) || (e.request.mode === 'navigate' ? await caches.match(self.registration.scope) : null) || Response.error()));
  }
});
