import { useEffect, useState } from 'react';
import { fetchResourceFile } from './fetch-resources';
import type { Resource } from './resource-model';

type LoadState =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; resources: Resource[] };

const resourceDeadlineMs = 8_000;

// Each consumer owns its request and data lifecycle. There is no shared mutable cache.
export function useResources() {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const deadline = window.setTimeout(() => controller.abort(), resourceDeadlineMs);
    let current = true;
    async function fetchResources() {
      try {
        const resources = await fetchResourceFile('resources-v1.json', {
          signal: controller.signal,
        });
        if (current) setLoad({ status: 'ready', resources });
      } catch {
        // An unsuccessful HTTP response can still have an unfinished body.
        controller.abort();
        if (current) setLoad({ status: 'failed' });
      } finally {
        window.clearTimeout(deadline);
      }
    }
    void fetchResources();
    return () => {
      current = false;
      window.clearTimeout(deadline);
      controller.abort();
    };
  }, [attempt]);
  function retry() {
    setLoad({ status: 'loading' });
    setAttempt((value) => value + 1);
  }
  return { load, retry };
}
