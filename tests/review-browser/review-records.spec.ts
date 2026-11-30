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
          proxy: { [localReviewProxyPath]: { target: apiURL, changeOrigin: false } },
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
  page.getByRole('list', { name: 'Synthetic review records' }).getByRole('paragraph');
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
      { id: 'REV-101', title: 'Account form', status: 'needs-review', version: 1 },
      { id: 'REV-102', title: 'Resource table', status: 'ready', version: 1 },
      { id: 'REV-103', title: 'Workshop signup', status: 'ready', version: 1 },
      { id: 'REV-108', title: 'Print preview — QA', status: 'needs-review', version: 1 },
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

test('a keyboard status edit persists through the API and reload', async ({
  page,
  request,
  reviewSite,
}) => {
  await page.goto(exercisePath);
  const edit = page.getByRole('button', { name: 'Edit status for REV-108' });
  const status = page.getByRole('combobox', { name: 'Review status' });
  await edit.press('Enter');
  await expect(status).toBeFocused();
  await expect(status).toHaveValue('needs-review');
  await status.selectOption('ready');
  await page.getByRole('button', { name: 'Save status' }).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saved status for REV-108.');
  await expect(edit).toBeFocused();
  const exact = {
    synthetic: true,
    record: { id: 'REV-108', title: 'Print preview — QA', status: 'ready', version: 2 },
  };
  const persisted = await request.get(`${reviewSite.apiURL}${apiPath}/REV-108`);
  expect(persisted.status()).toBe(200);
  expect(await persisted.json()).toEqual(exact);
  await page.reload();
  await expect(rows(page).filter({ hasText: 'REV-108' })).toHaveText(
    'Print preview — QA REV-108 · Ready',
  );
});

test('a stale editor keeps its draft and requires reviewing the saved version before retry', async ({
  page,
  request,
  reviewSite,
}) => {
  await page.goto(exercisePath);
  await page.getByRole('button', { name: 'Edit status for REV-101' }).press('Enter');
  const status = page.getByRole('combobox', { name: 'Review status' });
  const save = page.getByRole('button', { name: 'Save status' });
  await status.selectOption('ready');

  const url = `${reviewSite.apiURL}${apiPath}/REV-101`;
  const winner = await request.patch(url, { data: { status: 'needs-review', version: 1 } });
  expect(winner.status()).toBe(200);
  await save.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Version 2 is Needs review.');
  await expect(status).toHaveValue('ready');
  await expect(save).toBeDisabled();
  const latest = page.getByRole('button', { name: 'Use latest version' });
  await expect(latest).toBeFocused();
  const unchanged = await request.get(url);
  expect(await unchanged.json()).toEqual({
    synthetic: true,
    record: { id: 'REV-101', title: 'Account form', status: 'needs-review', version: 2 },
  });

  await latest.press('Enter');
  await expect(status).toBeFocused();
  await expect(status).toHaveValue('ready');
  await save.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saved status for REV-101.');
  const retried = await request.get(url);
  expect(await retried.json()).toEqual({
    synthetic: true,
    record: { id: 'REV-101', title: 'Account form', status: 'ready', version: 3 },
  });
});

