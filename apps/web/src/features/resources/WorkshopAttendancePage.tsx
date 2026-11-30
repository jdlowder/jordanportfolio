import { useEffect, useLayoutEffect, useReducer, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { CsvDownload } from './CsvDownload';
import {
  fullAttendanceRange,
  isReportDay,
  readAttendanceRange,
  reportAttendance,
  writeAttendanceRange,
  type AttendanceRange,
} from './workshop-attendance';
import '../../styles/resources.css';
import '../../styles/forms.css';

const dateWindow = 'February 28 through March 3, 2028';
type DateIssue = { field: 'from' | 'through'; message: string; announce: boolean };

function AttendanceFilters({
  range,
  onApply,
}: {
  range: AttendanceRange;
  onApply: (next: AttendanceRange) => void;
}) {
  const [issue, setIssue] = useState<DateIssue | null>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (issue) (issue.field === 'from' ? startInput : endInput).current?.focus();
  }, [issue]);

  function showIssue(field: DateIssue['field'], message: string) {
    const input = field === 'from' ? startInput.current : endInput.current;
    setIssue({ field, message, announce: input === document.activeElement });
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const from = String(data.get('from') ?? '');
    const through = String(data.get('through') ?? '');
    if (!isReportDay(from)) return showIssue('from', `Choose a start date from ${dateWindow}.`);
    if (!isReportDay(through))
      return showIssue('through', `Choose an end date from ${dateWindow}.`);
    if (through < from)
      return showIssue('through', 'Choose an end date on or after the start date.');
    setIssue(null);
    onApply({ from, through });
  }

  const fields = [
    { name: 'from', label: 'Start date', ref: startInput },
    { name: 'through', label: 'End date', ref: endInput },
  ] as const;
  return (
    <>
      <p id="attendance-date-hint">Choose both dates from {dateWindow}. Both endpoints count.</p>
      <form
        className="resource-filters attendance-filters"
        aria-label="Attendance report dates"
        noValidate
        onChange={() => setIssue(null)}
        onSubmit={apply}
        onReset={() => {
          setIssue(null);
          onApply(fullAttendanceRange);
        }}
      >
        {fields.map(({ name, label, ref }) => (
          <div key={name}>
            <label htmlFor={`attendance-${name}`}>{label}</label>
            <input
              id={`attendance-${name}`}
              name={name}
              type="date"
              ref={ref}
              min={fullAttendanceRange.from}
              max={fullAttendanceRange.through}
              defaultValue={range[name]}
              aria-required="true"
              aria-invalid={issue?.field === name || undefined}
              aria-describedby={
                issue?.field === name
                  ? 'attendance-date-error attendance-date-hint'
                  : 'attendance-date-hint'
              }
            />
            {issue?.field === name && (
              <p
                className="field-error"
                id="attendance-date-error"
                role={issue.announce ? 'alert' : undefined}
              >
                {issue.message}
              </p>
            )}
          </div>
        ))}
        <button className="button button-primary" type="submit">
          Apply dates
        </button>
        <button className="button button-secondary" type="reset">
          Reset dates
        </button>
      </form>
    </>
  );
}

export function WorkshopAttendancePage() {
  const [params, setParams] = useSearchParams();
  const { key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  const range = readAttendanceRange(params);
  const canonical = writeAttendanceRange(range);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const previousRange = useRef(canonical);
  // Some browser and screen-reader pairings suppress consecutive identical status text.
  const [announcement, announce] = useReducer(
    (previous: string, text: string) => (previous === text ? `Report results. ${text}` : text),
    '',
  );
  const { rows, totals, csv } = reportAttendance(range);
  const summary = totals.sessions
    ? `${totals.sessions} ${totals.sessions === 1 ? 'session' : 'sessions'} · ${totals.attended} of ${totals.seats} seats filled.`
    : 'No sessions in this range.';

  useEffect(() => {
    if (params.toString() !== canonical) setParams(canonical, { replace: true });
  }, [canonical, params, setParams]);

  useLayoutEffect(() => {
    const requested = pendingFocus.current;
    pendingFocus.current = null;
    const changed = previousRange.current !== canonical;
    previousRange.current = canonical;
    if (requested === canonical) {
      resultHeading.current?.focus();
      announce(summary);
    } else if (navigationType === 'POP' && changed) {
      // History changes the report without moving focus to the heading.
      announce(`Restored ${range.from} through ${range.through}. ${summary}`);
    }
  }, [canonical, locationKey, navigationType, range.from, range.through, summary]);

  function applyRange(next: AttendanceRange) {
    const query = writeAttendanceRange(next);
    if (query === canonical) {
      resultHeading.current?.focus();
      announce(summary);
      return;
    }
    pendingFocus.current = query;
    setParams(query);
  }

  return (
    <section className="resource-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('tables')}>
        Back to the playground
      </Link>
      <header className="resource-header">
        <h1 id="page-heading" tabIndex={-1}>
          Workshop attendance
        </h1>
        <p>
          Compare attended seats across synthetic workshop sessions and export the applied report.
        </p>
      </header>
      <AttendanceFilters key={canonical} range={range} onApply={applyRange} />
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <section className="attendance-results" aria-labelledby="attendance-results">
        <h2 id="attendance-results" ref={resultHeading} tabIndex={-1}>
          Report results
        </h2>
        <p>
          Applied dates <time>{range.from}</time> through <time>{range.through}</time>
        </p>
        <p className="attendance-summary">{summary}</p>
        {rows.length > 0 && (
          <div
            className="resource-table-scroll attendance-table"
            role="region"
            aria-label="Attendance table scroll area"
            tabIndex={0}
          >
            <table>
              <caption>Attendance by track</caption>
              <thead>
                <tr>
                  <th scope="col">Track</th>
                  <th scope="col">Sessions</th>
                  <th scope="col">Attended</th>
                  <th scope="col">Seats</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.track}>
                    <th scope="row">{row.track}</th>
                    <td>{row.sessions}</td>
                    <td>{row.attended}</td>
                    <td>{row.seats}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">All tracks</th>
                  <td>{totals.sessions}</td>
                  <td>{totals.attended}</td>
                  <td>{totals.seats}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <details className="attendance-comparison">
          <summary>Compare seat fill by track</summary>
          {rows.length === 0 ? (
            <p>No tracks to compare for the applied dates.</p>
          ) : (
            <ul role="list" aria-label="Seat fill by track">
              {rows.map(({ track, attended, seats }) => {
                const percent = (attended / seats) * 100;
                return (
                  <li key={track}>
                    <div className="attendance-comparison-label">
                      <strong>{track}</strong>
                      <span>
                        {attended} of {seats} seats filled · {Math.round(percent)}%
                      </span>
                    </div>
                    <div className="attendance-comparison-track" aria-hidden="true">
                      <span style={{ width: `${percent}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </details>
        <div className="csv-export">
          <CsvDownload
            text={csv}
            filename="synthetic-workshop-attendance.csv"
            label="Download attendance CSV"
          />
        </div>
      </section>
    </section>
  );
}
