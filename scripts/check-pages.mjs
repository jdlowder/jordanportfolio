import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, expect } from '@playwright/test';
import {
  offlineGuidePath,
  pageRoutes,
  playgroundEvidenceHeadingId,
} from '../apps/web/src/content/page-routes.ts';
import { parseResources } from '../apps/web/src/features/resources/resource-model.ts';
import {
  parseReviewedEvidence,
  reviewedEvidenceFile,
} from '../apps/web/src/features/evidence/reviewed-evidence.ts';
import { validatePagesBase, validatePagesRevision } from './pages-options.mjs';
import { startPagesStaticServer } from './pages-artifact.mjs';
import { pageDocuments, verifyPagesInventory } from './pages-inventory.mjs';

const {
  values: {
    'artifact-base': artifactBase,
    'expect-revision': expectedRevision,
    'expect-evidence': expectEvidence,
  },
} = parseArgs({
  options: {
    'artifact-base': { type: 'string' },
    'expect-revision': { type: 'string' },
    'expect-evidence': { type: 'boolean' },
  },
});
if (expectedRevision !== undefined && artifactBase === undefined) {
  throw new Error('--expect-revision requires --artifact-base.');
}
if (expectEvidence && expectedRevision === undefined) {
  throw new Error('--expect-evidence requires --artifact-base and --expect-revision.');
}
if (artifactBase !== undefined) validatePagesBase(artifactBase);
validatePagesRevision(expectedRevision);
const buildScript = fileURLToPath(new URL('build-pages.mjs', import.meta.url));
const output = artifactBase === undefined ? '.cache/pages-smoke' : 'dist';
const dist = fileURLToPath(new URL(`../apps/web/${output}/`, import.meta.url));

