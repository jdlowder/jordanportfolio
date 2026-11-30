import { createHash } from 'node:crypto';
import { appendFile, lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  maxEvidenceLength,
  parseReviewedEvidence,
} from '../apps/web/src/features/evidence/reviewed-evidence.ts';
import { candidateEvidenceFile } from './prepare-reviewed-evidence.mjs';

const repository = 'jdlowder/jordanportfolio';
const workflowPath = '.github/workflows/reviewed-evidence.yml';
const positiveId = /^[1-9]\d{0,19}$/;
const maxArchiveBytes = 32_768;

export async function selectEvidenceArtifact({ artifactId, digest, revision, repo }, getMetadata) {
  if (!artifactId && !digest) return null;
  if (
    !positiveId.test(artifactId) ||
    !Number.isSafeInteger(Number(artifactId)) ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !/^[a-f0-9]{40}$/.test(revision) ||
    repo !== repository
  ) {
    throw new Error('Supply an approved artifact ID and lowercase SHA-256 for this repository.');
  }

  const artifact = await getMetadata(`artifacts/${artifactId}`);
  const source = artifact?.workflow_run;
  const runId = String(source?.id);
  const attempt = /^candidate-evidence-([1-9]\d{0,19})-([1-9]\d{0,4})$/.exec(artifact?.name ?? '');
  if (
    !Number.isSafeInteger(artifact?.id) ||
    String(artifact?.id) !== artifactId ||
    artifact.expired !== false ||
    !Number.isSafeInteger(artifact.size_in_bytes) ||
    artifact.size_in_bytes < 1 ||
    artifact.size_in_bytes > maxArchiveBytes ||
    attempt?.[1] !== runId ||
    !Number.isSafeInteger(source?.id) ||
    source?.head_sha !== revision ||
    source.head_branch !== 'main' ||
    !Number.isSafeInteger(source.repository_id) ||
    source.repository_id !== source.head_repository_id
  ) {
    throw new Error('The selected evidence artifact does not match the release.');
  }

  const attemptNumber = Number(attempt[2]);
  const run = await getMetadata(`runs/${runId}/attempts/${attemptNumber}`);
  if (
    String(run?.id) !== runId ||
    run.run_attempt !== attemptNumber ||
    run.head_sha !== revision ||
    run.head_branch !== 'main' ||
    run.event !== 'workflow_dispatch' ||
    run.repository?.full_name !== repository ||
    run.head_repository?.full_name !== repository ||
    ![workflowPath, `${workflowPath}@main`, `${workflowPath}@refs/heads/main`].includes(run.path) ||
    run.status !== 'completed' ||
    !['success', 'failure'].includes(run.conclusion)
  ) {
    throw new Error('The selected artifact is not from an eligible evidence run attempt.');
  }
  return { runId, attempt: attemptNumber, conclusion: run.conclusion };
}

export async function verifyEvidenceArtifact(
  directory,
  { digest, revision, runId, attempt, conclusion },
) {
  const entries = await readdir(directory, { withFileTypes: true });
  if (entries.length !== 1 || entries[0].name !== candidateEvidenceFile || !entries[0].isFile()) {
    throw new Error('The evidence artifact must contain only the candidate summary.');
  }
  const file = join(directory, candidateEvidenceFile);
  if ((await lstat(file)).size > maxEvidenceLength) {
    throw new Error('The candidate summary exceeds the size limit.');
  }
  const bytes = await readFile(file);
  if (bytes.length > maxEvidenceLength)
    throw new Error('The candidate summary exceeds the size limit.');
  if (createHash('sha256').update(bytes).digest('hex') !== digest) {
    throw new Error('The candidate summary does not match the approved SHA-256.');
  }
  let input;
  let summary;
  try {
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    summary = parseReviewedEvidence(input);
  } catch {
    throw new Error('The candidate summary must be valid UTF-8 JSON matching its schema.');
  }
  if (!isDeepStrictEqual(input, summary))
    throw new Error('The candidate summary contains unapproved fields.');
  if (
    summary.revision !== revision ||
    summary.repository !== repository ||
    summary.runId !== runId ||
    summary.attempt !== attempt ||
    (summary.outcome === 'completed' && summary.lanes.length !== 4)
  ) {
    throw new Error('The candidate summary does not match the selected attempt.');
  }
  const unsuccessful =
    summary.outcome === 'infrastructure-failure' ||
    summary.lanes.some(({ failed, flaky }) => failed || flaky);
  if ((unsuccessful ? 'failure' : 'success') !== conclusion) {
    throw new Error('The candidate summary disagrees with the hosted run outcome.');
  }
}

async function run() {
  const env = process.env;
  const digest = env.EVIDENCE_SHA256 ?? '';
  const revision = env.GITHUB_SHA ?? '';
  if (process.argv[2] === 'select') {
    const selection = await selectEvidenceArtifact(
      { artifactId: env.EVIDENCE_ARTIFACT_ID ?? '', digest, revision, repo: env.GITHUB_REPOSITORY },
      async (path) => {
        const response = await fetch(`https://api.github.com/repos/${repository}/actions/${path}`, {
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${env.EVIDENCE_READ_TOKEN}`,
            'X-GitHub-Api-Version': '2022-11-28',
          },
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`GitHub evidence metadata request returned HTTP ${response.status}.`);
        }
        return response.json();
      },
    );
    if (selection)
      await appendFile(
        env.GITHUB_OUTPUT,
        `run_id=${selection.runId}\nattempt=${selection.attempt}\nconclusion=${selection.conclusion}\n`,
      );
    return;
  }
  if (process.argv[2] !== 'verify')
    throw new Error('Use select or verify for the evidence artifact.');
  await verifyEvidenceArtifact(join(env.RUNNER_TEMP, 'reviewed-pages-evidence'), {
    digest,
    revision,
    runId: env.EVIDENCE_RUN_ID,
    attempt: Number(env.EVIDENCE_ATTEMPT),
    conclusion: env.EVIDENCE_CONCLUSION,
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await run();
