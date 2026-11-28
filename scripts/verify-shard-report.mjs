function testEntries(report) {
  if (!Array.isArray(report?.suites) || !Array.isArray(report.errors) || report.errors.length) {
    throw new Error('Playwright report is missing suite data or contains runner errors.');
  }
  const tests = new Map();
  function visit(suite) {
    for (const spec of suite.specs) {
      for (const test of spec.tests) {
        // Playwright's merge supplies the project name, while discovery also has a project ID.
        if (
          typeof spec.id !== 'string' ||
          !spec.id ||
          typeof test.projectName !== 'string' ||
          !test.projectName
        ) {
          throw new Error('Missing Playwright test identity.');
        }
        const key = JSON.stringify([spec.id, test.projectName]);
        const label = `${test.projectName} • ${spec.file}:${spec.line} • ${spec.title}`;
        if (tests.has(key)) throw new Error(`Duplicate Playwright result: ${label}`);
        tests.set(key, { test, label });
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  }
  for (const suite of report.suites) visit(suite);
  if (!tests.size) throw new Error('Playwright report contains no tests.');
  return tests;
}

export function verifyShardReport(discovery, report) {
  const planned = testEntries(discovery);
  const actual = testEntries(report);
  const summary = { passed: 0, skipped: 0 };

  for (const [key, { test, label }] of planned) {
    const entry = actual.get(key);
    if (!entry) throw new Error(`Missing planned Playwright result: ${label}`);
    const result = entry.test;
    const sameExpectation = result.expectedStatus === test.expectedStatus;
    const attempts = result.results;
    const hasAttempts = Array.isArray(attempts);
    const firstAttempt =
      hasAttempts && attempts.length === 1 && attempts[0]?.retry === 0
        ? attempts[0].status
        : undefined;
    if (
      sameExpectation &&
      test.expectedStatus === 'skipped' &&
      result.status === 'skipped' &&
      hasAttempts &&
      (attempts.length === 0 || firstAttempt === 'skipped')
    ) {
      summary.skipped++;
    } else if (
      sameExpectation &&
      test.expectedStatus === 'passed' &&
      result.status === 'expected' &&
      firstAttempt === 'passed'
    ) {
      summary.passed++;
    } else {
      throw new Error(`Playwright result is not a clean pass or planned skip: ${label}`);
    }
    actual.delete(key);
  }
  if (actual.size) {
    throw new Error(`Unexpected Playwright result: ${actual.values().next().value.label}`);
  }
  return summary;
}
