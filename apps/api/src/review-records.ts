import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import {
  isReviewStatus,
  isReviewVersion,
  reviewRecordLimit,
  type ReviewEdit,
  type ReviewRecord,
} from '@portfolio/shared/review-records';

function reviewRecord({
  id,
  title,
  status,
  version,
}: Record<string, SQLOutputValue>): ReviewRecord {
  if (
    typeof id !== 'string' ||
    typeof title !== 'string' ||
    !isReviewStatus(status) ||
    !isReviewVersion(version)
  ) {
    throw new Error('Unexpected review record in SQLite.');
  }
  return { id, title, status, version };
}

export function reviewRecords(database: DatabaseSync) {
  const list = database.prepare(
    'SELECT id, title, status, version FROM review_records ORDER BY id LIMIT ?',
  );
  const find = database.prepare(
    'SELECT id, title, status, version FROM review_records WHERE id = ?',
  );
  const update = database.prepare(
    'UPDATE review_records SET status = ?, version = version + 1 WHERE id = ? AND version = ? RETURNING id, title, status, version',
  );

  return {
    list: () => list.all(reviewRecordLimit).map(reviewRecord),
    find(id: string) {
      const row = find.get(id);
      return row ? reviewRecord(row) : null;
    },
    update(id: string, edit: ReviewEdit) {
      const row = update.get(edit.status, id, edit.version);
      return row ? reviewRecord(row) : null;
    },
  };
}
