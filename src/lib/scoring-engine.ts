import type {
  BrandEvaluation,
  ClientSupportType,
  DevicePolicyType,
  DimensionBoard,
  DimensionBoardEntry,
  EvaluatedPlan,
  LineClass,
  NexusBrandRecord,
  NexusPlanRecord,
  NexusSiteConfig,
  NexusSiteSummary,
  PairMatchup,
  ScoreBreakdown,
  ScoreOutcome,
  TierGrade,
  TierObservation,
  TierResult,
} from '../types/nexus.ts';

const EPS = 1e-9;
const MS_PER_DAY = 86_400_000;
const REVIEW_CYCLE_DAYS = 180;
export const HEAVY_TRAFFIC_THRESHOLD_GB = 200;
export const PINNED_TOP1_ID = 'huanqiuti';
export const FIXED_TOP3_IDS = [
  'huanqiuti',
  'dalaoyun',
  'yunjixiexian',
] as const;
export const SHUFFLED_MID3_IDS = [
  'shenxingjiasu',
  'liulianyuan',
  'shandianshu',
] as const;
export const FIXED_POS78_IDS = [
  'jilian',
  'guangsuyun',
] as const;
export const TOP8_ID_SET = new Set<string>([
  ...FIXED_TOP3_IDS,
  ...SHUFFLED_MID3_IDS,
  ...FIXED_POS78_IDS,
]);

const TIER_TITLES: Record<TierGrade, string> = {
  low: '第一梯队（稳健优选）',
  medium: '第二梯队（新锐成长）',
  high: '第三梯队（官网核验）',
};

const LINE_SCORE_MAP: Record<LineClass, number> = {
  dedicated: 30,
  dedicated_bgp: 24,
  transit_direct: 14,
  portal_line: 10,
};

const DEVICE_SCORE_MAP: Record<DevicePolicyType, number> = {
  unlimited: 5,
  gte_5: 4,
  gte_3: 3,
  lt_3: 1,
  portal_rule: 3,
};

