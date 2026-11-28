export const checkLabels = {
  keyboard: 'Keyboard navigation',
  csv: 'CSV export',
  layout: 'Narrow layout',
  theme: 'Theme contrast',
} as const;

export type CheckId = keyof typeof checkLabels;
export const initialOrder = [
  'keyboard',
  'csv',
  'layout',
  'theme',
] as const satisfies readonly CheckId[];
const storageKey = 'playground:priority-checklist';

function isCheckId(value: unknown): value is CheckId {
  return typeof value === 'string' && Object.hasOwn(checkLabels, value);
}

export function loadChecklist(): { order: readonly CheckId[]; message: string } {
  let snapshot: string | null;
  try {
    snapshot = sessionStorage.getItem(storageKey);
  } catch {
    return {
      order: initialOrder,
      message: 'Tab storage is unavailable. You can still reorder here.',
    };
  }
  if (snapshot === null) return { order: initialOrder, message: '' };

  let value: unknown;
  if (snapshot.length <= 512) {
    try {
      value = JSON.parse(snapshot);
    } catch {
      // Malformed and unsupported snapshots use the same recovery path.
    }
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    value.version === 1 &&
    'order' in value &&
    Array.isArray(value.order) &&
    value.order.length === initialOrder.length &&
    value.order.every(isCheckId) &&
    new Set(value.order).size === initialOrder.length
  ) {
    return { order: value.order, message: 'Saved order restored.' };
  }
  return {
    order: initialOrder,
    message: 'The saved order could not be read. Starting with the default order.',
  };
}

export function saveChecklist(order: readonly CheckId[]) {
  sessionStorage.setItem(storageKey, JSON.stringify({ version: 1, order }));
}

export function clearChecklist() {
  sessionStorage.removeItem(storageKey);
}
