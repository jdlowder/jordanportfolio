import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { fetchRoomCounts, pollInterval, requestDeadline, roomTotal } from './workshop-readiness';
import '../../styles/forms.css';

type Run = { timer?: number; request?: AbortController };

type Monitoring = {
  phase: 'idle' | 'checking' | 'waiting' | 'paused' | 'failed' | 'ready';
  confirmed: readonly number[];
};

const initial: Monitoring = { phase: 'idle', confirmed: [] };
const stepLabels = ['Queued', 'Checking rooms', 'Ready'];

function cancelRun(run: Run | null) {
  if (!run) return;
  window.clearTimeout(run.timer);
  run.request?.abort();
}

export function WorkshopReadinessPage() {
  const [monitoring, setMonitoring] = useState(initial);
  const active = useRef<Run | null>(null);
  const action = useRef<HTMLButtonElement>(null);
  const { phase, confirmed } = monitoring;

  useEffect(
    () => () => {
      const run = active.current;
      active.current = null;
      cancelRun(run);
    },
    [],
  );

  async function check(run: Run, previous: readonly number[]) {
    if (active.current !== run) return;
    const request = new AbortController();
    run.request = request;
    const deadline = window.setTimeout(() => request.abort(), requestDeadline);
    run.timer = deadline;
    setMonitoring({ phase: 'checking', confirmed: previous });

    let count: number;
    try {
      const observations = await fetchRoomCounts(request.signal);
      const observation = observations[previous.length];
      if (observation === undefined) throw new Error('No workshop status for this check.');
      count = observation;
    } catch {
      // Invalid HTTP status can be detected before the response body finishes.
      request.abort();
      if (active.current === run) {
        active.current = null;
        setMonitoring({ phase: 'failed', confirmed: previous });
      }
      return;
    } finally {
      window.clearTimeout(deadline);
      run.request = undefined;
    }

    if (active.current !== run) return;
    const next = [...previous, count];
    if (count === roomTotal) {
      active.current = null;
      setMonitoring({ phase: 'ready', confirmed: next });
    } else {
      setMonitoring({ phase: 'waiting', confirmed: next });
      run.timer = window.setTimeout(() => void check(run, next), pollInterval);
    }
  }

  function toggleMonitoring() {
    if (phase === 'ready') return;
    const run = active.current;
    if (phase === 'checking' || phase === 'waiting') {
      if (!run) return;
      active.current = null;
      cancelRun(run);
      setMonitoring((current) => ({ phase: 'paused', confirmed: current.confirmed }));
    } else {
      if (run) return;
      const next: Run = {};
      active.current = next;
      void check(next, confirmed);
    }
    action.current?.focus();
  }

  function reset() {
    const run = active.current;
    active.current = null;
    cancelRun(run);
    setMonitoring(initial);
    action.current?.focus();
  }

  const status = {
    idle: 'Start monitoring to check workshop readiness.',
    checking: `Running check ${confirmed.length + 1} of ${stepLabels.length}…`,
    waiting: `${stepLabels[confirmed.length - 1]}. Next check in one second.`,
    paused: `Monitoring paused. Resume to run check ${confirmed.length + 1} of ${stepLabels.length}.`,
    failed: '',
    ready: 'Workshop ready. Monitoring complete.',
  }[phase];
  const actionLabel = {
    idle: 'Start monitoring',
    checking: 'Pause monitoring',
    waiting: 'Pause monitoring',
    paused: 'Resume monitoring',
    failed: 'Retry check',
    ready: 'Monitoring complete',
  }[phase];

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('network')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Workshop readiness
        </h1>
        <p>
          Follow a simulated workshop as its rooms become ready. Each check loads the synthetic
          status feed, then monitoring stops when all three rooms are ready.
        </p>
      </header>
      <div className="form-workspace">
        <section className="signup-result" aria-labelledby="readiness-controls">
          <h2 id="readiness-controls">Readiness monitor</h2>
          <p>
            Pause and resume without losing confirmed checks. Retry any failed check to continue.
          </p>
          <div className="form-actions">
            <button
              ref={action}
              className="button button-primary readiness-action"
              type="button"
              aria-disabled={phase === 'ready' || undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && event.repeat) event.preventDefault();
              }}
              onClick={toggleMonitoring}
            >
              {actionLabel}
            </button>
            <button className="button button-secondary" type="button" onClick={reset}>
              Reset exercise
            </button>
          </div>
        </section>
        <section className="signup-result" aria-labelledby="readiness-results">
          <h2 id="readiness-results">Readiness results</h2>
          <p role="status">{status}</p>
          <div role="alert">
            {phase === 'failed' &&
              `Check ${confirmed.length + 1} could not load. Retry the check to continue.`}
          </div>
          {confirmed.length > 0 && (
            <ol className="pack-resource-list" role="list" aria-label="Confirmed checks">
              {confirmed.map((count, index) => (
                <li key={stepLabels[index]}>
                  <strong>{stepLabels[index]}</strong>{' '}
                  <span>
                    {count} of {roomTotal} rooms ready
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  );
}
