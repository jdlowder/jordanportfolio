import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { parseReviewCollection, type ReviewRecord } from '@portfolio/shared/review-records';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';

type ReviewLoad =
  { status: 'loading' } | { status: 'failed' } | { status: 'ready'; records: ReviewRecord[] };

const networkDeadlineMs = 8_000;
// Allow fully escaped titles at the API's 100-record and 80-character limits.
const collectionByteLimit = 60_000;

async function readCollection(response: Response) {
  if (!response.body) throw new Error('Review records response has no body.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return parseReviewCollection(JSON.parse(text + decoder.decode()));
      bytes += chunk.value.byteLength;
      if (bytes > collectionByteLimit) throw new Error('Review records response is too large.');
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export function LocalReviewRecordsPage() {
  const [load, setLoad] = useState<ReviewLoad>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const network = new AbortController();
    const deadline = window.setTimeout(() => network.abort(), networkDeadlineMs);
    let mounted = true;

    async function refresh() {
      try {
        const response = await fetch('/api/review-records', {
          signal: network.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Review records request failed.');
        const records = await readCollection(response);
        if (mounted) setLoad({ status: 'ready', records });
      } catch {
        network.abort();
        if (mounted) setLoad({ status: 'failed' });
      } finally {
        window.clearTimeout(deadline);
      }
    }
    void refresh();
    return () => {
      mounted = false;
      window.clearTimeout(deadline);
      network.abort();
    };
  }, [attempt]);

  const records = load.status === 'ready' ? load.records : [];
  const status =
    load.status === 'loading'
      ? 'Loading review records…'
      : load.status === 'failed'
        ? ''
        : records.length === 0
          ? 'No review records are available.'
          : `${records.length} synthetic review ${records.length === 1 ? 'record' : 'records'} loaded.`;

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('network')}>
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Local review records
        </h1>
        <p>Read synthetic review records from the local API and compare them with its response.</p>
      </header>
      <section className="form-workspace signup-result" aria-labelledby="review-results-heading">
        <h2 id="review-results-heading">Review records</h2>
        <p role="status">{status}</p>
        {load.status === 'failed' && (
          <p role="alert">
            Review records could not load. Check that the local API is running, then try again.
          </p>
        )}
        {records.length > 0 && (
          <ul className="pack-resource-list" role="list" aria-label="Synthetic review records">
            {records.map(({ id, title, status }) => (
              <li key={id}>
                <strong>{title}</strong>{' '}
                <span>
                  {id} · {status === 'ready' ? 'Ready' : 'Needs review'}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="form-actions">
          <button
            className="button button-primary"
            type="button"
            aria-disabled={load.status === 'loading'}
            onClick={() => {
              if (load.status === 'loading') return;
              setLoad({ status: 'loading' });
              setAttempt((value) => value + 1);
            }}
          >
            {load.status === 'failed' ? 'Retry loading' : 'Refresh records'}
          </button>
        </div>
      </section>
    </section>
  );
}
