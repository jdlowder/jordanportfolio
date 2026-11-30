import { workingExerciseLink } from '../fixtures/catalog';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const snapshotPath = '/lab/network/offline-resource-snapshot';
const packUrl = '**/data/resource-packs/browser-v1.json';
const savedRows = [
  'Focus return checklist R-201 · 25 minutes',
  'Tabbed preview walkthrough R-202 · 15 minutes',
];

function refresh(page: Page) {
  return page.getByRole('button', { name: 'Refresh resources' }).click();
}

function rows(page: Page) {
  return page.getByRole('list', { name: 'Snapshot resources' }).getByRole('listitem');
}

test('an open page loads the last saved copy after a real disconnect @critical', async ({
  page,
  context,
}) => {
  await page.goto('/lab');
  await (await workingExerciseLink(page, 'Offline resource snapshot')).click();
  await expect(page).toHaveURL(snapshotPath);
  await expect(page.getByRole('heading', { name: 'Offline resource snapshot' })).toBeFocused();
  await refresh(page);
  await expect(page.getByRole('status')).toHaveText(
    'Showing the network copy. A snapshot was saved.',
  );
  await expect(rows(page)).toHaveText(savedRows);
  await context.setOffline(true);
  try {
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'The network copy was unavailable. Showing the saved snapshot.',
    );
    await expect(rows(page)).toHaveText(savedRows);
  } finally {
    await context.setOffline(false);
  }
});

test('a persistent browser profile retains the saved copy across reload @critical', async ({
  playwright,
  browserName,
  baseURL,
}) => {
  test.skip(
    browserName === 'webkit' && process.platform === 'win32',
    'Bundled Windows WebKit rejects native Cache.put in persistent profiles on a plain page.',
  );
  const profile = await playwright[browserName].launchPersistentContext('', { baseURL });
  try {
    const page = await profile.newPage();
    await page.goto(snapshotPath);
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'Showing the network copy. A snapshot was saved.',
    );
    await page.reload();
    await expect(rows(page)).toHaveCount(0);

    await profile.setOffline(true);
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'The network copy was unavailable. Showing the saved snapshot.',
    );
    await expect(rows(page)).toHaveText(savedRows);
  } finally {
    await profile.close();
  }
});

test('offline with no saved copy reports unavailability without showing records', async ({
  page,
  context,
}) => {
  await page.goto(snapshotPath);
  await context.setOffline(true);
  try {
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'No saved snapshot is available. Reconnect and refresh resources.',
    );
    await expect(rows(page)).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
});

for (const { title, cached, httpStatus, oversized } of [
  {
    title: 'a stalled network body recovers at the deadline with a saved copy @critical @fault',
    cached: true,
    httpStatus: 200,
  },
  {
    title: 'a stalled network body recovers at the deadline without a saved copy @critical @fault',
    cached: false,
    httpStatus: 200,
  },
  {
    title: 'an unfinished HTTP error closes immediately and shows the saved copy @fault',
    cached: true,
    httpStatus: 503,
  },
  {
    title:
      'an oversized UTF-8 stream closes before the deadline and shows the saved copy @critical @fault',
    cached: true,
    httpStatus: 200,
    oversized: true,
  },
]) {
  test(title, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
    await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
    await page.goto(snapshotPath);
    const status = page.getByRole('status');
    if (cached) {
      await refresh(page);
      await expect(status).toHaveText('Showing the network copy. A snapshot was saved.');
    }

    let closed = false;
    let beginBody = () => {};
    const server = createServer((_request, response) => {
      response.once('close', () => {
        closed = true;
      });
      beginBody = () => {
        response.writeHead(httpStatus, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        });
        response.write(
          oversized ? `{"padding":"${'é'.repeat(25_000)}` : '{"version":1,"resources":[',
        );
      };
    });
    const listening = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await listening;
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');
      const packPath = '/data/resource-packs/browser-v1.json';
      await page.route(
        packUrl,
        (route) => route.continue({ url: `http://127.0.0.1:${address.port}${packPath}` }),
        { times: 1 },
      );
      const request = once(server, 'request');
      const headers = page.waitForResponse(
        (response) => new URL(response.url()).pathname === packPath,
      );
      const refreshButton = page.getByRole('button', { name: 'Refresh resources' });
      await refreshButton.press('Enter');
      await request;
      await page.clock.runFor(3000);
      beginBody();
      expect((await headers).status()).toBe(httpStatus);

      if (httpStatus === 200 && !oversized) {
        await page.clock.runFor(4999);
        await expect(status).toHaveText('Refreshing resources…');
        await expect(rows(page)).toHaveCount(0);
        expect(closed).toBe(false);
        await page.clock.runFor(1);
      }
      await expect(status).toHaveText(
        cached
          ? 'The network copy was unavailable. Showing the saved snapshot.'
          : 'No saved snapshot is available. Reconnect and refresh resources.',
      );
      await expect.poll(() => closed).toBe(true);
      if (cached) await expect(rows(page)).toHaveText(savedRows);
      else await expect(rows(page)).toHaveCount(0);
      await expect(refreshButton).toBeFocused();

      const network = page.waitForResponse(
        (response) => new URL(response.url()).pathname === packPath,
      );
      await refreshButton.press('Enter');
      expect((await network).status()).toBe(200);
      await expect(status).toHaveText('Showing the network copy. A snapshot was saved.');
      await expect(rows(page)).toHaveText(savedRows);
    } finally {
      const stopped = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await stopped;
    }
  });
}

