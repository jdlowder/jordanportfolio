import { extname, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { offlineGuidePath, pageRoutes } from '../apps/web/src/content/page-routes.ts';
import { reviewedEvidenceFile } from '../apps/web/src/features/evidence/reviewed-evidence.ts';
import { readPagesArtifact } from './pages-artifact.mjs';
import { entryAssets } from './pages-inventory.mjs';
import { validatePagesBase, validatePagesRevision } from './pages-options.mjs';

const htmlType = /^text\/html(?:;|$)/i;
const scriptType = /^(?:text|application)\/javascript(?:;|$)/i;
const cssType = /^text\/css(?:;|$)/i;
const jsonType = /^application\/json(?:;|$)/i;
const artifactTypes = new Map([
  ['.html', htmlType],
  ['.js', scriptType],
  ['.css', cssType],
  ['.json', jsonType],
  ['.svg', /^image\/svg\+xml(?:;|$)/i],
]);
const libraryRoute = 'lab/tables/resource-library/';
const caseStudyRoute = `${pageRoutes.playgroundCaseStudy.path.slice(1)}/`;
const csvRoute = `${pageRoutes.resourceCsv.path.slice(1)}/`;
const missingPage = 'portfolio-release-check-missing/';
const guide = offlineGuidePath.slice(1);

function deployedBase(siteUrl) {
  const site = new URL(siteUrl);
  if (
    (site.protocol !== 'https:' && !(site.protocol === 'http:' && site.hostname === '127.0.0.1')) ||
    site.username ||
    site.password ||
    site.search ||
    site.hash
  )
    throw new Error('Use the canonical HTTPS Pages URL or an HTTP loopback rehearsal URL.');
  validatePagesBase(site.pathname);
  return site;
}

function artifactFile(artifact, name) {
  const bytes = artifact.get(name);
  if (!bytes) throw new Error(`Retained artifact is missing ${name}.`);
  return bytes;
}

async function requestFile(site, path, type) {
  return fetch(new URL(path, site), {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: type === htmlType ? 'text/html' : '*/*' },
  });
}

async function checkBytes(site, requestPath, expectedBytes, { status = 200, type } = {}) {
  const response = await requestFile(site, requestPath, type);
  expect(response.status, `Unexpected status for ${requestPath || '/'}`).toBe(status);
  if (type)
    expect(
      response.headers.get('content-type'),
      `Wrong media type for ${requestPath || '/'}`,
    ).toMatch(type);
  const actual = Buffer.from(await response.arrayBuffer());
  if (!actual.equals(expectedBytes)) {
    throw new Error(`Deployed bytes differ from the retained artifact at ${requestPath || '/'}.`);
  }
}

function retainedRequests(artifact, expectedRevision) {
  const revisionMeta = `<meta name="jl-release-revision" content="${expectedRevision}" />`;
  return [...artifact].map(([name, bytes]) => {
    // Only ordinary archive paths may become URLs under the approved site base.
    if (!/^[a-z\d][\w.-]*(?:\/[a-z\d][\w.-]*)*$/i.test(name)) {
      throw new Error(`Unsupported retained Pages path: ${JSON.stringify(name)}.`);
    }
    const type = artifactTypes.get(extname(name));
    if (!type) throw new Error(`Unsupported retained Pages media type at ${name}.`);
    if (type === htmlType && name !== guide) {
      expect(bytes.toString('utf8'), `Retained revision stamp for ${name}`).toContain(revisionMeta);
    }
    const path = name === guide ? name : name.replace(/(^|\/)index\.html$/, '$1');
    return name === '404.html'
      ? { path: missingPage, bytes, status: 404, type }
      : { path, bytes, status: 200, type };
  });
}

async function checkBrowserResponses(responses, site, artifact, observed) {
  for (const response of responses.splice(0)) {
    const url = new URL(response.url());
    if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) {
      throw new Error(`Chromium received a response outside the approved site at ${url.origin}.`);
    }
    const path = url.pathname.slice(site.pathname.length);
    const missing = path === missingPage;
    const name = missing ? '404.html' : !path || path.endsWith('/') ? `${path}index.html` : path;
    expect(response.status(), `Unexpected status received by Chromium for ${name}`).toBe(
      missing ? 404 : 200,
    );
    if (!(await response.body()).equals(artifactFile(artifact, name))) {
      throw new Error(`Chromium response differs from the retained artifact at ${name}.`);
    }
    observed.add(name);
  }
}

