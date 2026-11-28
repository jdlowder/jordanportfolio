import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { pageRoutes } from '../apps/web/src/content/page-routes.ts';
import { verifyDeployedPages } from './check-deployed-pages.mjs';
import { readPagesArtifact, startPagesStaticServer } from './pages-artifact.mjs';

const build = fileURLToPath(new URL('build-pages.mjs', import.meta.url));
const output = fileURLToPath(new URL('../apps/web/.cache/pages-smoke/', import.meta.url));
const revisionA = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const revisionB = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const caseStudyDocument = `${pageRoutes.playgroundCaseStudy.path.slice(1)}/index.html`;
const planDocument = `${pageRoutes.testPlanBuilder.path.slice(1)}/index.html`;
const workshopFixture = 'data/workshop-status-v1.json';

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
    const nonReadRequests = [];
    let requestCount = 0;
    const server = await startPagesStaticServer(base, (request) => {
      requestCount += 1;
      if (request.method !== 'GET') nonReadRequests.push(request.method);
      return browserOverride && request.headers['user-agent']?.includes('HeadlessChrome/')
        ? browserOverride
        : serving;
    });
    const siteUrl = `http://127.0.0.1:${server.address().port}${base}`;
    try {
      await verifyDeployedPages({
        siteUrl,
        artifact: previous,
        expectedRevision: revisionA,
        browser,
      });
      serving = next;
      await verifyDeployedPages({ siteUrl, artifact: next, expectedRevision: revisionB, browser });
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
        `Verified local A → B → A recovery across ${previous.size} retained files and rejected revision, route, asset, and browser-only drift for ${base}.`,
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }
} finally {
  await browser.close();
}
