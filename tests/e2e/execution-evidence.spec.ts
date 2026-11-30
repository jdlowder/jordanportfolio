import { once } from 'node:events';
import { createServer } from 'node:http';
import { scanAccessibility } from '../fixtures/accessibility';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const revision = '1234567890abcdef1234567890abcdef12345678';
const otherRevision = 'abcdef1234567890abcdef1234567890abcdef12';
const observedAt = new Date('2026-11-25T19:00:00Z');
const fixture = {
  version: 1,
  revision,
  repository: 'synthetic-owner/example-portfolio',
  runId: '12345',
  attempt: 2,
  runner: 'ubuntu-24.04',
  startedAt: '2026-11-25T18:00:00.000Z',
  completedAt: '2026-11-25T18:01:00.000Z',
  outcome: 'completed',
  lanes: [{ id: 'chromium', passed: 24, failed: 0, flaky: 0, skipped: 0 }],
};

function evidencePanel(page: Page) {
  return page.getByRole('region', { name: 'Current test coverage' });
}

async function stampEvidenceDocument(page: Page, documentRevision: string) {
  await page.route('**/lab', async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(
      '</head>',
      `<meta name="jl-release-revision" content="${documentRevision}" /></head>`,
    );
    await route.fulfill({ response, body: html });
  });
}

async function provideEvidence(
  page: Page,
  data: object,
  {
    releaseRevision = revision,
    documentRevision = releaseRevision,
    fixedClock = true,
  }: { releaseRevision?: string; documentRevision?: string; fixedClock?: boolean } = {},
) {
  if (fixedClock) await page.clock.setFixedTime(observedAt);
  await stampEvidenceDocument(page, documentRevision);
  await page.route('**/reviewed-evidence.json', (route) => route.fulfill({ json: data }));
  await page.route('**/release.json', (route) =>
    route.fulfill({ json: { version: 1, base: '/', revision: releaseRevision } }),
  );
}

test('matching run evidence exposes the exact release, counts and attempt link', async ({
  page,
}) => {
  await page.clock.install({ time: observedAt });
  await provideEvidence(page, fixture);
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');
  await expect(panel.getByText('Foundation quality · ubuntu-24.04')).toBeVisible();
  await expect(panel.getByText(revision, { exact: true })).toHaveCount(2);
  await expect(panel.getByText('24 passed · 0 failed · 0 flaky · 0 skipped')).toBeVisible();
  await expect(panel.getByText('60 seconds', { exact: true })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveAttribute(
    'href',
    'https://github.com/synthetic-owner/example-portfolio/actions/runs/12345/attempts/2',
  );
  await page.clock.runFor(8000);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');
});

test('evidence from a different build remains visible without a passing status @critical', async ({
  page,
}) => {
  await provideEvidence(page, fixture, { releaseRevision: otherRevision });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Run revision differs from this build');
  await expect(panel.getByText(revision, { exact: true })).toBeVisible();
  await expect(panel.getByText(otherRevision, { exact: true })).toBeVisible();
});

test('two matching stale sidecars cannot claim a pass for a different document revision', async ({
  page,
}) => {
  await provideEvidence(page, fixture, { documentRevision: otherRevision });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toContainText('Public results unavailable');
  await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveCount(0);
});

test('evidence at the age limit is marked out of date', async ({ page }) => {
  await provideEvidence(page, {
    ...fixture,
    startedAt: '2026-11-11T18:59:00.000Z',
    completedAt: '2026-11-11T19:00:00.000Z',
  });
  await page.goto('/lab');
  await expect(evidencePanel(page).getByRole('status')).toHaveText('Run results are out of date');
});

test('an open evidence panel expires at the age boundary without losing provenance @critical', async ({
  page,
}) => {
  const expiry = new Date('2026-12-09T18:01:00.000Z');
  await page.clock.install({ time: new Date(expiry.valueOf() - 60_000) });
  await page.clock.pauseAt(new Date(expiry.valueOf() - 1000));
  await provideEvidence(page, fixture, { fixedClock: false });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');
  const run = panel.getByRole('link', { name: 'View GitHub Actions run' });
  await run.focus();
  await page.clock.runFor(999);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');

  await page.clock.runFor(1);
  await expect(panel.getByRole('status')).toHaveText('Run results are out of date');
  await expect(panel.getByText('24 passed · 0 failed · 0 flaky · 0 skipped')).toBeVisible();
  await expect(run).toBeFocused();
  await expect(run).toHaveAttribute(
    'href',
    'https://github.com/synthetic-owner/example-portfolio/actions/runs/12345/attempts/2',
  );
});

test('returning to the visible evidence document checks elapsed time before its timer fires', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(observedAt.valueOf() - 60_000) });
  await page.clock.pauseAt(observedAt);
  await provideEvidence(page, fixture, { fixedClock: false });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');

  // Jump the wall clock without executing timers, then simulate returning to the document.
  await page.clock.setSystemTime(new Date('2026-12-09T18:01:00.000Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(panel.getByRole('status')).toHaveText('Run results are out of date');
});

