import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  notFoundPage,
  offlineGuidePath,
  pageRoutes,
  portfolioMetadata,
  resourceDetailMetadata,
  resourceDetailPath,
  resourceDetailRoot,
} from '../apps/web/src/content/page-routes.ts';
import { parseResources } from '../apps/web/src/features/resources/resource-model.ts';
import { reviewedEvidenceFile } from '../apps/web/src/features/evidence/reviewed-evidence.ts';
import { listStaticFiles } from './pages-artifact.mjs';

const resourceFixture = 'data/resources-v1.json';
const publicSource = fileURLToPath(new URL('../apps/web/public/', import.meta.url));
const guide = offlineGuidePath.slice(1);
const publicFiles = [
  'theme-init.js',
  'favicon.svg',
  resourceFixture,
  'data/resource-packs/api-v1.json',
  'data/resource-packs/browser-v1.json',
  'data/resource-packs/upcoming-v1.json',
  'data/workshop-status-v1.json',
  guide,
  posix.join(posix.dirname(guide), 'worker.js'),
];

export function pageDocuments(rows) {
  return new Map([
    ...Object.values(pageRoutes).map((route) => [
      posix.join(route.path.slice(1), 'index.html'),
      portfolioMetadata(route),
    ]),
    [posix.join(resourceDetailRoot.slice(1), 'index.html'), resourceDetailMetadata()],
    ...rows.map(({ id }) => [
      posix.join(resourceDetailPath(id).slice(1), 'index.html'),
      resourceDetailMetadata(id),
    ]),
    ['404.html', portfolioMetadata(notFoundPage)],
  ]);
}

function referencedEntryAsset(source, base, extension) {
  const prefix = `${base}assets/`;
  if (!source?.startsWith(prefix)) throw new Error(`Missing base-scoped ${extension} entry asset.`);
  const filename = source.slice(prefix.length);
  if (!new RegExp(`^index-[\\w-]+\\.${extension}$`).test(filename)) {
    throw new Error(`Unexpected ${extension} entry asset name.`);
  }
  return `assets/${filename}`;
}

export function entryAssets(html, base) {
  return {
    script: referencedEntryAsset(
      html.match(/<script type="module"[^>]* src="([^"]+)"/)?.[1],
      base,
      'js',
    ),
    stylesheet: referencedEntryAsset(
      html.match(/<link rel="stylesheet"[^>]* href="([^"]+)"/)?.[1],
      base,
      'css',
    ),
  };
}

function assertInventory(files, expected) {
  const allowed = new Set(expected);
  const unexpected = [...files.keys()].filter((name) => !allowed.has(name));
  const missing = expected.filter((name) => !files.has(name));
  if (unexpected.length || missing.length) {
    throw new Error(
      `Pages file inventory differs. Unexpected ${JSON.stringify(unexpected)}. Missing ${JSON.stringify(missing)}.`,
    );
  }
}

export async function verifyPublicInventory(directory) {
  assertInventory(await listStaticFiles(directory), publicFiles);
}

export async function verifyPagesInventory(directory, base, expectEvidence) {
  const source = await listStaticFiles(publicSource);
  assertInventory(source, publicFiles);
  const files = await listStaticFiles(directory);
  const indexPath = files.get('index.html');
  if (!indexPath) throw new Error('Pages inventory requires the index document.');
  const rows = parseResources(JSON.parse(await readFile(source.get(resourceFixture), 'utf8')));
  const index = await readFile(indexPath);
  const { script, stylesheet } = entryAssets(index.toString('utf8'), base);
  const expected = [
    ...publicFiles,
    ...pageDocuments(rows).keys(),
    'release.json',
    script,
    stylesheet,
  ];
  if (expectEvidence) expected.push(reviewedEvidenceFile);
  assertInventory(files, expected);
  const snapshot = new Map([['index.html', index]]);
  for (const [name, path] of files) {
    if (name !== 'index.html') snapshot.set(name, await readFile(path));
  }
  for (const path of publicFiles) {
    const original = await readFile(source.get(path));
    if (!snapshot.get(path).equals(original)) {
      throw new Error(`Pages public file differs from the checked-out source: ${path}.`);
    }
  }
  return snapshot;
}
