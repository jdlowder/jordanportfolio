import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import {
  isReviewStatus,
  reviewRecordLimit,
  type ReviewRecord,
} from '@portfolio/shared/review-records';

function reviewRecord({ id, title, status }: Record<string, SQLOutputValue>): ReviewRecord {
  if (typeof id !== 'string' || typeof title !== 'string' || !isReviewStatus(status)) {
    throw new Error('Unexpected review record in SQLite.');
  }
  return { id, title, status };
}

export function reviewRecords(database: DatabaseSync) {
  const list = database.prepare('SELECT id, title, status FROM review_records ORDER BY id LIMIT ?');
  const find = database.prepare('SELECT id, title, status FROM review_records WHERE id = ?');

  return {
    list: () => list.all(reviewRecordLimit).map(reviewRecord),
    find(id: string) {
      const row = find.get(id);
      return row ? reviewRecord(row) : null;
    },
  };
}
