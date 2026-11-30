import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';
import '../../styles/resources.css';

const initialSessions = [
  { id: 'S-101', name: 'Test design clinic', capacity: 12 },
  { id: 'S-102', name: 'Accessibility lab', capacity: 18 },
  { id: 'S-103', name: 'Release review', capacity: 24 },
];

type CapacityDraft = { id: string; value: string };

export function SessionCapacityPage() {
  const [sessions, setSessions] = useState(initialSessions);
  const [selected, setSelected] = useState<string[]>([]);
  const [draft, setDraft] = useState<CapacityDraft | null>(null);
  const [error, setError] = useState<{ message: string } | null>(null);
  const [status, setStatus] = useState('');
  const selectAll = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnToEdit = useRef<string | null>(null);
  const editingId = draft?.id;
  const allSelected = selected.length === sessions.length;
  const someSelected = selected.length > 0 && !allSelected;
  const selectedCapacity = sessions
    .filter(({ id }) => selected.includes(id))
    .reduce((total, { capacity }) => total + capacity, 0);

  useLayoutEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = someSelected;
  }, [someSelected]);

  useLayoutEffect(() => {
    if (editingId) {
      field.current?.focus();
    } else if (returnToEdit.current) {
      editButtons.current.get(returnToEdit.current)?.focus();
      returnToEdit.current = null;
    }
  }, [editingId]);

  useLayoutEffect(() => {
    if (error) field.current?.focus();
  }, [error]);

  function finishEdit(id: string, message: string) {
    returnToEdit.current = id;
    setError(null);
    setDraft(null);
    setStatus(message);
  }

  function saveCapacity(id: string, name: string, value: string) {
    const digits = value.trim();
    const capacity = Number(digits);
    if (!/^\d{1,2}$/.test(digits) || capacity < 1 || capacity > 60) {
      setError({ message: 'Enter a whole number from 1 to 60.' });
      return;
    }
    setSessions((prior) => prior.map((row) => (row.id === id ? { ...row, capacity } : row)));
    finishEdit(id, `${name} capacity saved at ${capacity}.`);
  }

  return (
    <section className="resource-exercise" aria-labelledby="page-heading">
      <Link to={catalogAreaReturnPath('tables')} className="text-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="resource-header">
        <h1 id="page-heading" tabIndex={-1}>
          Session capacity
        </h1>
        <p>
          Select synthetic sessions to total their seats. Edit a capacity to see how the total
          changes.
        </p>
        <p className="resource-note">Changes last for this visit to the exercise.</p>
      </header>

      <p className="resource-summary" role="status">
        Selected sessions: {selected.length}. Total seats: {selectedCapacity}.
      </p>
      <div
        className="resource-table-scroll"
        role="region"
        aria-label="Session capacity table"
        tabIndex={0}
      >
        <table className="capacity-table">
          <caption>Synthetic workshop sessions</caption>
          <thead>
            <tr>
              <th scope="col">
                <label className="flex items-center gap-2">
                  <input
                    ref={selectAll}
                    type="checkbox"
                    className="size-5 shrink-0 accent-[var(--accent)]"
                    checked={allSelected}
                    onChange={({ currentTarget }) => {
                      setSelected(currentTarget.checked ? sessions.map(({ id }) => id) : []);
                    }}
                  />
                  Select all sessions
                </label>
              </th>
              <th scope="col">Session</th>
              <th scope="col">Seats</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map(({ id, name, capacity }) => (
              <tr key={id}>
                <td>
                  <input
                    type="checkbox"
                    className="size-5 accent-[var(--accent)]"
                    aria-label={`Select ${name}`}
                    checked={selected.includes(id)}
                    onChange={({ currentTarget }) => {
                      const checked = currentTarget.checked;
                      setSelected((prior) =>
                        checked ? [...prior, id] : prior.filter((item) => item !== id),
                      );
                    }}
                  />
                </td>
                <th scope="row">{name}</th>
                <td>
                  {draft?.id === id ? (
                    <form
                      aria-label={`Edit capacity for ${name}`}
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveCapacity(id, name, draft.value);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') finishEdit(id, `${name} edit canceled.`);
                      }}
                    >
                      <div className="form-field mt-0">
                        <label htmlFor="session-capacity" className="sr-only">
                          Seats for {name}
                        </label>
                        <input
                          id="session-capacity"
                          ref={field}
                          type="text"
                          inputMode="numeric"
                          aria-invalid={Boolean(error)}
                          aria-describedby={error ? 'capacity-error' : undefined}
                          value={draft.value}
                          onChange={({ currentTarget }) => {
                            setDraft({ id, value: currentTarget.value });
                            setError(null);
                          }}
                        />
                        {error && (
                          <p id="capacity-error" className="field-error" role="alert">
                            {error.message}
                          </p>
                        )}
                      </div>
                      <div className="form-actions">
                        <button type="submit" className="button button-primary">
                          Save capacity
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => finishEdit(id, `${name} edit canceled.`)}
                        >
                          Cancel edit
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center gap-4">
                      <span>{capacity}</span>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={Boolean(draft)}
                        ref={(button) => {
                          if (button) editButtons.current.set(id, button);
                          else editButtons.current.delete(id);
                        }}
                        aria-label={`Edit seats for ${name}`}
                        onClick={() => {
                          setStatus('');
                          setDraft({ id, value: String(capacity) });
                        }}
                      >
                        Edit seats
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="resource-note" role="status">
        {status}
      </p>
      <div className="form-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setSessions(initialSessions);
            setSelected([]);
            setError(null);
            setDraft(null);
            setStatus('Session capacities and selections reset.');
          }}
        >
          Reset exercise
        </button>
      </div>
    </section>
  );
}
