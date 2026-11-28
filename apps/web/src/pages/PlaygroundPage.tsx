import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';
import { catalogAreaDetailId, playgroundAreas } from '../content/playground-areas';
import { offlineGuidePath, pageRoutes } from '../content/page-routes';
import { ExecutionEvidence } from '../features/evidence/ExecutionEvidence';
import { localReviewEnabled, localReviewRoute } from '../features/review/local-review-route';
import type { PlaygroundAreaId } from '../content/playground-areas';
import '../styles/playground.css';

const workingExercises: readonly { path: string; title: string; reloadDocument?: boolean }[] = [
  pageRoutes.inputEssentials,
  pageRoutes.workshopSignup,
  pageRoutes.autosaveNotes,
  pageRoutes.testPlanBuilder,
  pageRoutes.priorityChecklist,
  pageRoutes.deliveryPreviews,
  pageRoutes.reviewQueue,
  pageRoutes.workshopDateRange,
  pageRoutes.responsiveReview,
  pageRoutes.resourceLibrary,
  pageRoutes.sessionCapacity,
  pageRoutes.inventoryWindow,
  pageRoutes.workshopAttendance,
  pageRoutes.resourcePacks,
  pageRoutes.workshopReadiness,
  pageRoutes.offlineResourceSnapshot,
  { path: offlineGuidePath, title: 'Offline workshop guide', reloadDocument: true },
  pageRoutes.resourceCsv,
  pageRoutes.savedDrafts,
  pageRoutes.savedKitList,
  pageRoutes.frameIsolation,
  { ...pageRoutes.cookiePreferences, reloadDocument: true },
  pageRoutes.regionalSchedule,
];