test('a foreground clock jump is detected within one minute without refetching evidence', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(observedAt.valueOf() - 60_000) });
  await page.clock.pauseAt(observedAt);
  await provideEvidence(page, fixture, { fixedClock: false });
  const evidenceRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path === '/reviewed-evidence.json' || path === '/release.json') evidenceRequests.push(path);
  });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');

  await page.clock.setSystemTime(new Date('2026-12-09T18:01:00.000Z'));
  await page.clock.runFor(60_000);
  await expect(panel.getByRole('status')).toHaveText('Run results are out of date');
  expect(evidenceRequests).toEqual(['/reviewed-evidence.json', '/release.json']);
});

for (const [name, lane, status] of [
  ['failed', { passed: 23, failed: 1, flaky: 0, skipped: 0 }, 'Checks failed'],
  ['flaky', { passed: 23, failed: 0, flaky: 1, skipped: 0 }, 'Flaky checks reported'],
  ['skipped', { passed: 23, failed: 0, flaky: 0, skipped: 1 }, 'Checks completed with skips'],
] as const) {
  test(`${name} runs report their actual disposition`, async ({ page }) => {
    await provideEvidence(page, { ...fixture, lanes: [{ id: 'chromium', ...lane }] });
    await page.goto('/lab');
    const panel = evidencePanel(page);
    await expect(panel.getByRole('status')).toHaveText(status);
    await expect(
      panel.getByText(
        `${lane.passed} passed · ${lane.failed} failed · ${lane.flaky} flaky · ${lane.skipped} skipped`,
        { exact: true },
      ),
    ).toBeVisible();
  });
}

test('an infrastructure failure without completed suites retains provenance with no test totals', async ({
  page,
}) => {
  await provideEvidence(page, { ...fixture, outcome: 'infrastructure-failure', lanes: [] });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Run evidence is incomplete');
  await expect(panel.getByRole('list', { name: 'Suite results' })).toHaveCount(0);
  await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toBeVisible();
});

test('an incomplete run preserves confirmed passing counts without claiming an overall pass', async ({
  page,
}) => {
  await provideEvidence(page, { ...fixture, outcome: 'infrastructure-failure' });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Run evidence is incomplete');
  await expect(
    panel.getByText('24 passed · 0 failed · 0 flaky · 0 skipped', { exact: true }),
  ).toBeVisible();
});

test('an incomplete matrix is unavailable even when every reported case passed @fault', async ({
  page,
}) => {
  await provideEvidence(page, {
    ...fixture,
    lanes: [
      ...fixture.lanes,
      { id: 'critical-chromium', passed: 14, failed: 0, flaky: 0, skipped: 0 },
    ],
  });
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toContainText('Public results unavailable');
  await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveCount(0);
});

test('missing release provenance leaves a valid summary unavailable', async ({ page }) => {
  await page.route('**/reviewed-evidence.json', (route) => route.fulfill({ json: fixture }));
  await page.route('**/release.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/lab');
  const panel = evidencePanel(page);
  const status = panel.getByRole('status');
  await expect(status).toHaveAttribute('aria-atomic', 'true');
  await expect(status.getByText('Public results unavailable', { exact: true })).toBeVisible();
  await expect(status).toContainText(
    'The run summary or the build revision could not be verified.',
  );
  await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveCount(0);
});

