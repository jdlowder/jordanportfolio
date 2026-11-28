import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export const demoDatabasePath = fileURLToPath(new URL('../.cache/reviews.sqlite', import.meta.url));
const migrations = [
  new URL('../migrations/001-review-records.sql', import.meta.url),
  new URL('../migrations/002-review-record-versions.sql', import.meta.url),
];
const seed = new URL('../seeds/review-records-v1.sql', import.meta.url);

function withWritableDatabase(path: string, operation: (database: DatabaseSync) => void) {
  const database = new DatabaseSync(path, { timeout: 5000 });
  try {
    database.exec('BEGIN IMMEDIATE');
    try {
      operation(database);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  } finally {
    database.close();
  }
}

function schemaVersion(database: DatabaseSync) {
  return database.prepare('PRAGMA user_version').get()?.user_version;
}

function requireReviewSchema(database: DatabaseSync) {
  if (schemaVersion(database) !== migrations.length) {
    throw new Error(
      'Review database schema is unavailable or unsupported. Run npm run migrate:api.',
    );
  }
}

export function migrateReviewDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  withWritableDatabase(path, (database) => {
    const version = schemaVersion(database);
    if (typeof version === 'number' && Number.isInteger(version) && version >= 0) {
      for (const [index, migration] of migrations.entries()) {
        if (index < version) continue;
        database.exec(readFileSync(migration, 'utf8'));
        database.exec(`PRAGMA user_version = ${index + 1}`);
      }
    }
    requireReviewSchema(database);
  });
}

export function seedReviewDatabase(path: string) {
  if (!existsSync(path)) {
    throw new Error('Review database is missing. Run npm run migrate:api.');
  }
  withWritableDatabase(path, (database) => {
    requireReviewSchema(database);
    database.exec(readFileSync(seed, 'utf8'));
  });
}

export function openReviewDatabase(path: string) {
  if (!existsSync(path)) {
    throw new Error('Review database is missing. Run npm run migrate:api.');
  }
  const database = new DatabaseSync(path, { timeout: 1000 });
  try {
    requireReviewSchema(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
