import { ArrowLeft, FlaskConical } from 'lucide-react';
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="not-found">
      <p className="eyebrow">404 · Page not found</p>
      <h1 id="page-heading" tabIndex={-1}>
        A small <em>detour.</em>
      </h1>
      <p>This page isn’t part of the portfolio. Let’s get you back to familiar ground.</p>
      <div className="flex flex-wrap items-center gap-6">
        <Link className="button button-primary" to="/">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to the portfolio
        </Link>
        <Link className="text-link" to="/lab">
          <FlaskConical size={16} aria-hidden="true" />
          Explore the playground
        </Link>
      </div>
    </section>
  );
}