test('two browser contexts reconcile competing saves to the same review record', async ({
  browser,
  page,
  request,
  reviewSite,
}) => {
  const other = await browser.newContext({ baseURL: reviewSite.webURL });
  try {
    const secondPage = await other.newPage();
    const first = { page, draft: 'ready', label: 'Ready' };
    const second = { page: secondPage, draft: 'needs-review', label: 'Needs review' };
    const record = { id: 'REV-101', title: 'Account form' };
    const path = `${apiPath}/${record.id}`;
    const readSaved = async () => {
      const response = await request.get(`${reviewSite.apiURL}${path}`);
      expect(response.status()).toBe(200);
      return response.json();
    };
    expect(await readSaved()).toEqual({
      synthetic: true,
      record: { ...record, status: 'needs-review', version: 1 },
    });
    await Promise.all(
      [first, second].map(async (editor) => {
        await editor.page.goto(exercisePath);
        await editor.page.getByRole('button', { name: 'Edit status for REV-101' }).press('Enter');
        const status = editor.page.getByRole('combobox', { name: 'Review status' });
        await expect(status).toHaveValue('needs-review');
        await status.selectOption(editor.draft);
        await expect(status).toHaveValue(editor.draft);
      }),
    );

    async function saveVersionOne(editor: typeof first) {
      const saved = editor.page.waitForResponse(
        (response) =>
          response.request().method() === 'PATCH' && new URL(response.url()).pathname === path,
      );
      await editor.page.getByRole('button', { name: 'Save status' }).press('Enter');
      const response = await saved;
      expect(response.request().postDataJSON()).toEqual({ status: editor.draft, version: 1 });
      return { ...editor, response };
    }

    const [firstResult, secondResult] = await Promise.all([
      saveVersionOne(first),
      saveVersionOne(second),
    ]);
    const [winner, conflict] = firstResult.response.ok()
      ? [firstResult, secondResult]
      : [secondResult, firstResult];
    expect(winner.response.status()).toBe(200);
    expect(conflict.response.status()).toBe(409);
    const savedVersion = {
      synthetic: true,
      record: { ...record, status: winner.draft, version: 2 },
    };
    expect(await winner.response.json()).toEqual(savedVersion);
    expect(await conflict.response.json()).toEqual(savedVersion);
    expect(await readSaved()).toEqual(savedVersion);
    await expect(winner.page.getByRole('status')).toHaveText('Saved status for REV-101.');
    await expect(conflict.page.getByRole('alert')).toContainText(`Version 2 is ${winner.label}.`);

    const status = conflict.page.getByRole('combobox', { name: 'Review status' });
    const useLatest = conflict.page.getByRole('button', { name: 'Use latest version' });
    const save = conflict.page.getByRole('button', { name: 'Save status' });
    await expect(status).toHaveValue(conflict.draft);
    await expect(save).toBeDisabled();
    await expect(useLatest).toBeFocused();
    await useLatest.press('Enter');
    await expect(status).toBeFocused();
    await expect(status).toHaveValue(conflict.draft);
    expect(await readSaved()).toEqual(savedVersion);
    await save.press('Enter');
    await expect(conflict.page.getByRole('status')).toHaveText('Saved status for REV-101.');
    expect(await readSaved()).toEqual({
      synthetic: true,
      record: { ...record, status: conflict.draft, version: 3 },
    });
    await winner.page.getByRole('button', { name: 'Refresh records' }).press('Enter');
    await expect(rows(winner.page).filter({ hasText: 'REV-101' })).toHaveText(
      `Account form REV-101 · ${conflict.label}`,
    );
  } finally {
    await other.close();
  }
});

test('a lost save response retains the draft and retry detects the committed version @fault', async ({
  page,
  request,
  reviewSite,
}) => {
  await page.goto(exercisePath);
  const path = `${apiPath}/REV-102`;
  await page.route(
    `**${path}`,
    async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort();
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Edit status for REV-102' }).press('Enter');
  const status = page.getByRole('combobox', { name: 'Review status' });
  const save = page.getByRole('button', { name: 'Save status' });
  await status.selectOption('needs-review');
  await save.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Save could not be confirmed.');
  await expect(status).toHaveValue('needs-review');
  await expect(save).toBeEnabled();

  await save.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Version 2 is Needs review.');
  const persisted = await request.get(`${reviewSite.apiURL}${path}`);
  expect(await persisted.json()).toEqual({
    synthetic: true,
    record: { id: 'REV-102', title: 'Resource table', status: 'needs-review', version: 2 },
  });
});

test('the editor skips other row actions and a delayed save does not reclaim moved focus @fault', async ({
  page,
}) => {
  await page.goto(exercisePath);
  const back = page.getByRole('link', { name: 'Back to the playground' });
  const edit = page.getByRole('button', { name: 'Edit status for REV-102' });
  const status = page.getByRole('combobox', { name: 'Review status' });
  await edit.press('Enter');
  await expect(status).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(back).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(status).toBeFocused();
  await status.selectOption('needs-review');

  let release = () => {};
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${apiPath}/REV-102`, async (route) => {
    const response = await route.fetch();
    await hold;
    await route.fulfill({ response });
  });
  try {
    await page.getByRole('button', { name: 'Save status' }).press('Enter');
    await expect(page.getByRole('button', { name: 'Saving status…' })).toBeDisabled();
    await back.focus();
  } finally {
    release();
  }
  await expect(page.getByRole('status')).toHaveText('Saved status for REV-102.');
  await expect(back).toBeFocused();
});

for (const end of ['the deadline', 'route exit'] as const) {
  test(`a pending status request is cancelled by ${end} @fault`, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
    await page.goto(exercisePath);
    const path = `${apiPath}/REV-101`;
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**${path}`, async (route) => {
      await hold;
      if (!route.request().failure()) await route.continue();
    });
    try {
      await page.getByRole('button', { name: 'Edit status for REV-101' }).press('Enter');
      const status = page.getByRole('combobox', { name: 'Review status' });
      await status.selectOption('ready');
      const isEdit = (request: { method(): string; url(): string }) =>
        request.method() === 'PATCH' && new URL(request.url()).pathname === path;
      const started = page.waitForRequest(isEdit);
      const cancelled = page.waitForEvent('requestfailed', isEdit);
      await page.getByRole('button', { name: 'Save status' }).press('Enter');
      await started;
      if (end === 'the deadline') {
        await page.clock.runFor(7999);
        await expect(page.getByRole('button', { name: 'Saving status…' })).toBeDisabled();
        await page.clock.runFor(1);
        await expect(page.getByRole('alert')).toContainText('Save could not be confirmed.');
        await expect(status).toHaveValue('ready');
      } else {
        await page.getByRole('link', { name: 'Back to the playground' }).press('Enter');
        await expect(page).toHaveURL(/\/lab\?area=network#area-detail/);
      }
      expect((await cancelled).failure()).not.toBeNull();
    } finally {
      release();
    }
  });
}

