import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  candidateEvidenceFile,
  evidenceRunMode,
  prepareEvidence,
} from '../../scripts/prepare-reviewed-evidence.mjs';

const identity = {
  revision: '1234567890abcdef1234567890abcdef12345678',
  repository: 'synthetic-owner/portfolio',
  runId: '1200',
  attempt: 3,
  runner: 'ubuntu-24.04',
};
const input = {
  identity,
  startedAt: '2026-11-25T17:00:00.000Z',
  now: '2026-11-25T17:45:00.000Z',
  chromiumStep: 'success',
  criticalStep: 'success',
  expectCritical: true,
};

function lane(id, counts = {}) {
  return { id, passed: 12, failed: 0, flaky: 0, skipped: 0, ...counts };
}

async function temporaryDirectory(t) {
  const path = await mkdtemp(join(tmpdir(), 'portfolio-evidence-test-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

async function writeFragment(directory, kind, options = {}) {
  const fragment = {
    version: 1,
    kind,
    revision: identity.revision,
    repository: identity.repository,
    runId: identity.runId,
    attempt: '3',
    incomplete: false,
    result: 'passed',
    startedAt: kind === 'chromium' ? '2026-11-25T17:10:00.000Z' : '2026-11-25T17:30:00.000Z',
    completedAt: kind === 'chromium' ? '2026-11-25T17:20:00.000Z' : '2026-11-25T17:40:00.000Z',
    lanes:
      kind === 'chromium'
        ? [lane('chromium')]
        : [lane('critical-chromium'), lane('critical-firefox'), lane('critical-webkit')],
    ...options,
  };
  await writeFile(join(directory, `${kind}.json`), JSON.stringify(fragment));
}

test('only identity, verified times and exact per-browser counts reach the candidate', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium', { diagnostics: 'private synthetic report details' });
  await writeFragment(directory, 'critical', {
    lanes: [
      lane('critical-chromium'),
      lane('critical-firefox', { passed: 11, skipped: 1, traces: ['private'] }),
      lane('critical-webkit'),
    ],
  });
  await prepareEvidence({ ...input, directory });
  const saved = JSON.parse(await readFile(join(directory, candidateEvidenceFile), 'utf8'));
  assert.deepEqual(saved, {
    version: 1,
    ...identity,
    startedAt: '2026-11-25T17:10:00.000Z',
    completedAt: '2026-11-25T17:40:00.000Z',
    outcome: 'completed',
    lanes: [
      lane('chromium'),
      lane('critical-chromium'),
      lane('critical-firefox', { passed: 11, skipped: 1 }),
      lane('critical-webkit'),
    ],
  });
});

test('a retry-only result remains flaky when the test step exits unsuccessfully', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium', {
    result: 'failed',
    lanes: [lane('chromium', { passed: 11, flaky: 1 })],
  });
  const summary = await prepareEvidence({
    ...input,
    directory,
    expectCritical: false,
    chromiumStep: 'failure',
  });
  assert.equal(summary.outcome, 'completed');
  assert.deepEqual(summary.lanes, [lane('chromium', { passed: 11, flaky: 1 })]);
});

test('a missing requested matrix preserves the full lane but marks the run incomplete', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium');
  const summary = await prepareEvidence({ ...input, directory, criticalStep: 'skipped' });
  assert.equal(summary.outcome, 'infrastructure-failure');
  assert.deepEqual(summary.lanes, [lane('chromium')]);
  assert.equal(summary.startedAt, input.startedAt);
  assert.equal(summary.completedAt, input.now);
});

test('overlapping fragments cannot make a sequential workflow appear complete', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium');
  await writeFragment(directory, 'critical', {
    startedAt: '2026-11-25T17:15:00.000Z',
    completedAt: '2026-11-25T17:16:00.000Z',
  });
  const summary = await prepareEvidence({ ...input, directory });
  assert.equal(summary.outcome, 'infrastructure-failure');
  assert.deepEqual(summary.lanes, [lane('chromium')]);
  assert.equal(summary.completedAt, input.now);
});

test('a previous attempt summary cannot supply counts to the current attempt', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium', { attempt: '2' });
  const summary = await prepareEvidence({ ...input, directory, expectCritical: false });
  assert.equal(summary.outcome, 'infrastructure-failure');
  assert.deepEqual(summary.lanes, []);
});

