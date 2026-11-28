import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import {
  emptyDraft,
  hasDraftText,
  notesLimit,
  readDraft,
  removeDraft,
  storeDraft,
  titleLimit,
  type Draft,
} from './saved-draft';
import '../../styles/forms.css';

export function SavedDraftsPage() {
  const [editor, setEditor] = useState(readDraft);
  const { draft, message } = editor;
  const [savedDraft, setSavedDraft] = useState(draft);
  const [warnOnUnload, setWarnOnUnload] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const hasUnsavedChanges = isUnsaved(draft);

  // Keep the native warning in sync with the committed editor, including route exit.
  useLayoutEffect(() => {
    if (!warnOnUnload || !hasUnsavedChanges) return;

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [warnOnUnload, hasUnsavedChanges]);

  function isUnsaved(candidate: Draft) {
    return candidate.title !== savedDraft.title || candidate.notes !== savedDraft.notes;
  }

  function editDraft(draft: Draft) {
    setEditor({
      draft,
      message: isUnsaved(draft) ? 'Unsaved changes.' : 'No unsaved changes.',
    });
  }

  function save() {
    try {
      storeDraft(draft);
      setSavedDraft(draft);
      setEditor({ draft, message: 'Draft saved in this tab.' });
    } catch {
      setEditor({ draft, message: 'Could not save the draft. Keep this page open and try again.' });
    }
  }

  function rename() {
    const title = window.prompt(
      `Enter a draft title (up to ${titleLimit} characters).`,
      draft.title,
    );
    if (title === null) return;
    if (!title.trim() || title.length > titleLimit || /[\r\n]/.test(title)) {
      setEditor({
        draft,
        message: `Enter a title on one line with 1 to ${titleLimit} characters and at least one non-whitespace character.`,
      });
      return;
    }
    const renamed = { ...draft, title };
    const message =
      title === draft.title
        ? 'Draft title is unchanged.'
        : isUnsaved(renamed)
          ? 'Draft title updated. Save the draft to keep it.'
          : 'Draft title restored to the saved value.';
    setEditor({ draft: renamed, message });
    titleInput.current?.focus();
  }

  function clear(message: string) {
    try {
      removeDraft();
    } catch {
      setEditor({
        draft,
        message: 'Could not clear the saved draft. Your text is still here. Try again.',
      });
      return false;
    }
    setSavedDraft(emptyDraft);
    setEditor({ draft: emptyDraft, message });
    titleInput.current?.focus();
    return true;
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('browser')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Saved drafts
        </h1>
        <p>Write a practice note, save it, then reload the page to restore it.</p>
        <p className="local-state-note">
          Use synthetic text. Saved text stays in this tab. Unsaved edits are lost when you reload
          or leave the editor.
        </p>
      </header>
      <div className="form-workspace draft-workspace">
        <form
          aria-label="Draft editor"
          onSubmit={(event) => {
            event.preventDefault();
            if (hasDraftText(draft)) save();
          }}
        >
          <div className="form-field">
            <label htmlFor="draft-title">Draft title</label>
            <p className="field-hint" id="draft-title-limit">
              Up to {titleLimit} characters
            </p>
            <input
              id="draft-title"
              ref={titleInput}
              value={draft.title}
              maxLength={titleLimit}
              aria-describedby="draft-title-limit"
              onChange={(event) => editDraft({ ...draft, title: event.currentTarget.value })}
            />
          </div>
          <div className="form-field">
            <label htmlFor="draft-notes">Notes</label>
            <p className="field-hint" id="draft-notes-limit">
              Up to {notesLimit} characters
            </p>
            <textarea
              id="draft-notes"
              rows={5}
              value={draft.notes}
              maxLength={notesLimit}
              aria-describedby="draft-notes-limit"
              onChange={(event) => editDraft({ ...draft, notes: event.currentTarget.value })}
            />
          </div>
          <p role="status">{message}</p>
          <div className="form-actions">
            <button className="button" type="submit" disabled={!hasDraftText(draft)}>
              Save draft
            </button>
            <button className="button button-secondary" type="button" onClick={rename}>
              Rename with prompt
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                if (window.confirm('Discard this draft and clear its saved copy in this tab?')) {
                  clear('Draft discarded.');
                }
              }}
            >
              Discard draft
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                if (clear('Exercise reset.')) setWarnOnUnload(false);
              }}
            >
              Reset exercise
            </button>
          </div>
          <label className="choice">
            <input
              type="checkbox"
              aria-describedby="draft-unload-hint"
              checked={warnOnUnload}
              onChange={(event) => setWarnOnUnload(event.currentTarget.checked)}
            />
            Warn before reloading or closing this tab
          </label>
          <p className="field-hint" id="draft-unload-hint">
            With unsaved edits, your browser can show a confirmation. Save before following links
            within the playground.
          </p>
        </form>
      </div>
    </section>
  );
}
