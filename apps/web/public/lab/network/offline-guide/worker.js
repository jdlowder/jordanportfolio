const scope = new URL(self.registration.scope);
const guideUrl = new URL('index.html', scope).href;
const cacheName = `jl-offline-guide-v1:${scope.pathname}`;
const navigationTimeoutMs = 8000;
const maxGuideBytes = 32_000;

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate' || request.url !== guideUrl) return;
  event.respondWith(loadGuide(request));
});

async function loadGuide(request) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const deadline = setTimeout(cancel, navigationTimeoutMs);
  if (request.signal.aborted) cancel();
  request.signal.addEventListener('abort', cancel, { once: true });

  try {
    const response = await fetch(request, { cache: 'no-store', signal: controller.signal });
    if (response.body) await waitForCompleteBody(response);
    return response;
  } catch {
    cancel();
    return savedGuideOrRecovery();
  } finally {
    clearTimeout(deadline);
    request.signal.removeEventListener('abort', cancel);
  }
}

async function savedGuideOrRecovery() {
  const saved = await caches.match(guideUrl, { cacheName }).catch(() => undefined);
  return (
    saved ??
    new Response(
      `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="robots" content="noindex, nofollow">
        <title>Offline workshop guide unavailable</title>
        <style>
          :root { color-scheme: light dark; font: 1rem / 1.55 system-ui, sans-serif; }
          body { max-width: 36rem; margin: 2rem auto; padding-inline: 1rem; }
        </style>
      </head>
      <body>
        <main>
          <h1>Offline workshop guide unavailable</h1>
          <p>No saved copy could be opened. Check your connection and try again.</p>
          <p><a href="./index.html">Try again</a></p>
          <p><a href="../../?area=network#area-detail">Back to the playground</a></p>
        </main>
      </body>
    </html>`,
      {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      },
    )
  );
}

async function waitForCompleteBody(response) {
  // Keep the original response and its metadata for the browser. Bound the queued body as we read.
  const reader = response.clone().body.getReader();
  let bytesRead = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      bytesRead += value.byteLength;
      if (bytesRead > maxGuideBytes) throw new Error('Guide document is too large');
    }
  } finally {
    reader.releaseLock();
  }
}
