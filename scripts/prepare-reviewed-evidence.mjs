import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  maxEvidenceLength,
  parseReviewedEvidence,
} from '../apps/web/src/features/evidence/reviewed-evidence.ts';

export const candidateEvidenceFile = 'candidate-reviewed-evidence.json';

const expectedLanes = {
  chromium: ['chromium'],
  critical: ['critical-chromium', 'critical-firefox', 'critical-webkit'],
};

async function readCompletedFragment(directory, kind, stepResult, identity, startedAt, now) {
  if (stepResult !== 'success' && stepResult !== 'failure') return null;
  const path = join(directory, `${kind}.json`);
  try {
    const text = await readFile(path, 'utf8');
    if (text.length > maxEvidenceLength) return null;
    const fragment = JSON.parse(text);
    if (
      fragment.version !== 1 ||
      fragment.kind !== kind ||
      fragment.incomplete !== false ||
      fragment.revision !== identity.revision ||
      fragment.repository !== identity.repository ||
      fragment.runId !== identity.runId ||
      fragment.attempt !== String(identity.attempt) ||
      fragment.startedAt < startedAt ||
      fragment.completedAt > now ||
      !Array.isArray(fragment.lanes) ||
      fragment.lanes.length !== expectedLanes[kind].length ||
      !expectedLanes[kind].every((id) => fragment.lanes.some((lane) => lane?.id === id))
    )
      return null;

    const validated = parseReviewedEvidence({
      version: 1,
      ...identity,
      startedAt: fragment.startedAt,
      completedAt: fragment.completedAt,
      outcome: 'infrastructure-failure',
      lanes: fragment.lanes,
    });
    const hasFailures = validated.lanes.some(({ failed, flaky }) => failed > 0 || flaky > 0);
    if (stepResult === 'success') {
      if (fragment.result !== 'passed' || hasFailures) return null;
    } else if (fragment.result !== 'failed' || !hasFailures) {
      return null;
    }
    return validated;
  } catch {
    return null;
  }
}

export async function prepareEvidence({
  directory,
  identity,
  expectCritical,
  chromiumStep,
  criticalStep,
  reportsDelivered = true,
  requireDiagnostics = true,
  startedAt,
  now,
}) {
  const full = await readCompletedFragment(
    directory,
    'chromium',
    chromiumStep,
    identity,
    startedAt,
    now,
  );
  const reportedCritical = expectCritical
    ? await readCompletedFragment(directory, 'critical', criticalStep, identity, startedAt, now)
    : null;
  const critical =
    full && reportedCritical && reportedCritical.startedAt < full.completedAt
      ? null
      : reportedCritical;
  const complete =
    (!requireDiagnostics || reportsDelivered) && full && (!expectCritical || critical);
  const summary = parseReviewedEvidence({
    version: 1,
    ...identity,
    startedAt: complete ? full.startedAt : startedAt,
    completedAt: complete ? (critical?.completedAt ?? full.completedAt) : now,
    outcome: complete ? 'completed' : 'infrastructure-failure',
    lanes: [...(full?.lanes ?? []), ...(critical?.lanes ?? [])],
  });
  await writeFile(join(directory, candidateEvidenceFile), JSON.stringify(summary, null, 2) + '\n', {
    flag: 'wx',
  });
  return summary;
}

export function evidenceRunMode(env, platform) {
  if (
    platform !== 'linux' ||
    env.GITHUB_ACTIONS !== 'true' ||
    env.GITHUB_SERVER_URL !== 'https://github.com' ||
    env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
    env.GITHUB_REF !== 'refs/heads/main' ||
    env.RUNNER_ENVIRONMENT !== 'github-hosted' ||
    env.RUNNER_OS !== 'Linux' ||
    !env.PLAYWRIGHT_EVIDENCE_DIR ||
    !env.EVIDENCE_STARTED_AT ||
    !['true', 'false'].includes(env.EVIDENCE_EXPECT_CRITICAL)
  )
    return null;

  if (
    env.GITHUB_WORKFLOW === 'Foundation quality' &&
    ['true', 'false'].includes(env.EVIDENCE_REPORTS_DELIVERED)
  )
    return 'foundation';

  if (
    env.GITHUB_WORKFLOW === 'Review execution evidence' &&
    env.GITHUB_REPOSITORY === 'jdlowder/jordanportfolio' &&
    env.GITHUB_WORKFLOW_REF ===
      'jdlowder/jordanportfolio/.github/workflows/reviewed-evidence.yml@refs/heads/main' &&
    env.EVIDENCE_APPROVED_REVISION === env.GITHUB_SHA &&
    /^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? '') &&
    env.EVIDENCE_EXPECT_CRITICAL === 'true'
  )
    return 'aggregate-only';
  return null;
}

async function run() {
  const env = process.env;
  const mode = evidenceRunMode(env, process.platform);
  if (!mode)
    throw new Error('Reviewed evidence preparation requires an authorized manual run on main.');

  await prepareEvidence({
    directory: env.PLAYWRIGHT_EVIDENCE_DIR,
    identity: {
      revision: env.GITHUB_SHA,
      repository: env.GITHUB_REPOSITORY,
      runId: env.GITHUB_RUN_ID,
      attempt: Number(env.GITHUB_RUN_ATTEMPT),
      runner: 'ubuntu-24.04',
    },
    expectCritical: env.EVIDENCE_EXPECT_CRITICAL === 'true',
    chromiumStep: env.EVIDENCE_CHROMIUM_STEP,
    criticalStep: env.EVIDENCE_CRITICAL_STEP,
    reportsDelivered: env.EVIDENCE_REPORTS_DELIVERED === 'true',
    requireDiagnostics: mode === 'foundation',
    startedAt: env.EVIDENCE_STARTED_AT,
    now: new Date().toISOString(),
  });
}

if (process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url)
  await run();
