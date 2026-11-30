import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { scanAccessibility } from '../fixtures/accessibility';

const library = '/lab/tables/resource-library';
const resourceFile = '**/data/resources-v1.json';
const ids = (page: Page) => page.getByRole('table').getByRole('rowheader');

test('TABLE-01 real fixture loads exact first-page records and the full total @smoke @critical', async ({
  page,
}) => {
  const responsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/data/resources-v1.json'),
  );
  await page.goto(library);
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  await expect(page.getByRole('table').getByRole('row')).toHaveText([
    /ID.*Title.*Category.*Duration/,
    'R-001API response checksAPI30Preview',
    'R-002Accessible formsAccessibility45Preview',
    'R-003Browser navigationBrowser20Preview',
    'R-004API authenticationAPI45Preview',
  ]);
  await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
    '12 resources · 450 minutes total across all matches',
  );
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next page' })).toBeEnabled();
});

test('a valid UTF-8 resource document at the 50,000-byte boundary loads @critical', async ({
  page,
}) => {
  const document = JSON.stringify({
    version: 1,
    resources: [{ id: 'R-099', title: 'Café checklist', category: 'API', minutes: 19 }],
  });
  const body = document.padEnd(document.length + 50_000 - Buffer.byteLength(document));
  await page.route(resourceFile, (route) =>
    route.fulfill({ contentType: 'application/json', body }),
  );
  await page.goto(library);
  await expect(ids(page)).toHaveText(['R-099']);
  await expect(page.getByRole('table')).toContainText('Café checklist');
  await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
    '1 resources · 19 minutes total across all matches',
  );
});

