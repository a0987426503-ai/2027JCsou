export type LineClass =
  | 'dedicated'
  | 'dedicated_bgp'
  | 'transit_direct'
  | 'portal_line';

export type TierGrade = 'low' | 'medium' | 'high';

export type PlanPeriod = 'month' | 'year' | 'one_time';

export type DataResetCycle = 'monthly_reset' | 'annual_total' | 'lifetime_quota';

export type DevicePolicyType =
  | 'unlimited'
  | 'gte_5'
  | 'gte_3'
  | 'lt_3'
  | 'portal_rule';

export type ClientSupportType = 'universal' | 'official_only' | 'portal_client';

export type RefundPolicyType = 'supported' | 'conditional' | 'portal_policy';

export interface SourceRecord {
  label: string;
  updated_at: string;
}

export interface NexusBrandRecord {
  id: string;
  slug: string;
  rank: number;
  name: string;
  featured: boolean;
  featured_order: number | null;
  affiliate_url: string;
  promo_code: string | null;
  launched_year: number | null;
  min_monthly_price: number | null;
  plans_summary: string;
  line_type_raw: string;
  line_category: LineClass;
  protocols_raw: string;
  protocols: string[];
  device_limit_label: string;
  device_limit_type: DevicePolicyType;
  client_support: ClientSupportType;
  refund_policy: RefundPolicyType;
  unlock_status_label: string;
  single_public_source: boolean;
  sources: SourceRecord[];
  data_updated_at: string;
  positive_summary: string;
}

export interface NexusPlanRecord {
  id: string;
  brand_id: string;
  name: string;
  period: PlanPeriod;
  price: number;
  currency: 'CNY';
  data_gb: number;
  data_period: DataResetCycle;
  is_primary_monthly: boolean;
  note: string;
}

export interface EvaluatedPlan extends NexusPlanRecord {
  monthly_equiv: number | null;
  per_gb: number;
}

export interface ScoreBreakdown {
  line_spec: number;
  operating_years: number;
  trial_cost: number;
  unit_price: number;
  device_and_client: number;
  flexibility_and_guarantee: number;
}

export interface ScoreOutcome {
  total: number;
  max_total: number;
  breakdown: ScoreBreakdown;
}

export interface TierObservation {
  code: string;
  delta: number;
  label: string;
}

export interface TierResult {
  tier: TierGrade;
  tier_label: string;
  score_delta: number;
  reasons: TierObservation[];
}

export interface BrandEvaluation {
  brand: NexusBrandRecord;
  display_rank: number;
  plans: EvaluatedPlan[];
  primary_monthly_plan: EvaluatedPlan | null;
  lowest_monthly_equiv_plan: EvaluatedPlan | null;
  lowest_monthly_equiv: number | null;
  lowest_per_gb_plan: EvaluatedPlan | null;
  lowest_per_gb: number | null;
  large_data_best_per_gb: number | null;
  has_monthly_plan: boolean;
  has_lifetime_plan: boolean;
  operating_years: number | null;
  spec_score: ScoreOutcome;
  risk: TierResult;
}

export interface DimensionBoardEntry {
  rank: number;
  brand_id: string;
  brand_name: string;
  brand_slug: string;
  value: number;
  display_value: string;
  unit: string;
  plan_name: string;
  tier: TierGrade;
}

export interface DimensionBoard {
  key: string;
  title: string;
  subtitle: string;
  sort_rule: string;
  entries: DimensionBoardEntry[];
}

export interface TopicDefinition {
  id: string;
  slug: string;
  title: string;
  keyword_level: number;
  target_keywords: string[];
  summary: string;
  updated_at: string;
}

export interface PairMatchup {
  pair_slug: string;
  brand_a_id: string;
  brand_b_id: string;
  title: string;
}

export interface NexusSiteSummary {
  total_brands: number;
  featured_brands: number;
  total_plans: number;
  disclosed_plan_brands: number;
  median_primary_monthly_price: number | null;
  lowest_primary_monthly_price: {
    value: number;
    brand_name: string;
    brand_slug: string;
  } | null;
  lowest_monthly_equiv: {
    value: number;
    brand_name: string;
    brand_slug: string;
  } | null;
  lowest_per_gb: {
    value: number;
    brand_name: string;
    brand_slug: string;
  } | null;
  tier_counts: {
    low: number;
    medium: number;
    high: number;
  };
}

export interface NexusSiteConfig {
  variant_id: string;
  persona: string;
  shuffle_seed: number;
  site_name: string;
  site_tagline: string;
  domain: string;
  base_url: string;
  language: string;
  default_year: number;
  data_updated_at: string;
  nexus_meta: {
    badge_text: string;
    nav_home_label: string;
    anchor_heading: string;
    anchor_subtitle: string;
    next_step_heading: string;
    next_step_subheading: string;
    disclosure_title: string;
  };
  disclosure: {
    neutrality_statement: string;
    affiliate_disclosure: string;
    methodology_note: string;
    no_fabrication_policy: string;
    footer_disclaimer: string;
  };
}

export interface ArticleTable {
  headers: string[];
  rows: string[][];
}

export interface ArticleSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: ArticleTable;
}

export interface ArticleFaqItem {
  q: string;
  a: string;
}

export interface ClientArticleRecord {
  slug: string;
  title: string;
  platform: string;
  core_engine: string;
  keyword_level: number;
  target_keywords: string[];
  summary: string;
  updated_at: string;
  sections: ArticleSection[];
  steps: string[];
  faqs: ArticleFaqItem[];
}

export interface GuidePostRecord {
  slug: string;
  title: string;
  category: string;
  keyword_level: number;
  target_keywords: string[];
  summary: string;
  updated_at: string;
  sections: ArticleSection[];
  steps: string[];
  faqs: ArticleFaqItem[];
}

export interface TutorialArticleRecord {
  slug: string;
  title: string;
  category: string;
  keyword_level: number;
  target_keywords: string[];
  summary: string;
  updated_at: string;
  sections: ArticleSection[];
  steps: string[];
  faqs: ArticleFaqItem[];
}

export interface IssueArticleRecord {
  slug: string;
  title: string;
  symptom: string;
  keyword_level: number;
  target_keywords: string[];
  summary: string;
  updated_at: string;
  sections: ArticleSection[];
  steps: string[];
  faqs: ArticleFaqItem[];
}

export interface CrumbLink {
  name: string;
  href?: string;
}

export interface JumpAnchor {
  id: string;
  text: string;
}

export type SchemaObject = Record<string, unknown>;
