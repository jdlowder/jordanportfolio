import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { clearResourceSnapshot, refreshResourceSnapshot } from './offline-resource-snapshot';
import '../../styles/forms.css';

type SnapshotView = Awaited<ReturnType<typeof refreshResourceSnapshot>> | 'idle' | 'cleared';
type Operation = 'refresh' | 'clear';

function describeSnapshot(view: SnapshotView) {
  if (view === 'idle') return 'Refresh resources to load a network copy.';
  if (view === 'cleared') return 'Saved snapshot cleared.';
  if (view.source === 'network') {
    return view.saved
      ? 'Showing the network copy. A snapshot was saved.'
      : 'Showing the network copy. The snapshot could not be saved.';
  }
  if (view.source === 'snapshot')
    return 'The network copy was unavailable. Showing the saved snapshot.';
  if (view.source === 'missing')
    return 'No saved snapshot is available. Reconnect and refresh resources.';
  return 'The saved snapshot could not be read. Clear it or reconnect and refresh resources.';
}

export function OfflineResourceSnapshotPage() {
  const [view, setView] = useState<SnapshotView>('idle');
  const [operation, setOperation] = useState<Operation | null>(null);
  const [failedOperation, setFailedOperation] = useState<Operation | null>(null);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, []);

  async function run(next: Operation) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setOperation(next);
    setFailedOperation(null);
    try {
      if (next === 'clear') {
        await clearResourceSnapshot();
        if (!controller.signal.aborted) setView('cleared');
      } else {
        const result = await refreshResourceSnapshot(controller.signal);
        if (!controller.signal.aborted) setView(result);
      }
    } catch {
      if (!controller.signal.aborted) setFailedOperation(next);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setOperation(null);
      }
    }
  }

  const resources =
    operation !== 'refresh' && typeof view === 'object' && 'resources' in view
      ? view.resources
      : null;
  const status =
    operation === 'refresh'
      ? 'Refreshing resources…'
      : operation === 'clear'
        ? 'Clearing saved snapshot…'
        : describeSnapshot(view);

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('network')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Offline resource snapshot
        </h1>
        <p>
          Refresh to load and save a synthetic resource pack. Keep this page open, go offline, and
          refresh resources again to try the saved copy.
        </p>
      </header>
      <div className="form-workspace">
        <section className="signup-result" aria-labelledby="snapshot-controls">
          <h2 id="snapshot-controls">Manage snapshot</h2>
          <div className="form-actions snapshot-actions">
            <button
              className="button button-primary"
              type="button"
              aria-disabled={operation !== null}
              onClick={() => void run('refresh')}
            >
              Refresh resources
            </button>
            <button
              className="button button-secondary"
              type="button"
              aria-disabled={operation !== null}
              onClick={() => void run('clear')}
            >
              Clear saved snapshot
            </button>
          </div>
        </section>
        <section className="signup-result" aria-labelledby="snapshot-results">
          <h2 id="snapshot-results">Snapshot results</h2>
          <p role="status">{status}</p>
          {failedOperation === 'clear' && (
            <p role="alert">The saved snapshot could not be cleared. Try clearing it again.</p>
          )}
          {failedOperation === 'refresh' && (
            <p role="alert">Resources could not be refreshed. Try refreshing again.</p>
          )}
          {resources?.length === 0 && <p>This copy contains no resources.</p>}
          {resources && resources.length > 0 && (
            <ul className="pack-resource-list" role="list" aria-label="Snapshot resources">
              {resources.map(({ id, title, minutes }) => (
                <li key={id}>
                  <strong>{title}</strong>{' '}
                  <span>
                    {id} · {minutes} minutes
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}
