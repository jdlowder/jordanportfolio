import { spawnSync } from 'node:child_process';

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run these checks with npm run check.');

for (const script of [
  'format:check',
  'lint',
  'typecheck',
  'test:api',
  'test:evidence',
  'test:shard-report',
  'test:pages:inventory',
]) {
  const result = spawnSync(process.execPath, [npmCli, 'run', script], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
