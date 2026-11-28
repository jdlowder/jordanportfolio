import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { parseResources } from '../apps/web/src/features/resources/resource-model.ts';
import {
  maxEvidenceLength,
  parseReviewedEvidence,
  reviewedEvidenceFile,
} from '../apps/web/src/features/evidence/reviewed-evidence.ts';
import { validatePagesBase, validatePagesRevision } from './pages-options.mjs';
import { pageDocuments, verifyPagesInventory, verifyPublicInventory } from './pages-inventory.mjs';

const {
  values: { base, smoke, revision, evidence },
} = parseArgs({
  options: {
    base: { type: 'string', default: '/' },
    smoke: { type: 'boolean', default: false },
    revision: { type: 'string' },
    evidence: { type: 'string' },
  },
});

validatePagesBase(base);
validatePagesRevision(revision);

let reviewedEvidence;
if (evidence !== undefined) {
  if (revision === undefined) throw new Error('Reviewed evidence requires a release revision.');
  if ((await stat(evidence)).size > maxEvidenceLength)
    throw new Error('Reviewed evidence exceeds the size limit.');
  const input = await readFile(evidence, 'utf8');
  if (input.length > maxEvidenceLength)
    throw new Error('Reviewed evidence exceeds the size limit.');
  try {
    reviewedEvidence = parseReviewedEvidence(JSON.parse(input));
  } catch {
    throw new Error('Reviewed evidence must be valid JSON matching the expected schema.');
  }
  if (reviewedEvidence.revision !== revision) {
    throw new Error('Reviewed evidence does not match the release revision.');
  }
}

const web = fileURLToPath(new URL('../apps/web/', import.meta.url));
await verifyPublicInventory(join(web, 'public'));
const output = smoke ? '.cache/pages-smoke' : 'dist';
const dist = join(web, output);
const rows = parseResources(
  JSON.parse(await readFile(join(web, 'public/data/resources-v1.json'), 'utf8')),
);
await build({ base, configFile: join(web, 'vite.config.ts'), build: { outDir: output } });

const html = await readFile(join(dist, 'index.html'), 'utf8');
const template =
  revision === undefined
    ? html
    : html.replace(
        '</head>',
        `  <meta name="jl-release-revision" content="${revision}" />\n  </head>`,
      );
const titleTag = /<title>[^<]*<\/title>/;
const descriptionTag = /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/;
if (!titleTag.test(template) || !descriptionTag.test(template)) {
  throw new Error('Build template is missing a title or description.');
}

const files = pageDocuments(rows);

function escapeMarkup(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

for (const [path, { title, description }] of files) {
  const file = join(dist, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    template
      .replace(titleTag, () => `<title>${escapeMarkup(title)}</title>`)
      .replace(
        descriptionTag,
        () => `<meta name="description" content="${escapeMarkup(description)}" />`,
      ),
  );
}

await writeFile(
  join(dist, 'release.json'),
  JSON.stringify({ version: 1, base, revision: revision ?? null }, null, 2) + '\n',
);
if (reviewedEvidence) {
  await writeFile(
    join(dist, reviewedEvidenceFile),
    JSON.stringify(reviewedEvidence, null, 2) + '\n',
  );
}
await verifyPagesInventory(dist, base, Boolean(reviewedEvidence));
console.log(`Built ${files.size} HTML documents for ${base} in apps/web/${output}.`);
