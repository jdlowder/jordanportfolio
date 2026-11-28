import { useState } from 'react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';
import './frame-isolation.css';

const cards = [
  { title: 'Draft review', check: 'Confirm the workshop title matches the agenda.' },
  { title: 'Final review', check: 'Confirm the checklist includes keyboard navigation.' },
] as const;

function ReviewFrame({ title, check }: (typeof cards)[number]) {
  const [revision, setRevision] = useState(0);
  // These documents use fixed synthetic copy and contain no scripts or external resources.
  const document = `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
        <title>${title} checklist</title>
        <style>
          :root {
            color-scheme: dark;
            background: #4b3d36;
            color: #fff8f1;
            accent-color: #f3b185;
            font: 1rem / 1.55 system-ui, sans-serif;
          }
          body { margin: 0; }
          main { padding: 1rem; overflow-wrap: anywhere; }
          h1 { margin: 0; font-size: 1.125rem; }
          p { margin-block: 0.5rem 0.75rem; }
          label { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; cursor: pointer; }
          input { margin: 0; width: 1.125rem; height: 1.125rem; flex: 0 0 auto; }
          input:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
        </style>
      </head>
      <body>
        <main>
          <h1>Checklist</h1>
          <p>${check}</p>
          <label><input type="checkbox" autocomplete="off"> Mark reviewed</label>
        </main>
      </body>
    </html>`;
  return (
    <section className="signup-result frame-isolation-card" aria-label={title}>
      <h2>{title}</h2>
      <iframe key={revision} title={`${title} frame`} sandbox="" srcDoc={document} />
      <button
        className="button button-secondary"
        type="button"
        onClick={() => setRevision((value) => value + 1)}
      >
        Reset {title.toLowerCase()}
      </button>
    </section>
  );
}

export function FrameIsolationPage() {
  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('browser')}>
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Frame isolation
        </h1>
        <p>Mark each synthetic checklist reviewed. Resetting one card leaves the other alone.</p>
      </header>
      <div className="frame-isolation-grid">
        {cards.map((card) => (
          <ReviewFrame key={card.title} {...card} />
        ))}
      </div>
    </section>
  );
}
