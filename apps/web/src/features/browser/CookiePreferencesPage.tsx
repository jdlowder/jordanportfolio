import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useHref, useLocation } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { pageRoutes } from '../../content/page-routes';
import {
  clearCookiePreference,
  cookiePath,
  defaultCookiePreference,
  displays,
  durations,
  readCookiePreference,
  saveCookiePreference,
} from './cookie-preferences';
import '../../styles/forms.css';

const sampleResources = [
  { name: 'Accessible forms checklist', minutes: 20 },
  { name: 'Network retry walkthrough', minutes: 35 },
];

function loadPreference() {
  try {
    const saved = readCookiePreference();
    return {
      draft: saved ?? defaultCookiePreference,
      notice: saved ? 'Saved preference restored.' : 'Using the default display.',
      error: '',
    };
  } catch {
    return {
      draft: defaultCookiePreference,
      notice: 'Using the default display.',
      error: 'The saved preference could not be read. Save a new preference or reset it.',
    };
  }
}

export function CookiePreferencesPage() {
  const { search, hash } = useLocation();
  if (location.pathname !== cookiePath && location.pathname !== `${cookiePath}/`) {
    return <CanonicalCookiePage search={search} hash={hash} />;
  }
  return <CookiePreferencesEditor />;
}

function CanonicalCookiePage({ search, hash }: { search: string; hash: string }) {
  const href = useHref({ pathname: pageRoutes.cookiePreferences.path, search, hash });
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return <a href={href}>Open Cookie preferences</a>;
}

function CookiePreferencesEditor() {
  const [{ draft, notice, error }, setState] = useState(loadPreference);

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link to={catalogAreaReturnPath('browser')} className="text-link" reloadDocument>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Cookie preferences
        </h1>
        <p>
          Choose how to display synthetic workshop resources. Save to remember your choice in this
          browser.
        </p>
      </header>
      <div className="form-workspace">
        <form
          aria-label="Resource display preferences"
          onSubmit={(event) => {
            event.preventDefault();
            try {
              const result = saveCookiePreference(draft);
              setState({
                draft,
                notice:
                  result === 'saved'
                    ? 'Display preference saved.'
                    : 'This preference is already saved.',
                error: '',
              });
            } catch {
              setState({
                draft,
                notice: '',
                error: 'The preference could not be saved. You can still use the preview.',
              });
            }
          }}
        >
          <fieldset>
            <legend>Resource display</legend>
            {displays.map(({ value, label }) => (
              <label key={value} className="choice">
                <input
                  type="radio"
                  name="display"
                  checked={draft.display === value}
                  onChange={() =>
                    setState((prior) => ({
                      ...prior,
                      notice: '',
                      draft: { ...prior.draft, display: value },
                    }))
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Keep this preference</legend>
            {durations.map(({ value, label }) => (
              <label key={value} className="choice">
                <input
                  type="radio"
                  name="duration"
                  checked={draft.duration === value}
                  onChange={() =>
                    setState((prior) => ({
                      ...prior,
                      notice: '',
                      draft: { ...prior.draft, duration: value },
                    }))
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="form-actions">
            <button className="button button-primary" type="submit">
              Save preference
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                try {
                  clearCookiePreference();
                  setState({
                    draft: defaultCookiePreference,
                    notice: 'Display preference reset.',
                    error: '',
                  });
                } catch {
                  setState({
                    draft,
                    notice: '',
                    error: 'The saved preference could not be cleared. Try resetting again.',
                  });
                }
              }}
            >
              Reset preference
            </button>
          </div>
          <p role="status" className="field-hint">
            {notice}
          </p>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </form>
        <section className="signup-result" aria-labelledby="display-preview-heading">
          <h2 id="display-preview-heading">Display preview</h2>
          <ul className="pack-resource-list" role="list" aria-label="Workshop resources">
            {sampleResources.map(({ name, minutes }) => (
              <li key={name}>
                <strong>{name}</strong>
                {draft.display === 'details' && <span>Duration: {minutes} minutes</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
