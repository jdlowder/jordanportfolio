import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { request, type APIRequestContext } from '@playwright/test';
import { createReviewApp } from '../../apps/api/src/app.ts';
import { migrateReviewDatabase, seedReviewDatabase } from '../../apps/api/src/review-database.ts';

const recordsPath = '/api/review-records';
const seededRecords = [
  { id: 'REV-101', title: 'Account form', status: 'needs-review', version: 1 },
  { id: 'REV-102', title: 'Resource table', status: 'ready', version: 1 },
  { id: 'REV-103', title: 'Workshop signup', status: 'ready', version: 1 },
];

async function isolatedReviewServer(
  context: TestContext,
  prepare = seedReviewDatabase,
  initialize = migrateReviewDatabase,
) {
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
  initialize(path);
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
    record: { id: 'REV-102', title: 'Resource table', status: 'ready', version: 1 },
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
    record: { id: 'REV-101', title: 'Isolated account review', status: 'needs-review', version: 1 },
  });
  assert.deepEqual(await originalResponse.json(), { synthetic: true, record: seededRecords[0] });
});

test('version migration preserves an existing row and its status', async (context) => {
  const client = await isolatedReviewServer(context, seedReviewDatabase, (path) => {
    const original = new DatabaseSync(path);
    try {
      original.exec(
        readFileSync(
          new URL('../../apps/api/migrations/001-review-records.sql', import.meta.url),
          'utf8',
        ),
      );
      original.exec('PRAGMA user_version = 1');
      original.exec(
        "INSERT INTO review_records VALUES ('REV-101', 'Existing account form', 'ready')",
      );
    } finally {
      original.close();
    }
    migrateReviewDatabase(path);
  });
  const result = await client.get(`${recordsPath}/REV-101`);
  assert.equal(result.status(), 200);
  assert.deepEqual(await result.json(), {
    synthetic: true,
    record: { id: 'REV-101', title: 'Existing account form', status: 'ready', version: 1 },
  });
});

test('a status edit persists and setup preserves its incremented version', async (context) => {
  let databasePath = '';
  const client = await isolatedReviewServer(context, (path) => {
    seedReviewDatabase(path);
    databasePath = path;
  });
  const isolated = await isolatedReviewServer(context);
  const url = `${recordsPath}/REV-101`;
  const saved = await client.patch(url, { data: { status: 'ready', version: 1 } });
  assert.equal(saved.status(), 200);
  const expected = {
    synthetic: true,
    record: { id: 'REV-101', title: 'Account form', status: 'ready', version: 2 },
  };
  assert.deepEqual(await saved.json(), expected);
  migrateReviewDatabase(databasePath);
  seedReviewDatabase(databasePath);
  assert.deepEqual(await (await client.get(url)).json(), expected);
  assert.deepEqual(await (await isolated.get(url)).json(), {
    synthetic: true,
    record: seededRecords[0],
  });
});

test('concurrent edits at one version have exactly one winner and conflict with the saved row', async (context) => {
  const client = await isolatedReviewServer(context);
  const url = `${recordsPath}/REV-101`;
  const responses = await Promise.all([
    client.patch(url, { data: { status: 'ready', version: 1 } }),
    client.patch(url, { data: { status: 'needs-review', version: 1 } }),
  ]);
  const [first, second] = responses;
  assert.deepEqual(responses.map((response) => response.status()).sort(), [200, 409]);
  const winningStatus = first.status() === 200 ? 'ready' : 'needs-review';
  const expected = {
    synthetic: true,
    record: { id: 'REV-101', title: 'Account form', status: winningStatus, version: 2 },
  };
  assert.deepEqual(await first.json(), expected);
  assert.deepEqual(await second.json(), expected);
  assert.deepEqual(await (await client.get(url)).json(), expected);
});

test('invalid data and unknown record IDs cannot change the collection', async (context) => {
  const client = await isolatedReviewServer(context);
  const data = { status: 'ready', version: 1 };
  const invalid = await client.patch(`${recordsPath}/REV-101`, {
    data: { ...data, title: 'Edited title' },
  });
  const invalidVersion = await client.patch(`${recordsPath}/REV-101`, {
    data: { ...data, version: '1' },
  });
  const unknown = await client.patch(`${recordsPath}/REV-999`, { data });
  assert.equal(invalid.status(), 400);
  assert.equal(invalidVersion.status(), 400);
  assert.equal(unknown.status(), 404);
  assert.deepEqual(await (await client.get(recordsPath)).json(), {
    synthetic: true,
    records: seededRecords,
  });
});

test('the local edit route rejects mismatched origins and non-JSON writes', async (context) => {
  const client = await isolatedReviewServer(context);
  const url = `${recordsPath}/REV-101`;
  const data = { status: 'ready', version: 1 };
  const foreign = await client.patch(url, { headers: { Origin: 'https://example.test' }, data });
  const text = await client.patch(url, {
    headers: { 'Content-Type': 'text/plain' },
    data: JSON.stringify(data),
  });
  assert.equal(foreign.status(), 403);
  assert.equal(text.status(), 415);
  assert.deepEqual(await (await client.get(url)).json(), {
    synthetic: true,
    record: seededRecords[0],
  });
});
