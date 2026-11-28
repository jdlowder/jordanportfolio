export const reviewIdPattern = '^REV-[0-9]{3}$';
export const reviewTitleLimit = 80;
export const reviewRecordLimit = 100;
export const reviewStatuses = ['ready', 'needs-review'] as const;

export type ReviewStatus = (typeof reviewStatuses)[number];
export type ReviewRecord = { id: string; title: string; status: ReviewStatus; version: number };
export type ReviewEdit = { status: ReviewStatus; version: number };

const reviewId = new RegExp(reviewIdPattern);

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return reviewStatuses.some((status) => status === value);
}

export function isReviewVersion(value: unknown): value is number {
  return typeof value === 'number' && value >= 1 && Number.isSafeInteger(value);
}

function isReviewRecord(value: unknown): value is ReviewRecord {
  if (typeof value !== 'object' || value === null || !('title' in value)) return false;
  if (typeof value.title !== 'string') return false;
  const titleLength = Array.from(value.title).length;
  return (
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.length === 7 &&
    reviewId.test(value.id) &&
    titleLength >= 1 &&
    titleLength <= reviewTitleLimit &&
    'status' in value &&
    isReviewStatus(value.status) &&
    'version' in value &&
    isReviewVersion(value.version)
  );
}

export function parseReviewRecordResponse(value: unknown, id: string): ReviewRecord {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('synthetic' in value) ||
    value.synthetic !== true ||
    !('record' in value) ||
    !isReviewRecord(value.record) ||
    value.record.id !== id
  ) {
    throw new Error('Unexpected review record response.');
  }
  return value.record;
}

export function parseReviewCollection(value: unknown): ReviewRecord[] {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('synthetic' in value) ||
    value.synthetic !== true ||
    !('records' in value) ||
    !Array.isArray(value.records) ||
    value.records.length > reviewRecordLimit ||
    !value.records.every(isReviewRecord) ||
    new Set(value.records.map(({ id }) => id)).size !== value.records.length
  ) {
    throw new Error('Unexpected review record collection.');
  }
  return value.records;
}
