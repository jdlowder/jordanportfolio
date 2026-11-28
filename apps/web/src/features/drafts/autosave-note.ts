export const noteLimit = 500;
export const saveDelay = 1000;
export const undoWindow = 5000;
const storageKey = 'playground:autosave-note';

type Feedback =
  | 'initial'
  | 'restored'
  | 'pending'
  | 'unchanged'
  | 'saved'
  | 'undone'
  | 'expired'
  | 'reset'
  | 'invalid'
  | 'unavailable'
  | 'save-failed'
  | 'undo-failed'
  | 'reset-failed';

export type AutosaveEditor = {
  text: string;
  savedText: string;
  undo: { previousText: string; deadline: number } | null;
  feedback: Feedback;
};

export const blankEditor: AutosaveEditor = {
  text: '',
  savedText: '',
  undo: null,
  feedback: 'initial',
};

export const feedbackText: Record<Feedback, string> = {
  initial: 'Edit the note to start autosave.',
  restored: 'Saved note restored.',
  pending: 'Autosave pending.',
  unchanged: 'No unsaved changes.',
  saved: 'Note saved in this tab. Undo is available for five seconds.',
  undone: 'Previous note restored and saved.',
  expired: 'Undo expired. The latest note is saved.',
  reset: 'Exercise reset.',
  invalid: 'The saved note could not be read. Edit the note to replace it or reset the exercise.',
  unavailable: 'Tab storage is unavailable. You can still edit here.',
  'save-failed': 'Could not save the note. Your text is still here. Edit it to try again.',
  'undo-failed': 'Could not restore the previous note. Try again before undo expires.',
  'reset-failed': 'Could not reset the note. Your text is still here. Try again.',
};

export function readAutosaveNote(): AutosaveEditor {
  let stored: string | null;
  try {
    stored = sessionStorage.getItem(storageKey);
  } catch {
    return { ...blankEditor, feedback: 'unavailable' };
  }
  if (stored === null) return blankEditor;

  let value: unknown;
  if (stored.length <= 4096) {
    try {
      value = JSON.parse(stored);
    } catch {
      // Malformed entries use the same recovery as other invalid snapshots.
    }
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    value.version === 1 &&
    'text' in value &&
    typeof value.text === 'string' &&
    value.text.length <= noteLimit &&
    !value.text.includes('\r')
  ) {
    return { ...blankEditor, text: value.text, savedText: value.text, feedback: 'restored' };
  }
  return { ...blankEditor, feedback: 'invalid' };
}

export function writeAutosaveNote(text: string) {
  sessionStorage.setItem(storageKey, JSON.stringify({ version: 1, text }));
}

export function removeAutosaveNote() {
  sessionStorage.removeItem(storageKey);
}
