import { useEffect, useRef, useState } from 'react';
import { fetchResourceFile } from './fetch-resources';
import type { Category, Resource } from './resource-model';

type Pack = { id: string; label: string; category: Category | null };
export const resourcePacks: readonly Pack[] = [
  { id: 'browser', label: 'Browser', category: 'Browser' },
  { id: 'api', label: 'API', category: 'API' },
  { id: 'upcoming', label: 'Upcoming', category: null },
];

type PackLoad =
  | { status: 'idle' }
  | { status: 'loading'; pack: Pack }
  | { status: 'failed'; pack: Pack; reportedOffline: boolean }
  | { status: 'ready'; pack: Pack; resources: Resource[] };

const packRequestDeadlineMs = 8_000;

function simulateSlowResponse(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(finish, 3000);
    signal.addEventListener('abort', finish, { once: true });

    function finish() {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
  });
}

function cancelRequests(requests: Set<AbortController>) {
  for (const request of requests) request.abort();
  requests.clear();
}

export function useResourcePacks() {
  const [load, setLoad] = useState<PackLoad>({ status: 'idle' });
  const [pendingCount, setPendingCount] = useState(0);
  const pending = useRef(new Set<AbortController>());
  const latest = useRef<AbortController | null>(null);

  useEffect(() => {
    const requests = pending.current;
    return () => {
      latest.current = null;
      cancelRequests(requests);
    };
  }, []);

  async function loadPack(pack: Pack, slowBrowser: boolean) {
    const requests = pending.current;
    if (requests.size >= 2) {
      const oldest = requests.values().next().value;
      if (oldest) {
        requests.delete(oldest);
        oldest.abort();
      }
    }
    const request = new AbortController();
    latest.current = request;
    requests.add(request);
    setPendingCount(requests.size);
    setLoad({ status: 'loading', pack });

    const deadline = window.setTimeout(() => request.abort(), packRequestDeadlineMs);
    try {
      const resources = await fetchResourceFile(`resource-packs/${pack.id}-v1.json`, {
        signal: request.signal,
        cache: 'no-store',
      }).finally(() => window.clearTimeout(deadline));
      const invalidPack =
        pack.category === null
          ? resources.length !== 0
          : resources.some((resource) => resource.category !== pack.category);
      if (invalidPack) throw new Error('Unexpected resources for this pack');
      if (slowBrowser && pack.id === 'browser') await simulateSlowResponse(request.signal);
      if (latest.current === request) setLoad({ status: 'ready', pack, resources });
    } catch {
      // An unsuccessful HTTP response can still have an unfinished body.
      request.abort();
      if (latest.current === request) {
        setLoad({ status: 'failed', pack, reportedOffline: navigator.onLine === false });
      }
    } finally {
      if (requests.delete(request)) setPendingCount(requests.size);
    }
  }

  function reset() {
    latest.current = null;
    cancelRequests(pending.current);
    setPendingCount(0);
    setLoad({ status: 'idle' });
  }

  return {
    load,
    loadPack,
    reset,
    hasEarlierRequest: pendingCount > (load.status === 'loading' ? 1 : 0),
  };
}
