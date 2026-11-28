import { release } from 'node:os';
import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const runner = 'win32-x64-10.0.26300';
const currentRunner = `${process.platform}-${process.arch}-${release()}`;
if (currentRunner !== runner) {
  throw new Error(`Visual references require ${runner}. Current runner: ${currentRunner}.`);
}

export default defineConfig(base, {
  testDir: './tests/visual',
  outputDir: '.cache/playwright-visual/artifacts',
  snapshotPathTemplate: `{testDir}/snapshots/${runner}/{arg}{ext}`,
  updateSnapshots: 'none',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: '.cache/playwright-visual/html' }],
    ['junit', { outputFile: '.cache/playwright-visual/results.xml' }],
  ],
  expect: { toHaveScreenshot: { threshold: 0, maxDiffPixels: 0 } },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], deviceScaleFactor: 1, reducedMotion: 'reduce' },
    },
  ],
});