test('a passing reporter fragment cannot conceal a failing step', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium');
  const summary = await prepareEvidence({
    ...input,
    directory,
    expectCritical: false,
    chromiumStep: 'failure',
  });
  assert.equal(summary.outcome, 'infrastructure-failure');
  assert.deepEqual(summary.lanes, []);
});

test('completed tests remain visible when their review artifact was not retained', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium');
  const summary = await prepareEvidence({
    ...input,
    directory,
    expectCritical: false,
    reportsDelivered: false,
  });
  assert.equal(summary.outcome, 'infrastructure-failure');
  assert.deepEqual(summary.lanes, [lane('chromium')]);
});

test('the aggregate-only workflow still requires both complete reporter fragments', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium');
  await writeFragment(directory, 'critical');
  const summary = await prepareEvidence({
    ...input,
    directory,
    requireDiagnostics: false,
    reportsDelivered: false,
  });
  assert.equal(summary.outcome, 'completed');
  assert.deepEqual(summary.lanes, [
    lane('chromium'),
    lane('critical-chromium'),
    lane('critical-firefox'),
    lane('critical-webkit'),
  ]);
});

test('aggregate-only mode still marks absent critical evidence as incomplete', async (t) => {
  const directory = await temporaryDirectory(t);
  await writeFragment(directory, 'chromium');
  const summary = await prepareEvidence({
    ...input,
    directory,
    criticalStep: 'skipped',
    requireDiagnostics: false,
    reportsDelivered: false,
  });
  assert.equal(summary.outcome, 'infrastructure-failure');
  assert.deepEqual(summary.lanes, [lane('chromium')]);
});

test('only the approved hosted manual workflow enters aggregate-only evidence mode', () => {
  const authorized = {
    GITHUB_ACTIONS: 'true',
    GITHUB_SERVER_URL: 'https://github.com',
    GITHUB_WORKFLOW: 'Review execution evidence',
    GITHUB_WORKFLOW_REF:
      'jdlowder/jordanportfolio/.github/workflows/reviewed-evidence.yml@refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_REPOSITORY: 'jdlowder/jordanportfolio',
    GITHUB_SHA: identity.revision,
    RUNNER_ENVIRONMENT: 'github-hosted',
    RUNNER_OS: 'Linux',
    PLAYWRIGHT_EVIDENCE_DIR: '.cache/evidence-1200-3',
    EVIDENCE_STARTED_AT: input.startedAt,
    EVIDENCE_EXPECT_CRITICAL: 'true',
    EVIDENCE_APPROVED_REVISION: identity.revision,
  };
  assert.equal(evidenceRunMode(authorized, 'linux'), 'aggregate-only');
  for (const forbidden of [
    { GITHUB_REPOSITORY: 'someone-else/jordanportfolio' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_EVENT_NAME: 'push' },
    { GITHUB_REF: 'refs/heads/topic' },
    {
      GITHUB_WORKFLOW_REF: authorized.GITHUB_WORKFLOW_REF.replace(
        'reviewed-evidence.yml',
        'quality.yml',
      ),
    },
    { EVIDENCE_APPROVED_REVISION: '' },
    { EVIDENCE_APPROVED_REVISION: 'a'.repeat(40) },
    { GITHUB_SHA: 'short', EVIDENCE_APPROVED_REVISION: 'short' },
    { EVIDENCE_EXPECT_CRITICAL: 'false' },
    { RUNNER_ENVIRONMENT: 'self-hosted' },
  ]) {
    assert.equal(evidenceRunMode({ ...authorized, ...forbidden }, 'linux'), null);
  }
  assert.equal(evidenceRunMode(authorized, 'win32'), null);
  assert.equal(
    evidenceRunMode({ ...authorized, GITHUB_WORKFLOW: 'Foundation quality' }, 'linux'),
    null,
  );
  assert.equal(
    evidenceRunMode(
      { ...authorized, GITHUB_WORKFLOW: 'Foundation quality', EVIDENCE_REPORTS_DELIVERED: 'false' },
      'linux',
    ),
    'foundation',
  );
});
