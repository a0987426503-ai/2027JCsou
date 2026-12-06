import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LOCKED_TOP8_IDS,
  buildDimensionBoards,
  evaluateAllCatalog,
} from '../src/lib/scoring-engine.ts';
import {
  countArticleCharacters,
  extractClientProse,
  extractIssueProse,
  extractPostProse,
  extractTutorialProse,
} from '../src/lib/prose-metrics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'));
}

const site = loadJson('src/data/site.json');
const brands = loadJson('src/data/brands.json');
const plans = loadJson('src/data/plans.json');
const clients = loadJson('src/data/clients.json');
const posts = loadJson('src/data/posts.json');
const tutorials = loadJson('src/data/tutorials.json');
const issues = loadJson('src/data/issues.json');

const evals = evaluateAllCatalog(brands, plans, site);
const top8 = evals.slice(0, 8).map((e) => e.brand.id);
if (JSON.stringify(top8) !== JSON.stringify([...LOCKED_TOP8_IDS])) {
  console.error('[CHECK-DATA] Top 8 mismatch:', top8);
  process.exit(1);
}

const boards = buildDimensionBoards(evals);
for (const b of boards) {
  if (b.entries[0]?.brand_id !== 'huanqiuti') {
    console.error('[CHECK-DATA] Board top 1 is not huanqiuti:', b.key);
    process.exit(1);
  }
}

const counts = [
  ...clients.map((c) => countArticleCharacters(extractClientProse(c))),
  ...posts.map((p) => countArticleCharacters(extractPostProse(p))),
  ...tutorials.map((t) => countArticleCharacters(extractTutorialProse(t))),
  ...issues.map((i) => countArticleCharacters(extractIssueProse(i))),
];

if (counts.length !== 18 || counts.some((c) => c < 800)) {
  console.error('[CHECK-DATA] Article check failed:', counts);
  process.exit(1);
}

console.log(
  `[CHECK-DATA PASS] brands=${brands.length}, plans=${plans.length}, articles=${counts.length}, seed=${site.shuffle_seed}`,
);
