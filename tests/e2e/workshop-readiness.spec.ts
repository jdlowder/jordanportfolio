import { catalogAreaButton, workingExerciseLink } from '../fixtures/catalog';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page } from '@playwright/test';

const exercise = '/lab/network/workshop-readiness';
const feed = '/data/workshop-status-v1.json';
const rows = (page: Page) =>
  page.getByRole('list', { name: 'Confirmed checks' }).getByRole('listitem');
const status = (page: Page) => page.getByRole('status');
const start = (page: Page) => page.getByRole('button', { name: 'Start monitoring' });
const pause = (page: Page) => page.getByRole('button', { name: 'Pause monitoring' });
const resume = (page: Page) => page.getByRole('button', { name: 'Resume monitoring' });
const reset = (page: Page) => page.getByRole('button', { name: 'Reset exercise' });
const queued = 'Queued 0 of 3 rooms ready';
const checking = 'Checking rooms 1 of 3 rooms ready';
const ready = 'Ready 3 of 3 rooms ready';

async function openWithPausedClock(page: Page) {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.goto(exercise);
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
}

async function holdFeed(page: Page, times?: number) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `**${feed}`,
    async (route) => {
      await held;
      if (!route.request().failure()) await route.continue();
    },
    { times },
  );
  return release;
}

test('the network catalog opens an idle Workshop readiness monitor', async ({ page }) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Async & network').click();
  await page.getByRole('link', { name: 'Try polling workshop readiness' }).click();
  await expect(page).toHaveURL(exercise);
  await expect(page.getByRole('heading', { name: 'Workshop readiness', level: 1 })).toBeFocused();
  await expect(status(page)).toHaveText('Start monitoring to check workshop readiness.');
  await expect(rows(page)).toHaveCount(0);
});

test('real checks wait a second after each confirmation and stop at readiness @critical', async ({
  page,
}) => {
  await openWithPausedClock(page);
  const responseStatuses: number[] = [];
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === feed) responseStatuses.push(response.status());
  });

  await start(page).press('Enter');
  await expect(rows(page)).toHaveText([queued]);
  await page.clock.runFor(999);
  await expect(rows(page)).toHaveText([queued]);
  expect(responseStatuses).toEqual([200]);

  await page.clock.runFor(1);
  await expect(rows(page)).toHaveText([queued, checking]);
  await page.clock.runFor(999);
  await expect(rows(page)).toHaveText([queued, checking]);
  expect(responseStatuses).toEqual([200, 200]);

  await page.clock.runFor(1);
  await expect(rows(page)).toHaveText([queued, checking, ready]);
  await expect(status(page)).toHaveText('Workshop ready. Monitoring complete.');
  await page.clock.runFor(10000);
  expect(responseStatuses).toEqual([200, 200, 200]);
});

for (const failure of ['HTTP', 'invalid data'] as const) {
  test(`a second check with ${failure} failure pauses with its prior result and retries it @fault`, async ({
    page,
  }) => {
    await openWithPausedClock(page);
    await start(page).press('Enter');
    await expect(rows(page)).toHaveText([queued]);
    await page.route(
      `**${feed}`,
      (route) =>
        failure === 'HTTP'
          ? route.fulfill({ status: 503 })
          : route.fulfill({ json: { version: 1, roomCounts: [0, 3, 3] } }),
      { times: 1 },
    );

    await page.clock.runFor(1000);
    const alert = page.getByRole('alert');
    await expect(alert).toHaveText('Check 2 could not load. Retry the check to continue.');
    await page.clock.runFor(10000);
    await expect(rows(page)).toHaveText([queued]);
    await expect(alert).toHaveText('Check 2 could not load. Retry the check to continue.');

    const retry = page.getByRole('button', { name: 'Retry check' });
    const response = page.waitForResponse((value) => new URL(value.url()).pathname === feed);
    await retry.press('Enter');
    expect((await response).status()).toBe(200);
    await expect(rows(page)).toHaveText([queued, checking]);
    await expect(pause(page)).toBeFocused();
  });
}