test('a slow summary and stalled revision share one evidence deadline @critical @fault', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(observedAt.valueOf() - 60_000) });
  await page.clock.pauseAt(observedAt);
  await stampEvidenceDocument(page, revision);
  let respondToSummary = () => {};
  const summaryHeld = new Promise<void>((resolve) => {
    respondToSummary = resolve;
  });
  let respondToRelease = () => {};
  const releaseHeld = new Promise<void>((resolve) => {
    respondToRelease = resolve;
  });
  await page.route('**/reviewed-evidence.json', async (route) => {
    await summaryHeld;
    if (!route.request().failure()) await route.fulfill({ json: fixture });
  });
  await page.route('**/release.json', async (route) => {
    await releaseHeld;
    if (!route.request().failure())
      await route.fulfill({ json: { version: 1, base: '/', revision } });
  });
  try {
    await page.goto('/lab');
    const panel = evidencePanel(page);
    await expect(panel.getByRole('status')).toHaveText('Checking for public results…');
    await page.clock.runFor(6000);
    const release = page.waitForRequest((request) => request.url().endsWith('/release.json'));
    respondToSummary();
    await release;
    await page.clock.runFor(1999);
    await expect(panel.getByRole('status')).toHaveText('Checking for public results…');
    let releaseCanceled = false;
    page.on('requestfailed', (request) => {
      if (request.url().endsWith('/release.json')) releaseCanceled = true;
    });
    await page.clock.runFor(1);
    await expect(panel.getByRole('status')).toContainText('Public results unavailable');
    await expect.poll(() => releaseCanceled).toBe(true);
    await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Start with Input essentials' })).toBeEnabled();
  } finally {
    respondToSummary();
    respondToRelease();
  }
});

for (const file of ['reviewed-evidence.json', 'release.json'] as const) {
  test(`${file} closes an unfinished response at its byte limit @critical @fault`, async ({
    page,
  }) => {
    await page.clock.install({ time: new Date(observedAt.valueOf() - 60_000) });
    await page.clock.pauseAt(observedAt);
    if (file === 'release.json') {
      await page.route('**/reviewed-evidence.json', (route) => route.fulfill({ json: fixture }));
    }
    let releaseRequests = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/release.json') releaseRequests += 1;
    });

    // One more byte finishes a split UTF-8 character without bringing the body to EOF.
    const payload = Buffer.from(`"${'é'.repeat(6000)}`, 'utf8');
    let closed = false;
    let sendOverflow: (() => void) | undefined;
    const server = createServer((_request, response) => {
      response.once('close', () => {
        closed = true;
      });
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      });
      response.write(payload.subarray(0, 12000));
      sendOverflow = () => response.write(payload.subarray(12000));
    });
    const listening = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await listening;
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing loopback test port.');
      await page.route(`**/${file}`, (route) =>
        route.continue({ url: `http://127.0.0.1:${address.port}/${file}` }),
      );
      await page.goto('/lab');
      await expect.poll(() => typeof sendOverflow).toBe('function');
      const panel = evidencePanel(page);
      await expect(panel.getByRole('status')).toHaveText('Checking for public results…');
      expect(closed).toBe(false);
      sendOverflow?.();
      await expect(panel.getByRole('status')).toContainText('Public results unavailable');
      await expect.poll(() => closed).toBe(true);
      await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Start with Input essentials' })).toBeEnabled();
      expect(releaseRequests).toBe(file === 'release.json' ? 1 : 0);
    } finally {
      const stopped = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await stopped;
    }
  });
}

test('reviewed evidence remains readable at a 320px dark viewport @a11y', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await provideEvidence(page, fixture);
  await page.goto('/lab');
  const panel = evidencePanel(page);
  await expect(panel.getByRole('status')).toHaveText('Checks passed');
  expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect((await scanAccessibility(page, { scope: '.evidence-section' })).violations).toEqual([]);
});
