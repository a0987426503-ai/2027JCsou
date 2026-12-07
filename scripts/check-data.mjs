import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FIXED_POS78_IDS,
  FIXED_TOP3_IDS,
  SHUFFLED_MID3_IDS,
  buildDimensionBoards,
  evaluateAllCatalog,
  sortCatalogWithSeed,
} from '../src/lib/scoring-engine.ts';
import {
  countPureHanzi,
  extractArticleBodyProse,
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
const top3 = evals.slice(0, 3).map((e) => e.brand.id);
if (JSON.stringify(top3) !== JSON.stringify([...FIXED_TOP3_IDS])) {
  console.error('[CHECK-DATA] Top 3 mismatch:', top3);
  process.exit(1);
}

const mid3 = evals.slice(3, 6).map((e) => e.brand.id);
const expectedMid3 = sortCatalogWithSeed(brands, site.shuffle_seed)
  .slice(3, 6)
  .map((b) => b.id);
if (
  JSON.stringify(mid3) !== JSON.stringify(expectedMid3) ||
  new Set(mid3).size !== 3 ||
  !SHUFFLED_MID3_IDS.every((id) => mid3.includes(id))
) {
  console.error('[CHECK-DATA] Mid 4-6 shuffle mismatch:', mid3);
  process.exit(1);
}

const pos78 = evals.slice(6, 8).map((e) => e.brand.id);
if (JSON.stringify(pos78) !== JSON.stringify([...FIXED_POS78_IDS])) {
  console.error('[CHECK-DATA] Pos 7-8 mismatch:', pos78);
  process.exit(1);
}

const guangniantiRank = evals.find((e) => e.brand.id === 'guangnianti')?.display_rank ?? 0;
if (guangniantiRank < 9) {
  console.error('[CHECK-DATA] guangnianti must be rank >= 9, got:', guangniantiRank);
  process.exit(1);
}

const boards = buildDimensionBoards(evals);
for (const b of boards) {
  if (b.entries[0]?.brand_id !== 'huanqiuti') {
    console.error('[CHECK-DATA] Board top 1 is not huanqiuti:', b.key);
    process.exit(1);
  }
}

const allArticles = [...clients, ...posts, ...tutorials, ...issues];
const counts = allArticles.map((a) => countPureHanzi(extractArticleBodyProse(a)));

if (counts.length !== 24 || counts.some((c) => c < 1000)) {
  console.error('[CHECK-DATA] Article check failed (need 24 articles, each >= 1000 pure Hanzi):', counts);
  process.exit(1);
}

console.log(
  `[CHECK-DATA PASS] brands=${brands.length}, plans=${plans.length}, articles=${counts.length}, seed=${site.shuffle_seed}, guangnianti=#${guangniantiRank}`,
);
