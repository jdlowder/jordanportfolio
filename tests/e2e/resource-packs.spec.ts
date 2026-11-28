import { catalogAreaButton, workingExerciseLink } from '../fixtures/catalog';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test, type Page, type Route } from '@playwright/test';

const exercise = '/lab/network/resource-packs';
const assetPath = (pack: string) => `/data/resource-packs/${pack}-v1.json`;
const upcomingHar = new URL(
  '../fixtures/network/upcoming-unexpected-record.har.json',
  import.meta.url,
);
const picker = (page: Page) => page.getByRole('combobox', { name: 'Resource pack' });
const simulation = (page: Page) =>
  page.getByRole('checkbox', { name: 'Simulate a slow Browser response' });
const results = (page: Page) => page.getByRole('region', { name: 'Pack results' });
const earlier = (page: Page) => results(page).getByText('An earlier request is still running.');
const rows = (page: Page, name: string) =>
  results(page)
    .getByRole('list', { name: `${name} resources` })
    .getByRole('listitem');
const status = (page: Page, text: string) =>
  results(page).getByRole('status').filter({ hasText: text });
const apiRows = [
  'Status code matrix R-301 · 30 minutes',
  'Payload contract review R-302 · 20 minutes',
];
const browserRows = [
  'Focus return checklist R-201 · 25 minutes',
  'Tabbed preview walkthrough R-202 · 15 minutes',
];

const waitForPack = (page: Page, pack: string) =>
  page.waitForResponse((response) => new URL(response.url()).pathname === assetPath(pack));

const waitForFailedPackRequest = (page: Page, pack: string) =>
  page.waitForEvent(
    'requestfailed',
    (request) => new URL(request.url()).pathname === assetPath(pack),
  );

async function holdPack(
  page: Page,
  pack: string,
  send: (route: Route) => Promise<void> = (route) => route.continue(),
) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  // Keep interception enabled until every paused request is released.
  await page.route(`**${assetPath(pack)}`, async (route) => {
    await held;
    if (!route.request().failure()) await send(route);
  });
  return release;
}

test('PACK-01 catalog opens Resource packs with a blank selection and heading focus', async ({
  page,
}) => {
  await page.goto('/lab');
  await catalogAreaButton(page, 'Async & network').click();
  await page.getByRole('link', { name: 'Try overlapping resource requests' }).click();
  await expect(page).toHaveURL(exercise);
  await expect(page).toHaveTitle('Jordan Lowder — Resource packs');
  await expect(page.getByRole('heading', { name: 'Resource packs' })).toBeFocused();
  await expect(picker(page)).toHaveValue('');
  await expect(status(page, 'Choose a pack to load its resources.')).toBeVisible();
  await expect(results(page).getByRole('list')).toHaveCount(0);
});

test('PACK-02 the real Browser fixture renders exact records and durations @critical', async ({
  page,
}) => {
  await page.goto(exercise);
  const response = waitForPack(page, 'browser');
  await picker(page).selectOption({ label: 'Browser' });
  expect((await response).status()).toBe(200);
  await expect(rows(page, 'Browser')).toHaveText(browserRows);
  await expect(status(page, '2 resources in the Browser pack.')).toBeVisible();
});

test('PACK-03 the real Upcoming pack is a successful empty result', async ({ page }) => {
  await page.goto(exercise);
  await picker(page).selectOption({ label: 'API' });
  await expect(rows(page, 'API')).toHaveText(apiRows);
  const response = waitForPack(page, 'upcoming');
  await picker(page).selectOption({ label: 'Upcoming' });
  expect((await response).status()).toBe(200);
  await expect(status(page, 'No resources in the Upcoming pack.')).toBeVisible();
  await expect(results(page).getByRole('list')).toHaveCount(0);
  await expect(results(page).getByRole('alert')).toHaveCount(0);
});

