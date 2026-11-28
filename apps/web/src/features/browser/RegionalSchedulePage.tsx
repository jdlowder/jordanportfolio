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

export function RegionalSchedulePage() {
  const [region, setRegion] = useState<Region>(regions[0]);
  const [lookup, setLookup] = useState<Lookup>(idleLookup);
  const requestId = useRef(0);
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
      requestId.current += 1;
    };
  }, []);

  function requestLocation() {
    if (!navigator.geolocation) {
      setLookup({ pending: false, message: 'Location is unavailable. Choose a region manually.' });
      return;
    }

    const id = ++requestId.current;
    setLookup({ pending: true, message: 'Checking your location…' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== requestId.current) return;
        const match = regions.find(
          ({ latitude, longitude }) =>
            coords.latitude >= latitude - 1 &&
            coords.latitude <= latitude + 1 &&
            coords.longitude >= longitude - 1 &&
            coords.longitude <= longitude + 1,
        );
        if (!match) {
          setLookup({
            pending: false,
            message: 'No practice region matches this location. Choose a region manually.',
          });
          return;
        }
        setRegion(match);
        setLookup({ pending: false, message: `Location matched ${match.name}.` });
      },
      (error) => {
        if (id !== requestId.current) return;
        const reason =
          error.code === error.PERMISSION_DENIED
            ? 'Location access was denied.'
            : error.code === error.TIMEOUT
              ? 'Location lookup timed out.'
              : 'Location is unavailable.';
        setLookup({ pending: false, message: `${reason} Choose a region manually.` });
      },
      { timeout: 5_000 },
    );
  }

  function clearLookup() {
    requestId.current += 1;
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
