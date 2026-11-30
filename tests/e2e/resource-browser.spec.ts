import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { scanAccessibility } from '../fixtures/accessibility';

const library = '/lab/tables/resource-library';
const details = '/lab/browser/resource-detail';
const resourceFile = '**/data/resources-v1.json';
const frame = (page: Page) =>
  page.getByTitle('Resource detail preview', { exact: true }).contentFrame();
const previewButton = (page: Page, title = 'API response checks') =>
  page.getByRole('button', { name: `Preview ${title}`, exact: true });
const detailLink = (page: Page, title = 'API response checks') =>
  page.getByRole('link', { name: `${title} (opens in new tab)`, exact: true });

test('BROWSER-01 popup shows the exact resource and leaves parent applied and draft state intact @critical', async ({
  page,
}) => {
  await page.goto(`${library}?sort=minutes-asc&page=2`);
  await page.getByLabel('Search title or ID').fill('unapplied draft');
  const pending = page.waitForEvent('popup');
  await detailLink(page, 'Browser storage').click();
  const popup = await pending;
  try {
    await expect(popup).toHaveURL(`${details}/R-006`);
    await expect(popup).toHaveTitle('R-006 — Resource detail | Jordan Lowder');
    await expect(
      popup.getByRole('heading', { name: 'Browser storage', exact: true }),
    ).toBeVisible();
    await expect(popup.getByRole('definition')).toHaveText(['R-006', 'Browser', '30 minutes']);
    await expect(page).toHaveURL(`${library}?sort=minutes-asc&page=2`);
    await expect(page.getByLabel('Search title or ID')).toHaveValue('unapplied draft');
    await expect(page.getByRole('rowheader')).toHaveText(['R-006', 'R-008', 'R-002', 'R-004']);
    await expect(page.getByRole('columnheader', { name: /Duration/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  } finally {
    await popup.close();
  }
});

test('BROWSER-02 new detail tab has no script opener reference', async ({ page }) => {
  await page.goto(library);
  await expect(detailLink(page)).toHaveAttribute('rel', 'noopener noreferrer');
  const pending = page.waitForEvent('popup');
  await detailLink(page).click();
  const popup = await pending;
  try {
    await expect(popup.getByRole('checkbox', { name: 'Mark reviewed' })).toBeVisible();
    expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  } finally {
    await popup.close();
  }
});

test('BROWSER-03 context page events identify fresh tabs with independent review state', async ({
  page,
  context,
}) => {
  await page.goto(library);
  const firstPending = context.waitForEvent('page');
  await detailLink(page).click();
  const first = await firstPending;
  let second: Page | undefined;
  try {
    await first.getByRole('checkbox', { name: 'Mark reviewed' }).check();
    await expect(first.getByRole('status')).toHaveText('Reviewed in this view.');
    const secondPending = context.waitForEvent('page');
    await detailLink(page).click();
    second = await secondPending;
    expect(second).not.toBe(first);
    await expect(second).toHaveURL(`${details}/R-001`);
    await expect(second.getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
    await expect(second.getByRole('status')).toHaveText('Not reviewed in this view.');
    const closed = first.waitForEvent('close');
    await first.close();
    await closed;
    await second.getByRole('checkbox', { name: 'Mark reviewed' }).check();
    await expect(second.getByRole('status')).toHaveText('Reviewed in this view.');
    await expect(page.getByRole('rowheader')).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
  } finally {
    if (!first.isClosed()) await first.close();
    await second?.close();
  }
});

test('BROWSER-04 named frame shows exact facts and its controls change only its local status @critical', async ({
  page,
}) => {
  await page.goto(library);
  await previewButton(page, 'Accessible forms').click();
  await expect(page.getByRole('heading', { name: 'Resource preview', exact: true })).toBeFocused();
  await expect(page.getByTitle('Resource detail preview')).toHaveAttribute(
    'src',
    `${details}/R-002`,
  );
  await expect(
    frame(page).getByRole('heading', { name: 'Accessible forms', exact: true }),
  ).toBeVisible();
  await expect(frame(page).getByRole('definition')).toHaveText([
    'R-002',
    'Accessibility',
    '45 minutes',
  ]);
  // Page-level lookup must not accidentally operate on a child document control.
  await expect(page.getByRole('checkbox', { name: 'Mark reviewed' })).toHaveCount(0);
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await expect(frame(page).getByRole('status')).toHaveText('Reviewed in this view.');
  await frame(page).getByRole('button', { name: 'Reset review' }).click();
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toBeFocused();
  await expect(frame(page).getByRole('status')).toHaveText('Not reviewed in this view.');
});

test('BROWSER-05 popup and frame of the same resource do not share review state', async ({
  page,
}) => {
  await page.goto(library);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  const pending = page.waitForEvent('popup');
  await detailLink(page).click();
  const popup = await pending;
  try {
    await expect(popup.getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
    await popup.getByRole('checkbox', { name: 'Mark reviewed' }).check();
    await frame(page).getByRole('button', { name: 'Reset review' }).click();
    await expect(frame(page).getByRole('status')).toHaveText('Not reviewed in this view.');
    await expect(popup.getByRole('status')).toHaveText('Reviewed in this view.');
  } finally {
    await popup.close();
  }
});

test('BROWSER-06 selecting another resource replaces the frame and discards the prior review', async ({
  page,
}) => {
  await page.goto(library);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await previewButton(page, 'API authentication').click();
  await expect(page.getByTitle('Resource detail preview')).toHaveCount(1);
  await expect(
    frame(page).getByRole('heading', { name: 'API authentication', exact: true }),
  ).toBeVisible();
  await expect(frame(page).getByRole('definition')).toHaveText(['R-004', 'API', '45 minutes']);
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
  await previewButton(page).click();
  await expect(
    frame(page).getByRole('heading', { name: 'API response checks', exact: true }),
  ).toBeVisible();
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
});

test('BROWSER-07 selecting the same preview preserves its review status', async ({ page }) => {
  await page.goto(library);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await previewButton(page).click();
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toBeChecked();
  await expect(page.getByTitle('Resource detail preview')).toHaveCount(1);
});

test('BROWSER-08 close removes the child and restores focus to its row; reopening starts clean', async ({
  page,
}) => {
  await page.goto(library);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(page.getByTitle('Resource detail preview')).toHaveCount(0);
  await expect(previewButton(page)).toBeFocused();
  await previewButton(page).click();
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
});

test('BROWSER-09 browsing filtered pages preserves preview and close falls back to search', async ({
  page,
}) => {
  await page.goto(library);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await page.getByLabel('Search title or ID').fill('Browser');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('rowheader')).toHaveText(['R-003', 'R-006', 'R-009', 'R-012']);
  await expect(frame(page).getByRole('definition')).toHaveText(['R-001', 'API', '30 minutes']);
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toBeChecked();
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(page.getByLabel('Search title or ID')).toBeFocused();
  await expect(page).toHaveURL(`${library}?q=Browser`);
  await expect(page.getByTitle('Resource detail preview')).toHaveCount(0);
});

test('BROWSER-10 library reset removes the frame and restores defaults without resetting an open tab', async ({
  page,
}) => {
  await page.goto(`${library}?category=API`);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  const pending = page.waitForEvent('popup');
  await detailLink(page).click();
  const popup = await pending;
  try {
    await popup.getByRole('checkbox', { name: 'Mark reviewed' }).check();
    await page.getByRole('button', { name: 'Reset library' }).click();
    await expect(page).toHaveURL(library);
    await expect(page.getByLabel('Search title or ID')).toBeFocused();
    await expect(page.getByRole('rowheader')).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
    await expect(page.getByTitle('Resource detail preview')).toHaveCount(0);
    await expect(popup.getByRole('checkbox', { name: 'Mark reviewed' })).toBeChecked();
  } finally {
    await popup.close();
  }
});

for (const exit of ['reload', 'route exit'] as const) {
  test(`BROWSER-11 library ${exit} discards the preview while URL filters survive`, async ({
    page,
  }) => {
    await page.goto(`${library}?category=API`);
    await previewButton(page).click();
    await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
    if (exit === 'reload') await page.reload();
    else {
      await page.getByRole('link', { name: 'All playground exercises' }).click();
      await expect(page).toHaveURL('/lab?area=tables#area-detail');
      await expect(
        page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
      ).toBeVisible();
      await page.goBack();
    }
    await expect(page).toHaveURL(`${library}?category=API`);
    await expect(page.getByRole('rowheader')).toHaveText(['R-001', 'R-004', 'R-007', 'R-010']);
    await expect(page.getByTitle('Resource detail preview')).toHaveCount(0);
  });
}

test('BROWSER-12 direct detail reload keeps the record but discards local review state', async ({
  page,
}) => {
  await page.goto(`${details}/R-012`);
  await expect(page.getByRole('definition')).toHaveText(['R-012', 'Browser', '60 minutes']);
  await page.getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Browser permissions', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
  await expect(page.getByTitle('Resource detail preview')).toHaveCount(0);
});

for (const [suffix, description] of [
  ['', 'Browse the synthetic Resource library to choose a practice record.'],
  ['/R-1', 'Browse the synthetic Resource library to choose a practice record.'],
  ['/R-999', 'Look up synthetic practice resource R-999 in the Playwright Playground.'],
] as const) {
  test(`BROWSER-13 unavailable detail ${suffix || '(missing ID)'} never substitutes a resource`, async ({
    page,
  }) => {
    await page.goto(details + suffix);
    await expect(
      page.getByRole('heading', { name: 'Resource unavailable', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(
      'This resource ID is not available. Choose a record from the library.',
    );
    await expect(page.getByRole('definition')).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'Mark reviewed' })).toHaveCount(0);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
    await expect(
      page.getByRole('link', { name: 'Browse library (opens in new tab)', exact: true }),
    ).toHaveAttribute('href', library);
  });
}

test('BROWSER-14 child fetch failure leaves parent data intact and retry loads real detail @fault', async ({
  page,
}) => {
  await page.goto(library);
  await expect(page.getByRole('rowheader')).toHaveCount(4);
  await page.route(
    resourceFile,
    async (route) => {
      expect(route.request().frame().parentFrame()).not.toBeNull();
      await route.fulfill({ status: 503, body: 'unavailable' });
    },
    { times: 1 },
  );
  await previewButton(page).click();
  await expect(frame(page).getByRole('alert')).toHaveText(
    'Resource detail could not be loaded. Try again.',
  );
  await expect(frame(page).getByRole('definition')).toHaveCount(0);
  await expect(page.getByRole('rowheader')).toHaveText(['R-001', 'R-002', 'R-003', 'R-004']);
  await frame(page).getByRole('button', { name: 'Retry detail' }).press('Enter');
  await expect(frame(page).getByRole('definition')).toHaveText(['R-001', 'API', '30 minutes']);
  await expect(frame(page).getByRole('main', { name: 'Resource detail' })).toBeFocused();
  await expect(frame(page).getByRole('alert')).toHaveCount(0);
});

test('BROWSER-18 keyboard retry in a direct detail keeps focus on the recovered document @critical @fault', async ({
  page,
}) => {
  await page.route(resourceFile, (route) => route.fulfill({ status: 503, body: 'Unavailable' }), {
    times: 1,
  });
  await page.goto(`${details}/R-012`);
  await expect(page.getByRole('alert')).toHaveText(
    'Resource detail could not be loaded. Try again.',
  );
  await page.getByRole('button', { name: 'Retry detail' }).press('Enter');
  await expect(page.getByRole('definition')).toHaveText(['R-012', 'Browser', '60 minutes']);
  await expect(page.getByRole('main', { name: 'Resource detail' })).toBeFocused();
});

test('BROWSER-19 a preview timeout and retry leave the loaded library usable @critical @fault', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.goto(`${library}?category=API`);
  const parentRows = page.getByRole('rowheader');
  await expect(parentRows).toHaveText(['R-001', 'R-004', 'R-007', 'R-010']);
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));

  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    resourceFile,
    async (route) => {
      await held;
      if (!route.request().failure()) await route.continue();
    },
    { times: 1 },
  );
  try {
    await previewButton(page).press('Enter');
    await expect(frame(page).getByRole('status')).toHaveText('Loading resource detail…');
    await page.clock.runFor(7999);
    await expect(frame(page).getByRole('status')).toHaveText('Loading resource detail…');
    await page.clock.runFor(1);
    await expect(frame(page).getByRole('alert')).toHaveText(
      'Resource detail could not be loaded. Try again.',
    );
    await expect(parentRows).toHaveText(['R-001', 'R-004', 'R-007', 'R-010']);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByLabel('Category', { exact: true }).selectOption('Browser');
    await page.getByRole('button', { name: 'Apply filters' }).press('Enter');
    await expect(parentRows).toHaveText(['R-003', 'R-006', 'R-009', 'R-012']);

    await frame(page).getByRole('button', { name: 'Retry detail' }).press('Enter');
    await expect(frame(page).getByRole('definition')).toHaveText(['R-001', 'API', '30 minutes']);
    await expect(frame(page).getByRole('main', { name: 'Resource detail' })).toBeFocused();
    await expect(page).toHaveURL(`${library}?category=Browser`);
  } finally {
    release();
  }
});

