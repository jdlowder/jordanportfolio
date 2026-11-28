import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite } from '@playwright/test/reporter';
import type { EvidenceLane } from '../../apps/web/src/features/evidence/reviewed-evidence';

type RunMode = 'chromium' | 'critical';
const lanesByMode: Record<RunMode, Partial<Record<string, EvidenceLane['id']>>> = {
  chromium: { chromium: 'chromium' },
  critical: {
    chromium: 'critical-chromium',
    firefox: 'critical-firefox',
    webkit: 'critical-webkit',
  },
};

export default class ReviewedRunReporter implements Reporter {
  private suite: Suite | undefined;
  private globalError = false;

  constructor(private readonly options: { directory: string; mode: RunMode }) {}

  onBegin(_config: FullConfig, suite: Suite) {
    this.suite = suite;
  }

  onError() {
    this.globalError = true;
  }

  async onEnd(result: FullResult) {
    const lanes: EvidenceLane[] = [];
    let incomplete =
      !this.suite ||
      this.globalError ||
      result.status === 'interrupted' ||
      result.status === 'timedout';
    for (const project of this.suite?.suites ?? []) {
      const name = project.project()?.name;
      const id = name && lanesByMode[this.options.mode][name];
      if (!id) {
        incomplete = true;
        continue;
      }
      const lane: EvidenceLane = { id, passed: 0, failed: 0, flaky: 0, skipped: 0 };
      for (const test of project.allTests()) {
        if (
          test.expectedStatus === 'failed' ||
          test.results.length === 0 ||
          test.results.some(({ status }) => status === 'interrupted')
        ) {
          incomplete = true;
          continue;
        }
        switch (test.outcome()) {
          case 'expected':
            lane.passed += 1;
            break;
          case 'unexpected':
            lane.failed += 1;
            break;
          case 'flaky':
            lane.flaky += 1;
            break;
          case 'skipped':
            lane.skipped += 1;
            break;
        }
      }
      lanes.push(lane);
    }
    const fragment = {
      version: 1,
      kind: this.options.mode,
      revision: process.env.GITHUB_SHA,
      repository: process.env.GITHUB_REPOSITORY,
      runId: process.env.GITHUB_RUN_ID,
      attempt: process.env.GITHUB_RUN_ATTEMPT,
      startedAt: result.startTime.toISOString(),
      completedAt: new Date(result.startTime.getTime() + result.duration).toISOString(),
      result: result.status,
      incomplete,
      lanes: incomplete ? [] : lanes,
    };
    await mkdir(this.options.directory, { recursive: true });
    await writeFile(
      join(this.options.directory, `${this.options.mode}.json`),
      JSON.stringify(fragment),
      { flag: 'wx' },
    );
  }
}
