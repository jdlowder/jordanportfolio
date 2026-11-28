import { defineConfig, devices } from '@playwright/test';
import base, { evidenceReporter } from './playwright.config';

export default defineConfig(base, {
  grep: /@critical\b/,
  outputDir: '.cache/playwright-critical/artifacts',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: '.cache/playwright-critical/html' }],
    ['junit', { outputFile: '.cache/playwright-critical/results.xml' }],
    ...evidenceReporter('critical'),
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