export async function verifyDeployedPages({ siteUrl, artifact, expectedRevision, browser }) {
  const site = deployedBase(siteUrl);
  validatePagesRevision(expectedRevision);
  if (!expectedRevision) throw new Error('An approved revision is required.');
  const manifest = artifactFile(artifact, 'release.json');
  expect(JSON.parse(manifest.toString('utf8')), 'Retained release identity').toEqual({
    version: 1,
    base: site.pathname,
    revision: expectedRevision,
  });
  const homepage = artifactFile(artifact, 'index.html');
  const { script, stylesheet } = entryAssets(homepage.toString('utf8'), site.pathname);
  for (const requiredFile of [
    'lab/index.html',
    `${libraryRoute}index.html`,
    `${caseStudyRoute}index.html`,
    `${csvRoute}index.html`,
    '404.html',
    script,
    stylesheet,
    'theme-init.js',
    'data/resources-v1.json',
    guide,
    posix.join(posix.dirname(guide), 'worker.js'),
  ]) {
    artifactFile(artifact, requiredFile);
  }
  const requests = retainedRequests(artifact, expectedRevision);
  await checkBytes(site, 'release.json', manifest, { type: jsonType });
  for (const { path, bytes, status, type } of requests) {
    if (path !== 'release.json') await checkBytes(site, path, bytes, { status, type });
  }

  if (!artifact.has(reviewedEvidenceFile)) {
    const missingEvidence = await requestFile(site, reviewedEvidenceFile);
    expect(missingEvidence.status, 'Unexpected public evidence').toBe(404);
    await missingEvidence.body?.cancel();
  }
  const missingAsset = await requestFile(site, 'assets/portfolio-release-check-missing.js');
  expect(missingAsset.status, 'Missing asset must return HTTP 404').toBe(404);
  await missingAsset.body?.cancel();

  const page = await browser.newPage({ serviceWorkers: 'block' });
  try {
    const deniedRequests = [];
    // Routing disables the HTTP cache without substituting responses for approved GETs.
    await page.route('**/*', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (
        request.method() !== 'GET' ||
        url.origin !== site.origin ||
        !url.pathname.startsWith(site.pathname)
      ) {
        deniedRequests.push(`${request.method()} ${url.origin}${url.pathname}`);
        return route.abort();
      }
      return route.continue();
    });
    const responses = [];
    const observed = new Set();
    page.on('response', (response) => responses.push(response));
    const browserRevision = page.locator('meta[name="jl-release-revision"]');
    const libraryUrl = new URL(libraryRoute + '?q=Accessible', site).href;
    await page.goto(libraryUrl);
    await expect(page).toHaveURL(libraryUrl);
    await expect(browserRevision).toHaveAttribute('content', expectedRevision);
    await expect(
      page.getByRole('heading', { name: 'Resource library', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('rowheader')).toHaveText(['R-002', 'R-008']);
    await checkBrowserResponses(responses, site, artifact, observed);
    await page.reload();
    await expect(page).toHaveURL(libraryUrl);
    await expect(browserRevision).toHaveAttribute('content', expectedRevision);
    await expect(page.getByRole('rowheader')).toHaveText(['R-002', 'R-008']);
    await checkBrowserResponses(responses, site, artifact, observed);
    const missingUrl = new URL(missingPage, site).href;
    await page.goto(missingUrl);
    await expect(page).toHaveURL(missingUrl);
    await expect(browserRevision).toHaveAttribute('content', expectedRevision);
    await expect(page.getByRole('heading', { name: 'A small detour.', exact: true })).toBeVisible();
    await checkBrowserResponses(responses, site, artifact, observed);
    await page.getByRole('link', { name: 'Back to the portfolio' }).click();
    await expect(page).toHaveURL(site.href);
    await expect(browserRevision).toHaveAttribute('content', expectedRevision);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto(site.href);
    await expect(page).toHaveURL(site.href);
    await expect(browserRevision).toHaveAttribute('content', expectedRevision);
    await checkBrowserResponses(responses, site, artifact, observed);

    const caseStudyUrl = new URL(caseStudyRoute, site);
    const caseStudyHeading = page.getByRole('heading', {
      name: pageRoutes.playgroundCaseStudy.title,
      exact: true,
      level: 1,
    });
    await page
      .getByRole('region', { name: 'Playwright Playground', exact: true })
      .getByRole('link', { name: 'Read the case study', exact: true })
      .press('Enter');
    await expect(page).toHaveURL(caseStudyUrl.href.slice(0, -1));
    await expect(caseStudyHeading).toBeFocused();

    // Request the canonical static document before testing a direct reload.
    await page.goto(caseStudyUrl.href);
    await expect(caseStudyHeading).toBeVisible();
    await checkBrowserResponses(responses, site, artifact, observed);
    await page.reload();
    await expect(page).toHaveURL(caseStudyUrl.href);
    await expect(browserRevision).toHaveAttribute('content', expectedRevision);
    await expect(caseStudyHeading).toBeVisible();
    await checkBrowserResponses(responses, site, artifact, observed);

    const csvUrl = new URL(csvRoute, site);
    const csvHeading = page.getByRole('heading', {
      name: pageRoutes.resourceCsv.title,
      exact: true,
      level: 1,
    });
    await page.getByRole('link', { name: 'Try Resource CSV', exact: true }).press('Enter');
    await expect(page).toHaveURL(csvUrl.href.slice(0, -1));
    await expect(csvHeading).toBeFocused();
    await page.goto(csvUrl.href);
    await expect(csvHeading).toBeVisible();
    await expect(page.getByLabel('Choose resource CSV')).toBeVisible();
    await checkBrowserResponses(responses, site, artifact, observed);

    for (const name of [
      'index.html',
      `${libraryRoute}index.html`,
      `${caseStudyRoute}index.html`,
      `${csvRoute}index.html`,
      '404.html',
      script,
      stylesheet,
      'data/resources-v1.json',
    ]) {
      expect(observed.has(name), `Chromium did not receive ${name}`).toBe(true);
    }
    expect(deniedRequests, 'Chromium attempted a request outside the read-only check').toEqual([]);
  } finally {
    await page.close();
  }
}

async function run() {
  const { values } = parseArgs({
    options: {
      'site-url': { type: 'string' },
      'artifact-dir': { type: 'string' },
      'expect-revision': { type: 'string' },
    },
  });
  const siteUrl = values['site-url'];
  const directory = values['artifact-dir'];
  const expectedRevision = values['expect-revision'];
  if (!siteUrl || !directory || !expectedRevision) {
    throw new Error('Supply --site-url, --artifact-dir and --expect-revision.');
  }
  deployedBase(siteUrl);
  validatePagesRevision(expectedRevision);
  const artifact = await readPagesArtifact(resolve(directory));
  const browser = await chromium.launch();
  try {
    await verifyDeployedPages({ siteUrl, artifact, expectedRevision, browser });
    console.log(
      `Serving site matches all ${artifact.size} retained files for ${expectedRevision}.`,
    );
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await run();