test('an invalid network document cannot overwrite the last valid snapshot @fault', async ({
  page,
  context,
}) => {
  await page.goto(snapshotPath);
  await refresh(page);
  await expect(page.getByRole('status')).toHaveText(
    'Showing the network copy. A snapshot was saved.',
  );
  await page.route(packUrl, (route) => route.fulfill({ json: { version: 2, resources: [] } }), {
    times: 1,
  });
  await refresh(page);
  await expect(page.getByRole('status')).toContainText('Showing the saved snapshot.');
  await expect(rows(page)).toHaveText(savedRows);
  await context.setOffline(true);
  try {
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'The network copy was unavailable. Showing the saved snapshot.',
    );
    await expect(rows(page)).toHaveText(savedRows);
  } finally {
    await context.setOffline(false);
  }
});

test('refresh fetches and saves when native abort-signal composition is unavailable @fault', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true });
  });
  await page.goto(snapshotPath);
  const network = page.waitForResponse((response) =>
    response.url().endsWith('/data/resource-packs/browser-v1.json'),
  );
  await refresh(page);
  await expect(page.getByRole('status')).toHaveText(
    'Showing the network copy. A snapshot was saved.',
  );
  expect((await network).status()).toBe(200);
  await expect(rows(page)).toHaveText(savedRows);
});

test('a later valid network response replaces the saved set', async ({ page, context }) => {
  await page.goto(snapshotPath);
  await refresh(page);
  await expect(rows(page)).toHaveText(savedRows);
  await page.route(
    packUrl,
    (route) =>
      route.fulfill({
        json: {
          version: 1,
          resources: [{ id: 'R-213', title: 'Keyboard tour', category: 'Browser', minutes: 30 }],
        },
      }),
    { times: 1 },
  );
  await refresh(page);
  await expect(rows(page)).toHaveText(['Keyboard tour R-213 · 30 minutes']);
  await context.setOffline(true);
  try {
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'The network copy was unavailable. Showing the saved snapshot.',
    );
    await expect(rows(page)).toHaveText(['Keyboard tour R-213 · 30 minutes']);
  } finally {
    await context.setOffline(false);
  }
});