async function checkBuild(page, site, files) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const url = (path) => new URL(path, site).href;
  const releaseResponse = await page.request.get(url('release.json'));
  expect(releaseResponse.status()).toBe(200);
  expect(await releaseResponse.json()).toEqual({
    version: 1,
    base: new URL(site).pathname,
    revision: expectedRevision ?? null,
  });
  const evidenceResponse = await page.request.get(url(reviewedEvidenceFile));
  if (expectEvidence) {
    expect(evidenceResponse.status()).toBe(200);
    const body = await evidenceResponse.json();
    const summary = parseReviewedEvidence(body);
    expect(body).toEqual(summary);
    expect(summary.revision).toBe(expectedRevision);
    await page.goto(url('lab/'));
    const panel = page.getByRole('region', { name: 'Current test coverage' });
    await expect(panel.getByText(expectedRevision, { exact: true })).toHaveCount(2);
    await expect(panel.getByRole('link', { name: 'View GitHub Actions run' })).toHaveAttribute(
      'href',
      `https://github.com/${summary.repository}/actions/runs/${summary.runId}/attempts/${summary.attempt}`,
    );
  } else {
    expect(evidenceResponse.status()).toBe(404);
  }

  const rows = parseResources(JSON.parse(files.get('data/resources-v1.json').toString('utf8')));
  const documents = pageDocuments(rows);
  const guide = offlineGuidePath.slice(1);
  documents.set(guide, {
    title: 'Jordan Lowder — Offline workshop guide',
    description:
      'Practice saving a synthetic workshop checklist and reopening it offline in the Playwright Playground.',
  });

  for (const [file, { title, description }] of documents) {
    const entry = file.replace(/(^|\/)index\.html$/, '$1');
    const requestPath = file === guide ? file : entry;
    const response = await page.request.get(url(requestPath));
    expect(response.status()).toBe(200);
    const html = await response.text();
    const metadata = await page.evaluate((source) => {
      const document = new globalThis.DOMParser().parseFromString(source, 'text/html');
      const { head } = document;
      const revisionsIn = (scope) =>
        [...scope.querySelectorAll('meta[name="jl-release-revision" i]')].map((tag) =>
          tag.getAttribute('content'),
        );
      return {
        titles: [...head.querySelectorAll('title')].map((tag) => tag.textContent),
        descriptions: [...head.querySelectorAll('meta[name="description" i]')].map((tag) =>
          tag.getAttribute('content'),
        ),
        robots: [...head.querySelectorAll('meta[name="robots" i]')].map((tag) =>
          tag.getAttribute('content'),
        ),
        revisions: revisionsIn(head),
        documentRevisions: revisionsIn(document),
      };
    }, html);
    const revisions = expectedRevision !== undefined && file !== guide ? [expectedRevision] : [];
    expect(metadata, `Unscripted metadata for ${file}`).toEqual({
      titles: [title],
      descriptions: [description],
      robots: ['noindex, nofollow'],
      revisions,
      documentRevisions: revisions,
    });
  }
  for (const { path, title, description } of Object.values(pageRoutes)) {
    if (path !== '/') {
      await page.goto(url(`${path.slice(1)}/`));
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        'content',
        description,
      );
    }
  }
  const bootstrapPath = new URL('theme-init.js', site).pathname;
  const faviconPath = new URL('favicon.svg', site).pathname;
  const assetsPath = new URL('assets/', site).pathname;
  const moduleFile = (url) => url.pathname.startsWith(assetsPath) && url.pathname.endsWith('.js');

  await page.route(moduleFile, (route) => route.abort());
  const home = await page.goto(site);
  expect(home.status()).toBe(200);
  expect(await home.text()).toContain('content="noindex, nofollow"');
  await expect(page.locator(`script[src="${bootstrapPath}"]`)).toHaveCount(1);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', faviconPath);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#root')).toBeEmpty();
  await page.unroute(moduleFile);
  await page.reload();

  const stylesheet = page.locator('link[rel="stylesheet"]');
  const module = page.locator('script[type="module"][src]');
  expect(await stylesheet.getAttribute('href')).toMatch(new RegExp(`^${assetsPath}[^/]+\\.css$`));
  expect(await module.getAttribute('src')).toMatch(new RegExp(`^${assetsPath}[^/]+\\.js$`));
  expect((await page.request.get(url(await stylesheet.getAttribute('href')))).status()).toBe(200);
  expect((await page.request.get(url(await module.getAttribute('src')))).status()).toBe(200);
  for (const asset of ['theme-init.js', 'favicon.svg', 'data/resources-v1.json']) {
    expect((await page.request.get(url(asset))).status()).toBe(200);
  }
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await skip.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveURL(url('#main-content'));

  await page.getByRole('link', { name: 'Explore the playground' }).click();
  await expect(
    page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
  ).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(url('#main-content'));
  await page.goForward();
  await expect(
    page.getByRole('heading', { name: 'Playwright Playground', exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(url('#main-content'));
  await page.getByRole('link', { name: 'View experience' }).click();
  await expect(page).toHaveURL(url('#experience-heading'));

  const aiCapabilityUrl = url('?capability=ai#ai-workflows-heading');
  await page.goto(aiCapabilityUrl);
  await page.reload();
  await expect(page).toHaveURL(aiCapabilityUrl);
  const explorer = page.getByRole('region', { name: 'Explore my work' });
  await expect(explorer.getByRole('button', { name: 'Applied AI' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const aiHeading = page.getByRole('heading', {
    name: 'From engineering context to useful action',
  });
  await expect(aiHeading).toBeFocused();
  await expect(aiHeading).toBeInViewport();

  const caseStudyPath = pageRoutes.playgroundCaseStudy.path.slice(1);
  await page.getByRole('link', { name: 'Read the case study', exact: true }).click();
  await expect(page).toHaveURL(url(caseStudyPath));
  const caseHeading = page.getByRole('heading', {
    level: 1,
    name: 'Playwright Playground case study',
    exact: true,
  });
  await expect(caseHeading).toBeFocused();
  await page.reload();
  await expect(page).toHaveURL(url(`${caseStudyPath}/`));
  await expect(caseHeading).toBeVisible();
  await page.getByRole('link', { name: 'View execution evidence', exact: true }).press('Enter');
  const evidencePath = pageRoutes.playground.path.slice(1);
  const evidenceHeading = page.getByRole('heading', { name: 'Current test coverage', exact: true });
  await expect(page).toHaveURL(url(`${evidencePath}#${playgroundEvidenceHeadingId}`));
  await expect(evidenceHeading).toBeFocused();
  await page.goBack();
  await expect(caseHeading).toBeFocused();
  await page.goForward();
  await expect(evidenceHeading).toBeFocused();
  await page.reload();
  await expect(page).toHaveURL(url(`${evidencePath}/#${playgroundEvidenceHeadingId}`));
  await expect(evidenceHeading).toBeFocused();
  await page.goBack();
  await expect(caseHeading).toBeVisible();
  await page.getByRole('link', { name: 'Back to project overview', exact: true }).press('Enter');
  const projectHeading = page.getByRole('heading', {
    level: 2,
    name: 'Playwright Playground',
    exact: true,
  });
  await expect(page).toHaveURL(url('#project-heading'));
  await expect(projectHeading).toBeFocused();
  await page.reload();
  await expect(page).toHaveURL(url('#project-heading'));
  await expect(projectHeading).toBeFocused();
  await expect(projectHeading).toBeInViewport();
  await page.getByRole('link', { name: 'Read the case study', exact: true }).press('Enter');
  await expect(caseHeading).toBeFocused();
  await page.getByRole('link', { name: 'Try Resource CSV', exact: true }).click();
  await expect(page).toHaveURL(url(pageRoutes.resourceCsv.path.slice(1)));
  await expect(page.getByRole('heading', { level: 1, name: 'Resource CSV' })).toBeFocused();
  await page.getByRole('group', { name: 'Drop one CSV here', exact: true }).drop({
    files: {
      name: 'pages-practice.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('id,title,category,minutes\nR-312,Pages practice,API,1\n'),
    },
  });
  await expect(page.getByRole('rowheader')).toHaveText(['R-312']);
  await expect(page.getByRole('status').filter({ hasText: 'Preview only' })).toHaveText(
    '1 record · 1 minute total · Preview only',
  );

  const filesArea = page.getByRole('region', { name: 'Uploads and downloads', exact: true });
  await page.getByRole('link', { name: 'All playground exercises' }).press('Enter');
  await expect(page).toHaveURL(url('lab?area=files#area-detail'));
  await expect(filesArea).toBeFocused();
  await page.reload();
  await expect(page).toHaveURL(url('lab/?area=files#area-detail'));
  await expect(filesArea).toBeFocused();

  const library = 'lab/tables/resource-library';
  const direct = await page.goto(url(`${library}?q=Accessible`));
  expect(direct.status()).toBe(200);
  await expect(page).toHaveURL(url(`${library}/?q=Accessible`));
  await expect(page.getByRole('rowheader')).toHaveText(['R-002', 'R-008']);
  await page.reload();
  await expect(page.getByRole('rowheader')).toHaveText(['R-002', 'R-008']);
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export matching resources', exact: true }).click();
  const download = await downloadEvent;
  expect(await readFile(await download.path(), 'utf8')).toBe(
    '"id","title","category","minutes"\r\n' +
      '"R-002","Accessible forms","Accessibility","45"\r\n' +
      '"R-008","Accessible tables","Accessibility","30"\r\n',
  );

  const detailPath = 'lab/browser/resource-detail/R-002/';
  const detailResponse = await page.request.get(url(detailPath));
  expect(detailResponse.status()).toBe(200);
  expect(await detailResponse.text()).toContain(
    '<title>R-002 — Resource detail | Jordan Lowder</title>',
  );

  await page.getByRole('button', { name: 'Preview Accessible forms', exact: true }).click();
  const preview = page.getByTitle('Resource detail preview', { exact: true }).contentFrame();
  await expect(
    preview.getByRole('heading', { name: 'Accessible forms', exact: true }),
  ).toBeVisible();
  await expect(preview.getByRole('definition')).toHaveText([
    'R-002',
    'Accessibility',
    '45 minutes',
  ]);

  const opened = page.waitForEvent('popup');
  await page
    .getByRole('link', { name: 'Accessible forms (opens in new tab)', exact: true })
    .click();
  const popup = await opened;
  await expect(popup).toHaveURL(url(detailPath));
  await expect(popup.getByRole('heading', { name: 'Accessible forms', exact: true })).toBeVisible();
  await popup.close();

  const isolationPath = 'lab/browser/frame-isolation/';
  expect((await page.goto(url(isolationPath))).status()).toBe(200);
  await page.reload();
  await expect(page).toHaveTitle('Jordan Lowder — Frame isolation');
  const isolatedDraft = page.getByTitle('Draft review frame', { exact: true });
  const isolatedFinal = page.getByTitle('Final review frame', { exact: true });
  await expect(isolatedDraft).toHaveAttribute('sandbox', '');
  await isolatedDraft.contentFrame().getByRole('checkbox', { name: 'Mark reviewed' }).check();
  await expect(
    isolatedFinal.contentFrame().getByRole('checkbox', { name: 'Mark reviewed' }),
  ).not.toBeChecked();

  const snapshotPath = 'lab/network/offline-resource-snapshot/';
  expect((await page.goto(url(snapshotPath))).status()).toBe(200);
  await page.getByRole('button', { name: 'Refresh resources' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Showing the network copy. A snapshot was saved.',
  );

  const readiness = 'lab/network/workshop-readiness/';
  expect((await page.goto(url(readiness))).status()).toBe(200);
  const readinessFeed = page.waitForResponse(
    (response) => response.url() === url('data/workshop-status-v1.json'),
  );
  await page.getByRole('button', { name: 'Start monitoring' }).click();
  expect((await readinessFeed).status()).toBe(200);
  await expect(
    page.getByRole('list', { name: 'Confirmed checks' }).getByRole('listitem').first(),
  ).toHaveText('Queued 0 of 3 rooms ready');

  const preferences = 'lab/browser/cookie-preferences/';
  expect((await page.goto(url(preferences))).status()).toBe(200);
  await page.getByRole('radio', { name: 'Show durations' }).check();
  await page.getByRole('button', { name: 'Save preference' }).click();
  await expect(page.getByRole('status')).toHaveText('Display preference saved.');
  const cookiePath = new URL(url(preferences)).pathname.slice(0, -1);
  expect(await page.context().cookies()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: 'jl-resource-display-v1',
        path: cookiePath,
        value: `${encodeURIComponent(cookiePath)}:details.session`,
      }),
    ]),
  );
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Show durations' })).toBeChecked();

  const guideUrl = url(offlineGuidePath.slice(1));
  expect((await page.goto(guideUrl)).status()).toBe(200);
  await expect(
    page.getByRole('heading', { name: 'Offline workshop guide', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save for offline' }).click();
  await expect(page.getByRole('status')).toContainText('Offline copy saved.');
  await page.context().setOffline(true);
  try {
    const document = await page.reload();
    expect(document.fromServiceWorker()).toBe(true);
    await expect(page.getByText('Source: Saved offline document')).toBeVisible();
    await page.getByRole('button', { name: 'Remove offline copy' }).click();
    await expect(page.getByRole('status')).toHaveText('Offline copy removed.');
    const recovery = await page.reload();
    expect(recovery.status()).toBe(503);
    expect(recovery.fromServiceWorker()).toBe(true);
    await expect(
      page.getByRole('heading', { name: 'Offline workshop guide unavailable' }),
    ).toBeVisible();
  } finally {
    await page.context().setOffline(false);
  }
  await page.getByRole('link', { name: 'Try again', exact: true }).press('Enter');
  await expect(page).toHaveURL(guideUrl);
  await expect(page.getByText('Source: Network document')).toBeVisible();
  await page.getByRole('link', { name: 'Back to the playground', exact: true }).press('Enter');
  await expect(page).toHaveURL(url('lab/?area=network#area-detail'));
  await expect(
    page.getByRole('region', { name: 'Async and network behavior', exact: true }),
  ).toBeFocused();

  const attendanceRoute = `${pageRoutes.workshopAttendance.path.slice(1)}/`;
  const attendanceUrl = url(`${attendanceRoute}?from=2028-02-29&through=2028-02-29`);
  await page.goto(attendanceUrl);
  await expect(page.getByRole('heading', { name: 'Workshop attendance' })).toBeVisible();
  const attendanceResults = page.getByRole('region', { name: 'Report results', exact: true });
  const leapDayTotal = attendanceResults.getByText('2 sessions · 27 of 32 seats filled.', {
    exact: true,
  });
  await expect(leapDayTotal).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(attendanceUrl);
  await expect(leapDayTotal).toBeVisible();

  const missingAsset = await page.request.get(url('assets/nonexistent.js'));
  expect(missingAsset.status()).toBe(404);
  expect(missingAsset.headers()['content-type']).toBe('text/plain');
  const missingPage = await page.goto(url('nonexistent'));
  expect(missingPage.status()).toBe(404);
  await expect(page).toHaveTitle('Jordan Lowder — Page not found');
  await expect(page.getByRole('heading', { name: 'A small detour.', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to the portfolio' }).click();
  await expect(page).toHaveURL(site);
  expect(errors).toEqual([]);
}

const browser = await chromium.launch();
try {
  for (const base of artifactBase === undefined ? ['/', '/portfolio-check/'] : [artifactBase]) {
    if (artifactBase === undefined) {
      execFileSync(process.execPath, [buildScript, '--base', base, '--smoke'], {
        stdio: 'inherit',
      });
    }
    const files = await verifyPagesInventory(dist, base, Boolean(expectEvidence));
    const server = await startPagesStaticServer(base, () => files);
    try {
      const site = `http://127.0.0.1:${server.address().port}${base}`;
      const page = await browser.newPage({ colorScheme: 'dark', reducedMotion: 'reduce' });
      try {
        await checkBuild(page, site, files);
        console.log(`Static Pages smoke passed for ${base}.`);
      } finally {
        await page.close();
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
} finally {
  await browser.close();
}
