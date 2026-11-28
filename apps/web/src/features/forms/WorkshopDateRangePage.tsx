import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';

const dayMs = 86_400_000;
const firstArrival = '2028-02-25';
const lastArrival = '2028-03-04';
const firstDeparture = '2028-02-26';
const lastDeparture = '2028-03-05';
const maxNights = 5;
const shortDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function dateString(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && dateString(timestamp) === value ? timestamp : null;
}

type Field = 'arrival' | 'departure';
type Dates = Record<Field, string>;
type FocusRequest = { field: Field; message?: string; announce?: boolean };
const emptyDates: Dates = { arrival: '', departure: '' };

export function WorkshopDateRangePage() {
  const [dates, setDates] = useState(emptyDates);
  const [confirmed, setConfirmed] = useState<(Dates & { nights: number }) | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const issue = focusRequest?.message ? focusRequest : null;
  const arrivalInput = useRef<HTMLInputElement>(null);
  const departureInput = useRef<HTMLInputElement>(null);

  const arrivalDay = calendarDay(dates.arrival);
  const validArrival =
    arrivalDay !== null && dates.arrival >= firstArrival && dates.arrival <= lastArrival;
  const departureMin = validArrival ? dateString(arrivalDay + dayMs) : firstDeparture;
  const departureMax = validArrival
    ? dateString(Math.min(arrivalDay + maxNights * dayMs, Date.parse(lastDeparture)))
    : lastDeparture;
  const confirmationCount = confirmed
    ? `${confirmed.nights} ${confirmed.nights === 1 ? 'night' : 'nights'} confirmed.`
    : 'No dates confirmed yet.';

  useLayoutEffect(() => {
    if (focusRequest) {
      (focusRequest.field === 'arrival' ? arrivalInput : departureInput).current?.focus();
    }
  }, [focusRequest]);

  function update(field: Field, value: string) {
    setDates((prior) => ({ ...prior, [field]: value }));
    setFocusRequest(null);
  }

  function showIssue(field: Field, message: string) {
    const input = field === 'arrival' ? arrivalInput.current : departureInput.current;
    setFocusRequest({ field, message, announce: input === document.activeElement });
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validArrival) {
      showIssue('arrival', 'Choose an arrival date from February 25 through March 4, 2028.');
      return;
    }
    const departureDay = calendarDay(dates.departure);
    if (departureDay === null || dates.departure < departureMin || dates.departure > departureMax) {
      showIssue(
        'departure',
        `Choose a departure date from ${shortDate.format(Date.parse(departureMin))} through ${shortDate.format(Date.parse(departureMax))}.`,
      );
      return;
    }
    setFocusRequest(null);
    setConfirmed({ ...dates, nights: (departureDay - arrivalDay) / dayMs });
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link to={catalogAreaReturnPath('interactive')} className="text-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Workshop date range
        </h1>
        <p>
          Plan a synthetic workshop stay of one to five nights from February 25 through March 5,
          2028.
        </p>
        <p className="local-state-note">Dates stay on this page during your visit.</p>
      </header>
      <div className="form-workspace">
        <form noValidate onSubmit={confirm} aria-labelledby="date-form-heading">
          <h2 id="date-form-heading">Choose your dates</h2>
          <div className="form-field">
            <label htmlFor="workshop-arrival">Arrival date</label>
            <p className="field-hint" id="arrival-hint">
              Required. February 25 through March 4, 2028.
            </p>
            <input
              type="date"
              id="workshop-arrival"
              ref={arrivalInput}
              value={dates.arrival}
              min={firstArrival}
              max={lastArrival}
              aria-required="true"
              aria-invalid={issue?.field === 'arrival'}
              aria-describedby={issue?.field === 'arrival' ? 'date-error' : 'arrival-hint'}
              onChange={({ currentTarget }) => update('arrival', currentTarget.value)}
            />
            {issue?.field === 'arrival' && (
              <p
                id="date-error"
                className="field-error"
                role={issue.announce ? 'alert' : undefined}
              >
                {issue.message}
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="workshop-departure">Departure date</label>
            <p className="field-hint" id="departure-hint">
              {validArrival
                ? `Required. ${shortDate.format(Date.parse(departureMin))} through ${shortDate.format(Date.parse(departureMax))}.`
                : 'Required. At least one night after arrival.'}
            </p>
            <input
              type="date"
              id="workshop-departure"
              ref={departureInput}
              value={dates.departure}
              min={departureMin}
              max={departureMax}
              aria-required="true"
              aria-invalid={issue?.field === 'departure'}
              aria-describedby={issue?.field === 'departure' ? 'date-error' : 'departure-hint'}
              onChange={({ currentTarget }) => update('departure', currentTarget.value)}
            />
            {issue?.field === 'departure' && (
              <p
                id="date-error"
                className="field-error"
                role={issue.announce ? 'alert' : undefined}
              >
                {issue.message}
              </p>
            )}
          </div>
          <div className="form-actions">
            <button type="submit" className="button button-primary">
              Confirm dates
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setDates(emptyDates);
                setConfirmed(null);
                setFocusRequest({ field: 'arrival' });
              }}
            >
              Reset exercise
            </button>
          </div>
        </form>
        <section className="signup-result" aria-labelledby="date-result-heading">
          <h2 id="date-result-heading">Last confirmed range</h2>
          <p role="status" className="sr-only">
            {confirmed
              ? `${confirmationCount} Arrival ${shortDate.format(Date.parse(confirmed.arrival))}. Departure ${shortDate.format(Date.parse(confirmed.departure))}.`
              : confirmationCount}
          </p>
          <p aria-hidden="true">{confirmationCount}</p>
          {confirmed && (
            <dl className="signup-summary">
              <div>
                <dt>Arrival</dt>
                <dd>
                  <time dateTime={confirmed.arrival}>
                    {shortDate.format(Date.parse(confirmed.arrival))}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Departure</dt>
                <dd>
                  <time dateTime={confirmed.departure}>
                    {shortDate.format(Date.parse(confirmed.departure))}
                  </time>
                </dd>
              </div>
            </dl>
          )}
        </section>
      </div>
    </section>
  );
}
