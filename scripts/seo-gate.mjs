import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FIXED_POS78_IDS,
  FIXED_TOP3_IDS,
  SHUFFLED_MID3_IDS,
  buildCompareMatchups,
  buildDimensionBoards,
  evaluateAllCatalog,
  sortCatalogWithSeed,
} from '../src/lib/scoring-engine.ts';
import { getNexusSiteOrigin } from '../src/lib/site-origin.ts';
import {
  countArticleCharacters,
  countPureHanzi,
  extractArticleBodyProse,
  extractClientProse,
  extractIssueProse,
  extractPostProse,
  extractTutorialProse,
} from '../src/lib/prose-metrics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const LEGACY_YEAR_STR = '202' + '6';

const FORBIDDEN_VISIBLE_TERMS = [
  'un' + 'known',
  'not_' + 'tested',
  '(' + 'null' + ')',
  '（' + 'null' + '）',
  'per_' + 'month',
  'per_' + 'year',
  'non_' + 'expiring',
  'stale_data_' + 'over_180d',
  '未' + '公开',
  '未' + '实测',
  '未' + '检测',
  '暂不' + '建议',
  '信息' + '严重',
  '切' + '勿',
  '扣' + '分',
  '不' + '确定性',
];

const FORBIDDEN_LEDGER_TERMS = [
  '全' + '库',
  '名' + '录',
  '清' + '单',
  '总' + '账',
  '全' + '样本',
  '台' + '账',
];

const FORBIDDEN_PLACEHOLDERS = [
  '此处' + '省略',
  '//' + ' ...',
  'TO' + 'DO',
  '待' + '补充',
  '同' + '上',
  '保持' + '原样',
  '（' + '略' + '）',
  '(' + '略' + ')',
];

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'));
}

function collectFilesRecursive(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.astro') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFilesRecursive(full));
    else out.push(full);
  }
  return out;
}