for (const action of ['close', 'replace'] as const) {
  test(`BROWSER-20 ${action} cancels the detached preview's active download @critical @fault`, async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
    await page.goto(`${library}?category=API`);
    const parentRows = page.getByRole('rowheader');
    await expect(parentRows).toHaveText(['R-001', 'R-004', 'R-007', 'R-010']);
    const search = page.getByLabel('Search title or ID');
    await search.fill('unapplied draft');
    await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));

    let responseClosed = false;
    const server = createServer((_request, response) => {
      response.once('close', () => {
        responseClosed = true;
      });
      response.writeHead(200, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': new URL(page.url()).origin,
      });
      response.write('{"version":1,"resources":[');
    });
    const listening = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await listening;
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');
      await page.route(
        resourceFile,
        (route) => route.continue({ url: `http://127.0.0.1:${address.port}/held-resource.json` }),
        { times: 1 },
      );
      const headers = page.waitForResponse((response) =>
        new URL(response.url()).pathname.endsWith('/held-resource.json'),
      );
      await previewButton(page).press('Enter');
      const held = await headers;
      const oldFrame = held.frame();
      expect(held.status()).toBe(200);
      expect(new URL(oldFrame.url()).pathname).toBe(`${details}/R-001`);
      await expect(frame(page).getByRole('status')).toHaveText('Loading resource detail…');
      expect(responseClosed).toBe(false);

      const detached = page.waitForEvent('framedetached', (candidate) => candidate === oldFrame);
      const activePreview = page.getByTitle('Resource detail preview', { exact: true });
      const replacement = previewButton(page, 'API authentication');
      if (action === 'close') {
        await page.getByRole('button', { name: 'Close preview' }).press('Enter');
        await expect(activePreview).toHaveCount(0);
        await expect(previewButton(page)).toBeFocused();
      } else {
        await replacement.press('Enter');
        await expect(page.getByRole('heading', { name: 'Resource preview' })).toBeFocused();
      }
      await detached;
      await expect.poll(() => responseClosed).toBe(true);

      if (action === 'close') await replacement.press('Enter');
      await expect(activePreview).toHaveCount(1);
      await expect(frame(page).getByRole('definition')).toHaveText(['R-004', 'API', '45 minutes']);
      await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
      await expect(parentRows).toHaveText(['R-001', 'R-004', 'R-007', 'R-010']);
      await expect(search).toHaveValue('unapplied draft');
      await expect(page).toHaveURL(`${library}?category=API`);
    } finally {
      const stopped = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await stopped;
    }
  });
}

