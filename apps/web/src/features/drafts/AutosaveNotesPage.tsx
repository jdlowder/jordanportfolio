import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import {
  blankEditor,
  feedbackText,
  noteLimit,
  type AutosaveEditor,
  readAutosaveNote,
  removeAutosaveNote,
  saveDelay,
  undoWindow,
  writeAutosaveNote,
} from './autosave-note';
import '../../styles/forms.css';

export function AutosaveNotesPage() {
  const [editor, renderEditor] = useState(readAutosaveNote);
  // Timer and input events can arrive before React paints the preceding transition.
  const currentEditor = useRef(editor);
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const expiryTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      window.clearTimeout(saveTimer.current);
      window.clearTimeout(expiryTimer.current);
    };
  }, []);

  function updateEditor(next: AutosaveEditor) {
    currentEditor.current = next;
    renderEditor(next);
  }

  function expireUndo() {
    const current = currentEditor.current;
    if (current.undo === null) return;
    updateEditor({
      ...current,
      undo: null,
      feedback: current.feedback === 'reset-failed' ? current.feedback : 'expired',
    });
  }

  function autosave(text: string, previousText: string) {
    try {
      writeAutosaveNote(text);
    } catch {
      updateEditor({ text, savedText: previousText, undo: null, feedback: 'save-failed' });
      return;
    }
    const deadline = performance.now() + undoWindow;
    updateEditor({ text, savedText: text, undo: { previousText, deadline }, feedback: 'saved' });
    expiryTimer.current = window.setTimeout(expireUndo, undoWindow);
  }

  function edit(text: string) {
    window.clearTimeout(saveTimer.current);
    window.clearTimeout(expiryTimer.current);
    const { savedText } = currentEditor.current;
    const changed = text !== savedText;
    updateEditor({ text, savedText, undo: null, feedback: changed ? 'pending' : 'unchanged' });
    if (changed) saveTimer.current = window.setTimeout(() => autosave(text, savedText), saveDelay);
  }

  function undoLastSave() {
    const current = currentEditor.current;
    const { undo } = current;
    if (undo === null) return;
    if (performance.now() >= undo.deadline) {
      window.clearTimeout(expiryTimer.current);
      expireUndo();
      return;
    }
    try {
      writeAutosaveNote(undo.previousText);
    } catch {
      updateEditor({ ...current, feedback: 'undo-failed' });
      return;
    }
    window.clearTimeout(expiryTimer.current);
    updateEditor({
      text: undo.previousText,
      savedText: undo.previousText,
      undo: null,
      feedback: 'undone',
    });
  }

  function reset() {
    try {
      removeAutosaveNote();
    } catch {
      updateEditor({ ...currentEditor.current, feedback: 'reset-failed' });
      return;
    }
    window.clearTimeout(saveTimer.current);
    window.clearTimeout(expiryTimer.current);
    updateEditor({ ...blankEditor, feedback: 'reset' });
    noteInput.current?.focus();
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('forms')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Autosave notes
        </h1>
        <p>
          Edit a synthetic note, pause for one second to save, then try undo before five seconds
          pass.
        </p>
        <p className="local-state-note">
          Only the last saved note stays in this tab when you reload or leave the editor.
        </p>
      </header>
      <div className="form-workspace">
        <section className="signup-result" aria-label="Note editor">
          <div className="form-field">
            <label htmlFor="autosave-note">Practice note</label>
            <p className="field-hint" id="autosave-note-limit">
              Up to {noteLimit} characters
            </p>
            <textarea
              id="autosave-note"
              ref={noteInput}
              rows={5}
              maxLength={noteLimit}
              aria-describedby="autosave-note-limit"
              value={editor.text}
              onChange={(event) => edit(event.currentTarget.value)}
            />
          </div>
          <p role="status">{feedbackText[editor.feedback]}</p>
          <div className="form-actions autosave-actions">
            <button
              className="button button-primary"
              type="button"
              aria-disabled={!editor.undo}
              onClick={undoLastSave}
            >
              Undo last save
            </button>
            <button className="button button-secondary" type="button" onClick={reset}>
              Reset exercise
            </button>
          </div>
        </section>
        <section className="signup-result" aria-labelledby="autosave-result">
          <h2 id="autosave-result">Saved note</h2>
          {editor.savedText === '' ? (
            <p>The saved note is empty.</p>
          ) : (
            <p className="autosave-result-text">{editor.savedText}</p>
          )}
        </section>
      </div>
    </section>
  );
}
