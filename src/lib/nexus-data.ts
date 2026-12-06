import siteJson from '../data/site.json';
import brandsJson from '../data/brands.json';
import plansJson from '../data/plans.json';
import topicsJson from '../data/topics.json';
import clientsJson from '../data/clients.json';
import postsJson from '../data/posts.json';
import tutorialsJson from '../data/tutorials.json';
import issuesJson from '../data/issues.json';
import type {
  BrandEvaluation,
  ClientArticleRecord,
  GuidePostRecord,
  IssueArticleRecord,
  NexusBrandRecord,
  NexusPlanRecord,
  NexusSiteConfig,
  TopicDefinition,
  TutorialArticleRecord,
} from '../types/nexus.ts';
import {
  buildCompareMatchups,
  buildDimensionBoards,
  computeSiteSummary,
  evaluateAllCatalog,
} from './scoring-engine.ts';
import { getNexusSiteHost, getNexusSiteOrigin } from './site-origin.ts';

const origin = getNexusSiteOrigin();

export const nexusSite: NexusSiteConfig = {
  ...(siteJson as NexusSiteConfig),
  domain: getNexusSiteHost(),
  base_url: origin,
};

export const rawBrands = brandsJson as NexusBrandRecord[];
export const rawPlans = plansJson as NexusPlanRecord[];
export const topicDefinitions = topicsJson as TopicDefinition[];
export const clientArticles = clientsJson as ClientArticleRecord[];
export const guidePosts = postsJson as GuidePostRecord[];
export const tutorialArticles = tutorialsJson as TutorialArticleRecord[];
export const issueArticles = issuesJson as IssueArticleRecord[];

export const brandBySlug = new Map(rawBrands.map((b) => [b.slug, b]));
export const brandById = new Map(rawBrands.map((b) => [b.id, b]));

export const catalogEvaluations: BrandEvaluation[] = evaluateAllCatalog(
  rawBrands,
  rawPlans,
  nexusSite,
);

export const evaluationById = new Map(
  catalogEvaluations.map((e) => [e.brand.id, e]),
);
export const evaluationBySlug = new Map(
  catalogEvaluations.map((e) => [e.brand.slug, e]),
);

export const featuredEvaluations: BrandEvaluation[] = catalogEvaluations
  .filter((e) => e.brand.featured)
  .sort(
    (a, b) =>
      (a.brand.featured_order ?? 999) - (b.brand.featured_order ?? 999),
  );

export const dimensionBoards = buildDimensionBoards(catalogEvaluations);
export const compareMatchups = buildCompareMatchups(catalogEvaluations);
export const nexusSummary = computeSiteSummary(catalogEvaluations, rawPlans);