test('PACK-04 a held new request hides prior results until its real response arrives @fault', async ({
  page,
}) => {
  const release = await holdPack(page, 'api');
  try {
    await page.goto(exercise);
    await picker(page).selectOption({ label: 'Browser' });
    await expect(rows(page, 'Browser')).toHaveText(browserRows);
    await picker(page).selectOption({ label: 'API' });
    await expect(status(page, 'Loading API resources…')).toBeVisible();
    await expect(results(page).getByRole('list')).toHaveCount(0);
    await expect(results(page).getByText(/No resources in/)).toHaveCount(0);
    release();
    await expect(rows(page, 'API')).toHaveText(apiRows);
  } finally {
    release();
  }
});

for (const httpStatus of [200, 503]) {
  test(`PACK-14 an unfinished HTTP ${httpStatus} response closes and the selected pack can retry @critical @fault`, async ({
    page,
  }) => {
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
        `**${assetPath('browser')}`,
        (route) =>
          route.continue({ url: `http://127.0.0.1:${address.port}${assetPath('browser')}` }),
        { times: 1 },
      );
      await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
      await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
      await page.goto(exercise);

      const request = once(server, 'request');
      const headers = waitForPack(page, 'browser');
      await picker(page).selectOption('browser');
      await request;
      await page.clock.runFor(3000);
      beginBody();
      expect((await headers).status()).toBe(httpStatus);
      if (httpStatus === 200) {
        await page.clock.runFor(4999);
        await expect(status(page, 'Loading Browser resources…')).toBeVisible();
        expect(closed).toBe(false);
        await page.clock.runFor(1);
      }
      await expect(results(page).getByRole('alert')).toHaveText(
        'Could not load the Browser pack. Try again.',
      );
      await expect.poll(() => closed).toBe(true);
      await expect(picker(page)).toHaveValue('browser');

      const realResponse = waitForPack(page, 'browser');
      await results(page).getByRole('button', { name: 'Retry loading' }).press('Enter');
      expect((await realResponse).status()).toBe(200);
      await expect(rows(page, 'Browser')).toHaveText(browserRows);
      await expect(results(page).getByRole('heading')).toBeFocused();
      await page.clock.runFor(8000);
      await expect(rows(page, 'Browser')).toHaveText(browserRows);
      await expect(results(page).getByRole('alert')).toHaveCount(0);
    } finally {
      const stopped = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await stopped;
    }
  });
}

test('PACK-15 an earlier request times out without changing the newer pack result @fault', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
  await page.goto(exercise);
  const release = await holdPack(page, 'browser');
  try {
    const pending = page.waitForRequest(
      (request) => new URL(request.url()).pathname === assetPath('browser'),
    );
    await picker(page).selectOption('browser');
    await pending;
    await picker(page).selectOption('api');
    await expect(rows(page, 'API')).toHaveText(apiRows);
    await expect(earlier(page)).toBeVisible();
    await page.clock.runFor(7999);
    await expect(earlier(page)).toBeVisible();

    const canceled = waitForFailedPackRequest(page, 'browser');
    await page.clock.runFor(1);
    await canceled;
    await expect(earlier(page)).toHaveCount(0);
    await expect(picker(page)).toHaveValue('api');
    await expect(rows(page, 'API')).toHaveText(apiRows);
    await expect(results(page).getByRole('alert')).toHaveCount(0);
  } finally {
    release();
  }
});

for (const oldStatus of [200, 503]) {
  test(`PACK-05 an older HTTP ${oldStatus} delivered last cannot overwrite the latest pack @fault`, async ({
    page,
  }) => {
    const release = await holdPack(
      page,
      'browser',
      oldStatus === 200
        ? undefined
        : (route) => route.fulfill({ status: 503, body: 'Unavailable' }),
    );
    try {
      await page.goto(exercise);
      await picker(page).selectOption({ label: 'Browser' });
      await picker(page).selectOption({ label: 'API' });
      await expect(rows(page, 'API')).toHaveText(apiRows);
      await expect(earlier(page)).toBeVisible();
      const response = waitForPack(page, 'browser');
      release();
      expect((await response).status()).toBe(oldStatus);
      await expect(earlier(page)).toBeHidden();
      await expect(picker(page)).toHaveValue('api');
      await expect(status(page, '2 resources in the API pack.')).toBeVisible();
      await expect(rows(page, 'API')).toHaveText(apiRows);
      await expect(rows(page, 'Browser')).toHaveCount(0);
      await expect(results(page).getByRole('alert')).toHaveCount(0);
    } finally {
      release();
    }
  });
}

