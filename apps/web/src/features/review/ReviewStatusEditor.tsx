import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  isReviewStatus,
  parseReviewRecordResponse,
  reviewStatuses,
  type ReviewRecord,
} from '@portfolio/shared/review-records';
import { readBoundedJson } from '../../app/read-bounded-json';
import { reviewDeadlineMs } from './review-response';
import { statusLabels } from './review-status-labels';

export function ReviewStatusEditor({
  record,
  onRecord,
  onClose,
}: {
  record: ReviewRecord;
  onRecord: (record: ReviewRecord) => void;
  onClose: (saved: boolean, restoreFocus: boolean) => void;
}) {
  const [draft, setDraft] = useState(record.status);
  const [version, setVersion] = useState(record.version);
  const [conflict, setConflict] = useState<ReviewRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const reviewLatest = useRef<HTMLButtonElement>(null);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    select.current?.focus();
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, []);

  useEffect(() => {
    if (conflict && form.current?.contains(document.activeElement)) {
      reviewLatest.current?.focus();
    }
  }, [conflict]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || conflict || version === Number.MAX_SAFE_INTEGER) return;
    submit.current?.focus();
    const network = new AbortController();
    pending.current = network;
    setSaving(true);
    setFailed(false);
    const deadline = window.setTimeout(() => network.abort(), reviewDeadlineMs);
    try {
      const response = await fetch(`/api/review-records/${encodeURIComponent(record.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: draft, version }),
        signal: network.signal,
      });
      if (response.status !== 200 && response.status !== 409) {
        throw new Error('Review edit request failed.');
      }
      const result = parseReviewRecordResponse(await readBoundedJson(response, 1024), record.id);
      if (pending.current !== network) return;
      if (
        response.status === 200
          ? result.version !== version + 1 || result.status !== draft
          : result.version === version
      ) {
        throw new Error('Unexpected review edit result.');
      }
      onRecord(result);
      if (response.status === 409) setConflict(result);
      else onClose(true, form.current?.contains(document.activeElement) ?? false);
    } catch {
      network.abort();
      if (pending.current === network) setFailed(true);
    } finally {
      window.clearTimeout(deadline);
      if (pending.current === network) {
        pending.current = null;
        setSaving(false);
      }
    }
  }

  return (
    <form ref={form} aria-labelledby="review-edit-heading" onSubmit={(event) => void save(event)}>
      <h3 id="review-edit-heading">Edit status for {record.id}</h3>
      <div className="form-field">
        <label htmlFor="review-edit-status">Review status</label>
        <select
          id="review-edit-status"
          ref={select}
          value={draft}
          disabled={saving}
          onChange={(event) => {
            if (isReviewStatus(event.currentTarget.value)) setDraft(event.currentTarget.value);
          }}
        >
          {reviewStatuses.map((status) => (
            <option key={status} value={status}>
              {statusLabels[status]}
            </option>
          ))}
        </select>
      </div>
      {failed && (
        <p role="alert">
          Save could not be confirmed. Try again or cancel and refresh the records.
        </p>
      )}
      {conflict && (
        <>
          <p role="alert">
            This record changed. Version {conflict.version} is {statusLabels[conflict.status]}. Your
            selection is still in the editor.
          </p>
          <button
            type="button"
            className="button button-secondary"
            ref={reviewLatest}
            onClick={() => {
              setVersion(conflict.version);
              setConflict(null);
              select.current?.focus();
            }}
          >
            Use latest version
          </button>
        </>
      )}
      {version === Number.MAX_SAFE_INTEGER && <p>This record cannot accept another edit.</p>}
      <div className="form-actions">
        <button
          className="button button-primary"
          type="submit"
          ref={submit}
          aria-disabled={saving || conflict !== null || version === Number.MAX_SAFE_INTEGER}
        >
          {saving ? 'Saving status…' : 'Save status'}
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={saving}
          onClick={() => {
            if (!pending.current) onClose(false, true);
          }}
        >
          Cancel edit
        </button>
      </div>
    </form>
  );
}
