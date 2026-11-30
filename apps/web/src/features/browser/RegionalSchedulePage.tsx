import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';
import './regional-schedule.css';

const regions = [
  { name: 'Phoenix', timeZone: 'America/Phoenix', latitude: 33.45, longitude: -112.07 },
  { name: 'New York', timeZone: 'America/New_York', latitude: 40.71, longitude: -74.01 },
  { name: 'London', timeZone: 'Europe/London', latitude: 51.51, longitude: -0.13 },
] as const;

const sessions = [
  { name: 'Test design clinic', instant: '2026-07-16T02:30:00Z' },
  { name: 'Release review', instant: '2026-07-16T04:00:00Z' },
];

type Region = (typeof regions)[number];
type Lookup = { pending: true; message: string } | { pending: false; message: string };

const idleLookup: Lookup = { pending: false, message: '' };
const lookupDeadlineMs = 8_000;
const timeoutMessage = 'Location lookup timed out. Choose a region manually.';

export function RegionalSchedulePage() {
  const [region, setRegion] = useState<Region>(regions[0]);
  const [lookup, setLookup] = useState<Lookup>(idleLookup);
  const invalidateLocation = useRef<(() => void) | null>(null);
  const regionControl = useRef<HTMLSelectElement>(null);
  const format = new Intl.DateTimeFormat(navigator.language, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: region.timeZone,
  });

  useEffect(() => {
    return () => {
      invalidateLocation.current?.();
    };
  }, []);

  function requestLocation() {
    if (invalidateLocation.current) return;
    if (!navigator.geolocation) {
      setLookup({ pending: false, message: 'Location is unavailable. Choose a region manually.' });
      return;
    }

    let active = true;
    const expiresAt = performance.now() + lookupDeadlineMs;
    const deadline = window.setTimeout(() => finish(timeoutMessage), lookupDeadlineMs);
    function invalidate() {
      active = false;
      window.clearTimeout(deadline);
      invalidateLocation.current = null;
    }
    function finish(message: string, match?: Region) {
      if (!active) return;
      const expired = performance.now() >= expiresAt;
      invalidate();
      if (!expired && match) setRegion(match);
      setLookup({ pending: false, message: expired ? timeoutMessage : message });
    }

    invalidateLocation.current = invalidate;
    setLookup({ pending: true, message: 'Checking your location…' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const match = regions.find(
          ({ latitude, longitude }) =>
            coords.latitude >= latitude - 1 &&
            coords.latitude <= latitude + 1 &&
            coords.longitude >= longitude - 1 &&
            coords.longitude <= longitude + 1,
        );
        finish(
          match
            ? `Location matched ${match.name}.`
            : 'No practice region matches this location. Choose a region manually.',
          match,
        );
      },
      (error) => {
        if (error.code === error.TIMEOUT) return finish(timeoutMessage);
        const reason =
          error.code === error.PERMISSION_DENIED
            ? 'Location access was denied.'
            : 'Location is unavailable.';
        finish(`${reason} Choose a region manually.`);
      },
      { timeout: 5_000 },
    );
  }

  function clearLookup() {
    invalidateLocation.current?.();
    setLookup(idleLookup);
  }

  function selectRegion(nextRegion: Region) {
    clearLookup();
    setRegion(nextRegion);
  }

  return (
    <section className="form-exercise regional-schedule" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('browser')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Regional schedule
        </h1>
        <p>Show the same synthetic workshops in a region’s local time.</p>
        <p className="local-state-note">
          Choose a region or ask your browser to match your location to one of the three practice
          areas. The exercise does not save or send coordinates.
        </p>
      </header>
      <div className="form-workspace">
        <div className="regional-controls">
          <div className="form-field">
            <label htmlFor="schedule-region">Region</label>
            <select
              id="schedule-region"
              ref={regionControl}
              value={region.name}
              onChange={({ currentTarget }) => {
                const next = regions.find(({ name }) => name === currentTarget.value);
                if (next) selectRegion(next);
              }}
            >
              {regions.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <div className="form-actions">
            <button
              className="button button-primary"
              type="button"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && event.repeat) event.preventDefault();
              }}
              onClick={lookup.pending ? clearLookup : requestLocation}
            >
              {lookup.pending ? 'Cancel location lookup' : 'Use my location'}
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                selectRegion(regions[0]);
                regionControl.current?.focus();
              }}
            >
              Reset exercise
            </button>
          </div>
          <p className="regional-status" role="status">
            {lookup.message}
          </p>
        </div>
        <section className="signup-result" aria-labelledby="regional-schedule-heading">
          <h2 id="regional-schedule-heading">{region.name} schedule</h2>
          <p className="local-state-note">{region.timeZone}</p>
          <ul className="regional-sessions">
            {sessions.map(({ name, instant }) => (
              <li key={instant}>
                <strong>{name}</strong>
                <time dateTime={instant}>{format.format(new Date(instant))}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