export function PlaygroundPage() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  const requested = params.getAll('area');
  const defaultArea = playgroundAreas[0];
  const area =
    (requested.length === 1
      ? playgroundAreas.find((item) => item.id === requested[0])
      : undefined) ?? defaultArea;

  function selectArea(id: PlaygroundAreaId) {
    if (id === area.id) return;
    const nextParams = new URLSearchParams(params);
    if (id === defaultArea.id) nextParams.delete('area');
    else nextParams.set('area', id);
    void navigate({ pathname, search: nextParams.toString(), hash });
  }

  return (
    <>
      <section className="playground-introduction" aria-labelledby="page-heading">
        <div>
          <h1 id="page-heading" tabIndex={-1}>
            Playwright Playground
          </h1>
          <p className="hero-introduction">
            Try a synthetic workflow, then write a test for it. Each exercise shows how to reset it.
          </p>
          <Link
            className="button button-primary playground-start"
            to={pageRoutes.inputEssentials.path}
          >
            Start with Input essentials <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="exercise-catalog" aria-labelledby="catalog-heading">
        <div className="catalog-intro">
          <h2 id="catalog-heading">Choose what you want to practice</h2>
        </div>
        <div className="area-picker" role="group" aria-label="Browse exercise areas">
          {playgroundAreas.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={area.id === item.id}
              aria-controls={catalogAreaDetailId}
              onClick={() => selectArea(item.id)}
            >
              <span className="area-index" aria-hidden="true">
                0{index + 1}
              </span>
              <strong>{item.label}</strong>
              <small>{item.summary}</small>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
        <details className="playground-scope">
          <summary>
            All working exercises <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <ul role="list">
            {workingExercises.map(({ path, title, reloadDocument }) => (
              <li key={path}>
                <Link className="text-link" to={path} reloadDocument={reloadDocument}>
                  Open {title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
        <section
          id={catalogAreaDetailId}
          className="area-detail"
          aria-labelledby="area-heading"
          tabIndex={-1}
        >
          {area.id === 'accessibility' && (
            <p>
              <Link className="text-link" to="/lab/visual/responsive-review">
                Try the responsive review →
              </Link>
            </p>
          )}
          {area.id === 'interactive' && (
            <>
              <p>
                <Link className="text-link" to="/lab/interactive/priority-checklist">
                  Try drag-and-drop and move controls →
                </Link>
              </p>
              <p>
                <Link className="text-link" to="/lab/interactive/delivery-previews">
                  Try independent delivery previews →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.reviewQueue.path}>
                  Try record action menus →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.workshopDateRange.path}>
                  Try native date range controls →
                </Link>
              </p>
            </>
          )}
          {area.id === 'network' && (
            <>
              <p>
                <Link className="text-link" to="/lab/network/resource-packs">
                  Try overlapping resource requests →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.workshopReadiness.path}>
                  Try polling workshop readiness →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.offlineResourceSnapshot.path}>
                  Try a saved copy while offline →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={offlineGuidePath} reloadDocument>
                  Try offline page loading →
                </Link>
              </p>
              {localReviewEnabled && (
                <p>
                  <Link className="text-link" to={localReviewRoute.path}>
                    Open local review records
                  </Link>
                </p>
              )}
            </>
          )}
          {area.id === 'browser' && (
            <>
              <p>
                <Link className="text-link" to={pageRoutes.frameIsolation.path}>
                  Try isolated frame controls →
                </Link>
              </p>
              <p>
                <Link className="text-link" to="/lab/browser/saved-drafts">
                  Try saved drafts and native confirmation →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.savedKitList.path}>
                  Try browser database storage →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.cookiePreferences.path} reloadDocument>
                  Try scoped browser cookies →
                </Link>
              </p>
              <p>
                <Link className="text-link" to="/lab/browser/regional-schedule">
                  Try regional times and location permissions →
                </Link>
              </p>
            </>
          )}
          {area.id === 'files' && (
            <p>
              <Link className="text-link" to="/lab/files/resource-csv">
                Try CSV import and preview →
              </Link>
            </p>
          )}
          {area.id === 'tables' && (
            <>
              <p>
                <Link className="text-link" to={pageRoutes.sessionCapacity.path}>
                  Try row selection and capacity editing →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.inventoryWindow.path}>
                  Try a virtualized inventory →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.workshopAttendance.path}>
                  Try the workshop attendance report →
                </Link>
              </p>
            </>
          )}
          {(area.id === 'tables' || area.id === 'network' || area.id === 'browser') && (
            <p>
              <Link className="text-link" to="/lab/tables/resource-library">
                Try the working resource table →
              </Link>
            </p>
          )}
          {(area.id === 'forms' || area.id === 'interactive') && (
            <p>
              <Link className="text-link" to="/lab/forms/input-essentials">
                Try the working form & review dialog →
              </Link>
            </p>
          )}
          {area.id === 'forms' && (
            <>
              <p>
                <Link className="text-link" to="/lab/forms/workshop-signup">
                  Try conditional inputs and topic autocomplete →
                </Link>
              </p>
              <p>
                <Link className="text-link" to="/lab/forms/autosave-notes">
                  Try autosave and timed undo →
                </Link>
              </p>
              <p>
                <Link className="text-link" to={pageRoutes.testPlanBuilder.path}>
                  Try multi-step plan building →
                </Link>
              </p>
            </>
          )}
          <div aria-live="polite" aria-atomic="true">
            <div className="area-introduction">
              <span className="status-label">
                <span className="status-ring" aria-hidden="true" />
                {area.id === 'forms'
                  ? 'Form validation, autocomplete, autosave, and multi-step planning available'
                  : area.id === 'interactive'
                    ? 'Review dialog, Priority checklist, Delivery previews, and native date controls available'
                    : area.id === 'tables'
                      ? 'Resource filtering, inline editing, and virtualized inventory available'
                      : area.id === 'network'
                        ? 'Loading, retry, and overlapping requests available'
                        : area.id === 'files'
                          ? 'CSV import and export available · Browser-local'
                          : area.id === 'browser'
                            ? 'Detail tabs, frame previews, saved drafts and kit lists, and regional schedules available'
                            : area.id === 'accessibility'
                              ? 'Responsive review available'
                              : 'Planned exercises'}
              </span>
              <h3 id="area-heading">{area.title}</h3>
              <p>{area.introduction}</p>
            </div>
            <dl className="exercise-list">
              {area.exercises.map(({ name, behavior }) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{behavior}</dd>
                </div>
              ))}
            </dl>
          </div>
          <details className="exercise-notes" key={area.id}>
            <summary>
              Testing ideas and reset behavior
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className="exercise-note-columns">
              <div>
                <h4>Things to try</h4>
                <ul>
                  {area.testIdeas.map((idea) => (
                    <li key={idea}>{idea}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4>Starting over</h4>
                <p>{area.reset}</p>
              </div>
            </div>
          </details>
        </section>
      </section>

      <section className="playground-approach" aria-labelledby="approach-heading">
        <div>
          <p className="eyebrow">Using the playground</p>
          <h2 id="approach-heading">Write a test. Inspect the result. Try another case.</h2>
        </div>
        <div>
          <p>
            Try an exercise on your own or use its testing notes. The companion Playwright suite
            shows how to set up scenarios, verify results, isolate tests, and diagnose failures.
          </p>
          <p>
            The goal is a useful range of testable behavior, from straightforward interactions to
            timing, data, and multi-user scenarios. Every completed exercise needs meaningful checks
            and a reliable way to reproduce its state.
          </p>
        </div>
      </section>
      <ExecutionEvidence />
      <div className="lab-return">
        <Link to="/" className="text-link">
          <ArrowLeft size={16} aria-hidden="true" />
          Return to the portfolio
        </Link>
      </div>
    </>
  );
}
