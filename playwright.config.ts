import { defineConfig, devices } from '@playwright/test';
import type { ReporterDescription } from '@playwright/test';

export function evidenceReporter(mode: 'chromium' | 'critical'): ReporterDescription[] {
  const directory = process.env.PLAYWRIGHT_EVIDENCE_DIR;
  return directory ? [['./tests/reporters/reviewed-run-reporter.ts', { directory, mode }]] : [];
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  failOnFlakyTests: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'test-results/results.xml' }],
    ...evidenceReporter('chromium'),
  ],
  use: {
    baseURL: 'http://127.0.0.1:4175',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run preview:test',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
