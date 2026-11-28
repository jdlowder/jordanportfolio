import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, open, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyShardReport } from './verify-shard-report.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cache = join(root, '.cache', 'playwright-sharded');
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
const shardCount = 2;
const environment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^PLAYWRIGHT_(BLOB|HTML|JSON|JUNIT)_/i.test(name),
  ),
);

async function playwright(args, logPath, reporterEnv = {}) {
  const log = await open(logPath, 'wx');
  try {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...environment, ...reporterEnv },
      stdio: ['inherit', log.fd, log.fd],
    });
    if (result.error) throw result.error;
    if (result.signal)
      throw new Error(`Playwright was stopped by ${result.signal}. See ${logPath}`);
    return result.status;
  } finally {
    await log.close();
  }
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

async function run() {
  if (process.argv.length !== 2) throw new Error('The sharded command always runs the full suite.');
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache, 'run-'));
  const discovery = join(directory, 'discovery.json');
  const mergedInputs = join(directory, 'blobs');
  const mergedJson = join(directory, 'results.json');
  await mkdir(mergedInputs);
  console.log(`Local shard diagnostics: ${directory}`);

  const test = ['test', '--config=playwright.config.ts', '--forbid-only'];
  const listExit = await playwright(
    [...test, '--list', '--reporter=json', `--output=${join(directory, 'discovery-output')}`],
    join(directory, 'discovery.log'),
    { PLAYWRIGHT_JSON_OUTPUT_FILE: discovery },
  );
  if (listExit !== 0) throw new Error('Playwright discovery failed.');
  const plan = await readJson(discovery);

  const shardExitCodes = [];
  const missing = [];
  for (let index = 1; index <= shardCount; index++) {
    const shard = join(directory, `shard-${index}`);
    const blob = join(shard, 'blob', 'report.zip');
    await mkdir(shard);
    console.log(`Running Chromium shard ${index}/${shardCount}.`);
    const status = await playwright(
      [
        ...test,
        `--shard=${index}/${shardCount}`,
        '--workers=4',
        '--reporter=list,blob',
        `--output=${join(shard, 'artifacts')}`,
      ],
      join(shard, 'playwright.log'),
      { PLAYWRIGHT_BLOB_OUTPUT_FILE: blob },
    );
    shardExitCodes.push(status);
    const info = await stat(blob, { throwIfNoEntry: false });
    if (!info?.isFile() || !info.size) {
      missing.push(index);
      continue;
    }
    await copyFile(blob, join(mergedInputs, `shard-${index}.zip`));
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

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
