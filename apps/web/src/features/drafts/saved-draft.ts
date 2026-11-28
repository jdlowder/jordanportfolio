export const titleLimit = 80;
export const notesLimit = 500;
const storageKey = 'playground:saved-draft';

export type Draft = { title: string; notes: string };
export const emptyDraft: Draft = { title: '', notes: '' };

export function hasDraftText(draft: Draft) {
  return Boolean(draft.title.trim() || draft.notes.trim());
}

function isStoredDraft(value: unknown): value is Draft {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    value.version === 1 &&
    'title' in value &&
    typeof value.title === 'string' &&
    value.title.length <= titleLimit &&
    !/[\r\n]/.test(value.title) &&
    'notes' in value &&
    typeof value.notes === 'string' &&
    value.notes.length <= notesLimit &&
    !value.notes.includes('\r') &&
    Boolean(value.title.trim() || value.notes.trim())
  );
}

export function readDraft(): { draft: Draft; message: string } {
  let stored: string | null;
  try {
    stored = sessionStorage.getItem(storageKey);
  } catch {
    return { draft: emptyDraft, message: 'Tab storage is unavailable. You can still edit here.' };
  }
  if (stored === null) return { draft: emptyDraft, message: '' };

  let value: unknown;
  if (stored.length <= 4096) {
    try {
      value = JSON.parse(stored);
    } catch {
      // Malformed and unsupported snapshots use the same recovery path.
    }
  }
  if (isStoredDraft(value)) {
    return { draft: { title: value.title, notes: value.notes }, message: 'Saved draft restored.' };
  }
  return {
    draft: emptyDraft,
    message: 'The saved draft could not be read. Save new text or reset the exercise.',
  };
}

export function storeDraft(draft: Draft) {
  sessionStorage.setItem(storageKey, JSON.stringify({ version: 1, ...draft }));
}

export function removeDraft() {
  sessionStorage.removeItem(storageKey);
}
