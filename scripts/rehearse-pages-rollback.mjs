import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { pageRoutes } from '../apps/web/src/content/page-routes.ts';
import { reviewedEvidenceFile } from '../apps/web/src/features/evidence/reviewed-evidence.ts';
import { verifyDeployedPages } from './check-deployed-pages.mjs';
import { readPagesArtifact, startPagesStaticServer } from './pages-artifact.mjs';

const build = fileURLToPath(new URL('build-pages.mjs', import.meta.url));
const output = fileURLToPath(new URL('../apps/web/.cache/pages-smoke/', import.meta.url));
const revisionA = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const revisionB = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const caseStudyDocument = `${pageRoutes.playgroundCaseStudy.path.slice(1)}/index.html`;
const planDocument = `${pageRoutes.testPlanBuilder.path.slice(1)}/index.html`;
const workshopFixture = 'data/workshop-status-v1.json';
const libraryPath = pageRoutes.resourceLibrary.path.slice(1);
const catalogPath = pageRoutes.playground.path.slice(1);
const caseStudyPath = pageRoutes.playgroundCaseStudy.path.slice(1);

async function retainCandidate(base, revision) {
  execFileSync(process.execPath, [build, '--base', base, '--revision', revision, '--smoke'], {
    stdio: 'inherit',
  });
  return readPagesArtifact(output);
}

