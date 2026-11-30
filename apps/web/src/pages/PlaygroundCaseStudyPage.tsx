import { ArrowLeft, ArrowUpRight, FileCheck2, Keyboard, Waypoints } from 'lucide-react';
import { Link } from 'react-router';
import {
  pageRoutes,
  playgroundEvidenceHeadingId,
  portfolioProjectHeadingId,
} from '../content/page-routes';
import '../styles/project-case-study.css';

const examples = [
  {
    id: 'request-order',
    heading: 'The latest request owns the result',
    experience:
      'Resource packs loads real files. Turn on the slow Browser response and switch to API while Browser is loading. The earlier result cannot replace the newer one.',
    verification:
      'I control response order in the test and check the exact records that remain on screen. Separate cases verify cancellation and recovery.',
    exercise: pageRoutes.resourcePacks,
    Icon: Waypoints,
  },
  {
    id: 'file-boundaries',
    heading: 'Validate a whole file before accepting it',
    experience:
      'Resource CSV checks the whole file before showing any rows. Replacing a file clears the former preview, so a rejected file cannot leave a stale download available.',
    verification:
      'I use real file inputs and inspect the downloaded bytes for quoting, line breaks, and spreadsheet formula prefixes.',
    exercise: pageRoutes.resourceCsv,
    Icon: FileCheck2,
  },
  {
    id: 'keyboard-actions',
    heading: 'Keep focus on the right record',
    experience:
      'The Review queue gives each record its own action menu. You can change a status by keyboard, then continue from the same record.',
    verification:
      'I verify the actual focused element after activation and dismissal, and check that a command changes only the intended record.',
    exercise: pageRoutes.reviewQueue,
    Icon: Keyboard,
  },
];

export function PlaygroundCaseStudyPage() {
  return (
    <div className="project-case">
      <Link
        className="text-link project-back"
        to={{ pathname: pageRoutes.portfolio.path, hash: `#${portfolioProjectHeadingId}` }}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to project overview
      </Link>
      <header className="project-case-hero">
        <p className="project-case-kind">Independent project</p>
        <h1 id="page-heading" tabIndex={-1}>
          Playwright Playground <em>case study</em>
        </h1>
        <p className="project-case-lede">
          I built an interactive web application and its Playwright test framework together. The
          workflows use synthetic data, so you can try the same behavior the tests verify.
        </p>
        <Link className="button button-primary" to={pageRoutes.playground.path}>
          Open the Playground <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </header>

      <section className="project-case-examples" aria-labelledby="project-examples-heading">
        <h2 id="project-examples-heading">Three workflows to try</h2>
        <div className="project-case-grid">
          {examples.map(({ id, heading, experience, verification, exercise, Icon }) => (
            <article key={id} aria-labelledby={id} className="project-case-example">
              <Icon size={28} strokeWidth={1.6} aria-hidden="true" />
              <h3 id={id}>{heading}</h3>
              <p>{experience}</p>
              <p className="project-case-verification">{verification}</p>
              <Link className="text-link" to={exercise.path}>
                Try {exercise.title} <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="project-case-run" aria-labelledby="project-run-heading">
        <div>
          <h2 id="project-run-heading">How I verify the project</h2>
          <p>
            Playwright runs against a built preview. I keep tests focused on outcomes a visitor can
            observe, from the rows that survive a request race to where focus lands after a menu
            closes. Failed browser tests can retain traces, screenshots, and video for diagnosis.
          </p>
          <p className="project-case-local-review">
            The local competing-edit test opens two browser sessions on one synthetic review record.
            One save advances the record version in SQLite. The other editor keeps its draft,
            reviews the saved version, and can then retry. The test starts its own loopback API and
            database.
          </p>
          <Link
            className="text-link project-case-evidence"
            to={{ pathname: pageRoutes.playground.path, hash: `#${playgroundEvidenceHeadingId}` }}
          >
            View execution evidence <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="project-case-commands">
          <h3>Run from a local checkout</h3>
          <dl>
            <div>
              <dt>Install dependencies and browsers</dt>
              <dd>
                <code>npm ci</code>
              </dd>
              <dd>
                <code>npm exec -- playwright install chromium firefox webkit</code>
              </dd>
            </div>
            <div>
              <dt>Full Chromium regression</dt>
              <dd>
                <code>npm run test:e2e</code>
              </dd>
            </div>
            <div>
              <dt>Critical Chromium, Firefox, and WebKit flows</dt>
              <dd>
                <code>npm run test:critical</code>
              </dd>
            </div>
            <div>
              <dt>Local shards with a merged report</dt>
              <dd>
                <code>npm run test:e2e:sharded</code>
              </dd>
            </div>
            <div>
              <dt>Competing edits against a local API</dt>
              <dd>
                <code>
                  npm run test:review-browser{' '}
                  <span className="project-case-command-option">-- --grep</span> "two browser
                  contexts reconcile competing saves"
                </code>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
