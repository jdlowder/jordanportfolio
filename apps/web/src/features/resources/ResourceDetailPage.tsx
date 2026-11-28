import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ThemeControl } from '../../components/ThemeControl';
import { applyDocumentMetadata } from '../../content/document-metadata';
import { resourceDetailMetadata } from '../../content/page-routes';
import { useResources } from './useResources';
import type { Resource } from './resource-model';
import '../../styles/resources.css';

function ResourceReview({ resource }: { resource: Resource }) {
  const [reviewed, setReviewed] = useState(false);
  const checkbox = useRef<HTMLInputElement>(null);
  return (
    <>
      <h1 id="page-heading" tabIndex={-1}>
        {resource.title}
      </h1>
      <dl className="resource-detail-values" aria-label="Resource facts">
        <div>
          <dt>ID</dt>
          <dd>{resource.id}</dd>
        </div>
        <div>
          <dt>Category</dt>
          <dd>{resource.category}</dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd>{resource.minutes} minutes</dd>
        </div>
      </dl>
      <p className="resource-note">
        Synthetic practice data. Review status belongs only to this view and is discarded on reload.
      </p>
      <label className="resource-review-check">
        <input
          ref={checkbox}
          type="checkbox"
          checked={reviewed}
          onChange={(event) => setReviewed(event.currentTarget.checked)}
        />{' '}
        Mark reviewed
      </label>
      <p role="status">{reviewed ? 'Reviewed in this view.' : 'Not reviewed in this view.'}</p>
      <button
        className="button"
        type="button"
        onClick={() => {
          setReviewed(false);
          checkbox.current?.focus();
        }}
      >
        Reset review
      </button>
    </>
  );
}

function DetailContent({ resourceId, focusMain }: { resourceId: string; focusMain: () => void }) {
  const { load, retry } = useResources();
  const resource =
    load.status === 'ready' ? load.resources.find((row) => row.id === resourceId) : undefined;
  if (load.status === 'loading')
    return (
      <>
        <h1 id="page-heading">Resource detail</h1>
        <p role="status">Loading resource detail…</p>
      </>
    );
  if (load.status === 'failed')
    return (
      <>
        <h1 id="page-heading">Resource detail</h1>
        <div className="resource-error">
          <p role="alert">Resource detail could not be loaded. Try again.</p>
          <button
            className="button button-primary"
            type="button"
            onClick={() => {
              focusMain();
              retry();
            }}
          >
            Retry detail
          </button>
        </div>
      </>
    );
  if (!resource) return <UnavailableResource />;
  return <ResourceReview key={resource.id} resource={resource} />;
}

function UnavailableResource() {
  return (
    <>
      <h1 id="page-heading">Resource unavailable</h1>
      <p role="status">This resource ID is not available. Choose a record from the library.</p>
    </>
  );
}

// A separate document surface: it deliberately does not mount the library or an iframe.
export function ResourceDetailPage() {
  const { resourceId } = useParams();
  const main = useRef<HTMLElement>(null);
  const validId = resourceId !== undefined && /^R-\d{3}$/.test(resourceId);
  useEffect(() => {
    applyDocumentMetadata(resourceDetailMetadata(resourceId));
  }, [resourceId]);
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="resource-detail-document">
        <header className="resource-detail-header" aria-label="Resource detail appearance">
          <p className="eyebrow">Resource detail · Local practice</p>
          <ThemeControl />
        </header>
        <main ref={main} id="main-content" tabIndex={-1} aria-label="Resource detail">
          {validId ? (
            <DetailContent
              key={resourceId}
              resourceId={resourceId}
              focusMain={() => main.current?.focus()}
            />
          ) : (
            <UnavailableResource />
          )}
        </main>
        <footer aria-label="Resource detail navigation">
          <Link
            className="text-link"
            to="/lab/tables/resource-library"
            target="_blank"
            rel="noopener noreferrer"
          >
            Browse library (opens in new tab)
          </Link>
        </footer>
      </div>
    </>
  );
}
