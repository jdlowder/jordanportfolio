import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Page } from '@playwright/test';
import { createServer, resolveConfig } from 'vite';
import { createReviewApp } from '../../apps/api/src/app.ts';
import { migrateReviewDatabase, seedReviewDatabase } from '../../apps/api/src/review-database.ts';
import { localReviewProxyPath } from '../../apps/web/vite.config';
import { scanAccessibility } from '../fixtures/accessibility';

const exercisePath = '/lab/network/local-review-records';
const apiPath = '/api/review-records';
const viteConfig = fileURLToPath(new URL('../../apps/web/vite.config.ts', import.meta.url));

const test = base.extend<{
  seedRecords: boolean;
  reviewSite: { webURL: string; apiURL: string };
}>({
  seedRecords: [true, { option: true }],
  reviewSite: async ({ seedRecords }, use) => {
    const temporaryRoot = resolve(tmpdir());
    const directory = await mkdtemp(join(temporaryRoot, 'portfolio-review-browser-'));
    if (dirname(resolve(directory)) !== temporaryRoot) {
      throw new Error('The review browser fixture escaped its temporary root.');
    }
    const scope: {
      app?: ReturnType<typeof createReviewApp>;
      vite?: Awaited<ReturnType<typeof createServer>>;
    } = {};
    try {
      const database = join(directory, 'review.sqlite');
      migrateReviewDatabase(database);
      if (seedRecords) {
        seedReviewDatabase(database);
        const editor = new DatabaseSync(database);
        try {
          editor
            .prepare('INSERT INTO review_records (id, title, status) VALUES (?, ?, ?)')
            .run('REV-108', 'Print preview — QA', 'needs-review');
        } finally {
          editor.close();
        }
      }
      scope.app = createReviewApp(database);
      const apiURL = await scope.app.listen({ host: '127.0.0.1', port: 0 });
      scope.vite = await createServer({
        configFile: viteConfig,
        mode: 'local-api',
        cacheDir: join(directory, 'vite'),
        server: {
          host: '127.0.0.1',
          port: 0,
          proxy: { [localReviewProxyPath]: apiURL },
          watch: null,
          ws: false,
        },
        logLevel: 'silent',
      });
      await scope.vite.listen(0);
      const address = scope.vite.httpServer?.address();
      if (!address || typeof address === 'string') throw new Error('No Vite loopback address.');
      await use({ webURL: `http://127.0.0.1:${address.port}`, apiURL });
    } finally {
      try {
        await scope.vite?.close();
      } finally {
        try {
          await scope.app?.close();
        } finally {
          await rm(directory, { recursive: true, force: true });
        }
      }
    }
  },
  baseURL: async ({ reviewSite }, use) => {
    await use(reviewSite.webURL);
  },
});

const rows = (page: Page) =>
  page.getByRole('list', { name: 'Synthetic review records' }).getByRole('listitem');
const expectedRows = [
  'Account form REV-101 · Needs review',
  'Resource table REV-102 · Ready',
  'Workshop signup REV-103 · Ready',
  'Print preview — QA REV-108 · Needs review',
];

test('the local catalog opens exact review records from its own live API', async ({
  page,
  request,
  reviewSite,
}) => {
  const response = await request.get(`${reviewSite.apiURL}${apiPath}`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    synthetic: true,
    records: [
      { id: 'REV-101', title: 'Account form', status: 'needs-review' },
      { id: 'REV-102', title: 'Resource table', status: 'ready' },
      { id: 'REV-103', title: 'Workshop signup', status: 'ready' },
      { id: 'REV-108', title: 'Print preview — QA', status: 'needs-review' },
    ],
  });
  await page.goto('/lab?area=network');
  await page.getByRole('link', { name: 'Open local review records' }).press('Enter');
  await expect(page).toHaveURL(exercisePath);
  await expect(page).toHaveTitle('Jordan Lowder — Local review records');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(rows(page)).toHaveText(expectedRows);
  await expect(page.getByRole('status')).toHaveText('4 synthetic review records loaded.');
});

test('production preview keeps the local API proxy disabled even in local-api mode', async () => {
  const config = await resolveConfig(
    { configFile: viteConfig, mode: 'local-api' },
    'serve',
    'production',
    'production',
    true,
  );
  expect(config.server.proxy).toBeUndefined();
  expect(config.preview.proxy).toBeUndefined();
});

test.describe('unseeded database', () => {
  test.use({ seedRecords: false });

  test('a real empty collection has a distinct result without an error', async ({ page }) => {
    await page.goto(exercisePath);
    await expect(page.getByRole('status')).toHaveText('No review records are available.');
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Refresh records' })).toBeEnabled();
  });
});

for (const fault of ['a failing HTTP response', 'an invalid collection'] as const) {
  test(`${fault} offers keyboard retry against the real API @fault`, async ({ page }) => {
    await page.route(`**${apiPath}`, (route) =>
      fault === 'a failing HTTP response'
        ? route.fulfill({ status: 503 })
        : route.fulfill({
            json: {
              synthetic: false,
              records: [{ id: 'REV-101', title: 'Account form', status: 'ready' }],
            },
          }),
    );
    await page.goto(exercisePath);
    await expect(page.getByRole('alert')).toHaveText(
      'Review records could not load. Check that the local API is running, then try again.',
    );
    await expect(rows(page)).toHaveCount(0);
    await page.unroute(`**${apiPath}`);
    const retry = page.getByRole('button', { name: 'Retry loading' });
    await retry.press('Enter');
    await expect(rows(page)).toHaveText(expectedRows);
    await expect(page.getByRole('button', { name: 'Refresh records' })).toBeFocused();
  });
}

test('a request that stalls remains loading until the eight-second deadline @fault', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${apiPath}`, async (route) => {
    await held;
    if (!route.request().failure()) await route.continue();
  });
  try {
    const request = page.waitForRequest((value) => new URL(value.url()).pathname === apiPath);
    await page.goto(exercisePath);
    await request;
    await page.clock.runFor(7999);
    await expect(page.getByRole('status')).toHaveText('Loading review records…');
    await expect(rows(page)).toHaveCount(0);
    await page.clock.runFor(1);
    await expect(page.getByRole('button', { name: 'Retry loading' })).toBeEnabled();
  } finally {
    release();
  }
});

test('completed records remain readable at 320px in dark mode @a11y', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(exercisePath);
  await expect(rows(page)).toHaveText(expectedRows);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect((await scanAccessibility(page)).violations).toEqual([]);
});

test('an oversized unfinished response closes without waiting for its deadline @fault', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
  await page.goto(exercisePath);
  await expect(rows(page)).toHaveText(expectedRows);

  let closed = false;
  const server = createHttpServer((_request, response) => {
    response.once('close', () => {
      closed = true;
    });
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    });
    response.write(`{"synthetic":true,"records":[${' '.repeat(60_001)}`);
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No loopback stream address.');
    await page.route(
      `**${apiPath}`,
      (route) => route.continue({ url: `http://127.0.0.1:${address.port}${apiPath}` }),
      { times: 1 },
    );
    await page.getByRole('button', { name: 'Refresh records' }).press('Enter');
    await expect(page.getByRole('button', { name: 'Retry loading' })).toBeEnabled();
    await expect(rows(page)).toHaveCount(0);
    await expect.poll(() => closed).toBe(true);
  } finally {
    const stopped = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await stopped;
  }
});