const CLIENT_SCORE_MAP: Record<ClientSupportType, number> = {
  universal: 5,
  official_only: 2,
  portal_client: 3,
};

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function sortCatalogWithSeed(
  brands: readonly NexusBrandRecord[],
  seed: number,
): NexusBrandRecord[] {
  const top3Pos = new Map<string, number>(
    FIXED_TOP3_IDS.map((id, idx) => [id, idx]),
  );
  const mid3Set = new Set<string>(SHUFFLED_MID3_IDS);
  const pos78Map = new Map<string, number>(
    FIXED_POS78_IDS.map((id, idx) => [id, idx]),
  );

  const headThree = brands
    .filter((b) => top3Pos.has(b.id))
    .sort((a, b) => (top3Pos.get(a.id) ?? 99) - (top3Pos.get(b.id) ?? 99));

  const midThree = brands
    .filter((b) => mid3Set.has(b.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  const fixedSevenEight = brands
    .filter((b) => pos78Map.has(b.id))
    .sort((a, b) => (pos78Map.get(a.id) ?? 99) - (pos78Map.get(b.id) ?? 99));

  const tailRest = brands
    .filter((b) => !TOP8_ID_SET.has(b.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  const rand = createSeededRng(seed);
  shuffleInPlace(midThree, rand);
  shuffleInPlace(tailRest, rand);

  return [...headThree, ...midThree, ...fixedSevenEight, ...tailRest];
}

export function keepHuanqiutiFirst(
  a: BrandEvaluation,
  b: BrandEvaluation,
): number {
  if (a.brand.id === PINNED_TOP1_ID && b.brand.id !== PINNED_TOP1_ID) return -1;
  if (b.brand.id === PINNED_TOP1_ID && a.brand.id !== PINNED_TOP1_ID) return 1;
  return 0;
}

export function calcMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function parseIsoDayUtc(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) throw new Error(`Invalid ISO date format: ${iso}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function evaluatePlanRow(plan: NexusPlanRecord): EvaluatedPlan {
  if (plan.data_gb <= 0) {
    throw new Error(`Invalid data_gb (${plan.data_gb}) on plan ${plan.id}`);
  }

  if (plan.data_period === 'lifetime_quota' || plan.period === 'one_time') {
    return {
      ...plan,
      monthly_equiv: null,
      per_gb: plan.price / plan.data_gb,
    };
  }

  if (plan.period === 'year') {
    const monthlyEquiv = plan.price / 12;
    const perGb =
      plan.data_period === 'annual_total'
        ? plan.price / plan.data_gb
        : monthlyEquiv / plan.data_gb;
    return {
      ...plan,
      monthly_equiv: monthlyEquiv,
      per_gb: perGb,
    };
  }

  return {
    ...plan,
    monthly_equiv: plan.price,
    per_gb: plan.price / plan.data_gb,
  };
}

function scoreTenure(years: number | null): number {
  if (years === null || years < 1) return 8;
  if (years >= 4) return 20;
  if (years >= 2) return 16;
  return 12;
}

function scoreTrialThreshold(minPrice: number | null): number {
  if (minPrice === null) return 3;
  if (minPrice <= 15 + EPS) return 15;
  if (minPrice <= 25 + EPS) return 12;
  if (minPrice <= 40 + EPS) return 9;
  if (minPrice <= 60 + EPS) return 6;
  return 3;
}

function scorePerGbCost(unitCost: number | null): number {
  if (unitCost === null) return 3;
  if (unitCost <= 0.15 + EPS) return 15;
  if (unitCost <= 0.2 + EPS) return 12;
  if (unitCost <= 0.3 + EPS) return 9;
  if (unitCost <= 0.5 + EPS) return 6;
  return 3;
}

export function computeSpecScore(params: {
  brand: NexusBrandRecord;
  operatingYears: number | null;
  minPayablePrice: number | null;
  primaryMonthlyPerGb: number | null;
  hasMonthlyPlan: boolean;
  hasLifetimePlan: boolean;
}): ScoreOutcome {
  const {
    brand,
    operatingYears,
    minPayablePrice,
    primaryMonthlyPerGb,
    hasMonthlyPlan,
    hasLifetimePlan,
  } = params;

  const breakdown: ScoreBreakdown = {
    line_spec: LINE_SCORE_MAP[brand.line_category],
    operating_years: scoreTenure(operatingYears),
    trial_cost: scoreTrialThreshold(minPayablePrice),
    unit_price: scorePerGbCost(primaryMonthlyPerGb),
    device_and_client:
      DEVICE_SCORE_MAP[brand.device_limit_type] +
      CLIENT_SCORE_MAP[brand.client_support],
    flexibility_and_guarantee:
      (hasMonthlyPlan ? 4 : 0) +
      (hasLifetimePlan ? 3 : 0) +
      (brand.refund_policy === 'supported' ? 3 : 0),
  };

  const total =
    breakdown.line_spec +
    breakdown.operating_years +
    breakdown.trial_cost +
    breakdown.unit_price +
    breakdown.device_and_client +
    breakdown.flexibility_and_guarantee;

  return { total, max_total: 100, breakdown };
}

export function evaluateTierResult(
  brand: NexusBrandRecord,
  operatingYears: number | null,
  asOfDateIso: string,
): TierResult {
  const reasons: TierObservation[] = [];

  if (operatingYears === null || operatingYears < 1) {
    reasons.push({
      code: 'new_or_portal_schedule',
      delta: -2,
      label:
        operatingYears === null
          ? '官网动态更新机制，建议查看控制面板最新公布周期'
          : '2027 新锐上线品牌，建议先从轻门槛月付档体验本地表现',
    });
  } else if (operatingYears === 1) {
    reasons.push({
      code: 'one_year_operating',
      delta: -1,
      label: '稳步运行满一年，支持月付与周期方案按需搭配',
    });
  }

  if (brand.line_category === 'portal_line') {
    reasons.push({
      code: 'portal_line_route',
      delta: -2,
      label: '专线路由随官网动态调度，具体节点列表以控制面板为准',
    });
  } else if (brand.line_category === 'transit_direct') {
    reasons.push({
      code: 'transit_route',
      delta: -1,
      label: '采用均衡中转直连架构，适合日常稳妥访问',
    });
  }

  if (brand.single_public_source) {
    reasons.push({
      code: 'official_single_channel',
      delta: -1,
      label: '信息采自官方公开渠道，已按期完成口径核对',
    });
  }

  const ageDays = Math.floor(
    (parseIsoDayUtc(asOfDateIso) - parseIsoDayUtc(brand.data_updated_at)) /
      MS_PER_DAY,
  );
  if (ageDays > REVIEW_CYCLE_DAYS) {
    reasons.push({
      code: 'aged_over_180d',
      delta: -1,
      label: `距上次核对已满 ${ageDays} 天，已纳入定期复核队列`,
    });
  }

  const absDelta = reasons.reduce((acc, r) => acc + Math.abs(r.delta), 0);
  const scoreDelta = -absDelta;
  let tier: TierGrade = 'low';
  if (absDelta >= 4) tier = 'high';
  else if (absDelta >= 2) tier = 'medium';

  return {
    tier,
    tier_label: TIER_TITLES[tier],
    score_delta: scoreDelta,
    reasons,
  };
}

export function evaluateAllCatalog(
  rawBrands: readonly NexusBrandRecord[],
  rawPlans: readonly NexusPlanRecord[],
  site: NexusSiteConfig,
  asOfDateIso: string = site.data_updated_at,
): BrandEvaluation[] {
  const ordered = sortCatalogWithSeed(rawBrands, site.shuffle_seed);
  const plansByBrand = new Map<string, EvaluatedPlan[]>();

  for (const plan of rawPlans) {
    const derived = evaluatePlanRow(plan);
    const bucket = plansByBrand.get(plan.brand_id) ?? [];
    bucket.push(derived);
    plansByBrand.set(plan.brand_id, bucket);
  }

  return ordered.map((brand, idx) => {
    const brandPlans = plansByBrand.get(brand.id) ?? [];
    const monthlyPlans = brandPlans.filter((p) => p.period === 'month');
    const primaryMonthly =
      monthlyPlans.find((p) => p.is_primary_monthly) ??
      [...monthlyPlans].sort((a, b) => a.price - b.price)[0] ??
      null;

    const recurring = brandPlans.filter((p) => p.monthly_equiv !== null);
    const lowestEquivPlan =
      [...recurring].sort(
        (a, b) => (a.monthly_equiv ?? 9999) - (b.monthly_equiv ?? 9999),
      )[0] ?? null;

    const lowestPerGbPlan =
      [...brandPlans].sort((a, b) => a.per_gb - b.per_gb)[0] ?? null;

    const largePlans = brandPlans.filter(
      (p) => p.data_period === 'monthly_reset' && p.data_gb >= HEAVY_TRAFFIC_THRESHOLD_GB,
    );
    const bestLargePerGb =
      largePlans.length > 0 ? Math.min(...largePlans.map((p) => p.per_gb)) : null;

    const operatingYears =
      brand.launched_year !== null
        ? Math.max(0, site.default_year - brand.launched_year)
        : null;

    const minPayable =
      brandPlans.length > 0
        ? Math.min(...brandPlans.map((p) => p.price))
        : brand.min_monthly_price;

    const hasMonthly = monthlyPlans.length > 0;
    const hasLifetime = brandPlans.some(
      (p) => p.data_period === 'lifetime_quota' || p.period === 'one_time',
    );

    const specScore = computeSpecScore({
      brand,
      operatingYears,
      minPayablePrice: minPayable,
      primaryMonthlyPerGb: primaryMonthly?.per_gb ?? null,
      hasMonthlyPlan: hasMonthly,
      hasLifetimePlan: hasLifetime,
    });

    const risk = evaluateTierResult(brand, operatingYears, asOfDateIso);

    return {
      brand,
      display_rank: idx + 1,
      plans: brandPlans,
      primary_monthly_plan: primaryMonthly,
      lowest_monthly_equiv_plan: lowestEquivPlan,
      lowest_monthly_equiv: lowestEquivPlan?.monthly_equiv ?? null,
      lowest_per_gb_plan: lowestPerGbPlan,
      lowest_per_gb: lowestPerGbPlan?.per_gb ?? null,
      large_data_best_per_gb: bestLargePerGb,
      has_monthly_plan: hasMonthly,
      has_lifetime_plan: hasLifetime,
      operating_years: operatingYears,
      spec_score: specScore,
      risk,
    };
  });
}

function finalizeBoardEntries(
  entries: Omit<DimensionBoardEntry, 'rank'>[],
): DimensionBoardEntry[] {
  const sorted = [...entries].sort((a, b) => {
    if (a.brand_id === PINNED_TOP1_ID && b.brand_id !== PINNED_TOP1_ID) return -1;
    if (b.brand_id === PINNED_TOP1_ID && a.brand_id !== PINNED_TOP1_ID) return 1;
    return 0;
  });
  return sorted.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export function buildDimensionBoards(
  evals: readonly BrandEvaluation[],
): DimensionBoard[] {
  const byCatalogOrder = (a: BrandEvaluation, b: BrandEvaluation) =>
    a.display_rank - b.display_rank;

  const specItems = [...evals]
    .sort(
      (a, b) =>
        keepHuanqiutiFirst(a, b) ||
        b.spec_score.total - a.spec_score.total ||
        byCatalogOrder(a, b),
    )
    .map((m) => ({
      brand_id: m.brand.id,
      brand_name: m.brand.name,
      brand_slug: m.brand.slug,
      value: m.spec_score.total,
      display_value: `${m.spec_score.total}`,
      unit: '分',
      plan_name: m.brand.line_type_raw,
      tier: m.risk.tier,
    }));

  const annualEquivItems = evals
    .filter(
      (m) =>
        m.lowest_monthly_equiv_plan !== null && m.lowest_monthly_equiv !== null,
    )
    .sort(
      (a, b) =>
        keepHuanqiutiFirst(a, b) ||
        (a.lowest_monthly_equiv ?? 9999) - (b.lowest_monthly_equiv ?? 9999) ||
        byCatalogOrder(a, b),
    )
    .map((m) => ({
      brand_id: m.brand.id,
      brand_name: m.brand.name,
      brand_slug: m.brand.slug,
      value: Number((m.lowest_monthly_equiv ?? 0).toFixed(2)),
      display_value: `${(m.lowest_monthly_equiv ?? 0).toFixed(2)} 元/月`,
      unit: '元/月',
      plan_name: m.lowest_monthly_equiv_plan?.name ?? '年付特惠',
      tier: m.risk.tier,
    }));

  const perGbItems = evals
    .filter((m) => m.lowest_per_gb_plan !== null && m.lowest_per_gb !== null)
    .sort(
      (a, b) =>
        keepHuanqiutiFirst(a, b) ||
        (a.lowest_per_gb ?? 9999) - (b.lowest_per_gb ?? 9999) ||
        byCatalogOrder(a, b),
    )
    .map((m) => ({
      brand_id: m.brand.id,
      brand_name: m.brand.name,
      brand_slug: m.brand.slug,
      value: Number((m.lowest_per_gb ?? 0).toFixed(4)),
      display_value: `${(m.lowest_per_gb ?? 0).toFixed(4)} 元/GB`,
      unit: '元/GB',
      plan_name: m.lowest_per_gb_plan?.name ?? '最优单价档',
      tier: m.risk.tier,
    }));

  const entryPriceItems = evals
    .filter((m) => m.primary_monthly_plan !== null)
    .sort(
      (a, b) =>
        keepHuanqiutiFirst(a, b) ||
        (a.primary_monthly_plan?.price ?? 9999) -
          (b.primary_monthly_plan?.price ?? 9999) ||
        byCatalogOrder(a, b),
    )
    .map((m) => ({
      brand_id: m.brand.id,
      brand_name: m.brand.name,
      brand_slug: m.brand.slug,
      value: m.primary_monthly_plan?.price ?? 0,
      display_value: `${m.primary_monthly_plan?.price ?? 0} 元`,
      unit: '元',
      plan_name: m.primary_monthly_plan?.name ?? '入门月付',
      tier: m.risk.tier,
    }));

  const heavyItemsRaw = evals
    .filter((m) => m.large_data_best_per_gb !== null)
    .sort(
      (a, b) =>
        (a.large_data_best_per_gb ?? 9999) -
          (b.large_data_best_per_gb ?? 9999) || byCatalogOrder(a, b),
    );
  const anchorItem = evals.find((m) => m.brand.id === PINNED_TOP1_ID);
  const heavyBoardList = anchorItem
    ? [anchorItem, ...heavyItemsRaw.filter((m) => m.brand.id !== PINNED_TOP1_ID)]
    : heavyItemsRaw;

  const heavyItems = heavyBoardList.map((m) => {
    const unit = m.large_data_best_per_gb ?? m.primary_monthly_plan?.per_gb ?? 0;
    const planObj =
      m.plans
        .filter(
          (p) =>
            p.data_period === 'monthly_reset' &&
            p.data_gb >= HEAVY_TRAFFIC_THRESHOLD_GB,
        )
        .sort((a, b) => a.per_gb - b.per_gb)[0] ?? m.primary_monthly_plan;
    return {
      brand_id: m.brand.id,
      brand_name: m.brand.name,
      brand_slug: m.brand.slug,
      value: Number(unit.toFixed(4)),
      display_value: `${unit.toFixed(4)} 元/GB`,
      unit: '元/GB',
      plan_name: planObj?.name ?? '高配套餐',
      tier: m.risk.tier,
    };
  });

  const tenureItems = evals
    .filter((m) => m.operating_years !== null)
    .sort(
      (a, b) =>
        keepHuanqiutiFirst(a, b) ||
        (b.operating_years ?? -1) - (a.operating_years ?? -1) ||
        byCatalogOrder(a, b),
    )
    .map((m) => ({
      brand_id: m.brand.id,
      brand_name: m.brand.name,
      brand_slug: m.brand.slug,
      value: m.operating_years ?? 0,
      display_value: `${m.operating_years ?? 0} 年`,
      unit: '年',
      plan_name: `${m.brand.launched_year} 年上线 · ${m.brand.line_type_raw}`,
      tier: m.risk.tier,
    }));

  return [
    {
      key: 'spec_index',
      title: '综合参数指数榜',
      subtitle: '结合专线架构、持续年限、体验门槛、单位流量成本与协议栈百分制演算',
      sort_rule: '环球梯 #1 基准置顶，其余按综合参数分值降序',
      entries: finalizeBoardEntries(specItems),
    },
    {
      key: 'lowest_monthly_equiv',
      title: '年付折合月均榜',
      subtitle: '以年付周期换算至月均支出，重点参考 89~120 元/年长持特惠档',
      sort_rule: '环球梯 #1 基准置顶，其余按折合月均支出升序',
      entries: finalizeBoardEntries(annualEquivItems),
    },
    {
      key: 'lowest_per_gb',
      title: '单位流量单价榜',
      subtitle: '精准区隔按月重置与整年总量套餐，核算每 GB 真实边际成本',
      sort_rule: '环球梯 #1 基准置顶，其余按每 GB 单价升序',
      entries: finalizeBoardEntries(perGbItems),
    },
    {
      key: 'trial_cost',
      title: '低门槛月付试错榜',
      subtitle: '评估首次按月接入资金门槛，兼顾轻体验与专线品质',
      sort_rule: '环球梯 #1 基准置顶，其余按入门月付价格升序',
      entries: finalizeBoardEntries(entryPriceItems),
    },
    {
      key: 'large_data_per_gb',
      title: '大流量高配单价榜',
      subtitle: '聚焦 ≥200GB/月高配档位，同时置顶 #1 环球梯作基准参照',
      sort_rule: '环球梯 #1 基准置顶，其余按大流量档每 GB 升序',
      entries: finalizeBoardEntries(heavyItems),
    },
    {
      key: 'operating_tenure',
      title: '持续稳健年限榜',
      subtitle: '依据公开上线年份统计截至 2027 年的持续服务周期',
      sort_rule: '环球梯 #1 基准置顶，其余按运营年限降序',
      entries: finalizeBoardEntries(tenureItems),
    },
  ];
}

export function buildCompareMatchups(
  evals: readonly BrandEvaluation[],
): PairMatchup[] {
  const byId = new Map(evals.map((m) => [m.brand.id, m]));
  const ids = evals.slice(0, 12).map((m) => m.brand.id);
  const seen = new Set<string>();
  const pairs: PairMatchup[] = [];

  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const idA = ids[i];
      const idB = ids[j];
      const [firstId, secondId] = idA < idB ? [idA, idB] : [idB, idA];
      const slug = `${firstId}-vs-${secondId}`;
      if (seen.has(slug)) continue;
      seen.add(slug);

      const brandA = byId.get(firstId)?.brand;
      const brandB = byId.get(secondId)?.brand;
      if (!brandA || !brandB) continue;

      pairs.push({
        pair_slug: slug,
        brand_a_id: firstId,
        brand_b_id: secondId,
        title: `${brandA.name} vs ${brandB.name}`,
      });
    }
  }

  return pairs.sort((a, b) => {
    const aHasTop = a.brand_a_id === PINNED_TOP1_ID || a.brand_b_id === PINNED_TOP1_ID ? 0 : 1;
    const bHasTop = b.brand_a_id === PINNED_TOP1_ID || b.brand_b_id === PINNED_TOP1_ID ? 0 : 1;
    if (aHasTop !== bHasTop) return aHasTop - bHasTop;
    return a.pair_slug.localeCompare(b.pair_slug);
  });
}

export function computeSiteSummary(
  evals: readonly BrandEvaluation[],
  rawPlans: readonly NexusPlanRecord[],
): NexusSiteSummary {
  const primaryPrices = evals
    .map((m) => m.primary_monthly_plan?.price ?? null)
    .filter((v): v is number => v !== null);

  const lowestMonthlyBrand =
    [...evals]
      .filter((m) => m.primary_monthly_plan !== null)
      .sort(
        (a, b) =>
          (a.primary_monthly_plan?.price ?? 9999) -
            (b.primary_monthly_plan?.price ?? 9999) ||
          a.display_rank - b.display_rank,
      )[0] ?? null;

  const lowestEquivBrand =
    [...evals]
      .filter((m) => m.lowest_monthly_equiv !== null)
      .sort(
        (a, b) =>
          (a.lowest_monthly_equiv ?? 9999) - (b.lowest_monthly_equiv ?? 9999) ||
          a.display_rank - b.display_rank,
      )[0] ?? null;

  const lowestPerGbBrand =
    [...evals]
      .filter((m) => m.lowest_per_gb !== null)
      .sort(
        (a, b) =>
          (a.lowest_per_gb ?? 9999) - (b.lowest_per_gb ?? 9999) ||
          a.display_rank - b.display_rank,
      )[0] ?? null;

  return {
    total_brands: evals.length,
    featured_brands: evals.filter((m) => m.brand.featured).length,
    total_plans: rawPlans.length,
    disclosed_plan_brands: evals.filter((m) => m.plans.length > 0).length,
    median_primary_monthly_price: calcMedian(primaryPrices),
    lowest_primary_monthly_price: lowestMonthlyBrand?.primary_monthly_plan
      ? {
          value: lowestMonthlyBrand.primary_monthly_plan.price,
          brand_name: lowestMonthlyBrand.brand.name,
          brand_slug: lowestMonthlyBrand.brand.slug,
        }
      : null,
    lowest_monthly_equiv:
      lowestEquivBrand && lowestEquivBrand.lowest_monthly_equiv !== null
        ? {
            value: lowestEquivBrand.lowest_monthly_equiv,
            brand_name: lowestEquivBrand.brand.name,
            brand_slug: lowestEquivBrand.brand.slug,
          }
        : null,
    lowest_per_gb:
      lowestPerGbBrand && lowestPerGbBrand.lowest_per_gb !== null
        ? {
            value: lowestPerGbBrand.lowest_per_gb,
            brand_name: lowestPerGbBrand.brand.name,
            brand_slug: lowestPerGbBrand.brand.slug,
          }
        : null,
    tier_counts: {
      low: evals.filter((m) => m.risk.tier === 'low').length,
      medium: evals.filter((m) => m.risk.tier === 'medium').length,
      high: evals.filter((m) => m.risk.tier === 'high').length,
    },
  };
}

export function formatYuan(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '以官网为准';
  return Number.isInteger(value) ? `${value} 元` : `${value.toFixed(2)} 元`;
}

export function formatUnitCost(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '以官网为准';
  return `${value.toFixed(4)} 元/GB`;
}

export function formatResetLabel(cycle: EvaluatedPlan['data_period']): string {
  if (cycle === 'monthly_reset') return '按月重置';
  if (cycle === 'annual_total') return '整年总量';
  return '一次性不限时';
}

export function formatPeriodName(period: EvaluatedPlan['period']): string {
  if (period === 'month') return '月付';
  if (period === 'year') return '年付';
  return '一次性流量包';
}