test('TABLE-02 search and category intersect, trim case-insensitively, and reset page', async ({
  page,
}) => {
  await page.goto(`${library}?page=3`);
  await expect(ids(page)).toHaveText(['R-009', 'R-010', 'R-011', 'R-012']);
  await page.getByLabel('Search title or ID').fill('  aPi  ');
  await page.getByLabel('Category', { exact: true }).selectOption('API');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(`${library}?q=aPi&category=API`);
  await expect(ids(page)).toHaveText(['R-001', 'R-004', 'R-007']);
  await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
    '3 resources · 95 minutes total across all matches',
  );
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

test('filter submission preserves keyboard focus when the applied filters change @critical', async ({
  page,
}) => {
  await page.goto(library);
  const search = page.getByRole('searchbox', { name: 'Search title or ID' });
  const category = page.getByRole('combobox', { name: 'Category', exact: true });
  const apply = page.getByRole('button', { name: 'Apply filters' });
  await search.fill('accessible');
  await search.press('Enter');
  await expect(page).toHaveURL(`${library}?q=accessible`);
  await expect(search).toBeFocused();
  await expect(ids(page)).toHaveText(['R-002', 'R-008']);

  await category.selectOption('API');
  await apply.press('Enter');
  await expect(page).toHaveURL(`${library}?q=accessible&category=API`);
  await expect(apply).toBeFocused();
  await expect(ids(page)).toHaveCount(0);
  await page.keyboard.press('Tab');
  const reset = page.getByRole('button', { name: 'Reset library' });
  await expect(reset).toBeFocused();
  await page.goBack();
  await expect(category).toHaveValue('');
  await expect(ids(page)).toHaveText(['R-002', 'R-008']);
  await expect(reset).toBeFocused();
});

test('TABLE-03 duration sort is numeric and tied values use ascending IDs across pages', async ({
  page,
}) => {
  await page.goto(library);
  await page.getByRole('button', { name: /Duration/ }).click();
  await expect(page.getByRole('columnheader', { name: /Duration/ })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await expect(ids(page)).toHaveText(['R-003', 'R-005', 'R-007', 'R-001']);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(ids(page)).toHaveText(['R-006', 'R-008', 'R-002', 'R-004']);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(ids(page)).toHaveText(['R-009', 'R-011', 'R-010', 'R-012']);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

test('TABLE-04 reversing duration sort keeps the ID tie-break and resets pagination', async ({
  page,
}) => {
  await page.goto(`${library}?sort=minutes-asc&page=3`);
  await expect(ids(page)).toHaveText(['R-009', 'R-011', 'R-010', 'R-012']);
  await page.getByRole('button', { name: /Duration/ }).click();
  await expect(page).toHaveURL(`${library}?sort=minutes-desc`);
  await expect(page.getByRole('columnheader', { name: /Duration/ })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  await expect(ids(page)).toHaveText(['R-010', 'R-012', 'R-002', 'R-004']);
});

test('TABLE-05 title sort changes order and clears the previous column sort state', async ({
  page,
}) => {
  await page.goto(`${library}?sort=minutes-desc`);
  await page.getByRole('button', { name: /Title/ }).click();
  await expect(ids(page)).toHaveText(['R-004', 'R-007', 'R-001', 'R-002']);
  await expect(page.getByRole('columnheader', { name: /Duration/ })).toHaveAttribute(
    'aria-sort',
    'none',
  );
  await expect(page.getByRole('columnheader', { name: /Title/ })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  await page.getByRole('button', { name: /Title/ }).click();
  await expect(ids(page)).toHaveText(['R-005', 'R-011', 'R-010', 'R-006']);
  await expect(page.getByRole('columnheader', { name: /Title/ })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
});

test('TABLE-06 pagination preserves the complete default membership and total', async ({
  page,
}) => {
  await page.goto(library);
  await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(ids(page)).toHaveText(['R-005', 'R-006', 'R-007', 'R-008']);
  await expect(page.getByRole('navigation', { name: 'Resource pagination' })).toContainText(
    'Page 2 of 3',
  );
  await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
    '12 resources · 450 minutes total across all matches',
  );
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(ids(page)).toHaveText(['R-009', 'R-010', 'R-011', 'R-012']);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(ids(page)).toHaveText(['R-005', 'R-006', 'R-007', 'R-008']);
});

test('TABLE-07 unmatched filters yield zero rows and zero total with no pagination', async ({
  page,
}) => {
  await page.goto(`${library}?q=no-such-resource&category=API`);
  await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
    '0 resources · 0 minutes total across all matches',
  );
  await expect(ids(page)).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Resource pagination' })).toHaveCount(0);
  await expect(
    page.getByText('No resources match these filters. Change the search or reset the library.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('TABLE-08 direct URL and reload restore applied state, not unapplied edits', async ({
  page,
}) => {
  await page.goto(`${library}?category=Browser&sort=minutes-desc`);
  await expect(ids(page)).toHaveText(['R-012', 'R-009', 'R-006', 'R-003']);
  await page.getByLabel('Search title or ID').fill('Unapplied');
  await page.reload();
  await expect(page.getByLabel('Search title or ID')).toHaveValue('');
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('Browser');
  await expect(ids(page)).toHaveText(['R-012', 'R-009', 'R-006', 'R-003']);
  await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
    '4 resources · 155 minutes total across all matches',
  );
});

test('TABLE-09 history restores filter controls and the corresponding record set', async ({
  page,
}) => {
  await page.goto(library);
  await page.getByLabel('Category', { exact: true }).selectOption('Accessibility');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(ids(page)).toHaveText(['R-002', 'R-005', 'R-008', 'R-011']);
  await page.goBack();
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('');
  await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
  await page.goForward();
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('Accessibility');
  await expect(ids(page)).toHaveText(['R-002', 'R-005', 'R-008', 'R-011']);
});

test('TABLE-10 invalid URL options use canonical defaults', async ({ page }) => {
  await page.goto(`${library}?category=Unknown&sort=sql&page=-4&extra=ignored`);
  await expect(page).toHaveURL(library);
  await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('');
  await expect(page.getByRole('columnheader', { name: 'ID', exact: true })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
});

test('TABLE-11 page beyond the dataset clamps to the last page without empty results', async ({
  page,
}) => {
  await page.goto(`${library}?page=999`);
  await expect(page).toHaveURL(`${library}?page=3`);
  await expect(ids(page)).toHaveText(['R-009', 'R-010', 'R-011', 'R-012']);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

test('TABLE-12 reset clears applied and unapplied choices while preserving appearance', async ({
  page,
}) => {
  await page.goto(`${library}?q=browser&sort=minutes-desc`);
  await expect(ids(page)).toHaveText(['R-012', 'R-009', 'R-006', 'R-003']);
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await page.getByLabel('Search title or ID').fill('Unapplied');
  await page.getByLabel('Category', { exact: true }).selectOption('API');
  await page.getByRole('button', { name: 'Reset library' }).click();
  await expect(page).toHaveURL(library);
  await expect(page.getByLabel('Search title or ID')).toHaveValue('');
  await expect(page.getByLabel('Search title or ID')).toBeFocused();
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('');
  await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('TABLE-13 reset clears a draft even when the URL already contains defaults', async ({
  page,
}) => {
  await page.goto(library);
  await page.getByLabel('Search title or ID').fill('draft');
  await page.getByLabel('Category', { exact: true }).selectOption('API');
  await page.getByRole('button', { name: 'Reset library' }).click();
  await expect(page.getByLabel('Search title or ID')).toHaveValue('');
  await expect(page.getByLabel('Category', { exact: true })).toHaveValue('');
  await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
});

test('NETWORK-01 held request exposes loading without empty or stale results @fault', async ({
  page,
}) => {
  const gate = { release: () => {} };
  const released = new Promise<void>((resolve) => {
    gate.release = resolve;
  });
  await page.route(resourceFile, async (route) => {
    await released;
    await route.continue();
  });
  try {
    await page.goto(library);
    await expect(page.getByRole('status').filter({ hasText: 'Loading resources' })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByText(/No resources match/)).toHaveCount(0);
    gate.release();
    await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
    await expect(page.getByText('Loading resources…', { exact: true })).toHaveCount(0);
  } finally {
    gate.release();
  }
});

test('NETWORK-03 a stalled resource body times out and keyboard retry keeps filters @critical @fault', async ({
  page,
}) => {
  let closed = false;
  let beginBody = () => {};
  const server = createServer((_request, response) => {
    response.once('close', () => {
      closed = true;
    });
    beginBody = () => {
      response.writeHead(200, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      });
      response.write('{"version":1,"resources":[');
    };
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');
    await page.route(
      resourceFile,
      (route) => route.continue({ url: `http://127.0.0.1:${address.port}/data/resources-v1.json` }),
      { times: 1 },
    );
    await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
    const location = `${library}?category=API&sort=minutes-desc`;
    const request = once(server, 'request');
    const headers = page.waitForResponse((response) =>
      response.url().endsWith('/resources-v1.json'),
    );
    await page.goto(location);
    await request;
    await page.clock.runFor(3000);
    beginBody();
    expect((await headers).status()).toBe(200);
    await page.getByLabel('Search title or ID').fill('unapplied draft');
    await page.clock.runFor(4999);
    const loadingStatus = page.getByRole('status').filter({ hasText: 'Loading resources…' });
    await expect(loadingStatus).toBeVisible();
    const statusNode = await loadingStatus.elementHandle();
    expect(closed).toBe(false);

    await page.clock.runFor(1);
    await expect(page.getByRole('alert')).toHaveText(
      'Resources could not be loaded. Your filters are kept. Try again.',
    );
    await expect.poll(() => closed).toBe(true);
    await expect(page.getByRole('table')).toHaveCount(0);
    expect(await statusNode.evaluate((node) => [node.isConnected, node.textContent])).toEqual([
      true,
      '',
    ]);

    await page.getByRole('button', { name: 'Retry loading' }).press('Enter');
    await expect(ids(page)).toHaveText(['R-010', 'R-004', 'R-001', 'R-007']);
    const restoredStatus = page.getByRole('status').filter({ hasText: 'resources ·' });
    await expect(restoredStatus).toHaveText('4 resources · 155 minutes total across all matches');
    expect(await restoredStatus.evaluate((node, original) => node === original, statusNode)).toBe(
      true,
    );
    await statusNode.dispose();
    await expect(page.getByRole('heading', { name: 'Resource library', level: 1 })).toBeFocused();
    await expect(page.getByLabel('Search title or ID')).toHaveValue('unapplied draft');
    await expect(page).toHaveURL(location);
  } finally {
    const stopped = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await stopped;
  }
});

for (const fault of [
  'HTTP 503',
  'connection failure',
  'invalid JSON',
  'invalid record',
  'duplicate ID',
] as const) {
  test(`NETWORK-02 ${fault} reports failure and a real keyboard retry restores filtered results @fault${fault === 'HTTP 503' ? ' @critical' : ''}`, async ({
    page,
  }) => {
    await page.route(
      resourceFile,
      async (route) => {
        if (fault === 'connection failure') await route.abort('failed');
        else if (fault === 'HTTP 503')
          await route.fulfill({ status: 503, body: 'Temporarily unavailable' });
        else if (fault === 'invalid JSON')
          await route.fulfill({ status: 200, contentType: 'application/json', body: '{invalid' });
        else if (fault === 'invalid record')
          await route.fulfill({
            json: {
              version: 1,
              resources: [{ id: 'R-001', title: 'Bad duration', category: 'API', minutes: -5 }],
            },
          });
        else
          await route.fulfill({
            json: {
              version: 1,
              resources: [
                { id: 'R-001', title: 'First', category: 'API', minutes: 30 },
                { id: 'R-001', title: 'Duplicate', category: 'Browser', minutes: 20 },
              ],
            },
          });
      },
      { times: 1 },
    );
    await page.goto(`${library}?category=API&sort=minutes-desc`);
    await expect(page.getByRole('alert')).toHaveText(
      'Resources could not be loaded. Your filters are kept. Try again.',
    );
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByLabel('Category', { exact: true })).toHaveValue('API');
    const retry = page.waitForResponse((response) =>
      response.url().endsWith('/data/resources-v1.json'),
    );
    await page.getByRole('button', { name: 'Retry loading' }).press('Enter');
    expect((await retry).status()).toBe(200);
    await expect(ids(page)).toHaveText(['R-010', 'R-004', 'R-001', 'R-007']);
    await expect(page.getByRole('heading', { name: 'Resource library', level: 1 })).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'resources ·' })).toHaveText(
      '4 resources · 155 minutes total across all matches',
    );
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page).toHaveURL(`${library}?category=API&sort=minutes-desc`);
  });
}

test('TABLE-14 narrow layout contains horizontal scrolling and keyboard filters still work', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(library);
  await page.getByLabel('Search title or ID').fill('R-012');
  await page.getByLabel('Search title or ID').press('Enter');
  await expect(ids(page)).toHaveText(['R-012']);
  await expect(page.getByRole('table').getByRole('cell')).toHaveText([
    'Browser permissions',
    'Browser',
    '60',
    'Preview',
  ]);
  const region = page.getByRole('region', { name: 'Resource results' });
  await region.focus();
  await region.press('End');
  await expect(region).toBeFocused();
  expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const theme of ['light', 'dark'] as const) {
  for (const state of ['ready', 'empty', 'failed'] as const) {
    test(`AXE resource library / ${state} / ${theme} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: theme === 'light' ? 1440 : 375, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      if (state === 'failed') await page.route(resourceFile, (route) => route.abort());
      await page.goto(state === 'empty' ? `${library}?q=no-such-resource` : library);
      if (state === 'failed') await expect(page.getByRole('alert')).toBeVisible();
      else if (state === 'empty') await expect(page.getByText(/No resources match/)).toBeVisible();
      else await expect(ids(page)).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
      const results = await scanAccessibility(page, { bestPractice: true });
      expect(results.violations).toEqual([]);
    });
  }
}
