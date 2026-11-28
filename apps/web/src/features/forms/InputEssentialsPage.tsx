import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';

type Signup = { name: string; email: string; topic: string; format: string };
type Errors = Partial<Record<'name' | 'email' | 'topic' | 'consent', string>>;

function focusReviewControl(button: HTMLButtonElement | null) {
  button?.focus({ preventScroll: true });
  button?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

function SignupSummary({ signup }: { signup: Signup }) {
  return (
    <dl className="signup-summary">
      <div>
        <dt>Participant</dt>
        <dd>{signup.name}</dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>{signup.email}</dd>
      </div>
      <div>
        <dt>Workshop</dt>
        <dd>{signup.topic}</dd>
      </div>
      <div>
        <dt>Session format</dt>
        <dd>{signup.format}</dd>
      </div>
      <div>
        <dt>Synthetic data acknowledged</dt>
        <dd>Yes</dd>
      </div>
    </dl>
  );
}

export function InputEssentialsPage() {
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const review = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const topicInput = useRef<HTMLSelectElement>(null);
  const consentInput = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState<Signup | null>(null);
  const [submitted, setSubmitted] = useState<Signup | null>(null);
  const [notice, setNotice] = useState('');

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!pending || !modal || modal.open) return;
    // Measure and reveal the initial control after the review summary is rendered.
    modal.showModal();
    focusReviewControl(cancel.current);
  }, [pending]);

  useEffect(() => {
    if (submitted) result.current?.focus();
  }, [submitted]);

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const topic = String(data.get('topic') ?? '');
    const format = data.get('format') === 'Independent' ? 'Independent' : 'Guided';
    const next: Errors = {};
    if (!name || name.length > 80) next.name = 'Enter a participant name from 1 to 80 characters.';
    if (!email || email.length > 120 || emailInput.current?.validity.typeMismatch)
      next.email = 'Enter an email address such as learner@example.test (up to 120 characters).';
    if (!['Browser automation', 'API testing', 'Accessibility'].includes(topic))
      next.topic = 'Choose a workshop.';
    if (data.get('consent') !== 'on')
      next.consent = 'Acknowledge that this exercise uses synthetic data.';
    setErrors(next);
    setNotice('');
    if (Object.keys(next).length) {
      const first = next.name
        ? nameInput
        : next.email
          ? emailInput
          : next.topic
            ? topicInput
            : consentInput;
      first.current?.focus();
      return;
    }
    setPending({ name, email, topic, format });
  }

  function closeReview() {
    dialog.current?.close();
    setPending(null);
    focusReviewControl(review.current);
  }

  function reset() {
    dialog.current?.close();
    form.current?.reset();
    setErrors({});
    setPending(null);
    setSubmitted(null);
    setNotice('Exercise reset. Start with a new synthetic participant.');
    nameInput.current?.focus();
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('forms')}>
        ← All playground exercises
      </Link>
      <header className="exercise-header">
        <p className="eyebrow">Forms / 01 · Working exercise</p>
        <h1 id="page-heading" tabIndex={-1}>
          Input essentials
        </h1>
        <p>
          Sign up a synthetic participant for a practice workshop. Correct any errors, review the
          details, then confirm your entry.
        </p>
        <p className="local-state-note">
          Practice only. Nothing is sent or booked. Your form and result stay on this page until you
          reset, reload, or leave it. Use made-up details.
        </p>
      </header>
      <div className="form-workspace">
        <form ref={form} noValidate onSubmit={handleReview} aria-label="Workshop signup">
          <h2>Workshop signup</h2>
          <p>All fields are required. Email checks format only; no message is sent.</p>
          <div className="form-field">
            <label htmlFor="participant-name">Participant name</label>
            <p id="name-hint" className="field-hint">
              1–80 characters after trimming surrounding spaces.
            </p>
            <input
              ref={nameInput}
              id="participant-name"
              name="name"
              required
              maxLength={80}
              autoComplete="off"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={`name-hint${errors.name ? ' name-error' : ''}`}
            />
            {errors.name && (
              <p className="field-error" id="name-error">
                {errors.name}
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="participant-email">Email</label>
            <p id="email-hint" className="field-hint">
              Use a synthetic address, such as learner@example.test.
            </p>
            <input
              ref={emailInput}
              id="participant-email"
              name="email"
              type="email"
              required
              maxLength={120}
              autoComplete="off"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={`email-hint${errors.email ? ' email-error' : ''}`}
            />
            {errors.email && (
              <p className="field-error" id="email-error">
                {errors.email}
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="workshop-topic">Workshop</label>
            <select
              ref={topicInput}
              id="workshop-topic"
              name="topic"
              required
              defaultValue=""
              aria-invalid={Boolean(errors.topic)}
              aria-describedby={errors.topic ? 'topic-error' : undefined}
            >
              <option value="">Choose a workshop</option>
              <option>Browser automation</option>
              <option>API testing</option>
              <option>Accessibility</option>
            </select>
            {errors.topic && (
              <p className="field-error" id="topic-error">
                {errors.topic}
              </p>
            )}
          </div>
          <fieldset>
            <legend>Session format</legend>
            <label className="choice">
              <input type="radio" name="format" value="Guided" defaultChecked />
              Guided
            </label>
            <label className="choice">
              <input type="radio" name="format" value="Independent" />
              Independent
            </label>
          </fieldset>
          <div className="form-field">
            <label className="choice">
              <input
                ref={consentInput}
                type="checkbox"
                name="consent"
                required
                aria-invalid={Boolean(errors.consent)}
                aria-describedby={errors.consent ? 'consent-error' : undefined}
              />
              I am using synthetic participant details
            </label>
            {errors.consent && (
              <p className="field-error" id="consent-error">
                {errors.consent}
              </p>
            )}
          </div>
          {Object.keys(errors).length > 0 && (
            <p role="alert">Check the highlighted fields. Your entries have been kept.</p>
          )}
          <div className="form-actions">
            <button
              ref={review}
              className="button button-primary signup-review-trigger"
              type="submit"
            >
              Review signup
            </button>
            <button className="button button-secondary" type="button" onClick={reset}>
              Reset exercise
            </button>
          </div>
          <p role="status">{notice}</p>
        </form>
        <aside className="signup-result" aria-labelledby="result-heading">
          <p className="eyebrow">Local result · Synthetic data</p>
          <h2 id="result-heading" ref={result} tabIndex={-1}>
            {submitted ? 'Signup confirmed locally' : 'No signup confirmed yet'}
          </h2>
          {submitted ? (
            <>
              <SignupSummary signup={submitted} />
              <p>
                No booking was made and no email was sent. This summary changes only when you
                confirm another signup or reset.
              </p>
            </>
          ) : (
            <p>Your confirmed details will appear here after review.</p>
          )}
        </aside>
      </div>
      <details className="form-testing-notes">
        <summary>Testing notes & starting state</summary>
        <p>
          Start with empty name and email, no workshop, Guided selected, and the acknowledgment
          unchecked. Validation runs when you choose Review signup; errors remain until the next
          review or reset. Name and email are trimmed in the summary.
        </p>
        <p>
          Cancel or Escape keeps the form and any previous result. Confirm replaces the result with
          the reviewed values. Reset clears all exercise values and messages, announces the reset,
          and focuses Participant name. Reloading or leaving the route also starts over. Appearance
          preferences and other tabs are unaffected.
        </p>
        <p>
          Try label and role locators, invalid input followed by correction, keyboard navigation,
          dialog focus, and independent browser contexts. This exercise has no API or persistent
          storage.
        </p>
      </details>
      <dialog
        ref={dialog}
        className="signup-dialog"
        aria-labelledby="review-heading"
        aria-describedby="review-description"
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          if (event.shiftKey && document.activeElement === cancel.current) {
            event.preventDefault();
            focusReviewControl(confirm.current);
          } else if (!event.shiftKey && document.activeElement === confirm.current) {
            event.preventDefault();
            focusReviewControl(cancel.current);
          }
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeReview();
        }}
      >
        <h2 id="review-heading">Review your signup</h2>
        <p id="review-description">Confirm to show these synthetic details on this page only.</p>
        {pending && <SignupSummary signup={pending} />}
        <div className="form-actions">
          <button
            ref={cancel}
            type="button"
            className="button button-secondary"
            onClick={closeReview}
          >
            Keep editing
          </button>
          <button
            ref={confirm}
            type="button"
            className="button button-primary"
            onClick={() => {
              if (!pending) return;
              setSubmitted(pending);
              closeReview();
            }}
          >
            Confirm signup
          </button>
        </div>
      </dialog>
    </section>
  );
}
