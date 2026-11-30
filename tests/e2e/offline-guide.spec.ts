import { workingExerciseLink } from '../fixtures/catalog';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';

const guidePath = '/lab/network/offline-guide/index.html';
const workerPath = '/lab/network/offline-guide/worker.js';

async function serveGuide(previewRequest: APIRequestContext) {
  const [guideResponse, workerResponse] = await Promise.all([
    previewRequest.get(guidePath, { maxRedirects: 0 }),
    previewRequest.get(workerPath, { maxRedirects: 0 }),
  ]);
  expect(guideResponse.status()).toBe(200);
  expect(workerResponse.status()).toBe(200);
  expect(workerResponse.headers()['content-type']).toMatch(/javascript/);
  const [liveGuide, worker] = await Promise.all([guideResponse.text(), workerResponse.body()]);
  expect(liveGuide).toContain('data-delivery="live"');
  let guideToServe = liveGuide;
  let guideRequests = 0;
  let intercept: ((response: ServerResponse) => void) | undefined;
  const server = createServer((request, response) => {
    if (request.url === guidePath) {
      guideRequests += 1;
      if (intercept) {
        const capture = intercept;
        intercept = undefined;
        capture(response);
        return;
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(guideToServe);
    } else if (request.url === workerPath) {
      response.writeHead(200, { 'Content-Type': 'application/javascript' }).end(worker);
    } else {
      response.writeHead(404).end();
    }
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');

  return {
    liveGuide,
    url: `http://127.0.0.1:${address.port}${guidePath}`,
    guideRequests: () => guideRequests,
    holdNext: () =>
      new Promise<ServerResponse>((resolve) => {
        intercept = resolve;
      }),
    serve: (html: string) => {
      guideToServe = html;
    },
    async close() {
      const stopped = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await stopped;
    },
  };
}

async function saveGuide(page: Page) {
  const save = page.getByRole('button', { name: 'Save for offline' });
  await save.focus();
  await save.press('Enter');
  await expect(page.getByRole('status')).toHaveText(
    'Offline copy saved. You can disconnect and reload this guide.',
  );
  await expect(save).toBeFocused();
}

test('opt-in saves the real guide and the worker serves an offline document reload', async ({
  page,
  context,
}) => {
  await page.goto('/lab');
  await (await workingExerciseLink(page, 'Offline workshop guide')).click();
  await expect(page).toHaveURL(guidePath);
  await expect(page.getByText('Source: Network document')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('No offline copy is saved.');
  expect(
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
  ).toBe(0);
  await saveGuide(page);

  await context.setOffline(true);
  try {
    const document = await page.reload();
    expect(document?.fromServiceWorker()).toBe(true);
    await expect(page.getByText('Source: Saved offline document')).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveText([
      'Navigate the main flow using only the keyboard.',
      'Check the focus order before opening and after closing a dialog.',
      'Confirm that error messages identify the field and explain how to recover.',
    ]);
  } finally {
    await context.setOffline(false);
  }
  await page.reload();
  await expect(page.getByText('Source: Network document')).toBeVisible();
});

test('the guide worker registers only under its own directory @critical', async ({
  page,
  context,
}) => {
  await page.goto(guidePath);
  await saveGuide(page);
  const portfolio = await context.newPage();
  const home = await portfolio.goto('/');
  expect(home?.fromServiceWorker()).toBe(false);
  expect(await portfolio.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  expect(
    await portfolio.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      return registrations.map(({ scope }) => new URL(scope).pathname);
    }),
  ).toEqual(['/lab/network/offline-guide/']);
});

test('removing the offline document preserves other caches and opens recovery while offline', async ({
  page,
  context,
}) => {
  await page.goto(guidePath);
  await page.evaluate(async () => {
    await (await caches.open('other-exercise')).put('/synthetic-marker', new Response('keep me'));
  });
  await saveGuide(page);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByText('Source: Saved offline document')).toBeVisible();
    await page.getByRole('button', { name: 'Remove offline copy' }).click();
    await expect(page.getByRole('status')).toHaveText('Offline copy removed.');
    expect(
      await page.evaluate(async () =>
        (await caches.match('/synthetic-marker', { cacheName: 'other-exercise' }))?.text(),
      ),
    ).toBe('keep me');
    expect((await page.reload())?.status()).toBe(503);
    await expect(
      page.getByRole('heading', { name: 'Offline workshop guide unavailable' }),
    ).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await page.goto(guidePath);
  await expect(page.getByRole('status')).toHaveText('No offline copy is saved.');
});

test('a non-guide response cannot be saved as an offline document @fault', async ({ page }) => {
  await page.goto(guidePath);
  await page.route(guidePath, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><!-- <html lang="en" data-delivery="live"> --><html lang="en"><head><title>Unexpected page</title></head><body>Unexpected page</body></html>',
    }),
  );
  await page.getByRole('button', { name: 'Save for offline' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'The guide could not be saved. Check your connection and try again.',
  );
  expect(
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return Boolean(registration);
    }),
  ).toBe(false);
});