test('PACK-06 an earlier completion cannot turn off loading for a newer held request @fault', async ({
  page,
}) => {
  const releaseBrowser = await holdPack(page, 'browser');
  const releaseApi = await holdPack(page, 'api');
  try {
    await page.goto(exercise);
    await picker(page).selectOption({ label: 'Browser' });
    await picker(page).selectOption({ label: 'API' });
    await expect(earlier(page)).toBeVisible();
    const browser = waitForPack(page, 'browser');
    releaseBrowser();
    expect((await browser).status()).toBe(200);
    await expect(earlier(page)).toBeHidden();
    await expect(status(page, 'Loading API resources…')).toBeVisible();
    await expect(results(page).getByRole('list')).toHaveCount(0);
    releaseApi();
    await expect(rows(page, 'API')).toHaveText(apiRows);
  } finally {
    releaseBrowser();
    releaseApi();
  }
});

test('PACK-07 a third pending selection aborts the oldest request only @fault', async ({
  page,
}) => {
  const releaseBrowser = await holdPack(page, 'browser');
  const releaseApi = await holdPack(page, 'api');
  try {
    await page.goto(exercise);
    await picker(page).selectOption({ label: 'Browser' });
    await picker(page).selectOption({ label: 'API' });
    await expect(earlier(page)).toBeVisible();
    const canceled = waitForFailedPackRequest(page, 'browser');
    await picker(page).selectOption({ label: 'Upcoming' });
    expect((await canceled).failure()?.errorText).toBe('net::ERR_ABORTED');
    await expect(status(page, 'No resources in the Upcoming pack.')).toBeVisible();
    await expect(earlier(page)).toBeVisible();
    const api = waitForPack(page, 'api');
    releaseApi();
    expect((await api).status()).toBe(200);
    await expect(earlier(page)).toBeHidden();
    await expect(status(page, 'No resources in the Upcoming pack.')).toBeVisible();
    await expect(results(page).getByRole('list')).toHaveCount(0);
  } finally {
    releaseBrowser();
    releaseApi();
  }
});

const faults = {
  'HTTP 503': (route) => route.fulfill({ status: 503, body: 'Unavailable' }),
  'transport failure': (route) => route.abort('failed'),
  'invalid JSON': (route) => route.fulfill({ contentType: 'application/json', body: '{invalid' }),
  'wrong category': (route) =>
    route.fulfill({
      json: {
        version: 1,
        resources: [{ id: 'R-900', category: 'Browser', title: 'Unexpected pack', minutes: 10 }],
      },
    }),
} satisfies Record<string, (route: Route) => Promise<void>>;

for (const [label, send] of Object.entries(faults)) {
  test(`PACK-08 ${label} keeps the selected pack and retries against the real file @fault`, async ({
    page,
  }) => {
    await page.route(`**${assetPath('api')}`, send, { times: 1 });
    await page.goto(exercise);
    await simulation(page).check();
    await picker(page).selectOption({ label: 'API' });
    await expect(results(page).getByRole('alert')).toHaveText(
      'Could not load the API pack. Try again.',
    );
    await expect(picker(page)).toHaveValue('api');
    await expect(results(page).getByRole('list')).toHaveCount(0);
    const retry = waitForPack(page, 'api');
    await results(page).getByRole('button', { name: 'Retry loading' }).press('Enter');
    expect((await retry).status()).toBe(200);
    await expect(rows(page, 'API')).toHaveText(apiRows);
    await expect(results(page).getByRole('alert')).toHaveCount(0);
    await expect(results(page).getByRole('heading', { name: 'Pack results' })).toBeFocused();
    await expect(simulation(page)).toBeChecked();
  });
}

