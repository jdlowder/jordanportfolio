const scope = new URL(self.registration.scope);
const guideUrl = new URL('index.html', scope).href;
const cacheName = `jl-offline-guide-v1:${scope.pathname}`;

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate' || request.url !== guideUrl) return;
  event.respondWith(loadGuide(request));
});

async function loadGuide(request) {
  try {
    return await fetch(request, { cache: 'no-store' });
  } catch {
    return (await caches.match(guideUrl, { cacheName })) ?? Response.error();
  }
}
