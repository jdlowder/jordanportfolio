import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { request, type APIRequestContext } from '@playwright/test';
import { createReviewApp } from '../../apps/api/src/app.ts';
import { migrateReviewDatabase, seedReviewDatabase } from '../../apps/api/src/review-database.ts';

const recordsPath = '/api/review-records';
const seededRecords = [
  { id: 'REV-101', title: 'Account form', status: 'needs-review' },
  { id: 'REV-102', title: 'Resource table', status: 'ready' },
  { id: 'REV-103', title: 'Workshop signup', status: 'ready' },
];

async function isolatedReviewServer(context: TestContext, prepare = seedReviewDatabase) {
  const directory = mkdtempSync(join(tmpdir(), 'portfolio-review-api-'));
  const path = join(directory, 'review.sqlite');
  const fixture: { app?: ReturnType<typeof createReviewApp>; client?: APIRequestContext } = {};
  context.after(async () => {
    try {
      await fixture.client?.dispose();
    } finally {
      try {
        await fixture.app?.close();
      } finally {
        rmSync(path, { force: true });
        rmdirSync(directory);
      }
    }
  });
  migrateReviewDatabase(path);
  prepare(path);
  fixture.app = createReviewApp(path);
  const baseURL = await fixture.app.listen({ host: '127.0.0.1', port: 0 });
  fixture.client = await request.newContext({ baseURL });
  return fixture.client;
}

test('the review collection returns ordered synthetic rows from the seeded database', async (context) => {
  const client = await isolatedReviewServer(context);
  const response = await client.get(recordsPath);
  assert.equal(response.status(), 200);
  assert.equal(response.headers()['cache-control'], 'no-store');
  assert.deepEqual(await response.json(), { synthetic: true, records: seededRecords });
});

test('the review endpoint returns the requested record', async (context) => {
  const client = await isolatedReviewServer(context);
  const response = await client.get(`${recordsPath}/REV-102`);
  assert.equal(response.status(), 200);
  assert.deepEqual(await response.json(), {
    synthetic: true,
    record: { id: 'REV-102', title: 'Resource table', status: 'ready' },
  });
});

test('a valid but unknown record ID returns a missing-record response', async (context) => {
  const client = await isolatedReviewServer(context);
  const response = await client.get(`${recordsPath}/REV-999`);
  assert.equal(response.status(), 404);
  assert.deepEqual(await response.json(), { message: 'Review record not found.' });
});

test('malformed IDs and unsupported query parameters fail validation', async (context) => {
  const client = await isolatedReviewServer(context);
  const [invalidId, unknownQuery] = await Promise.all([
    client.get(`${recordsPath}/REV-12`),
    client.get(`${recordsPath}?status=ready`),
  ]);
  assert.equal(invalidId.status(), 400);
  assert.equal(unknownQuery.status(), 400);
  assert.match((await invalidId.json()).message, /params\/id/);
  assert.match((await unknownQuery.json()).message, /querystring/);
});

test('the router bounds the length of an identifier before route validation', async (context) => {
  const client = await isolatedReviewServer(context);
  const response = await client.get(`${recordsPath}/${'A'.repeat(101)}`);
  assert.equal(response.status(), 414);
});

test('starting the service leaves a migrated, unseeded database empty', async (context) => {
  const client = await isolatedReviewServer(context, () => {});
  const response = await client.get(recordsPath);
  assert.equal(response.status(), 200);
  assert.deepEqual(await response.json(), { synthetic: true, records: [] });
});

test('two live API instances read their own databases and repeated setup preserves edits', async (context) => {
  const customized = await isolatedReviewServer(context, (path) => {
    seedReviewDatabase(path);
    const editor = new DatabaseSync(path);
    try {
      editor
        .prepare('UPDATE review_records SET title = ? WHERE id = ?')
        .run('Isolated account review', 'REV-101');
    } finally {
      editor.close();
    }
    migrateReviewDatabase(path);
    seedReviewDatabase(path);
  });
  const baseline = await isolatedReviewServer(context);
  const [customResponse, originalResponse] = await Promise.all([
    customized.get(`${recordsPath}/REV-101`),
    baseline.get(`${recordsPath}/REV-101`),
  ]);
  assert.equal(customResponse.status(), 200);
  assert.equal(originalResponse.status(), 200);
  assert.deepEqual(await customResponse.json(), {
    synthetic: true,
    record: { id: 'REV-101', title: 'Isolated account review', status: 'needs-review' },
  });
  assert.deepEqual(await originalResponse.json(), { synthetic: true, record: seededRecords[0] });
});