for (const [fault, description] of [
  ['stalled', 'a stalled'],
  ['oversized', 'an oversized'],
  ['truncated', 'a truncated'],
  ['partial-status', 'an HTTP 206'],
] as const) {
  test(`${description} guide download releases Save and preserves the offline copy @critical @fault`, async ({
    page,
    request,
  }) => {
    const server = await serveGuide(request);
    const guideUrl = server.url;
    const retryMarker = '<!-- Offline save retry version -->';
    const updatedGuide = server.liveGuide.replace('</body>', `${retryMarker}\n  </body>`);
    try {
      await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
      await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
      await page.goto(guideUrl);
      await saveGuide(page);
      const readSavedGuide = () =>
        page.evaluate(async () => {
          const saved = await caches.match(location.href, {
            cacheName: 'jl-offline-guide-v1:/lab/network/offline-guide/',
          });
          return saved?.text();
        });
      const previousCopy = await readSavedGuide();
      expect(previousCopy).toContain('data-delivery="saved"');
      expect(previousCopy).not.toContain(retryMarker);

      const interruptedResponse = server.holdNext();
      const save = page.getByRole('button', { name: 'Save for offline' });
      const announcement = page.getByRole('status');
      const headers = page.waitForResponse(guideUrl);
      await save.press('Enter');
      const transfer = await interruptedResponse;
      if (fault === 'stalled') await page.clock.runFor(3000);
      const status = fault === 'partial-status' ? 206 : 200;
      transfer.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
      const prefix = '<!doctype html><html lang="en" data-delivery="live">';
      switch (fault) {
        case 'stalled':
          transfer.write(prefix);
          break;
        case 'oversized':
          transfer.write(prefix + 'é'.repeat(16_384));
          break;
        case 'truncated':
          transfer.end(prefix);
          break;
        case 'partial-status':
          transfer.end(updatedGuide);
          break;
      }
      expect((await headers).status()).toBe(status);

      if (fault === 'stalled') {
        await page.clock.runFor(4999);
        await expect(announcement).toHaveText('Saving the guide…');
        await expect(save).toBeDisabled();
        expect(transfer.destroyed).toBe(false);
        await page.clock.runFor(1);
      }

      await expect(announcement).toHaveText(
        'The guide could not be saved. Check your connection and try again.',
      );
      await expect.poll(() => transfer.destroyed).toBe(true);
      await expect(save).toBeEnabled();
      await expect(save).toBeFocused();
      await expect(page.getByRole('button', { name: 'Remove offline copy' })).toBeEnabled();
      expect(await readSavedGuide()).toBe(previousCopy);

      server.serve(updatedGuide);
      await saveGuide(page);
      expect(await readSavedGuide()).toContain(retryMarker);
    } finally {
      await server.close();
    }
  });
}

for (const [title, status, body, navigationTimeout] of [
  ['stalled headers', undefined, undefined, 12_000],
  ['a stalled HTTP 200 body', 200, '<!doctype html><html lang="en"><body>Incomplete', 12_000],
  ['a stalled HTTP 503 body', 503, '<!doctype html><html lang="en"><body>Unavailable', 12_000],
  ['an oversized body', 200, 'é'.repeat(16_384), 5000],
] as const) {
  test(`a navigation with ${title} reopens the saved guide @critical @fault`, async ({
    page,
    request,
  }) => {
    const server = await serveGuide(request);
    try {
      await page.goto(server.url);
      await saveGuide(page);
      await expect
        .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
        .toBe(new URL(workerPath, server.url).href);

      const interrupted = server.holdNext().then((transfer) => {
        if (status && body) {
          transfer.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
          transfer.write(body);
        }
        return transfer;
      });
      const [navigation, transfer] = await Promise.all([
        page.reload({ timeout: navigationTimeout }),
        interrupted,
      ]);
      expect(navigation?.status()).toBe(200);
      await expect.poll(() => transfer.destroyed).toBe(true);
      await expect(page).toHaveURL(server.url);
      await expect(page.getByText('Source: Saved offline document')).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveText([
        'Navigate the main flow using only the keyboard.',
        'Check the focus order before opening and after closing a dialog.',
        'Confirm that error messages identify the field and explain how to recover.',
      ]);

      await page.reload();
      await expect(page.getByText('Source: Network document')).toBeVisible();
    } finally {
      await server.close();
    }
  });
}

