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
const libraryRoute = `${pageRoutes.resourceLibrary.path.slice(1)}/`;
const libraryQuery = `${libraryRoute}?q=Accessible`;
const catalogRoute = `${pageRoutes.playground.path.slice(1)}/`;
const catalogQuery = `${catalogRoute}?area=files`;
const capabilityQuery = '?capability=product';
const queriedDocuments = [
  [libraryQuery, `${libraryRoute}index.html`],
  [catalogQuery, `${catalogRoute}index.html`],
];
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

async function requestFile(url, type, redirect = 'error') {
  return fetch(url, {
    redirect,
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: type === htmlType ? 'text/html' : '*/*' },
  });
}

async function checkBytes(site, requestPath, expectedBytes, { status = 200, type } = {}) {
  const response = await requestFile(new URL(requestPath, site), type);
  await checkResponseBytes(response, requestPath, expectedBytes, status, type);
}

async function checkResponseBytes(response, requestPath, expectedBytes, status, type) {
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

async function checkPageAlias(canonical, expectedBytes, request = requestFile) {
  if (canonical.pathname === '/' || !canonical.pathname.endsWith('/')) return;
  const alias = new URL(canonical);
  alias.pathname = alias.pathname.slice(0, -1);
  const label = `${alias.pathname}${alias.search}`;
  const response = await request(alias, htmlType, 'manual');
  if (response.status === 200) {
    await checkResponseBytes(response, label, expectedBytes, 200, htmlType);
    return;
  }

  await response.body?.cancel();
  if (![301, 302, 303, 307, 308].includes(response.status)) {
    throw new Error(`Unexpected HTTP ${response.status} for Pages alias ${label}.`);
  }
  const location = response.headers.get('location');
  if (!location || URL.parse(location, alias)?.href !== canonical.href) {
    throw new Error(`Incorrect redirect for Pages alias ${label}. Expected ${canonical.href}.`);
  }
}

async function requestBrowserAlias(page, url) {
  // The browser context supplies its user agent. Inspect the redirect locally before any follow-up.
  const response = await page.request.get(url.href, {
    maxRedirects: 0,
    timeout: 10_000,
    headers: { Accept: 'text/html', 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate' },
  });
  try {
    const status = response.status();
    const responseHeaders = response.headers();
    const headers = new Headers();
    for (const name of ['content-type', 'location']) {
      const value = responseHeaders[name];
      if (value !== undefined) headers.set(name, value);
    }
    return new Response(status === 200 ? await response.body() : null, {
      status,
      headers,
    });
  } finally {
    await response.dispose();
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
    if (path === reviewedEvidenceFile && !artifact.has(path)) {
      expect(response.status(), 'Unexpected public evidence received by Chromium').toBe(404);
      observed.add(path);
      continue;
    }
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

export async function verifyDeployedPages({
  siteUrl,
  artifact,
  expectedRevision,
  browser,
  expectCapabilityLinks = false,
}) {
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
    if (type === htmlType && status === 200) await checkPageAlias(new URL(path, site), bytes);
  }
  const releaseQueries = expectCapabilityLinks
    ? [...queriedDocuments, [capabilityQuery, 'index.html']]
    : queriedDocuments;
  for (const [path, name] of releaseQueries) {
    const bytes = artifactFile(artifact, name);
    await checkBytes(site, path, bytes, { type: htmlType });
    await checkPageAlias(new URL(path, site), bytes);
  }

  if (!artifact.has(reviewedEvidenceFile)) {
    const missingEvidence = await requestFile(new URL(reviewedEvidenceFile, site));
    expect(missingEvidence.status, 'Unexpected public evidence').toBe(404);
    await missingEvidence.body?.cancel();
  }
  const missingAsset = await requestFile(
    new URL('assets/portfolio-release-check-missing.js', site),
  );
  expect(missingAsset.status, 'Missing asset must return HTTP 404').toBe(404);
  await missingAsset.body?.cancel();

  const page = await browser.newPage({ serviceWorkers: 'block' });
  const redirectedRequests = [];
  try {
    for (const [path, name] of [
      ...releaseQueries,
      [caseStudyRoute, `${caseStudyRoute}index.html`],
    ]) {
      await checkPageAlias(new URL(path, site), artifactFile(artifact, name), (url) =>
        requestBrowserAlias(page, url),
      );
    }

    const deniedRequests = [];
    // Inspect the network response before Chromium can follow a redirect.
    await page.route('**/*', async (route) => {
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
      const headers = request.isNavigationRequest()
        ? { ...request.headers(), 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate' }
        : request.headers();
      const response = await route.fetch({ headers, maxRedirects: 0, timeout: 10_000 });
      try {
        if ([301, 302, 303, 307, 308].includes(response.status())) {
          redirectedRequests.push(url.pathname);
          return await route.abort('blockedbyclient');
        }
        await route.fulfill({ response });
      } finally {
        await response.dispose();
      }
    });
    const responses = [];
    const observed = new Set();
    page.on('response', (response) => responses.push(response));
    const browserRevision = page.locator('meta[name="jl-release-revision"]');
    const libraryUrl = new URL(libraryQuery, site).href;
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

    if (expectCapabilityLinks) {
      const capabilityUrl = new URL(`${capabilityQuery}#gridline-heading`, site).href;
      const explorer = page.getByRole('region', { name: 'Explore my work', exact: true });
      const product = explorer.getByRole('button', { name: 'Product engineering', exact: true });
      const panelHeading = explorer.getByRole('heading', {
        name: 'Take ideas through to production',
        exact: true,
      });
      const gridline = page.getByRole('heading', { name: 'Gridline Senior SDET', exact: true });
      await page.goto(capabilityUrl);
      await checkBrowserResponses(responses, site, artifact, observed);
      await expect(page).toHaveURL(capabilityUrl);
      await expect(product).toHaveAttribute('aria-pressed', 'true');
      await expect(panelHeading).toBeVisible();
      await expect(gridline).toBeFocused();
      await page.reload();
      await checkBrowserResponses(responses, site, artifact, observed);
      await expect(page).toHaveURL(capabilityUrl);
      await expect(product).toHaveAttribute('aria-pressed', 'true');
      await expect(panelHeading).toBeVisible();
      await expect(gridline).toBeFocused();
      await page.goto(site.href);
      await expect(page).toHaveURL(site.href);
      await checkBrowserResponses(responses, site, artifact, observed);
    }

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

    const catalogUrl = new URL(`${catalogQuery}#area-detail`, site);
    const catalogAlias = new URL(catalogUrl);
    catalogAlias.pathname = catalogAlias.pathname.slice(0, -1);
    const filesArea = page.getByRole('region', { name: 'Uploads and downloads', exact: true });
    const evidenceStatus = page
      .getByRole('region', { name: 'Current test coverage' })
      .getByRole('status');
    await page.getByRole('link', { name: 'All playground exercises' }).press('Enter');
    await expect(page).toHaveURL(catalogAlias.href);
    await expect(filesArea).toBeFocused();
    await expect(evidenceStatus).toBeVisible();
    await expect(evidenceStatus).not.toHaveText('Checking for public results…', {
      timeout: 10_000,
    });
    await checkBrowserResponses(responses, site, artifact, observed);
    await page.goto(catalogUrl.href);
    await expect(page).toHaveURL(catalogUrl.href);
    await expect(filesArea).toBeFocused();
    await expect(evidenceStatus).toBeVisible();
    await expect(evidenceStatus).not.toHaveText('Checking for public results…', {
      timeout: 10_000,
    });
    await checkBrowserResponses(responses, site, artifact, observed);

    for (const name of [
      'index.html',
      `${catalogRoute}index.html`,
      `${libraryRoute}index.html`,
      `${caseStudyRoute}index.html`,
      `${csvRoute}index.html`,
      '404.html',
      script,
      stylesheet,
      'data/resources-v1.json',
      reviewedEvidenceFile,
      ...(artifact.has(reviewedEvidenceFile) ? ['release.json'] : []),
    ]) {
      expect(observed.has(name), `Chromium did not receive ${name}`).toBe(true);
    }
    expect(deniedRequests, 'Chromium attempted a request outside the read-only check').toEqual([]);
    expect(redirectedRequests, 'Unexpected redirect during canonical Chromium requests').toEqual(
      [],
    );
  } catch (error) {
    if (redirectedRequests.length > 0) {
      throw new Error(
        `Unexpected redirect during canonical Chromium request to ${redirectedRequests[0]}.`,
        {
          cause: error,
        },
      );
    }
    throw error;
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
      'expect-capability-links': { type: 'boolean' },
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
    await verifyDeployedPages({
      siteUrl,
      artifact,
      expectedRevision,
      browser,
      expectCapabilityLinks: values['expect-capability-links'],
    });
    console.log(
      `Serving site matches all ${artifact.size} retained files for ${expectedRevision}.`,
    );
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await run();
