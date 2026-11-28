import { useRef, useState } from 'react';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';
import '../../styles/responsive-review.css';

export function ResponsiveReviewPage() {
  const [expanded, setExpanded] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const disclosure = useRef<HTMLButtonElement>(null);

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('accessibility')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Responsive review
        </h1>
        <p>Open the details and mark the synthetic narrow-layout check as reviewed.</p>
      </header>
      <div className="form-workspace responsive-review">
        <section className="signup-result" aria-labelledby="review-run">
          <h2 id="review-run">Synthetic run</h2>
          <dl className="signup-summary">
            <div>
              <dt>Run</dt>
              <dd>DEMO-014</dd>
            </div>
            <div>
              <dt>Viewport</dt>
              <dd>320 CSS pixels</dd>
            </div>
            <div>
              <dt>Check</dt>
              <dd>Responsive action layout</dd>
            </div>
          </dl>
        </section>
        <section className="signup-result" aria-labelledby="review-heading">
          <h2 id="review-heading">Narrow layout review</h2>
          <button
            className="button button-secondary review-disclosure"
            ref={disclosure}
            type="button"
            aria-expanded={expanded}
            aria-controls="review-details"
            onClick={() => setExpanded((open) => !open)}
          >
            Review narrow layout
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <section
            id="review-details"
            aria-labelledby="review-details-heading"
            hidden={!expanded}
            className="review-details"
          >
            <h3 id="review-details-heading">Review details</h3>
            <p>
              Check that full action labels stay readable and the page fits without horizontal
              scrolling.
            </p>
            <label className="choice">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewed(event.currentTarget.checked)}
              />
              Mark narrow layout reviewed
            </label>
          </section>
          <p className="review-status" role="status">
            {reviewed ? 'Narrow layout reviewed.' : 'Review pending.'}
          </p>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => {
              setExpanded(false);
              setReviewed(false);
              disclosure.current?.focus();
            }}
          >
            Reset exercise
          </button>
        </section>
      </div>
    </section>
  );
}