for (const fault of ['unrelated HTML', 'truncated HTML', 'a mismatched media type'] as const) {
  test(`a finished HTTP 200 navigation with ${fault} reopens the saved guide @critical @fault`, async ({
    page,
    request,
  }) => {
    const server = await serveGuide(request);
    try {
      await page.goto(server.url);
      await saveGuide(page);
      await expect
        .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
        .toBe(new URL(workerPath, server.url).href);
      const initialRequests = server.guideRequests();
      const replacement = server.holdNext().then((transfer) => {
        const contentType = fault === 'a mismatched media type' ? 'text/plain' : 'text/html';
        const html =
          fault === 'unrelated HTML'
            ? '<!doctype html><html lang="en"><body><h1>Unrelated document</h1></body></html>'
            : fault === 'truncated HTML'
              ? server.liveGuide.slice(0, server.liveGuide.lastIndexOf('</body>'))
              : server.liveGuide;
        transfer.writeHead(200, { 'Content-Type': contentType }).end(html);
      });
      const [navigation] = await Promise.all([page.reload(), replacement]);
      expect(navigation?.status()).toBe(200);
      await expect(page.getByText('Source: Saved offline document')).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveText([
        'Navigate the main flow using only the keyboard.',
        'Check the focus order before opening and after closing a dialog.',
        'Confirm that error messages identify the field and explain how to recover.',
      ]);
      expect(server.guideRequests()).toBe(initialRequests + 1);

      await page.reload();
      await expect(page.getByText('Source: Network document')).toBeVisible();
    } finally {
      await server.close();
    }
  });
}

test('a complete HTTP 503 remains visible when a saved guide is available @critical @fault', async ({
  page,
  request,
}) => {
  const server = await serveGuide(request);
  try {
    await page.goto(server.url);
    await saveGuide(page);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
      .toBe(new URL(workerPath, server.url).href);
    const unavailable = server.holdNext().then((transfer) => {
      transfer.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
      transfer.end('<!doctype html><title>Guide unavailable</title><h1>Guide unavailable</h1>');
    });
    const [navigation] = await Promise.all([page.reload(), unavailable]);
    expect(navigation?.status()).toBe(503);
    await expect(page.getByRole('heading', { name: 'Guide unavailable' })).toBeVisible();
  } finally {
    await server.close();
  }
});

test('a stalled navigation without a saved guide opens recovery without a second request @critical @fault', async ({
  page,
  request,
}) => {
  const server = await serveGuide(request);
  try {
    await page.goto(server.url);
    await saveGuide(page);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
      .toBe(new URL(workerPath, server.url).href);
    await page.getByRole('button', { name: 'Remove offline copy' }).click();
    await expect(page.getByRole('status')).toHaveText('Offline copy removed.');

    const requestsBeforeReload = server.guideRequests();
    const stalled = server.holdNext();
    const [navigation, transfer] = await Promise.all([page.reload({ timeout: 12_000 }), stalled]);
    expect(navigation?.status()).toBe(503);
    await expect.poll(() => transfer.destroyed).toBe(true);
    expect(server.guideRequests()).toBe(requestsBeforeReload + 1);
    await expect(
      page.getByRole('heading', { name: 'Offline workshop guide unavailable' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to the playground' })).toHaveAttribute(
      'href',
      '../../?area=network#area-detail',
    );

    await page.getByRole('link', { name: 'Try again', exact: true }).press('Enter');
    await expect(page.getByText('Source: Network document')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('No offline copy is saved.');
  } finally {
    await server.close();
  }
});

test('the guide keeps its controls readable and operable at 320px in dark mode @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(guidePath);
  await expect(page.getByRole('button', { name: 'Save for offline' })).toBeEnabled();
  const save = page.getByRole('button', { name: 'Save for offline' });
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove offline copy' })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect((await scanAccessibility(page)).violations).toEqual([]);
});