test('clear removes only the saved snapshot even offline @critical', async ({ page, context }) => {
  await page.goto(snapshotPath);
  await page.evaluate(async () => {
    await (await caches.open('unrelated-cache')).put('/unrelated', new Response('retain me'));
  });
  await refresh(page);
  await expect(rows(page)).toHaveText(savedRows);
  await context.setOffline(true);
  try {
    const clear = page.getByRole('button', { name: 'Clear saved snapshot' });
    await clear.focus();
    await clear.press('Enter');
    await expect(page.getByRole('status')).toHaveText('Saved snapshot cleared.');
    await expect(clear).toBeFocused();
    await expect(rows(page)).toHaveCount(0);
    await refresh(page);
    await expect(page.getByRole('status')).toContainText('No saved snapshot');
    expect(
      await page.evaluate(async () =>
        (await caches.match('/unrelated', { cacheName: 'unrelated-cache' }))?.text(),
      ),
    ).toBe('retain me');
  } finally {
    await context.setOffline(false);
  }
});

test('a write that completes after another tab clears is available offline @critical', async ({
  page,
  context,
}) => {
  await page.goto(snapshotPath);
  await refresh(page);
  await expect(rows(page)).toHaveText(savedRows);

  let markWriteHeld = () => {};
  let releaseWrite = () => {};
  const writeHeld = new Promise<void>((resolve) => {
    markWriteHeld = resolve;
  });
  const writeReleased = new Promise<void>((resolve) => {
    releaseWrite = resolve;
  });
  await page.exposeFunction('holdSnapshotWrite', async () => {
    markWriteHeld();
    await writeReleased;
  });
  await page.evaluate(() => {
    const put = Cache.prototype.put;
    if (!('holdSnapshotWrite' in window) || typeof window.holdSnapshotWrite !== 'function') {
      throw new Error('Snapshot write gate was not registered');
    }
    const { holdSnapshotWrite } = window;
    Cache.prototype.put = async function (request, response) {
      await holdSnapshotWrite();
      return put.call(this, request, response);
    };
  });

  const secondTab = await context.newPage();
  await secondTab.goto(snapshotPath);
  await refresh(page);
  await writeHeld;
  try {
    await secondTab.getByRole('button', { name: 'Clear saved snapshot' }).click();
    await expect(secondTab.getByRole('status')).toHaveText('Saved snapshot cleared.');
  } finally {
    releaseWrite();
  }
  await expect(page.getByRole('status')).toHaveText(
    'Showing the network copy. A snapshot was saved.',
  );

  await context.setOffline(true);
  try {
    await refresh(secondTab);
    await expect(secondTab.getByRole('status')).toContainText('Showing the saved snapshot.');
    await expect(rows(secondTab)).toHaveText(savedRows);
  } finally {
    await context.setOffline(false);
  }
});

test('an invalid saved document is reported as unreadable @fault', async ({ page, context }) => {
  await page.goto(snapshotPath);
  await page.evaluate(async () => {
    const cache = await caches.open('jl-portfolio:/:offline-resource-snapshot-v1');
    await cache.put('/data/resource-packs/browser-v1.json', new Response('{invalid'));
  });
  await context.setOffline(true);
  try {
    await refresh(page);
    await expect(page.getByRole('status')).toHaveText(
      'The saved snapshot could not be read. Clear it or reconnect and refresh resources.',
    );
    await expect(rows(page)).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
});

test('a rejected cache write keeps the network records visible and reports the failure @fault', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const put = Cache.prototype.put;
    Cache.prototype.put = function (request, response) {
      if (String(request).endsWith('/data/resource-packs/browser-v1.json')) {
        return Promise.reject(new DOMException('Fixture quota failure', 'QuotaExceededError'));
      }
      return put.call(this, request, response);
    };
  });
  await page.goto(snapshotPath);
  await refresh(page);
  await expect(page.getByRole('status')).toHaveText(
    'Showing the network copy. The snapshot could not be saved.',
  );
  await expect(rows(page)).toHaveText(savedRows);
});

test('the saved-copy state stays usable at 320px in dark mode @a11y', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(snapshotPath);
  await refresh(page);
  await expect(rows(page)).toHaveText(savedRows);
  await context.setOffline(true);
  try {
    await refresh(page);
    await expect(page.getByRole('status')).toContainText('Showing the saved snapshot.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    expect((await scanAccessibility(page)).violations).toEqual([]);
  } finally {
    await context.setOffline(false);
  }
});
