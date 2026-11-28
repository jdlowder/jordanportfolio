export const reviewedEvidenceFile = 'reviewed-evidence.json';
export const maxEvidenceLength = 12_000;
export const evidenceLanes = {
  chromium: 'Full regression · Chromium',
  'critical-chromium': 'Critical checks · Chromium',
  'critical-firefox': 'Critical checks · Firefox',
  'critical-webkit': 'Critical checks · WebKit',
} as const;

const evidenceLifetimeMs = 14 * 24 * 60 * 60 * 1_000;

export type EvidenceLane = {
  id: keyof typeof evidenceLanes;
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
};

export type ReviewedEvidence = {
  version: 1;
  revision: string;
  repository: string;
  runId: string;
  attempt: number;
  runner: 'ubuntu-24.04';
  startedAt: string;
  completedAt: string;
  outcome: 'completed' | 'infrastructure-failure';
  lanes: EvidenceLane[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRevision(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
}

function isUtcTime(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))
    return false;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) && time.toISOString() === value;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100_000;
}

function isLaneId(value: unknown): value is EvidenceLane['id'] {
  return typeof value === 'string' && Object.hasOwn(evidenceLanes, value);
}

function parseLane(value: unknown): EvidenceLane {
  if (!isRecord(value)) throw new Error('Invalid evidence lane');
  const { id, passed, failed, flaky, skipped } = value;
  if (
    !isLaneId(id) ||
    !isCount(passed) ||
    !isCount(failed) ||
    !isCount(flaky) ||
    !isCount(skipped) ||
    passed + failed + flaky + skipped === 0
  ) {
    throw new Error('Invalid evidence counts');
  }
  return { id, passed, failed, flaky, skipped };
}

export function parseReviewedEvidence(value: unknown): ReviewedEvidence {
  if (!isRecord(value)) throw new Error('Invalid evidence summary');
  const {
    version,
    revision,
    repository,
    runId,
    attempt,
    runner,
    startedAt,
    completedAt,
    outcome,
    lanes,
  } = value;
  if (
    version !== 1 ||
    !isRevision(revision) ||
    typeof repository !== 'string' ||
    !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9_.-]{1,100}$/i.test(repository) ||
    repository.endsWith('/.') ||
    repository.endsWith('/..') ||
    typeof runId !== 'string' ||
    !/^[1-9]\d{0,19}$/.test(runId) ||
    !isCount(attempt) ||
    attempt === 0 ||
    runner !== 'ubuntu-24.04' ||
    !isUtcTime(startedAt) ||
    !isUtcTime(completedAt) ||
    startedAt > completedAt ||
    (outcome !== 'completed' && outcome !== 'infrastructure-failure') ||
    !Array.isArray(lanes) ||
    lanes.length > Object.keys(evidenceLanes).length
  )
    throw new Error('Invalid evidence metadata');

  const parsedLanes = lanes.map(parseLane);
  const ids = new Set(parsedLanes.map(({ id }) => id));
  if (ids.size !== parsedLanes.length) throw new Error('Duplicate evidence lane');
  if (outcome === 'completed' && (!ids.has('chromium') || (ids.size !== 1 && ids.size !== 4))) {
    throw new Error('Incomplete evidence lanes');
  }
  return {
    version,
    revision,
    repository,
    runId,
    attempt,
    runner,
    startedAt,
    completedAt,
    outcome,
    lanes: parsedLanes,
  };
}

export function readReleaseRevision(value: unknown, base: string): string | null {
  if (!isRecord(value) || value.version !== 1 || value.base !== base || !isRevision(value.revision))
    return null;
  return value.revision;
}

export function nextEvidenceStatusChange(
  evidence: ReviewedEvidence,
  revision: string,
  now: number,
) {
  const completed = Date.parse(evidence.completedAt);
  if (now < completed) return completed;
  const expiry = completed + evidenceLifetimeMs;
  return evidence.revision === revision && now < expiry ? expiry : null;
}

export function evidenceStatus(evidence: ReviewedEvidence, revision: string, now: number) {
  const completed = Date.parse(evidence.completedAt);
  if (completed > now) return 'Run date unavailable';
  if (evidence.revision !== revision) return 'Run revision differs from this build';
  if (now >= completed + evidenceLifetimeMs) return 'Run results are out of date';
  if (evidence.outcome === 'infrastructure-failure') return 'Run evidence is incomplete';
  if (evidence.lanes.some(({ failed }) => failed > 0)) return 'Checks failed';
  if (evidence.lanes.some(({ flaky }) => flaky > 0)) return 'Flaky checks reported';
  if (evidence.lanes.every(({ passed }) => passed === 0)) return 'No checks ran';
  if (evidence.lanes.some(({ skipped }) => skipped > 0)) return 'Checks completed with skips';
  return 'Checks passed';
}
