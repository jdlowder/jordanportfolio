import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { ReviewActions, type ReviewStatus } from './ReviewActions';
import '../../styles/forms.css';
import './review-queue.css';

const records = [
  {
    id: 'keyboard',
    title: 'Keyboard navigation',
    detail: 'Check focus order and access to all signup controls.',
  },
  {
    id: 'export',
    title: 'Export results',
    detail: 'Compare the downloaded records with the filtered results.',
  },
  {
    id: 'retry',
    title: 'Request recovery',
    detail: 'Confirm the last result stays available while a retry is offered.',
  },
] as const;

type RecordId = (typeof records)[number]['id'];
const initial: Record<RecordId, ReviewStatus> = {
  keyboard: 'Queued',
  export: 'Follow-up needed',
  retry: 'Queued',
};

export function ReviewQueuePage() {
  const [statuses, setStatuses] = useState(initial);
  const [open, setOpen] = useState<{ id: RecordId; index: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');

  function announce(message: string, repeat: string) {
    // Live regions can suppress identical consecutive text.
    setAnnouncement((previous) => (previous === message ? repeat : message));
  }

  return (
    <section className="form-exercise review-queue-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('interactive')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Review queue
        </h1>
        <p>Use the Actions menu to update the status of a synthetic review item.</p>
      </header>
      <div className="review-queue-toolbar">
        <button
          className="button button-secondary"
          type="button"
          onClick={(event) => {
            setStatuses(initial);
            setOpen(null);
            announce('Review queue reset.', 'Review queue reset to its original statuses.');
            event.currentTarget.focus();
          }}
        >
          Reset exercise
        </button>
      </div>
      <div className="review-queue-grid">
        {records.map(({ id, title, detail }) => (
          <article className="signup-result review-queue-card" key={id} aria-labelledby={id}>
            <h2 id={id}>{title}</h2>
            <p>{detail}</p>
            <p className="review-queue-status">
              Status: <strong>{statuses[id]}</strong>
            </p>
            <ReviewActions
              title={title}
              openAt={open?.id === id ? open.index : null}
              onOpen={(index) => setOpen({ id, index })}
              onClose={() => setOpen((previous) => (previous?.id === id ? null : previous))}
              onChoose={(status) => {
                setStatuses((previous) => ({ ...previous, [id]: status }));
                announce(`${title}: ${status}.`, `${title}: ${status}. Status unchanged.`);
              }}
            />
          </article>
        ))}
      </div>
      <p className="sr-only" role="status">
        {announcement}
      </p>
    </section>
  );
}
