import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyShardReport } from '../../scripts/verify-shard-report.mjs';

function spec(id, overrides = {}) {
  return {
    id,
    file: 'menu.spec.ts',
    line: 8,
    title: id,
    tests: [
      {
        projectName: 'chromium',
        expectedStatus: 'passed',
        status: 'expected',
        results: [{ status: 'passed', retry: 0 }],
        ...overrides,
      },
    ],
  };
}

function report(...specs) {
  return { suites: [{ specs: [], suites: [{ specs }] }], errors: [] };
}

test('complete reports may reorder cases and include a planned skip', () => {
  const skip = spec('excluded', {
    expectedStatus: 'skipped',
    status: 'skipped',
    results: [],
  });
  const plan = report(
    spec('one', { projectId: 'chromium', results: [] }),
    spec('two', { projectId: 'chromium', results: [] }),
    skip,
  );
  const completedSkip = spec('excluded', {
    expectedStatus: 'skipped',
    status: 'skipped',
    results: [{ status: 'skipped', retry: 0 }],
  });
  const merged = report(spec('two'), completedSkip, spec('one'));
  assert.deepEqual(verifyShardReport(plan, merged), { passed: 2, skipped: 1 });
});

test('a clean-looking partial shard report is rejected', () => {
  assert.throws(
    () => verifyShardReport(report(spec('one'), spec('two')), report(spec('one'))),
    /Missing planned Playwright result: .*two/,
  );
});

test('a duplicate or an unexpected identity cannot stand in for planned coverage', () => {
  const plan = report(spec('one'));
  assert.throws(
    () => verifyShardReport(plan, report(spec('one'), spec('one'))),
    /Duplicate Playwright result/,
  );
  assert.throws(
    () => verifyShardReport(plan, report(spec('one'), spec('other'))),
    /Unexpected Playwright result: .*other/,
  );
});

test('retry passes and unplanned skips do not count as clean results', () => {
  const plan = report(spec('one'));
  const flaky = spec('one', {
    status: 'flaky',
    results: [
      { status: 'failed', retry: 0 },
      { status: 'passed', retry: 1 },
    ],
  });
  const skipped = spec('one', { status: 'skipped', results: [] });
  const changedExpectation = spec('one', { expectedStatus: 'failed' });
  for (const result of [flaky, skipped, changedExpectation]) {
    assert.throws(
      () => verifyShardReport(plan, report(result)),
      /not a clean pass or planned skip/,
    );
  }
});

test('a skip must have the same planned expectation and no non-skipped attempts', () => {
  const skip = spec('one', { expectedStatus: 'skipped', status: 'skipped', results: [] });
  const observed = spec('one', {
    expectedStatus: 'skipped',
    status: 'skipped',
    results: [{ status: 'failed', retry: 0 }],
  });
  assert.throws(
    () => verifyShardReport(report(skip), report(observed)),
    /not a clean pass or planned skip/,
  );
});

test('a lone retry result cannot stand in for an initial attempt', () => {
  const plan = report(spec('one', { results: [] }));
  const retryOnly = report(spec('one', { results: [{ status: 'passed', retry: 1 }] }));
  assert.throws(() => verifyShardReport(plan, retryOnly), /not a clean pass or planned skip/);

  const skip = spec('one', { expectedStatus: 'skipped', status: 'skipped', results: [] });
  const skippedRetry = report(
    spec('one', {
      expectedStatus: 'skipped',
      status: 'skipped',
      results: [{ status: 'skipped', retry: 1 }],
    }),
  );
  assert.throws(
    () => verifyShardReport(report(skip), skippedRetry),
    /not a clean pass or planned skip/,
  );
});

test('an actual result must include attempt data in the reporter format', () => {
  const plan = report(spec('one'));
  for (const results of [undefined, [{ status: 'passed' }]]) {
    assert.throws(
      () => verifyShardReport(plan, report(spec('one', { results }))),
      /not a clean pass or planned skip/,
    );
  }
});

test('runner errors prevent a clean result even when every case appears', () => {
  const plan = report(spec('one'));
  const broken = { ...report(spec('one')), errors: [{ message: 'Server cleanup failed' }] };
  assert.throws(() => verifyShardReport(plan, broken), /runner errors/);
});
