import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testDir: './tests/review-browser',
  webServer: undefined,
  outputDir: '.cache/playwright-review/artifacts',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: '.cache/playwright-review/html' }],
    ['junit', { outputFile: '.cache/playwright-review/results.xml' }],
  ],
});
