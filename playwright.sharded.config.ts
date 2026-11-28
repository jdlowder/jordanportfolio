import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const port = process.env.PLAYWRIGHT_SHARD_PREVIEW_PORT;
if (!port || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65_535) {
  throw new Error('Missing or invalid sharded preview port. Run npm run test:e2e:sharded.');
}

export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: `http://127.0.0.1:${port}` },
  webServer: undefined,
});