for (const action of ['reset', 'route exit'] as const) {
  test(`PACK-09 ${action} aborts both held requests and the exercise starts clean @fault`, async ({
    page,
  }) => {
    const releaseBrowser = await holdPack(page, 'browser');
    const releaseApi = await holdPack(page, 'api');
    try {
      await page.goto(exercise);
      await page.getByRole('radio', { name: 'Dark', exact: true }).check();
      await simulation(page).check();
      await picker(page).selectOption({ label: 'Browser' });
      await picker(page).selectOption({ label: 'API' });
      await expect(earlier(page)).toBeVisible();
      const canceled = Promise.all([
        waitForFailedPackRequest(page, 'browser'),
        waitForFailedPackRequest(page, 'api'),
      ]);
      if (action === 'reset') {
        await page.getByRole('button', { name: 'Reset exercise' }).press('Enter');
        await expect(picker(page)).toBeFocused();
      } else {
        await page.getByRole('link', { name: 'Back to the playground' }).click();
        await (await workingExerciseLink(page, 'Resource packs')).click();
      }
      for (const request of await canceled)
        expect(request.failure()?.errorText).toBe('net::ERR_ABORTED');
      await expect(picker(page)).toHaveValue('');
      await expect(simulation(page)).not.toBeChecked();
      await expect(status(page, 'Choose a pack to load its resources.')).toBeVisible();
      await expect(earlier(page)).toBeHidden();
      await expect(results(page).getByRole('list')).toHaveCount(0);
      await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
    } finally {
      releaseBrowser();
      releaseApi();
    }
  });
}

test('PACK-10 a late real Browser response still gets the full simulated delay @critical @fault', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T09:00:00Z'));
  await page.goto(exercise);
  // Wait for the app to consume the body and schedule the simulation before advancing time.
  await page.evaluate(() => {
    const browserWindow: Window = window;
    const schedule = browserWindow.setTimeout.bind(browserWindow);
    browserWindow.setTimeout = (handler, delay, ...args: unknown[]) => {
      const timer = schedule(handler, delay, ...args);
      if (delay === 3000) document.documentElement.dataset.packSimulationStarted = 'true';
      return timer;
    };
  });
  const release = await holdPack(page, 'browser');
  try {
    await simulation(page).check();
    const response = waitForPack(page, 'browser');
    await picker(page).selectOption('browser');
    await page.clock.runFor(7999);
    release();
    expect((await response).status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('data-pack-simulation-started', 'true');

    await page.clock.runFor(1);
    await expect(status(page, 'Loading Browser resources…')).toBeVisible();
    await page.clock.runFor(2998);
    await expect(status(page, 'Loading Browser resources…')).toBeVisible();
    await expect(rows(page, 'Browser')).toHaveCount(0);
    await page.clock.runFor(1);
    await expect(rows(page, 'Browser')).toHaveText(browserRows);
    await expect(results(page).getByRole('alert')).toHaveCount(0);
  } finally {
    release();
  }
});

test('PACK-11 keyboard selection and reset work at 320px without page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(exercise);
  await picker(page).press('ArrowDown');
  await expect(picker(page)).toBeFocused();
  await expect(rows(page, 'Browser')).toHaveText(browserRows);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Reset exercise' }).press('Enter');
  await expect(picker(page)).toBeFocused();
  await expect(picker(page)).toHaveValue('');
  await expect(status(page, 'Choose a pack to load its resources.')).toBeVisible();
});