test('BROWSER-15 held child request shows loading then exact real record without parent disruption @fault', async ({
  page,
}) => {
  await page.goto(library);
  await expect(page.getByRole('rowheader')).toHaveCount(4);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    resourceFile,
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await previewButton(page).click();
    await expect(frame(page).getByRole('status')).toHaveText('Loading resource detail…');
    await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toHaveCount(0);
    await expect(page.getByRole('rowheader')).toHaveCount(4);
    release();
    await expect(frame(page).getByRole('definition')).toHaveText(['R-001', 'API', '30 minutes']);
  } finally {
    release();
  }
});

test('BROWSER-16 keyboard crosses into the frame and resets review at 320px without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(library);
  await previewButton(page).press('Enter');
  await expect(page.getByRole('heading', { name: 'Resource preview', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Close preview' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    frame(page).getByRole('link', { name: 'Skip to content', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(frame(page).getByRole('radio', { name: 'System', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(frame(page).getByRole('status')).toHaveText('Reviewed in this view.');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toBeFocused();
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await frame(page)
      .locator('html')
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
});

test('BROWSER-17 appearance synchronizes into an existing frame without changing its review', async ({
  page,
}) => {
  await page.goto(library);
  await previewButton(page).click();
  await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(frame(page).getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  await expect(frame(page).locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(frame(page).getByRole('checkbox', { name: 'Mark reviewed' })).toBeChecked();
});

for (const theme of ['light', 'dark'] as const) {
  for (const state of [
    'frame ready',
    'frame reviewed',
    'frame failed',
    'detail unavailable',
  ] as const) {
    test(`BROWSER-AXE ${state} / ${theme} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: theme === 'light' ? 1440 : 375, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      if (state === 'detail unavailable') {
        await page.goto(`${details}/R-999`);
        await expect(
          page.getByRole('heading', { name: 'Resource unavailable', exact: true }),
        ).toBeVisible();
      } else {
        await page.goto(library);
        await expect(page.getByRole('rowheader')).toHaveCount(4);
        if (state === 'frame failed')
          await page.route(resourceFile, (route) => route.abort(), { times: 1 });
        await previewButton(page).click();
        if (state === 'frame failed') await expect(frame(page).getByRole('alert')).toBeVisible();
        else {
          await expect(frame(page).getByRole('definition')).toHaveText([
            'R-001',
            'API',
            '30 minutes',
          ]);
          if (state === 'frame reviewed')
            await frame(page).getByRole('checkbox', { name: 'Mark reviewed' }).check();
        }
      }
      expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
    });
  }
}