test('pausing between checks keeps the confirmed result and resumes the next check immediately @critical', async ({
  page,
}) => {
  await openWithPausedClock(page);
  let requests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === feed) requests += 1;
  });
  await start(page).focus();
  await page.keyboard.down('Enter');
  await expect(rows(page)).toHaveText([queued]);
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(pause(page)).toBeFocused();
  await expect(status(page)).toHaveText('Queued. Next check in one second.');
  await page.clock.runFor(999);
  await pause(page).click();
  await expect(resume(page)).toBeFocused();
  await expect(status(page)).toHaveText('Monitoring paused. Resume to run check 2 of 3.');
  await page.clock.runFor(12000);
  await expect(rows(page)).toHaveText([queued]);
  expect(requests).toBe(1);

  await page.keyboard.press('Enter');
  await expect(rows(page)).toHaveText([queued, checking]);
  await expect(pause(page)).toBeFocused();
  await page.clock.runFor(999);
  expect(requests).toBe(2);
  await page.clock.runFor(1);
  await expect(rows(page)).toHaveText([queued, checking, ready]);
  await expect(page.getByRole('button', { name: 'Monitoring complete' })).toBeFocused();
  await page.clock.runFor(12000);
  expect(requests).toBe(3);
});

test('pausing an in-flight check cancels the request and keeps the next observation pending @fault', async ({
  page,
}) => {
  await openWithPausedClock(page);
  await start(page).press('Enter');
  await expect(rows(page)).toHaveText([queued]);

  const release = await holdFeed(page, 1);
  try {
    const pending = page.waitForRequest((request) => new URL(request.url()).pathname === feed);
    await page.clock.runFor(1000);
    await pending;
    await expect(status(page)).toHaveText('Running check 2 of 3…');
    const canceled = page.waitForEvent(
      'requestfailed',
      (request) => new URL(request.url()).pathname === feed,
    );
    await pause(page).press('Enter');
    await canceled;
    await page.clock.runFor(12000);
    await expect(status(page)).toHaveText('Monitoring paused. Resume to run check 2 of 3.');
    await expect(page.getByRole('alert')).toBeEmpty();
    await expect(rows(page)).toHaveText([queued]);

    await resume(page).press('Enter');
    await expect(rows(page)).toHaveText([queued, checking]);
    await expect(pause(page)).toBeFocused();
    await expect(page.getByRole('alert')).toBeEmpty();
  } finally {
    release();
  }
});

test('a failed HTTP check closes its unfinished response body @fault', async ({ page }) => {
  let closed = false;
  const server = createServer((_request, response) => {
    response.once('close', () => {
      closed = true;
    });
    response.writeHead(503, {
      'Content-Type': 'text/plain',
      'Access-Control-Allow-Origin': '*',
    });
    response.write('Temporarily unavailable');
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');
    await page.route(
      `**${feed}`,
      (route) => route.continue({ url: `http://127.0.0.1:${address.port}${feed}` }),
      { times: 1 },
    );
    await openWithPausedClock(page);
    const response = page.waitForResponse((value) => new URL(value.url()).pathname === feed);
    await start(page).press('Enter');
    expect((await response).status()).toBe(503);
    await expect(page.getByRole('alert')).toHaveText(
      'Check 1 could not load. Retry the check to continue.',
    );
    await expect.poll(() => closed).toBe(true);
  } finally {
    const stopped = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await stopped;
  }
});

test('the feed accepts 1,024 bytes and stops an open transfer at 1,025 @critical @fault', async ({
  page,
}) => {
  await openWithPausedClock(page);
  const document = '{"version":1,"roomCounts":[0,2,3]}';
  const exactBody = document.padEnd(1024);
  await page.route(
    `**${feed}`,
    (route) => route.fulfill({ contentType: 'application/json', body: exactBody }),
    { times: 1 },
  );
  await start(page).press('Enter');
  await expect(rows(page)).toHaveText([queued]);

  let closed = false;
  let sendOverflow: (() => void) | undefined;
  const server = createServer((_request, response) => {
    response.once('close', () => {
      closed = true;
    });
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
    });
    response.write(exactBody);
    sendOverflow = () => response.write(' ');
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');
    await page.route(
      `**${feed}`,
      (route) => route.continue({ url: `http://127.0.0.1:${address.port}${feed}` }),
      { times: 1 },
    );
    const headers = page.waitForResponse((response) => new URL(response.url()).pathname === feed);
    await page.clock.runFor(1000);
    expect((await headers).status()).toBe(200);
    await expect.poll(() => typeof sendOverflow).toBe('function');
    await expect(status(page)).toHaveText('Running check 2 of 3…');
    expect(closed).toBe(false);
    sendOverflow?.();
    await expect(page.getByRole('alert')).toHaveText(
      'Check 2 could not load. Retry the check to continue.',
    );
    await expect.poll(() => closed).toBe(true);
    await page.clock.runFor(1000);
    await expect(rows(page)).toHaveText([queued]);

    const retry = page.getByRole('button', { name: 'Retry check' });
    await expect(retry).toBeFocused();
    await retry.press('Enter');
    await expect(rows(page)).toHaveText([queued, checking]);
    await page.clock.runFor(1000);
    await expect(rows(page)).toHaveText([queued, checking, ready]);
  } finally {
    const stopped = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await stopped;
  }
});

