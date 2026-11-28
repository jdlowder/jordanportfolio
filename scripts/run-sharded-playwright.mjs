import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, open, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { verifyShardReport } from './verify-shard-report.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cache = join(root, '.cache', 'playwright-sharded');
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
const configFile = join(root, 'apps', 'web', 'vite.config.ts');
const shardCount = 2;
const environment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^PLAYWRIGHT_(?:(?:BLOB|HTML|JSON|JUNIT)_|SHARD_PREVIEW_PORT$)/i.test(name),
  ),
);

async function playwright(args, logPath, reporterEnv = {}) {
  const log = await open(logPath, 'wx');
  try {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...environment, ...reporterEnv },
      stdio: ['inherit', log.fd, log.fd],
    });
    const [status, signal] = await once(child, 'close');
    if (signal) throw new Error(`Playwright was stopped by ${signal}. See ${logPath}`);
    return status;
  } finally {
    await log.close();
  }
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

async function verifyRun(directory, previewEnv) {
  const discovery = join(directory, 'discovery.json');
  const mergedInputs = join(directory, 'blobs');
  const mergedJson = join(directory, 'results.json');
  await mkdir(mergedInputs);

  const test = ['test', '--config=playwright.sharded.config.ts', '--forbid-only'];
  const listExit = await playwright(
    [...test, '--list', '--reporter=json', `--output=${join(directory, 'discovery-output')}`],
    join(directory, 'discovery.log'),
    { ...previewEnv, PLAYWRIGHT_JSON_OUTPUT_FILE: discovery },
  );
  if (listExit !== 0) throw new Error('Playwright discovery failed.');
  const plan = await readJson(discovery);

  console.log(`Running ${shardCount} Chromium shards concurrently.`);
  const shards = await Promise.allSettled(
    Array.from({ length: shardCount }, async (_, offset) => {
      const index = offset + 1;
      const shard = join(directory, `shard-${index}`);
      const blob = join(shard, 'blob', 'report.zip');
      await mkdir(shard);
      const status = await playwright(
        [
          ...test,
          `--shard=${index}/${shardCount}`,
          '--workers=4',
          '--reporter=list,blob',
          `--output=${join(shard, 'artifacts')}`,
        ],
        join(shard, 'playwright.log'),
        { ...previewEnv, PLAYWRIGHT_BLOB_OUTPUT_FILE: blob },
      );
      const info = await stat(blob, { throwIfNoEntry: false });
      const hasBlob = Boolean(info?.isFile() && info.size);
      if (hasBlob) await copyFile(blob, join(mergedInputs, `shard-${index}.zip`));
      return { index, status, hasBlob };
    }),
  );

  const shardExitCodes = [];
  const missing = [];
  for (const shard of shards) {
    if (shard.status === 'rejected') throw shard.reason;
    const { index, status, hasBlob } = shard.value;
    shardExitCodes.push(status);
    if (!hasBlob) missing.push(index);
  }
  if (missing.length) {
    throw new Error(
      `Missing Playwright blob for shard(s) ${missing.join(', ')}. See shard diagnostics.`,
    );
  }

  const mergeExit = await playwright(
    ['merge-reports', '--reporter=html,junit,json', mergedInputs],
    join(directory, 'merge.log'),
    {
      PLAYWRIGHT_HTML_OUTPUT_DIR: join(directory, 'html'),
      PLAYWRIGHT_HTML_OPEN: 'never',
      PLAYWRIGHT_JUNIT_OUTPUT_FILE: join(directory, 'results.xml'),
      PLAYWRIGHT_JSON_OUTPUT_FILE: mergedJson,
    },
  );
  if (mergeExit !== 0) throw new Error(`Playwright report merge exited with ${mergeExit}.`);
  for (const file of [join(directory, 'html', 'index.html'), join(directory, 'results.xml')]) {
    const report = await stat(file, { throwIfNoEntry: false });
    if (!report?.isFile() || !report.size)
      throw new Error(`Missing merged Playwright report: ${file}`);
  }
  if (shardExitCodes.some((status) => status !== 0)) {
    throw new Error(
      `A Playwright shard failed (exit codes: ${shardExitCodes.join(', ')}). See merged diagnostics.`,
    );
  }
  const { passed, skipped } = verifyShardReport(plan, await readJson(mergedJson));
  console.log(`Verified complete sharded run: ${passed} passed, ${skipped} planned skips.`);
}

async function run() {
  if (process.argv.length !== 2) throw new Error('The sharded command always runs the full suite.');
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache, 'run-'));
  const outDir = join(directory, 'preview-app');
  console.log(`Local shard diagnostics: ${directory}`);
  await build({ configFile, build: { outDir, emptyOutDir: true } });
  const server = await preview({
    configFile,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false },
  });
  try {
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Missing sharded preview port.');
    console.log(`Sharded preview listening on 127.0.0.1:${address.port}.`);
    await verifyRun(directory, { PLAYWRIGHT_SHARD_PREVIEW_PORT: String(address.port) });
  } finally {
    await server.close();
  }
}

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
