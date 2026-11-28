import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { resourcePacks, useResourcePacks } from './useResourcePacks';
import '../../styles/forms.css';

export function ResourcePacksPage() {
  const { load, loadPack, reset, hasEarlierRequest } = useResourcePacks();
  const [slowBrowser, setSlowBrowser] = useState(false);
  const picker = useRef<HTMLSelectElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const status =
    load.status === 'idle'
      ? 'Choose a pack to load its resources.'
      : load.status === 'loading'
        ? `Loading ${load.pack.label} resources…`
        : load.status === 'ready'
          ? load.resources.length === 0
            ? `No resources in the ${load.pack.label} pack.`
            : `${load.resources.length} resources in the ${load.pack.label} pack.`
          : '';

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('network')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Resource packs
        </h1>
        <p>
          Load a synthetic resource pack. Select another while it loads to see which results are
          shown.
        </p>
      </header>
      <div className="form-workspace">
        <section className="signup-result" aria-labelledby="pack-controls">
          <h2 id="pack-controls">Choose a pack</h2>
          <div className="form-field">
            <label htmlFor="resource-pack">Resource pack</label>
            <select
              id="resource-pack"
              ref={picker}
              value={load.status === 'idle' ? '' : load.pack.id}
              onChange={(event) => {
                const pack = resourcePacks.find(({ id }) => id === event.currentTarget.value);
                if (pack) void loadPack(pack, slowBrowser);
              }}
            >
              <option value="" disabled>
                Choose a pack
              </option>
              {resourcePacks.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <label className="choice">
            <input
              type="checkbox"
              aria-describedby="resource-pack-simulation"
              checked={slowBrowser}
              onChange={(event) => setSlowBrowser(event.currentTarget.checked)}
            />
            Simulate a slow Browser response
          </label>
          <p id="resource-pack-simulation" className="field-hint">
            Adds three seconds to Browser loads while checked. Try Browser, then switch to API while
            it loads.
          </p>
          <div className="form-actions">
            <button
              className="button button-primary"
              type="button"
              onClick={() => {
                reset();
                setSlowBrowser(false);
                picker.current?.focus();
              }}
            >
              Reset exercise
            </button>
          </div>
        </section>
        <section className="signup-result" aria-labelledby="pack-results">
          <h2 id="pack-results" ref={resultsHeading} tabIndex={-1}>
            Pack results
          </h2>
          <p role="status">{status}</p>
          {load.status === 'failed' && (
            <>
              <p role="alert">
                Could not load the {load.pack.label} pack.{' '}
                {load.reportedOffline
                  ? 'Your browser reported being offline. Check your connection, then try again.'
                  : 'Try again.'}
              </p>
              <div className="form-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => {
                    resultsHeading.current?.focus();
                    void loadPack(load.pack, slowBrowser);
                  }}
                >
                  Retry loading
                </button>
              </div>
            </>
          )}
          {load.status === 'ready' && load.resources.length > 0 && (
            <ul
              className="pack-resource-list"
              role="list"
              aria-label={`${load.pack.label} resources`}
            >
              {load.resources.map(({ id, title, minutes }) => (
                <li key={id}>
                  <strong>{title}</strong>{' '}
                  <span>
                    {id} · {minutes} minutes
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="pack-request-status" role="status">
            {hasEarlierRequest ? 'An earlier request is still running.' : ''}
          </p>
        </section>
      </div>
    </section>
  );
}
