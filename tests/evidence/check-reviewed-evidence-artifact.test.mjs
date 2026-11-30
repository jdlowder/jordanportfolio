import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  selectEvidenceArtifact,
  verifyEvidenceArtifact,
} from '../../scripts/check-reviewed-evidence-artifact.mjs';
import { candidateEvidenceFile } from '../../scripts/prepare-reviewed-evidence.mjs';

const revision = 'a'.repeat(40);
const repo = 'jdlowder/jordanportfolio';
const selection = { artifactId: '123', digest: 'a'.repeat(64), revision, repo };
const artifact = {
  id: 123,
  name: 'candidate-evidence-456-2',
  expired: false,
  size_in_bytes: 444,
  workflow_run: {
    id: 456,
    repository_id: 789,
    head_repository_id: 789,
    head_sha: revision,
    head_branch: 'main',
  },
};
const attempt = {
  id: 456,
  run_attempt: 2,
  head_sha: revision,
  head_branch: 'main',
  event: 'workflow_dispatch',
  repository: { full_name: repo },
  head_repository: { full_name: repo },
  path: '.github/workflows/reviewed-evidence.yml',
  status: 'completed',
  conclusion: 'success',
};
const summary = {
  version: 1,
  revision,
  repository: repo,
  runId: '456',
  attempt: 2,
  runner: 'ubuntu-24.04',
  startedAt: '2026-11-25T17:10:00.000Z',
  completedAt: '2026-11-25T17:40:00.000Z',
  outcome: 'completed',
  lanes: ['chromium', 'critical-chromium', 'critical-firefox', 'critical-webkit'].map((id) => ({
    id,
    passed: 12,
    failed: 0,
    flaky: 0,
    skipped: 0,
  })),
};

test('a release without evidence makes no API request and partial or invalid choices fail closed', async () => {
  const unexpectedRequest = () => assert.fail('GitHub metadata should not be requested.');
  assert.equal(
    await selectEvidenceArtifact({ ...selection, artifactId: '', digest: '' }, unexpectedRequest),
    null,
  );
  for (const override of [
    { artifactId: '' },
    { digest: '' },
    { artifactId: '123,456' },
    { repo: 'another/portfolio' },
  ]) {
    await assert.rejects(
      selectEvidenceArtifact({ ...selection, ...override }, unexpectedRequest),
      /approved artifact ID/,
    );
  }
});

test('only the selected artifact and its exact eligible attempt can be downloaded', async () => {
  const requests = [];
  const result = await selectEvidenceArtifact(selection, async (path) => {
    requests.push(path);
    return path === 'artifacts/123' ? artifact : attempt;
  });
  assert.deepEqual(requests, ['artifacts/123', 'runs/456/attempts/2']);
  assert.deepEqual(result, { runId: '456', attempt: 2, conclusion: 'success' });
  for (const override of [
    { expired: true },
    { size_in_bytes: 32_769 },
    { name: 'logs-456' },
    { workflow_run: { ...artifact.workflow_run, head_sha: 'b'.repeat(40) } },
  ]) {
    await assert.rejects(
      selectEvidenceArtifact(selection, async () => ({ ...artifact, ...override })),
      /does not match the release/,
    );
  }
  for (const override of [
    { run_attempt: 1 },
    { status: 'in_progress' },
    { event: 'push' },
    { path: '.github/workflows/quality.yml' },
    { head_repository: { full_name: 'fork/portfolio' } },
  ]) {
    await assert.rejects(
      selectEvidenceArtifact(selection, async (path) =>
        path === 'artifacts/123' ? artifact : { ...attempt, ...override },
      ),
      /not from an eligible evidence run attempt/,
    );
  }
});

test('only the exact reviewed bytes for the selected attempt pass file intake', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'pages-evidence-artifact-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, candidateEvidenceFile);
  const scope = { revision, runId: '456', attempt: 2, conclusion: 'success' };
  async function save(value) {
    const bytes = JSON.stringify(value) + '\n';
    await writeFile(file, bytes);
    return createHash('sha256').update(bytes).digest('hex');
  }

  const digest = await save(summary);
  await verifyEvidenceArtifact(directory, { ...scope, digest });
  await assert.rejects(
    verifyEvidenceArtifact(directory, { ...scope, digest: 'b'.repeat(64) }),
    /approved SHA-256/,
  );
  await assert.rejects(
    verifyEvidenceArtifact(directory, { ...scope, digest, attempt: 1 }),
    /selected attempt/,
  );
  await assert.rejects(
    verifyEvidenceArtifact(directory, { ...scope, digest, conclusion: 'failure' }),
    /hosted run outcome/,
  );

  const partialDigest = await save({ ...summary, lanes: [summary.lanes[0]] });
  await assert.rejects(
    verifyEvidenceArtifact(directory, { ...scope, digest: partialDigest }),
    /selected attempt/,
  );
  const failedDigest = await save({ ...summary, outcome: 'infrastructure-failure', lanes: [] });
  await verifyEvidenceArtifact(directory, {
    ...scope,
    digest: failedDigest,
    conclusion: 'failure',
  });

  const extraFieldDigest = await save({ ...summary, privateMarker: 'synthetic private field' });
  await assert.rejects(
    verifyEvidenceArtifact(directory, { ...scope, digest: extraFieldDigest }),
    /contains unapproved fields/,
  );
  const malformed = Buffer.from('synthetic private marker');
  await writeFile(file, malformed);
  await assert.rejects(
    verifyEvidenceArtifact(directory, {
      ...scope,
      digest: createHash('sha256').update(malformed).digest('hex'),
    }),
    { message: 'The candidate summary must be valid UTF-8 JSON matching its schema.' },
  );
  await writeFile(join(directory, 'trace.zip'), 'synthetic unexpected file');
  await assert.rejects(
    verifyEvidenceArtifact(directory, { ...scope, digest: failedDigest }),
    /only the candidate summary/,
  );
});