test('a held check times out at eight seconds without starting another request @fault', async ({
  page,
}) => {
  await openWithPausedClock(page);
  const release = await holdFeed(page);
  let requestCount = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === feed) requestCount += 1;
  });
  try {
    const pending = page.waitForRequest((request) => new URL(request.url()).pathname === feed);
    await start(page).press('Enter');
    await pending;
    await page.clock.runFor(7999);
    await expect(status(page)).toHaveText('Running check 1 of 3…');
    expect(requestCount).toBe(1);

    const canceled = page.waitForEvent(
      'requestfailed',
      (request) => new URL(request.url()).pathname === feed,
    );
    await page.clock.runFor(1);
    await canceled;
    await expect(page.getByRole('alert')).toHaveText(
      'Check 1 could not load. Retry the check to continue.',
    );
  } finally {
    release();
  }
});

test('reset between checks cancels the scheduled request and returns to Start', async ({
  page,
}) => {
  await openWithPausedClock(page);
  let requestCount = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === feed) requestCount += 1;
  });
  await start(page).press('Enter');
  await expect(rows(page)).toHaveText([queued]);
  await reset(page).press('Enter');
  await expect(start(page)).toBeFocused();
  await page.clock.runFor(10000);
  expect(requestCount).toBe(1);
  await expect(rows(page)).toHaveCount(0);
  await start(page).press('Enter');
  await expect(rows(page)).toHaveText([queued]);
});

for (const action of ['reset', 'leave'] as const) {
  test(`${action} cancels an in-flight readiness request @fault`, async ({ page }) => {
    await openWithPausedClock(page);
    const release = await holdFeed(page);
    try {
      const pending = page.waitForRequest((request) => new URL(request.url()).pathname === feed);
      await start(page).press('Enter');
      await pending;
      const canceled = page.waitForEvent(
        'requestfailed',
        (request) => new URL(request.url()).pathname === feed,
      );
      if (action === 'reset') {
        await reset(page).press('Enter');
        await expect(start(page)).toBeFocused();
      } else {
        await page.getByRole('link', { name: 'Back to the playground' }).press('Enter');
        await expect(page).toHaveURL('/lab?area=network#area-detail');
      }
      await canceled;
      release();
      if (action === 'leave') {
        await (await workingExerciseLink(page, 'Workshop readiness')).press('Enter');
      }
      await page.clock.runFor(10000);
      await expect(status(page)).toHaveText('Start monitoring to check workshop readiness.');
      await expect(rows(page)).toHaveCount(0);
    } finally {
      release();
    }
  });
}

test('failed readiness retains an accessible result at 320px in dark mode @a11y @fault', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  let checks = 0;
  await page.route(
    `**${feed}`,
    (route) => {
      checks += 1;
      return checks === 1 ? route.continue() : route.fulfill({ status: 503 });
    },
    { times: 2 },
  );
  await page.goto(exercise);
  await start(page).press('Enter');
  await expect(page.getByRole('button', { name: 'Retry check' })).toBeEnabled();
  await expect(rows(page)).toHaveText([queued]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const result = await scanAccessibility(page);
  expect(result.violations).toEqual([]);
});