function decodeHtmlEntity(val) {
  return val
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

function extractTagAttrs(tagOpen) {
  const attrs = {};
  const re = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(tagOpen)) !== null) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntity(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function distFileToRoute(filePath) {
  const rel = path.relative(DIST_DIR, filePath).replace(/\\/g, '/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  return `/${rel}`;
}

function routeToDistFile(routePath) {
  const clean = routePath.split('#')[0].split('?')[0].replace(/^\//, '');
  if (!clean) return path.join(DIST_DIR, 'index.html');
  if (/\.(xml|json|txt|html)$/i.test(clean)) return path.join(DIST_DIR, clean);
  return path.join(DIST_DIR, clean, 'index.html');
}

function shiftIsoDate(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function main() {
  const errors = [];
  const fail = (code, msg) => errors.push(`[${code}] ${msg}`);

  if (!fs.existsSync(DIST_DIR)) {
    console.error('[FATAL] dist/ 目录不存在，请先执行 astro build。');
    process.exit(1);
  }

  const indexNowScript = path.join(ROOT_DIR, 'scripts', 'push_indexnow.js');
  if (!fs.existsSync(indexNowScript)) {
    fail('INDEXNOW', '缺少 scripts/push_indexnow.js');
  }

  const site = readJson('src/data/site.json');
  const brands = readJson('src/data/brands.json');
  const plans = readJson('src/data/plans.json');
  const clientsJson = readJson('src/data/clients.json');
  const postsJson = readJson('src/data/posts.json');
  const tutorialsJson = readJson('src/data/tutorials.json');
  const issuesJson = readJson('src/data/issues.json');

  const baseUrl = getNexusSiteOrigin();
  const robotsTxtFile = path.join(DIST_DIR, 'robots.txt');
  if (!fs.existsSync(robotsTxtFile)) {
    fail('ROBOTS', '缺少 dist/robots.txt');
  } else {
    const robotsBody = fs.readFileSync(robotsTxtFile, 'utf8');
    if (!robotsBody.includes(`Sitemap: ${baseUrl}/sitemap.xml`)) {
      fail('ROBOTS', `dist/robots.txt 缺少 ${baseUrl}/sitemap.xml`);
    }
    if (/sitemap-[^.\s]+\.xml/i.test(robotsBody)) {
      fail('ROBOTS', 'dist/robots.txt 不应包含子网站地图或 sitemap-index.xml');
    }
  }

  const brandById = new Map(brands.map((b) => [b.id, b]));
  const validPromoCodes = new Set(
    brands.map((b) => b.promo_code).filter((c) => typeof c === 'string' && c.length > 0),
  );

  // 1. Default year & update date check
  if (site.default_year !== 2027) {
    fail('YEAR', `site.default_year 必须为 2027，当前为 ${site.default_year}`);
  }
  if (site.data_updated_at !== '2027-01-01') {
    fail('DATE', `site.data_updated_at 必须为 2027-01-01，当前为 ${site.data_updated_at}`);
  }

  // 2. Fixed 1-3 + Seeded Shuffle 4-6 + Fixed 7-8 + Seeded Shuffle 9-20 (incl. guangnianti) + huanqiuti #1
  const evaluated = evaluateAllCatalog(brands, plans, site);
  const evaluatedRepeat = evaluateAllCatalog(brands, plans, site);
  if (
    JSON.stringify(evaluated.map((e) => e.brand.id)) !==
    JSON.stringify(evaluatedRepeat.map((e) => e.brand.id))
  ) {
    fail('SEED_DETERMINISTIC', '同一种子下排序结果不可复现');
  }

  const top3Actual = evaluated.slice(0, 3).map((e) => e.brand.id);
  if (JSON.stringify(top3Actual) !== JSON.stringify([...FIXED_TOP3_IDS])) {
    fail('TOP3', `第 1～3 固定顺位校验失败: ${top3Actual.join(',')}`);
  }

  const mid3Actual = evaluated.slice(3, 6).map((e) => e.brand.id);
  const expectedSeedOrder = sortCatalogWithSeed(brands, site.shuffle_seed).map((b) => b.id);
  if (
    JSON.stringify(mid3Actual) !== JSON.stringify(expectedSeedOrder.slice(3, 6)) ||
    new Set(mid3Actual).size !== 3 ||
    !SHUFFLED_MID3_IDS.every((id) => mid3Actual.includes(id))
  ) {
    fail('MID3_SHUFFLE', `第 4～6 确定性随机顺位校验失败: ${mid3Actual.join(',')}`);
  }

  const pos78Actual = evaluated.slice(6, 8).map((e) => e.brand.id);
  if (JSON.stringify(pos78Actual) !== JSON.stringify([...FIXED_POS78_IDS])) {
    fail('POS78', `第 7～8 固定顺位校验失败: ${pos78Actual.join(',')}`);
  }

  const tailActual = evaluated.slice(8).map((e) => e.brand.id);
  if (
    JSON.stringify(tailActual) !== JSON.stringify(expectedSeedOrder.slice(8)) ||
    !tailActual.includes('guangnianti')
  ) {
    fail('TAIL_SHUFFLE', `第 9～20 确定性重排（含光年梯）校验失败: ${tailActual.join(',')}`);
  }

  if (evaluated[0]?.brand.id !== 'huanqiuti') {
    fail('PIN_TOP1', `总榜首位必须为 huanqiuti，当前为 ${evaluated[0]?.brand.id}`);
  }

  const boards = buildDimensionBoards(evaluated);
  const hqtBoardLines = [];
  for (const board of boards) {
    const seen = new Set();
    for (const entry of board.entries) {
      if (seen.has(entry.brand_id)) {
        fail('BOARD_DUP', `榜单 ${board.key} 存在重复品牌 ${entry.brand_id}`);
      }
      seen.add(entry.brand_id);
    }
    const hqt = board.entries.find((e) => e.brand_id === 'huanqiuti');
    if (!hqt || hqt.rank !== 1) {
      fail('PIN_TOP1', `维度榜单 ${board.title} 中环球梯未排在第 1 位`);
    } else {
      hqtBoardLines.push(`${board.title}: #${hqt.rank} (${hqt.display_value})`);
    }
  }

  const featuredSorted = brands
    .filter((b) => b.featured)
    .sort((a, b) => (a.featured_order ?? 999) - (b.featured_order ?? 999));
  if (featuredSorted[0]?.id !== 'huanqiuti' || featuredSorted[0]?.featured_order !== 1) {
    fail('PIN_TOP1', `主推队列首位必须为 huanqiuti (featured_order=1)`);
  }

  const comparePairs = buildCompareMatchups(evaluated);
  if (
    comparePairs.length > 0 &&
    comparePairs[0].brand_a_id !== 'huanqiuti' &&
    comparePairs[0].brand_b_id !== 'huanqiuti'
  ) {
    fail('PIN_TOP1', '1v1 对比页列表中未将环球梯（huanqiuti）置于首位');
  }

  // 3. +181d review probe
  const probeDate = shiftIsoDate(site.data_updated_at, 181);
  const probeEval = evaluateAllCatalog(brands, plans, site, probeDate);
  for (const item of probeEval) {
    if (!item.risk.reasons.some((r) => r.code === 'aged_over_180d')) {
      fail('STALE_PROBE', `${item.brand.id} 在 +181 天探针检测未触发定期复核提示`);
    }
  }

  // 4. Scan src/, scripts/, public/, root configs, and dist/
  const srcFiles = collectFilesRecursive(path.join(ROOT_DIR, 'src'));
  const scriptFiles = collectFilesRecursive(path.join(ROOT_DIR, 'scripts'));
  const publicFiles = collectFilesRecursive(path.join(ROOT_DIR, 'public'));
  const rootFiles = ['astro.config.mjs', 'package.json', 'tsconfig.json']
    .map((n) => path.join(ROOT_DIR, n))
    .filter((p) => fs.existsSync(p));
  const distFiles = collectFilesRecursive(DIST_DIR);
  const htmlFiles = distFiles.filter((f) => f.endsWith('.html'));
  const xmlFiles = distFiles.filter((f) => f.endsWith('.xml'));

  let legacyYearHits = 0;
  let redirectHits = 0;
  let placeholderHits = 0;

  for (const file of [...srcFiles, ...scriptFiles, ...publicFiles, ...rootFiles, ...distFiles]) {
    const rel = path.relative(ROOT_DIR, file);
    const content = fs.readFileSync(file, 'utf8');

    if (path.basename(file) === '_redirects' || rel.includes(`${path.sep}go${path.sep}`)) {
      redirectHits += 1;
      fail('REDIRECT_BAN', `检测到禁止的跳转文件或 /go/ 路径: ${rel}`);
    }

    if (content.includes(LEGACY_YEAR_STR)) {
      legacyYearHits += 1;
      fail('LEGACY_YEAR', `${rel} 中检测到残留年份 ${LEGACY_YEAR_STR}`);
    }

    if (file !== __filename && !rel.endsWith('check-data.mjs')) {
      for (const ph of FORBIDDEN_PLACEHOLDERS) {
        if (content.includes(ph)) {
          placeholderHits += 1;
          fail('PLACEHOLDER', `${rel} 中检测到禁用占位符 "${ph}"`);
        }
      }
    }

    const isCodeOrDist = file.startsWith(DIST_DIR) || file.startsWith(path.join(ROOT_DIR, 'src'));
    if (isCodeOrDist) {
      if (
        content.includes('href="/go/') ||
        content.includes("href='/go/") ||
        /href=["']https?:\/\/[^"']*\/go\//i.test(content) ||
        /http-equiv\s*=\s*["']refresh["']/i.test(content) ||
        /Response\.redirect\s*\(/i.test(content) ||
        /status:\s*30[1278]\b/.test(content)
      ) {
        redirectHits += 1;
        fail('REDIRECT_BAN', `${rel} 中存在 /go/ 或 302/refresh 跳转逻辑`);
      }
    }
  }

  let bannedVisibleHits = 0;
  let ledgerHits = 0;
  const bareNullRe = new RegExp('\\bnu' + 'll\\b', 'i');
  const bareUndefRe = new RegExp('\\bunde' + 'fined\\b', 'i');
  for (const file of distFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const term of FORBIDDEN_VISIBLE_TERMS) {
      if (content.includes(term)) {
        bannedVisibleHits += 1;
        fail('CODE_WORD', `${path.relative(DIST_DIR, file)} 包含禁用词 "${term}"`);
      }
    }
    if (file.endsWith('.html')) {
      const visibleText = content
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '');
      if (bareNullRe.test(visibleText)) {
        bannedVisibleHits += 1;
        fail('CODE_WORD', `${path.relative(DIST_DIR, file)} 可见正文出现代码词 nu` + `ll`);
      }
      if (bareUndefRe.test(visibleText)) {
        bannedVisibleHits += 1;
        fail('CODE_WORD', `${path.relative(DIST_DIR, file)} 可见正文出现代码词 unde` + `fined`);
      }
      for (const lw of FORBIDDEN_LEDGER_TERMS) {
        if (visibleText.includes(lw)) {
          ledgerHits += 1;
          fail('LEDGER_WORD', `${path.relative(DIST_DIR, file)} 可见正文包含生硬台账词 "${lw}"`);
        }
      }
    }
  }

  // 5. Verify nav exposes 首页总览 explicitly & nav links use whitespace-nowrap
  const homeHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  if (!homeHtml.includes(site.nexus_meta.nav_home_label)) {
    fail('NAV_HOME', `首页导航未直接露出 "${site.nexus_meta.nav_home_label}"`);
  }
  const mainNavBlock = /<nav[^>]*aria-label="主控制台导航"[^>]*>([\s\S]*?)<\/nav>/i.exec(homeHtml);
  if (mainNavBlock) {
    for (const linkTag of mainNavBlock[1].matchAll(/<a\b[^>]*>/gi)) {
      if (!linkTag[0].includes('whitespace-nowrap')) {
        fail('NAV_WRAP', `主导航链接缺少 whitespace-nowrap: ${linkTag[0]}`);
      }
    }
  }

  // 6. Verify Single Sitemap (dist/sitemap.xml only, no sub-sitemaps) & RSS
  const sitemapXmlFiles = xmlFiles
    .map((f) => path.basename(f))
    .filter((name) => name.toLowerCase().startsWith('sitemap'));
  if (sitemapXmlFiles.length !== 1 || sitemapXmlFiles[0] !== 'sitemap.xml') {
    fail(
      'SITEMAP_SINGLE',
      `只允许存在唯一网站地图 sitemap.xml，严禁存在子地图: ${sitemapXmlFiles.join(', ')}`,
    );
  }

  const sitemapRoutes = new Set();
  const compareSlugs = new Set();
  const singleSitemapPath = path.join(DIST_DIR, 'sitemap.xml');

  if (!fs.existsSync(singleSitemapPath)) {
    fail('SITEMAP', '缺少 dist/sitemap.xml');
  } else {
    const xml = fs.readFileSync(singleSitemapPath, 'utf8');
    if (/<sitemapindex\b/i.test(xml)) {
      fail('SITEMAP_SINGLE', 'dist/sitemap.xml 不允许使用 <sitemapindex> 子地图索引');
    }
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) =>
      decodeHtmlEntity(m[1].trim()),
    );
    if (locs.length === 0) fail('SITEMAP', 'dist/sitemap.xml 为空');
    if (locs.length < 20) {
      fail('SITEMAP_COUNT', `dist/sitemap.xml URL 总数不足 20 条（当前仅 ${locs.length} 条）`);
    }
    for (const loc of locs) {
      if (!loc.startsWith(baseUrl)) {
        fail('SITEMAP', `sitemap.xml 域名不匹配: ${loc}`);
        continue;
      }
      const route = loc.slice(baseUrl.length) || '/';
      sitemapRoutes.add(route);
      if (!fs.existsSync(routeToDistFile(route))) {
        fail('SITEMAP', `sitemap.xml 指向不存在的构建页: ${route}`);
      }
      const m = /^\/compare\/([^/]+)\/$/.exec(route);
      if (m) {
        const parts = m[1].split('-vs-');
        if (parts.length !== 2 || parts[0] >= parts[1]) {
          fail('COMPARE_DUP', `对比 slug 非字母序: ${m[1]}`);
        }
        const rev = `${parts[1]}-vs-${parts[0]}`;
        if (compareSlugs.has(rev)) {
          fail('COMPARE_DUP', `存在反向重复对比页: ${m[1]}`);
        }
        compareSlugs.add(m[1]);
      }
    }
  }

  const feedPath = path.join(DIST_DIR, 'feed.xml');
  const feedRoutes = new Set();
  if (!fs.existsSync(feedPath)) {
    fail('FEED', '缺少 dist/feed.xml');
  } else {
    const feedXml = fs.readFileSync(feedPath, 'utf8');
    if (!feedXml.includes('2027')) {
      fail('FEED', 'dist/feed.xml 未包含 2027 年份');
    }
    const itemLinks = [
      ...feedXml.matchAll(/<item>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<\/item>/g),
    ].map((m) => decodeHtmlEntity(m[1].trim()));
    if (itemLinks.length < 20) {
      fail('FEED', `dist/feed.xml 条目数不足 20 条: ${itemLinks.length}`);
    }
    for (const url of itemLinks) {
      if (!url.startsWith(baseUrl)) {
        fail('FEED', `dist/feed.xml 包含外域条目: ${url}`);
        continue;
      }
      const route = url.slice(baseUrl.length) || '/';
      if (!fs.existsSync(routeToDistFile(route))) {
        fail('FEED', `dist/feed.xml 指向不存在页面: ${route}`);
      }
      feedRoutes.add(route);
    }
  }

  // Verify rendered HTML tables and homepage sections keep huanqiuti at #1
  const topicDirs = fs.existsSync(path.join(DIST_DIR, 'recommend'))
    ? fs
        .readdirSync(path.join(DIST_DIR, 'recommend'), { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => `recommend/${d.name}/index.html`)
    : [];
  for (const relHtml of ['index.html', 'providers/index.html', 'ranking/index.html', ...topicDirs]) {
    const p = path.join(DIST_DIR, relHtml);
    if (!fs.existsSync(p)) continue;
    const htmlStr = fs.readFileSync(p, 'utf8');
    const tbodies = [...htmlStr.matchAll(/<tbody[^>]*>([\s\S]*?)<\/tbody>/gi)];
    for (const tb of tbodies) {
      if (tb[1].includes('huanqiuti')) {
        const firstTr = /<tr[^>]*>([\s\S]*?)<\/tr>/i.exec(tb[1]);
        if (!firstTr || !firstTr[1].includes('huanqiuti')) {
          fail('PIN_TOP1', `渲染页面 ${relHtml} 表格首行未将环球梯（huanqiuti）置于第 1 位`);
        }
      }
    }
  }
  const top6Match = /id="nx-top6-cards"[\s\S]*?<article[\s\S]*?<\/article>/i.exec(homeHtml);
  if (!top6Match || !top6Match[0].includes('/reviews/huanqiuti/')) {
    fail('PIN_TOP1', '首页主推 6 家模块第一位未将环球梯（huanqiuti）置顶');
  }
  const rankMatrixMatch = /id="nx-rank-matrix"[\s\S]*?<\/section>/i.exec(homeHtml);
  if (!rankMatrixMatch) {
    fail('PIN_TOP1', '首页缺少 6 维榜单矩阵模块 #nx-rank-matrix');
  } else {
    const lists = [...rankMatrixMatch[0].matchAll(/<ol[^>]*>([\s\S]*?)<\/ol>/gi)];
    if (lists.length !== 6) {
      fail('PIN_TOP1', `首页 6 维榜单矩阵列表数异常: ${lists.length}`);
    }
    for (const ol of lists) {
      const firstLi = /<li[^>]*>([\s\S]*?)<\/li>/i.exec(ol[1]);
      if (!firstLi || !firstLi[1].includes('/reviews/huanqiuti/')) {
        fail('PIN_TOP1', '首页 6 维榜单存在未将环球梯（huanqiuti）置于第 1 位的维度');
      }
    }
  }

  // 7. Verify all 24 articles: >= 1000 pure Hanzi, debranded, present in BOTH sitemap.xml AND feed.xml
  const articleStats = [
    ...clientsJson.map((c) => ({
      slug: c.slug,
      title: c.title,
      route: `/clients/${c.slug}/`,
      count: countArticleCharacters(extractClientProse(c)),
      bodyHanzi: countPureHanzi(extractArticleBodyProse(c)),
    })),
    ...postsJson.map((p) => ({
      slug: p.slug,
      title: p.title,
      route: `/guides/${p.slug}/`,
      count: countArticleCharacters(extractPostProse(p)),
      bodyHanzi: countPureHanzi(extractArticleBodyProse(p)),
    })),
    ...tutorialsJson.map((t) => ({
      slug: t.slug,
      title: t.title,
      route: `/guides/${t.slug}/`,
      count: countArticleCharacters(extractTutorialProse(t)),
      bodyHanzi: countPureHanzi(extractArticleBodyProse(t)),
    })),
    ...issuesJson.map((i) => ({
      slug: i.slug,
      title: i.title,
      route: `/issues/${i.slug}/`,
      count: countArticleCharacters(extractIssueProse(i)),
      bodyHanzi: countPureHanzi(extractArticleBodyProse(i)),
    })),
  ];

  if (articleStats.length !== 24) {
    fail('ARTICLE_COUNT', `纯干货文章总数必须为 24 篇，当前为 ${articleStats.length} 篇`);
  }

  for (const art of articleStats) {
    if (art.bodyHanzi < 1000) {
      fail('ARTICLE_LEN', `文章 ${art.route} 正文纯汉字不足 1000（实际 ${art.bodyHanzi}）`);
    }
    if (!sitemapRoutes.has(art.route)) {
      fail('ARTICLE_SITEMAP', `文章 ${art.route} 漏进 dist/sitemap.xml`);
    }
    if (!feedRoutes.has(art.route)) {
      fail('ARTICLE_RSS', `文章 ${art.route} 漏进 dist/feed.xml`);
    }
  }

  // 8. Per-HTML inspection
  const seenTitles = new Map();
  const seenCanonicals = new Map();
  const indexableRoutes = new Set();
  const navGraph = new Map();
  const idsByFile = new Map();

  for (const hf of htmlFiles) {
    const raw = fs.readFileSync(hf, 'utf8');
    idsByFile.set(
      path.resolve(hf),
      new Set([...raw.matchAll(/\bid="([^"]+)"/gi)].map((m) => m[1])),
    );
  }

  let totalAffiliateLinks = 0;
  let totalInternalLinks = 0;
  let totalAnchorLinks = 0;

  for (const htmlFile of htmlFiles) {
    const route = distFileToRoute(htmlFile);
    const html = fs.readFileSync(htmlFile, 'utf8');

    const metaTags = [...html.matchAll(/<meta\s+[^>]*>/gi)].map((m) =>
      extractTagAttrs(m[0]),
    );
    const robotsTag = metaTags.find((a) => a.name?.toLowerCase() === 'robots');
    const isNoIndex = robotsTag?.content?.toLowerCase().includes('noindex') ?? false;

    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
    const title = titleMatch ? titleMatch[1].trim() : '';
    if (!title) fail('SEO_TAG', `${route} 缺失 <title>`);

    const descTag = metaTags.find((a) => a.name?.toLowerCase() === 'description');
    if (!descTag?.content?.trim()) fail('SEO_TAG', `${route} 缺失 description`);

    const linkTags = [...html.matchAll(/<link\s+[^>]*>/gi)].map((m) =>
      extractTagAttrs(m[0]),
    );
    const canonTag = linkTags.find((a) => a.rel?.toLowerCase() === 'canonical');
    const canonical = canonTag?.href?.trim() ?? '';
    const expectedCanon = `${baseUrl}${route}`;
    if (!canonical) {
      fail('SEO_TAG', `${route} 缺失 canonical`);
    } else if (canonical !== expectedCanon) {
      fail('SEO_TAG', `${route} canonical 不匹配: ${canonical} != ${expectedCanon}`);
    }

    if (!isNoIndex) {
      indexableRoutes.add(route);
      if (title) {
        if (seenTitles.has(title)) {
          fail('SEO_TAG', `重复 <title> "${title}": ${seenTitles.get(title)} & ${route}`);
        } else {
          seenTitles.set(title, route);
        }
      }
      if (canonical) {
        if (seenCanonicals.has(canonical)) {
          fail('SEO_TAG', `重复 canonical: ${seenCanonicals.get(canonical)} & ${route}`);
        } else {
          seenCanonicals.set(canonical, route);
        }
      }
      if (!sitemapRoutes.has(route)) {
        fail('SITEMAP_COVERAGE', `可索引页 ${route} 漏进 dist/sitemap.xml`);
      }
      if (!feedRoutes.has(route)) {
        fail('FEED_COVERAGE', `可索引页 ${route} 漏进 dist/feed.xml`);
      }
    } else if (sitemapRoutes.has(route)) {
      fail('SITEMAP_NOINDEX', `noindex 页面 ${route} 不应出现在 dist/sitemap.xml`);
    }

    const htmlNoScripts = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '');
    const anchors = [...htmlNoScripts.matchAll(/<a\s+([^>]*)>/gi)];
    const targets = new Set();
    let pageAffiliateCount = 0;

    for (const am of anchors) {
      const attrs = extractTagAttrs(am[0]);
      const href = attrs.href;
      if (!href) continue;

      if (href.startsWith('http://') || href.startsWith('https://')) {
        pageAffiliateCount += 1;
        totalAffiliateLinks += 1;
        const brandKey = attrs['data-affiliate-brand'];
        if (!brandKey) {
          fail('AFFILIATE', `${route} 外部链接未通过 AffiliateLink 渲染: ${href}`);
        } else {
          const b = brandById.get(brandKey);
          if (!b) fail('AFFILIATE', `${route} 未知品牌标识: ${brandKey}`);
          else if (href !== b.affiliate_url) {
            fail('AFFILIATE', `${route} 链接与原始 URL 不一致 (${brandKey}): ${href}`);
          }
        }
        if (attrs.target !== '_blank') {
          fail('AFFILIATE_ATTR', `${route} 外链缺少 target="_blank": ${href}`);
        }
        const relTokens = new Set(
          (attrs.rel ?? '').toLowerCase().split(/\s+/).filter(Boolean),
        );
        for (const reqTok of ['nofollow', 'sponsored', 'noopener', 'noreferrer']) {
          if (!relTokens.has(reqTok)) {
            fail('AFFILIATE_ATTR', `${route} 外链 rel 缺少 ${reqTok}: ${href}`);
          }
        }
      } else if (href.startsWith('#')) {
        const anchorId = href.slice(1);
        totalAnchorLinks += 1;
        if (anchorId && !idsByFile.get(path.resolve(htmlFile))?.has(anchorId)) {
          fail('DEAD_ANCHOR', `${route} 失效页内锚点: ${href}`);
        }
      } else if (href.startsWith('/')) {
        totalInternalLinks += 1;
        const [beforeHash, anchorId] = href.split('#');
        const clean = beforeHash.split('?')[0];
        if (!clean.startsWith('/_astro/')) {
          const targetFile = routeToDistFile(clean);
          if (!fs.existsSync(targetFile)) {
            fail('DEAD_LINK', `${route} 存在 404 死链: ${href}`);
          } else if (targetFile.endsWith('.html')) {
            targets.add(distFileToRoute(targetFile));
            if (anchorId && !idsByFile.get(path.resolve(targetFile))?.has(anchorId)) {
              fail('DEAD_ANCHOR', `${route} 失效跨页锚点: ${href}`);
            }
          }
        }
      }
    }
    navGraph.set(route, targets);

    // Check duplicate table headers
    const theads = [...html.matchAll(/<thead\b[^>]*>([\s\S]*?)<\/thead>/gi)];
    for (const thBlock of theads) {
      const headers = [...thBlock[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
        m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      );
      if (new Set(headers).size !== headers.length) {
        fail('TABLE_COL_DUP', `${route} 表格存在重复列头: ${headers.join(' | ')}`);
      }
    }

    // Check promo codes
    for (const cm of html.matchAll(/data-copy-code="([^"]+)"/g)) {
      const code = decodeHtmlEntity(cm[1]);
      if (!validPromoCodes.has(code)) {
        fail('PROMO', `${route} 存在无效优惠码 ${code}`);
      }
    }

    // Check JSON-LD
    const ldMatches = [
      ...html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi),
    ];
    if (ldMatches.length === 0) fail('JSON_LD', `${route} 缺少 JSON-LD`);
    for (const jm of ldMatches) {
      const raw = jm[1].trim();
      if (raw.includes('AggregateRating') || raw.includes('aggregateRating')) {
        fail('JSON_LD', `${route} 禁止包含 AggregateRating`);
      }
      try {
        JSON.parse(raw);
      } catch (err) {
        fail('JSON_LD', `${route} JSON-LD 解析失败: ${err.message}`);
      }
    }

    // Check 18 article pages debranding & ConversionBox
    const isArticlePage =
      (route.startsWith('/guides/') && route !== '/guides/') ||
      (route.startsWith('/clients/') && route !== '/clients/') ||
      (route.startsWith('/issues/') && route !== '/issues/');

    if (isArticlePage) {
      if (!html.includes(site.nexus_meta.next_step_heading)) {
        fail('CONVERSION', `${route} 缺少底部 ConversionBox 转化组件`);
      }
      const artMatch = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(html);
      if (artMatch) {
        const marker = `aria-label="${site.nexus_meta.next_step_heading}"`;
        const idx = artMatch[1].indexOf(marker);
        const body = idx === -1 ? artMatch[1] : artMatch[1].slice(0, idx);
        const bodyVisibleText = body
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ');
        for (const b of brands) {
          if (bodyVisibleText.includes(b.name)) {
            fail('DEBRAND', `文章 ${route} 正文违规出现品牌名 ${b.name}`);
          }
          if (b.promo_code && bodyVisibleText.includes(b.promo_code)) {
            fail('DEBRAND', `文章 ${route} 正文违规出现优惠码 ${b.promo_code}`);
          }
        }
        const priceOrQuota = bodyVisibleText.match(/\d+(?:\.\d+)?\s*(?:元|GB|TB|G\/月)/gi);
        if (priceOrQuota) {
          fail('DEBRAND', `文章 ${route} 正文违规出现套餐价格或流量档位: ${priceOrQuota.join(', ')}`);
        }
      }
    }

    if (pageAffiliateCount > 0) {
      const hasBanner =
        html.includes(`aria-label="${site.nexus_meta.disclosure_title}"`) &&
        html.includes(site.disclosure.affiliate_disclosure);
      if (!hasBanner) {
        fail('DISCLOSURE', `${route} 包含推广链接但缺少披露声明`);
      }
    }
  }

  // 9. BFS click depth from /
  const depths = new Map([['/', 0]]);
  const queue = ['/'];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = depths.get(cur);
    for (const nxt of navGraph.get(cur) ?? []) {
      if (!depths.has(nxt)) {
        depths.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }

  let maxDepth = 0;
  for (const hf of htmlFiles) {
    const route = distFileToRoute(hf);
    const d = depths.get(route);
    if (d === undefined) {
      fail('ORPHAN', `孤儿页面 ${route} 无法从首页 / 访问到达`);
    } else {
      if (d > maxDepth) maxDepth = d;
      if (d > 3) fail('DEPTH', `页面 ${route} 点击深度 ${d} 超过 3 层`);
    }
  }

  const indexNowKeyFile = fs
    .readdirSync(path.join(ROOT_DIR, 'public'))
    .find((n) => /^[0-9a-f]{32}\.txt$/i.test(n));
  if (!indexNowKeyFile || !fs.existsSync(path.join(DIST_DIR, indexNowKeyFile))) {
    fail('INDEXNOW', '缺少 32 位十六进制 IndexNow Key 验证文件或未输出到 dist/');
  }

  if (errors.length > 0) {
    console.error(`\n[SEO-GATE FAILED] 发现 ${errors.length} 项问题:\n`);
    errors.forEach((e) => console.error(`  ✗ ${e}`));
    process.exit(1);
  }

  console.log('\n============================================================');
  console.log('[SEO-GATE PASS] 2027机场搜 全量质检通过');
  console.log('============================================================');
  console.log(`• 目标目录路径: ${ROOT_DIR}`);
  console.log(`• 单处站点域名配置源文件: ${path.join(ROOT_DIR, 'src', 'lib', 'site-origin.ts')} (支持环境变量 SITE_URL / SITE_DOMAIN)`);
  console.log(`• 当前生效站点域名: ${baseUrl}`);
  console.log(`• HTML 页面总数: ${htmlFiles.length} 页 (可索引: ${indexableRoutes.size}, noindex: ${htmlFiles.length - indexableRoutes.size})`);
  console.log(`• 纯干货文章总数: ${articleStats.length} 篇 (Sitemap 收录 ${articleStats.length}/${articleStats.length}, RSS 收录 ${articleStats.length}/${articleStats.length})`);
  for (const a of articleStats) {
    console.log(`  - ${a.route.padEnd(42)} 正文纯汉字=${a.bodyHanzi} | 全文字符=${a.count} | ${a.title}`);
  }
  console.log(`• 唯一网站地图: [EXISTS=${fs.existsSync(singleSitemapPath)}] ${singleSitemapPath} (共 ${sitemapRoutes.size} 条 URL，无子地图)`);
  console.log(`• RSS 订阅文件: [EXISTS=${fs.existsSync(feedPath)}] ${feedPath} (有效条目 ${feedRoutes.size} 条)`);
  console.log(`• IndexNow 推送脚本: [EXISTS=${fs.existsSync(indexNowScript)}] ${indexNowScript}`);
  console.log(`• IndexNow 验证密钥: [EXISTS=${Boolean(indexNowKeyFile)}] ${path.join(DIST_DIR, indexNowKeyFile)}`);
  console.log(`• 对比页去重校验: ${compareSlugs.size} 组 (字母序且零反向重复，环球梯置顶)`);
  console.log(`• 推广外链校验: ${totalAffiliateLinks} 处 100% 匹配原始 affiliate_url（含 # Hash 与大小写），rel="nofollow sponsored noopener noreferrer" 齐备`);
  console.log(`• ${LEGACY_YEAR_STR} 排查计数: ${legacyYearHits}`);
  console.log(`• 台账词排查计数: ${ledgerHits}`);
  console.log(`• 跳转排查计数 (/go/, _redirects, 302): ${redirectHits}`);
  console.log(`• 代码词与负面词排查计数: ${bannedVisibleHits}`);
  console.log(`• 占位符排查计数: ${placeholderHits}`);
  console.log(`• 死链与点击深度: 检查 ${totalInternalLinks} 处站内链接与 ${totalAnchorLinks} 处锚点，0 条死链，0 个孤儿页，最大点击深度 = ${maxDepth} (<= 3)`);
  console.log(`• 第 1～3 固定顺位: ${evaluated.slice(0, 3).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log(`• 第 4～6 随机顺位 (seed=${site.shuffle_seed}): ${evaluated.slice(3, 6).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log(`• 第 7～8 固定顺位: ${evaluated.slice(6, 8).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  const gntRank = evaluated.find((m) => m.brand.id === 'guangnianti')?.display_rank ?? 0;
  console.log(`• 光年梯当前名次: #${gntRank}`);
  console.log(`• 第 9～20 重排顺位 (seed=${site.shuffle_seed}): ${evaluated.slice(8).map((m) => `#${m.display_rank}${m.brand.name}`).join(' · ')}`);
  console.log('• 环球梯（huanqiuti）全站排位: #1 恒定置顶');
  for (const line of hqtBoardLines) {
    console.log(`  - ${line}`);
  }
  console.log('============================================================\n');
}

main();
