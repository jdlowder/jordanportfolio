import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import {
  kitOptions,
  readSavedKitList,
  replaceSavedKitList,
  sameKitSnapshot,
  savedKitUpdatesChannel,
} from './saved-kit-list';
import type { KitId, KitSnapshot } from './saved-kit-list';
import '../../styles/forms.css';

type WriteOperation = 'save' | 'reset';
type Operation = 'load' | WriteOperation;
const kitListChanged = 'kit-list-changed';

function notifyOtherEditors(channel: BroadcastChannel | null) {
  let temporarySender: BroadcastChannel | undefined;
  try {
    // A write can commit after the route has closed its listening channel.
    const sender = channel ?? (temporarySender = new BroadcastChannel(savedKitUpdatesChannel));
    sender.postMessage(kitListChanged);
  } catch {
    // A notification failure does not change the committed result.
  } finally {
    temporarySender?.close();
  }
}

export function SavedKitListPage() {
  const [selection, setSelection] = useState<KitId[]>([]);
  const [baseline, setBaseline] = useState<KitSnapshot>(null);
  const [pending, setPending] = useState<Operation | null>('load');
  const [notice, setNotice] = useState('Checking for a saved list…');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<WriteOperation | null>(null);
  const [otherTabUpdates, setOtherTabUpdates] = useState(0);
  const [checkedUpdates, setCheckedUpdates] = useState(0);
  const updates = useRef<BroadcastChannel | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  const saved = Array.isArray(baseline) ? baseline : null;
  const otherTabChanged = otherTabUpdates !== checkedUpdates;

  useEffect(() => {
    let active = true;
    try {
      const channel = new BroadcastChannel(savedKitUpdatesChannel);
      channel.onmessage = (event) => {
        if (active && event.data === kitListChanged) setOtherTabUpdates((count) => count + 1);
      };
      updates.current = channel;
    } catch {
      // Save and Reset still check the durable snapshot when notifications are unavailable.
    }
    async function restore() {
      try {
        const snapshot = await readSavedKitList();
        if (!active) return;
        setBaseline(snapshot);
        if (snapshot === 'invalid') throw new Error('Invalid saved snapshot.');
        setSelection(snapshot ?? []);
        setNotice(snapshot ? 'Saved kit list restored.' : '');
      } catch {
        if (active) {
          setNotice('');
          setError('Could not read the saved kit list. Choose kits and save to try again.');
        }
      } finally {
        if (active) setPending(null);
      }
    }
    void restore();
    return () => {
      active = false;
      updates.current?.close();
      updates.current = null;
    };
  }, []);

  async function updateList(operation: WriteOperation) {
    if (pending) return;
    const saving = operation === 'save';
    const snapshot = saving
      ? kitOptions.map(({ id }) => id).filter((id) => selection.includes(id))
      : null;
    setPending(operation);
    setNotice(saving ? 'Saving kit list…' : 'Clearing the saved kit list…');
    setError('');
    try {
      if (!(await replaceSavedKitList(baseline, snapshot))) {
        setConflict(operation);
        setNotice('');
        setError('The saved kit list changed. Check the latest save before continuing.');
        return;
      }
      setBaseline(snapshot);
      setConflict(null);
      setCheckedUpdates(otherTabUpdates);
      if (!saving) setSelection([]);
      setNotice(saving ? 'Kit list saved.' : 'Saved kit list cleared.');
      if (!sameKitSnapshot(baseline, snapshot)) notifyOtherEditors(updates.current);
    } catch {
      setNotice('');
      setError(
        saving
          ? 'Could not save the kit list. Your selection is still available.'
          : 'Could not clear the saved kit list. Your selection is still available.',
      );
    } finally {
      setPending(null);
    }
  }

  async function checkLatestSave(trigger: HTMLButtonElement) {
    if (pending) return;
    setPending('load');
    setNotice('Checking for the latest saved list…');
    setError('');
    try {
      const snapshot = await readSavedKitList();
      setBaseline(snapshot);
      setConflict(null);
      setCheckedUpdates(otherTabUpdates);
      setNotice(
        snapshot === 'invalid'
          ? 'The latest saved list is invalid. Your selection is unchanged.'
          : 'Latest saved list checked. Your selection is unchanged.',
      );
      if (document.activeElement === trigger) {
        const previousAction = conflict === 'reset' ? resetButton : saveButton;
        previousAction.current?.focus();
      }
    } catch {
      setNotice('');
      setError('Could not check the latest saved list. Your selection is unchanged.');
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link to={catalogAreaReturnPath('browser')} className="text-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Saved kit list
        </h1>
        <p>Choose equipment for a synthetic workshop and save a list in this browser.</p>
        <p className="local-state-note">
          A fresh visit reads the latest list saved in this browser profile.
        </p>
      </header>
      <div className="form-workspace">
        <form
          className="kit-list-editor"
          aria-label="Kit list editor"
          onSubmit={(event) => {
            event.preventDefault();
            void updateList('save');
          }}
        >
          <fieldset disabled={pending === 'load' || pending === 'reset'}>
            <legend>Available equipment</legend>
            {kitOptions.map(({ id, label }) => (
              <label key={id} className="choice">
                <input
                  type="checkbox"
                  checked={selection.includes(id)}
                  onChange={({ currentTarget }) => {
                    const checked = currentTarget.checked;
                    setSelection((prior) =>
                      checked ? [...prior, id] : prior.filter((item) => item !== id),
                    );
                  }}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="form-actions">
            <button
              ref={saveButton}
              type="submit"
              className="button button-primary"
              aria-disabled={Boolean(pending)}
            >
              Save list
            </button>
            <button
              ref={resetButton}
              type="button"
              className="button button-secondary"
              aria-disabled={Boolean(pending)}
              onClick={() => void updateList('reset')}
            >
              Reset exercise
            </button>
            {(conflict || otherTabChanged) && (
              <button
                type="button"
                className="button button-secondary"
                aria-disabled={Boolean(pending)}
                onClick={({ currentTarget }) => void checkLatestSave(currentTarget)}
              >
                Check latest save
              </button>
            )}
          </div>
          <p role="status" className="field-hint">
            {otherTabChanged && !pending && !conflict
              ? 'The saved kit list changed in another tab. Check the latest save.'
              : notice}
          </p>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </form>
        <section className="signup-result" aria-labelledby="saved-kits-heading">
          <h2 id="saved-kits-heading">Last saved selection</h2>
          {saved?.length ? (
            <ul className="list-disc pl-5">
              {kitOptions
                .filter(({ id }) => saved.includes(id))
                .map(({ id, label }) => (
                  <li key={id}>{label}</li>
                ))}
            </ul>
          ) : (
            <p>
              {pending === 'load'
                ? 'Checking storage…'
                : saved
                  ? 'Saved selection is empty.'
                  : 'No saved selection to show.'}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