const browser = await chromium.launch();
try {
  for (const base of ['/', '/portfolio-check/']) {
    const previous = await retainCandidate(base, revisionA);
    const next = await retainCandidate(base, revisionB);
    // The synthetic next archive also changes a valid fixture, without changing source files.
    const changedFile = 'data/resources-v1.json';
    next.set(changedFile, Buffer.concat([next.get(changedFile), Buffer.from('\n')]));
    let serving = previous;
    let browserOverride;
    let handleRequest;
    const nonReadRequests = [];
    let requestCount = 0;
    const server = await startPagesStaticServer(
      base,
      (request) => {
        requestCount += 1;
        if (request.method !== 'GET') nonReadRequests.push(request.method);
        return browserOverride && request.headers['user-agent']?.includes('HeadlessChrome/')
          ? browserOverride
          : serving;
      },
      { handleRequest: (request, response) => handleRequest?.(request, response) },
    );
    const siteUrl = `http://127.0.0.1:${server.address().port}${base}`;
    try {
      await verifyDeployedPages({
        siteUrl,
        artifact: previous,
        expectedRevision: revisionA,
        browser,
      });
      serving = next;
      const planAlias = `${base}${pageRoutes.testPlanBuilder.path.slice(1)}`;
      handleRequest = (request, response) => {
        if (request.url === `${base}${caseStudyPath}`) {
          response.writeHead(301, {
            Location: new URL(`${caseStudyPath}/`, siteUrl).href,
            'Set-Cookie': ['rehearsal-a=1; SameSite=Lax', 'rehearsal-b=1; SameSite=Lax'],
          });
          response.end();
          return true;
        }
        if (request.url !== planAlias) return false;
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(next.get(planDocument));
        return true;
      };
      await verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser });
      const capabilityCheck = {
        siteUrl,
        artifact: next,
        expectedRevision: revisionB,
        browser,
        expectCapabilityLinks: true,
      };
      await verifyDeployedPages(capabilityCheck);

      const capabilityPath = `${base}?capability=product`;
      handleRequest = (request, response) => {
        if (
          request.url !== capabilityPath ||
          !request.headers['user-agent']?.includes('HeadlessChrome/') ||
          request.headers['sec-fetch-mode'] !== 'navigate'
        )
          return false;
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(previous.get('index.html'));
        return true;
      };
      await assert.rejects(
        verifyDeployedPages(capabilityCheck),
        /Chromium response differs.*index\.html/,
      );

      let redirectRequests = 0;
      const redirectTarget = await startPagesStaticServer('/', () => {
        redirectRequests += 1;
        return next;
      });
      try {
        const destination = `http://127.0.0.1:${redirectTarget.address().port}/`;
        handleRequest = (request, response) => {
          if (
            request.url !== capabilityPath ||
            !request.headers['user-agent']?.includes('HeadlessChrome/') ||
            request.headers['sec-fetch-mode'] !== 'navigate'
          )
            return false;
          response.writeHead(302, { Location: destination }).end();
          return true;
        };
        await assert.rejects(
          verifyDeployedPages(capabilityCheck),
          /Unexpected redirect during canonical Chromium request/,
        );
        assert.equal(redirectRequests, 0, 'The redirect destination never receives a request');
      } finally {
        await new Promise((resolve) => redirectTarget.close(resolve));
      }

      if (base !== '/') {
        handleRequest = (request, response) => {
          if (request.url !== `${base.slice(0, -1)}?capability=product`) return false;
          response.writeHead(301, { Location: base }).end();
          return true;
        };
        await assert.rejects(
          verifyDeployedPages(capabilityCheck),
          /Incorrect redirect for Pages alias.*capability=product/,
        );
      }

      handleRequest = (request, response) => {
        if (request.url !== planAlias) return false;
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(previous.get(planDocument));
        return true;
      };
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Deployed bytes differ.*lab\/forms\/test-plan-builder\./,
      );

      // Canonical documents remain healthy while a copied, filtered link loses its query.
      handleRequest = (request, response) => {
        if (request.url !== `${base}${libraryPath}?q=Accessible`) return false;
        response.writeHead(301, { Location: `${base}${libraryPath}/` }).end();
        return true;
      };
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Incorrect redirect for Pages alias.*resource-library\?q=Accessible/,
      );

      handleRequest = (request, response) => {
        if (request.url !== `${base}${catalogPath}?area=files`) return false;
        response.writeHead(301, { Location: `${base}${catalogPath}/` }).end();
        return true;
      };
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Incorrect redirect for Pages alias.*\/lab\?area=files/,
      );

      handleRequest = (request, response) => {
        if (
          request.url !== `${base}${caseStudyPath}` ||
          !request.headers['user-agent']?.includes('HeadlessChrome/') ||
          request.headers['sec-fetch-mode'] !== 'navigate'
        )
          return false;
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(previous.get(caseStudyDocument));
        return true;
      };
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Deployed bytes differ.*projects\/playwright-playground\./,
      );

      handleRequest = (request, response) => {
        if (request.url !== planAlias) return false;
        response.writeHead(404).end();
        return true;
      };
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Unexpected HTTP 404 for Pages alias.*test-plan-builder\./,
      );
      handleRequest = undefined;

      const withEvidence = new Map(next).set(
        reviewedEvidenceFile,
        Buffer.from(
          JSON.stringify({
            version: 1,
            revision: revisionB,
            repository: 'synthetic-owner/release-rehearsal',
            runId: '1',
            attempt: 1,
            runner: 'ubuntu-24.04',
            startedAt: '2026-01-01T00:00:00.000Z',
            completedAt: '2026-01-01T00:01:00.000Z',
            outcome: 'completed',
            lanes: [{ id: 'chromium', passed: 1, failed: 0, flaky: 0, skipped: 0 }],
          }),
        ),
      );
      serving = withEvidence;
      await verifyDeployedPages({
        siteUrl,
        artifact: withEvidence,
        expectedRevision: revisionB,
        browser,
      });
      serving = next;

      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: previous, expectedRevision: revisionA, browser }),
        /Deployed bytes differ.*release\.json/,
      );

      serving = new Map(next).set(changedFile, previous.get(changedFile));
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Deployed bytes differ.*resources-v1\.json/,
      );

      serving = new Map(next).set(caseStudyDocument, previous.get(caseStudyDocument));
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Deployed bytes differ.*projects\/playwright-playground\//,
      );

      serving = new Map(next).set(planDocument, previous.get(planDocument));
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Deployed bytes differ.*lab\/forms\/test-plan-builder\//,
      );

      serving = new Map(next).set(
        workshopFixture,
        Buffer.concat([next.get(workshopFixture), Buffer.from('\n')]),
      );
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Deployed bytes differ.*workshop-status-v1\.json/,
      );

      serving = next;
      const requestsBeforeInvalidPath = requestCount;
      await assert.rejects(
        verifyDeployedPages({
          siteUrl,
          artifact: new Map(next).set('data/workshop notes.json', Buffer.from('{}')),
          expectedRevision: revisionB,
          browser,
        }),
        /Unsupported retained Pages path/,
      );
      assert.equal(requestCount, requestsBeforeInvalidPath);

      browserOverride = new Map(next).set(
        caseStudyDocument,
        Buffer.concat([next.get(caseStudyDocument), Buffer.from('\n<!-- rehearsal drift -->')]),
      );
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Chromium response differs.*projects\/playwright-playground\/index\.html/,
      );

      const bundle = [...next.keys()].find((name) => /^assets\/index-[\w-]+\.js$/.test(name));
      assert.ok(bundle, 'Expected one application entry bundle');
      browserOverride = new Map(next).set(
        bundle,
        Buffer.concat([
          next.get(bundle),
          Buffer.from(
            "\nvoid fetch(new URL('./rollback-canary', location.href), { method: 'POST' }).catch(() => undefined);\n",
          ),
        ]),
      );
      await assert.rejects(
        verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser }),
        /Chromium response differs.*assets\/index-/,
      );
      assert.deepEqual(
        nonReadRequests,
        [],
        'The browser-only mutation canary never reaches the server',
      );
      browserOverride = undefined;

      serving = previous;
      await verifyDeployedPages({
        siteUrl,
        artifact: previous,
        expectedRevision: revisionA,
        browser,
      });
      console.log(
        `Verified local A → B → A recovery across ${previous.size} retained files and rejected alias, revision, route, asset, and browser-only drift for ${base}.`,
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
} finally {
  await browser.close();
}
