export const reviewIdPattern = '^REV-[0-9]{3}$';
export const reviewTitleLimit = 80;
export const reviewRecordLimit = 100;
export const reviewStatuses = ['ready', 'needs-review'] as const;

type ReviewStatus = (typeof reviewStatuses)[number];
export type ReviewRecord = { id: string; title: string; status: ReviewStatus };

const reviewId = new RegExp(reviewIdPattern);

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return reviewStatuses.some((status) => status === value);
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
    isReviewStatus(value.status)
  );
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
