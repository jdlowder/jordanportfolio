import { fetchResourceFile, parseResourceResponse } from './fetch-resources';
import type { Resource } from './resource-model';

const resourceFile = 'resource-packs/browser-v1.json';
const cacheName = `jl-portfolio:${import.meta.env.BASE_URL}:offline-resource-snapshot-v1`;
const networkDeadlineMs = 8_000;

function snapshotUrl() {
  return new URL(`${import.meta.env.BASE_URL}data/${resourceFile}`, location.origin).href;
}

type SnapshotResult =
  | { source: 'network'; resources: Resource[]; saved: boolean }
  | { source: 'snapshot'; resources: Resource[] }
  | { source: 'missing' | 'unreadable' };

export async function refreshResourceSnapshot(signal: AbortSignal): Promise<SnapshotResult> {
  signal.throwIfAborted();
  const url = snapshotUrl();
  let resources: Resource[];
  const network = new AbortController();
  const abortNetwork = () => network.abort();
  signal.addEventListener('abort', abortNetwork, { once: true });
  const deadline = window.setTimeout(abortNetwork, networkDeadlineMs);
  try {
    resources = await fetchResourceFile(resourceFile, {
      signal: network.signal,
      cache: 'no-store',
    }).finally(() => {
      window.clearTimeout(deadline);
      signal.removeEventListener('abort', abortNetwork);
    });
  } catch {
    // Stop an unfinished HTTP error response before consulting the saved copy.
    network.abort();
    signal.throwIfAborted();
    try {
      const response = await caches.match(url, { cacheName });
      if (!response) return { source: 'missing' };
      return { source: 'snapshot', resources: await parseResourceResponse(response) };
    } catch {
      return { source: 'unreadable' };
    }
  }

  signal.throwIfAborted();
  try {
    const cache = await caches.open(cacheName);
    signal.throwIfAborted();
    await cache.put(
      url,
      new Response(JSON.stringify({ version: 1, resources }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    return { source: 'network', resources, saved: true };
  } catch {
    return { source: 'network', resources, saved: false };
  }
}

export async function clearResourceSnapshot() {
  const cache = await caches.open(cacheName);
  await cache.delete(snapshotUrl());
}
