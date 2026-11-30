import { useEffect, useState } from 'react';
import { readBoundedJson } from '../../app/read-bounded-json';
import { playgroundEvidenceHeadingId } from '../../content/page-routes';
import {
  evidenceLanes,
  evidenceStatus,
  maxEvidenceLength,
  nextEvidenceStatusChange,
  parseReviewedEvidence,
  readReleaseRevision,
  reviewedEvidenceFile,
} from './reviewed-evidence';
import type { ReviewedEvidence } from './reviewed-evidence';

type VerifiedRun = { releaseRevision: string; summary: ReviewedEvidence };
type EvidenceView =
  | 'loading'
  | 'missing'
  | 'unavailable'
  | (VerifiedRun & { status: ReturnType<typeof evidenceStatus> });

const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});
const evidenceLoadDeadline = 8_000;
const evidenceClockCheckMs = 60_000;

function mediaType(response: Response) {
  return response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
}

function readEvidenceJson(response: Response): Promise<unknown> {
  if (!response.ok || mediaType(response) !== 'application/json') {
    throw new Error('Evidence response unavailable');
  }
  return readBoundedJson(response, maxEvidenceLength);
}

async function loadEvidence(signal: AbortSignal): Promise<VerifiedRun | 'missing' | 'unavailable'> {
  const base = import.meta.env.BASE_URL;
  const options = { signal, cache: 'no-store', redirect: 'error' } as const;
  const response = await fetch(`${base}${reviewedEvidenceFile}`, options);
  if (response.status === 404) return 'missing';
  // A Vite fallback can return the app document for a file absent from a local build.
  if (response.ok && mediaType(response) === 'text/html') return 'missing';
  const summary = parseReviewedEvidence(await readEvidenceJson(response));
  const release = await fetch(`${base}release.json`, options);
  const releaseRevision = readReleaseRevision(await readEvidenceJson(release), base);
  const htmlRevision = document
    .querySelector('meta[name="jl-release-revision"]')
    ?.getAttribute('content');
  if (!releaseRevision || htmlRevision !== releaseRevision) return 'unavailable';
  return { releaseRevision, summary };
}

function watchEvidenceAge(run: VerifiedRun, onStatus: (view: EvidenceView) => void) {
  const { summary, releaseRevision } = run;
  let timer: number | undefined;
  let previous: ReturnType<typeof evidenceStatus> | undefined;

  function update() {
    window.clearTimeout(timer);
    const now = Date.now();
    const status = evidenceStatus(summary, releaseRevision, now);
    if (status !== previous) {
      previous = status;
      onStatus({ ...run, status });
    }
    const next = nextEvidenceStatusChange(summary, releaseRevision, now);
    if (next !== null && document.visibilityState === 'visible') {
      timer = window.setTimeout(update, Math.min(next - now, evidenceClockCheckMs));
    }
  }

  function updateWhenVisible() {
    if (document.visibilityState === 'visible') update();
    else window.clearTimeout(timer);
  }

  document.addEventListener('visibilitychange', updateWhenVisible);
  window.addEventListener('pageshow', updateWhenVisible);
  update();

  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', updateWhenVisible);
    window.removeEventListener('pageshow', updateWhenVisible);
  };
}

export function ExecutionEvidence() {
  const [view, setView] = useState<EvidenceView>('loading');
  useEffect(() => {
    let stopWatching: (() => void) | undefined;
    const controller = new AbortController();
    const deadline = window.setTimeout(() => {
      controller.abort();
      setView('unavailable');
    }, evidenceLoadDeadline);
    function stop() {
      window.clearTimeout(deadline);
      controller.abort();
    }
    void loadEvidence(controller.signal)
      .then(
        (result) => {
          if (controller.signal.aborted) return;
          if (typeof result === 'string') setView(result);
          else stopWatching = watchEvidenceAge(result, setView);
        },
        () => {
          if (!controller.signal.aborted) setView('unavailable');
        },
      )
      .finally(stop);
    return () => {
      stop();
      stopWatching?.();
    };
  }, []);

  const summary = typeof view === 'object' ? view.summary : null;
  const status =
    typeof view === 'object'
      ? view.status
      : view === 'loading'
        ? 'Checking for public results…'
        : 'Public results unavailable';

  return (
    <section className="evidence-section" aria-labelledby={playgroundEvidenceHeadingId}>
      <div>
        <p className="eyebrow">Execution evidence</p>
        <h2 id={playgroundEvidenceHeadingId} tabIndex={-1}>
          Current test coverage
        </h2>
      </div>
      <div className="evidence-state">
        <div role="status" aria-atomic="true">
          <p className="status-label">{status}</p>
          {view === 'missing' && <p>No reviewed run is attached to this build.</p>}
          {view === 'unavailable' && (
            <p>The run summary or the build revision could not be verified.</p>
          )}
        </div>
        {summary && typeof view === 'object' && (
          <>
            <p>Foundation quality · {summary.runner}</p>
            <dl className="run-details">
              <div>
                <dt>Run revision</dt>
                <dd>
                  <code>{summary.revision}</code>
                </dd>
              </div>
              <div>
                <dt>Build revision</dt>
                <dd>
                  <code>{view.releaseRevision}</code>
                </dd>
              </div>
              <div>
                <dt>Started (UTC)</dt>
                <dd>
                  <time dateTime={summary.startedAt}>
                    {dateFormat.format(new Date(summary.startedAt))}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Completed (UTC)</dt>
                <dd>
                  <time dateTime={summary.completedAt}>
                    {dateFormat.format(new Date(summary.completedAt))}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>
                  {Math.ceil(
                    (Date.parse(summary.completedAt) - Date.parse(summary.startedAt)) / 1000,
                  )}{' '}
                  seconds
                </dd>
              </div>
            </dl>
            {summary.lanes.length > 0 && (
              <ul className="run-lanes" role="list" aria-label="Suite results">
                {summary.lanes.map(({ id, passed, failed, flaky, skipped }) => (
                  <li key={id}>
                    <strong>{evidenceLanes[id]}</strong>
                    <span>
                      {passed} passed · {failed} failed · {flaky} flaky · {skipped} skipped
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <a
              className="text-link"
              href={`https://github.com/${summary.repository}/actions/runs/${summary.runId}/attempts/${summary.attempt}`}
            >
              View GitHub Actions run
            </a>
          </>
        )}
      </div>
    </section>
  );
}
