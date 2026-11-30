import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseResources } from '../../apps/web/src/features/resources/resource-model.ts';
import {
  pageDocuments,
  renderPageDocument,
  verifyPagesInventory,
  verifyPublicInventory,
} from '../../scripts/pages-inventory.mjs';

const publicSource = fileURLToPath(new URL('../../apps/web/public/', import.meta.url));
const base = '/portfolio-check/';
const template = `<title>Synthetic title</title><meta name="description" content="Synthetic description" /><script type="module" src="${base}assets/index-abc123.js"></script><link rel="stylesheet" href="${base}assets/index-def456.css">`;

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-pages-inventory-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await cp(publicSource, directory, { recursive: true });
  return directory;
}

async function artifactFixture(t) {
  const directory = await fixture(t);
  const rows = parseResources(
    JSON.parse(await readFile(join(directory, 'data/resources-v1.json'), 'utf8')),
  );
  for (const [relativePath, metadata] of pageDocuments(rows)) {
    const path = join(directory, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, renderPageDocument(template, metadata));
  }
  await mkdir(join(directory, 'assets'));
  for (const path of ['assets/index-abc123.js', 'assets/index-def456.css', 'release.json']) {
    await writeFile(join(directory, path), 'synthetic file');
  }
  return directory;
}

test('source preflight rejects an unlisted diagnostic without opening its contents', async (t) => {
  const directory = await fixture(t);
  await verifyPublicInventory(directory);
  await writeFile(join(directory, 'diagnostic.zip'), 'synthetic diagnostic');
  await assert.rejects(verifyPublicInventory(directory), /Unexpected \["diagnostic\.zip"\]/);
});

test('the emitted inventory rejects additional hashed-looking bundles', async (t) => {
  const directory = await artifactFixture(t);
  await verifyPagesInventory(directory, base, false);
  await writeFile(join(directory, 'assets/index-unreferenced.js'), 'synthetic script');
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Unexpected \["assets\/index-unreferenced\.js"\]/,
  );
});

test('a missing standalone worker fails candidate verification', async (t) => {
  const directory = await artifactFixture(t);
  await rm(join(directory, 'lab/network/offline-guide/worker.js'));
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Missing \["lab\/network\/offline-guide\/worker\.js"\]/,
  );
});

test('a candidate cannot authorize its own added detail route', async (t) => {
  const directory = await artifactFixture(t);
  const fixturePath = join(directory, 'data/resources-v1.json');
  const fixtureData = JSON.parse(await readFile(fixturePath, 'utf8'));
  fixtureData.resources.push({
    id: 'R-999',
    title: 'Synthetic marker',
    category: 'Browser',
    minutes: 1,
  });
  await writeFile(fixturePath, JSON.stringify(fixtureData));
  const additionalRoute = join(directory, 'lab/browser/resource-detail/R-999');
  await mkdir(additionalRoute, { recursive: true });
  await writeFile(join(additionalRoute, 'index.html'), 'synthetic extra detail');
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Unexpected \["lab\/browser\/resource-detail\/R-999\/index\.html"\]/,
  );
});

test('a known public filename cannot replace the reviewed source bytes', async (t) => {
  const directory = await artifactFixture(t);
  await writeFile(
    join(directory, 'lab/network/offline-guide/worker.js'),
    '// Synthetic replacement',
  );
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Pages public file differs.*offline-guide\/worker\.js/,
  );
});

test('a detail page pointing at a stale script fails even when the file inventory matches', async (t) => {
  const directory = await artifactFixture(t);
  const detail = join(directory, 'lab/browser/resource-detail/R-001/index.html');
  const source = await readFile(detail, 'utf8');
  await writeFile(detail, source.replace('index-abc123.js', 'index-stale.js'));
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Pages document differs.*lab\/browser\/resource-detail\/R-001\/index\.html/,
  );
});

test('the home document must match the source metadata instead of supplying its own', async (t) => {
  const directory = await artifactFixture(t);
  const index = join(directory, 'index.html');
  const source = await readFile(index, 'utf8');
  await writeFile(index, source.replace(/<title>[^<]+<\/title>/, '<title>Incorrect title</title>'));
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Pages document differs.*index\.html/,
  );
});

test('a reviewed evidence file is permitted only when explicitly expected', async (t) => {
  const directory = await artifactFixture(t);
  await writeFile(join(directory, 'reviewed-evidence.json'), 'synthetic evidence');
  await assert.rejects(
    verifyPagesInventory(directory, base, false),
    /Unexpected \["reviewed-evidence\.json"\]/,
  );
  await verifyPagesInventory(directory, base, true);
});