test('PACK-12 going offline hides stale results and the selected pack can recover @fault', async ({
  context,
  page,
}) => {
  await page.goto(exercise);
  await picker(page).selectOption({ label: 'Browser' });
  await expect(rows(page, 'Browser')).toHaveText(browserRows);

  await context.setOffline(true);
  const failedRequest = waitForFailedPackRequest(page, 'api');
  await picker(page).selectOption({ label: 'API' });
  expect((await failedRequest).failure()?.errorText).toBe('net::ERR_INTERNET_DISCONNECTED');
  const alert = results(page).getByRole('alert');
  await expect(alert).toHaveText(
    'Could not load the API pack. Your browser reported being offline. Check your connection, then try again.',
  );
  await expect(picker(page)).toHaveValue('api');
  await expect(results(page).getByRole('list')).toHaveCount(0);

  const retryButton = results(page).getByRole('button', { name: 'Retry loading' });
  await expect(retryButton).toBeEnabled();
  await context.setOffline(false);
  const retry = waitForPack(page, 'api');
  await retryButton.press('Enter');
  expect((await retry).status()).toBe(200);
  await expect(rows(page, 'API')).toHaveText(apiRows);
  await expect(alert).toHaveCount(0);
  await expect(results(page).getByRole('heading', { name: 'Pack results' })).toBeFocused();
});

test('PACK-13 rejects unexpected Upcoming rows replayed from HAR and retries the real file @fault', async ({
  page,
}, testInfo) => {
  await page.goto(exercise);
  const upcomingPath = assetPath('upcoming');
  const upcomingUrl = new URL(upcomingPath, page.url()).href;
  const replayFile = testInfo.outputPath('upcoming.har');
  const recording = await readFile(upcomingHar, 'utf8');
  await writeFile(
    replayFile,
    recording.replace(
      JSON.stringify(`http://preview.invalid${upcomingPath}`),
      JSON.stringify(upcomingUrl),
    ),
  );
  await page.routeFromHAR(replayFile, {
    url: upcomingUrl,
    notFound: 'abort',
  });

  const replay = waitForPack(page, 'upcoming');
  await picker(page).selectOption({ label: 'Upcoming' });
  const replayed = await replay;
  expect(replayed.status()).toBe(200);
  expect(await replayed.json()).toEqual({
    version: 1,
    resources: [
      { id: 'R-913', title: 'Unexpected browser record', category: 'Browser', minutes: 12 },
    ],
  });
  const alert = results(page).getByRole('alert');
  await expect(alert).toHaveText('Could not load the Upcoming pack. Try again.');
  await expect(picker(page)).toHaveValue('upcoming');
  await expect(results(page).getByRole('list')).toHaveCount(0);

  await page.unrouteAll({ behavior: 'wait' });
  const retry = waitForPack(page, 'upcoming');
  await results(page).getByRole('button', { name: 'Retry loading' }).press('Enter');
  const recovered = await retry;
  expect(recovered.status()).toBe(200);
  expect(await recovered.json()).toEqual({ version: 1, resources: [] });
  await expect(status(page, 'No resources in the Upcoming pack.')).toBeVisible();
  await expect(alert).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
  for (const state of ['idle', 'overlap', 'empty', 'failed'] as const) {
    test(`PACK-AXE ${state} / ${theme} @a11y`, async ({ page }) => {
      await page.setViewportSize({ width: theme === 'light' ? 1440 : 375, height: 850 });
      await page.emulateMedia({ colorScheme: theme });
      const release = state === 'overlap' ? await holdPack(page, 'browser') : undefined;
      try {
        if (state === 'failed')
          await page.route(`**${assetPath('api')}`, faults['HTTP 503'], { times: 1 });
        await page.goto(exercise);
        if (state === 'overlap') {
          await picker(page).selectOption({ label: 'Browser' });
          await picker(page).selectOption({ label: 'API' });
          await expect(rows(page, 'API')).toHaveText(apiRows);
          await expect(earlier(page)).toBeVisible();
        } else if (state === 'empty') {
          await picker(page).selectOption({ label: 'Upcoming' });
          await expect(status(page, 'No resources in the Upcoming pack.')).toBeVisible();
        } else if (state === 'failed') {
          await picker(page).selectOption({ label: 'API' });
          await expect(results(page).getByRole('alert')).toBeVisible();
        }
        expect((await scanAccessibility(page, { bestPractice: true })).violations).toEqual([]);
      } finally {
        release?.();
      }
    });
  }
}