test('the review proxy preserves the public-facing Host in development and is absent in preview', async () => {
  const dev = await resolveConfig({ configFile: viteConfig, mode: 'local-api' }, 'serve');
  expect(dev.server.proxy?.[localReviewProxyPath]).toMatchObject({
    target: 'http://127.0.0.1:4186',
    changeOrigin: false,
  });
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

test('a failed refresh keeps the last rows read-only until a real retry loads the latest version @fault', async ({
  page,
  request,
  reviewSite,
}) => {
  await page.goto(exercisePath);
  await expect(rows(page)).toHaveText(expectedRows);

  const endpoint = `${reviewSite.apiURL}${apiPath}/REV-101`;
  const changed = await request.patch(endpoint, { data: { status: 'ready', version: 1 } });
  expect(changed.status()).toBe(200);
  expect(await changed.json()).toEqual({
    synthetic: true,
    record: { id: 'REV-101', title: 'Account form', status: 'ready', version: 2 },
  });

  let release = () => {};
  const holdFailure = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `**${apiPath}`,
    async (route) => {
      await holdFailure;
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  const refresh = page.getByRole('button', { name: 'Refresh records' });
  const edit = page.getByRole('button', { name: 'Edit status for REV-101' });
  try {
    await refresh.press('Enter');
    await expect(page.getByRole('status')).toContainText('Refreshing review records.');
    await expect(refresh).toBeFocused();
    await expect(edit).toBeDisabled();
    await expect(edit).not.toHaveAttribute('aria-disabled');
    await expect(rows(page)).toHaveText(expectedRows);
  } finally {
    release();
  }

  const retry = page.getByRole('button', { name: 'Retry loading' });
  await expect(page.getByRole('alert')).toContainText('The last loaded records are shown.');
  await expect(rows(page)).toHaveText(expectedRows);
  await expect(edit).toBeDisabled();
  await expect(retry).toBeFocused();
  await retry.press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(rows(page)).toHaveText(['Account form REV-101 · Ready', ...expectedRows.slice(1)]);
  await expect(refresh).toBeFocused();
  await expect(edit).toBeEnabled();
  await edit.press('Enter');
  const status = page.getByRole('combobox', { name: 'Review status' });
  await expect(status).toHaveValue('ready');
  await status.selectOption('needs-review');
  await page.getByRole('button', { name: 'Save status' }).press('Enter');
  await expect(page.getByRole('status')).toHaveText('Saved status for REV-101.');
  expect(await (await request.get(endpoint)).json()).toEqual({
    synthetic: true,
    record: { id: 'REV-101', title: 'Account form', status: 'needs-review', version: 3 },
  });
});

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

test('records and the status editor remain usable at 320px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(exercisePath);
  await expect(rows(page)).toHaveText(expectedRows);
  await page.getByRole('button', { name: 'Edit status for REV-101' }).press('Enter');
  await expect(page.getByRole('combobox', { name: 'Review status' })).toBeFocused();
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
    await expect(rows(page)).toHaveText(expectedRows);
    await expect(page.getByRole('button', { name: 'Edit status for REV-101' })).toBeDisabled();
    await expect.poll(() => closed).toBe(true);
  } finally {
    const stopped = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await stopped;
  }
});
