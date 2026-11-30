import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { parseReviewCollection, type ReviewRecord } from '@portfolio/shared/review-records';
import { readBoundedJson } from '../../app/read-bounded-json';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { ReviewStatusEditor } from './ReviewStatusEditor';
import { reviewDeadlineMs } from './review-response';
import { statusLabels } from './review-status-labels';
import '../../styles/forms.css';

type ReviewLoad =
  | { status: 'loading' | 'failed'; records: ReviewRecord[] | null }
  | { status: 'ready'; records: ReviewRecord[] };

// Allow fully escaped titles at the API's 100-record and 80-character limits.
const collectionByteLimit = 60_000;

export function LocalReviewRecordsPage() {
  const [load, setLoad] = useState<ReviewLoad>({ status: 'loading', records: null });
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<ReviewRecord | null>(null);
  const [notice, setNotice] = useState('');
  const editTrigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const network = new AbortController();
    const deadline = window.setTimeout(() => network.abort(), reviewDeadlineMs);
    let mounted = true;

    async function refresh() {
      try {
        const response = await fetch('/api/review-records', {
          signal: network.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Review records request failed.');
        const records = parseReviewCollection(await readBoundedJson(response, collectionByteLimit));
        if (mounted) setLoad({ status: 'ready', records });
      } catch {
        network.abort();
        if (mounted) setLoad((current) => ({ status: 'failed', records: current.records }));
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

  const records = load.records ?? [];
  const previousResultNote =
    load.records === null
      ? ''
      : records.length === 0
        ? ' The last load returned no records.'
        : ' The last loaded records are shown. Editing is available after a successful refresh.';
  const status =
    load.status === 'loading'
      ? load.records === null
        ? 'Loading review records…'
        : `Refreshing review records.${previousResultNote}`
      : load.status === 'failed'
        ? ''
        : records.length === 0
          ? 'No review records are available.'
          : `${records.length} synthetic review ${records.length === 1 ? 'record' : 'records'} loaded.`;

  function updateRecord(updated: ReviewRecord) {
    setLoad((current) =>
      current.status === 'ready'
        ? {
            ...current,
            records: current.records.map((row) => (row.id === updated.id ? updated : row)),
          }
        : current,
    );
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('network')}>
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Local review records
        </h1>
        <p>Read and edit synthetic review statuses through the local API.</p>
      </header>
      <section
        className="form-workspace signup-result local-review-workspace"
        aria-labelledby="review-results-heading"
      >
        <h2 id="review-results-heading">Review records</h2>
        <p role="status">{notice || status}</p>
        {load.status === 'failed' && (
          <p role="alert">
            Review records could not load. Check that the local API is running, then try again.
            {previousResultNote}
          </p>
        )}
        {records.length > 0 && (
          <ul
            className="pack-resource-list local-review-list"
            role="list"
            aria-label="Synthetic review records"
          >
            {records.map((record) => (
              <li key={record.id}>
                <p>
                  <strong>{record.title}</strong>{' '}
                  <span>
                    {record.id} · {statusLabels[record.status]}
                  </span>
                </p>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={`Edit status for ${record.id}`}
                  disabled={
                    load.status !== 'ready' || (editing !== null && editing.id !== record.id)
                  }
                  aria-disabled={editing?.id === record.id || undefined}
                  onClick={(event) => {
                    if (load.status !== 'ready' || editing) return;
                    editTrigger.current = event.currentTarget;
                    setNotice('');
                    setEditing(record);
                  }}
                >
                  Edit status
                </button>
                {editing?.id === record.id && (
                  <ReviewStatusEditor
                    record={editing}
                    onRecord={updateRecord}
                    onClose={(saved, restoreFocus) => {
                      if (saved) setNotice(`Saved status for ${editing.id}.`);
                      setEditing(null);
                      if (restoreFocus) editTrigger.current?.focus();
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="form-actions">
          <button
            className="button button-primary"
            type="button"
            disabled={editing !== null}
            aria-disabled={load.status === 'loading' || undefined}
            onClick={() => {
              if (load.status === 'loading' || editing) return;
              setNotice('');
              setLoad({ status: 'loading', records: load.records });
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
