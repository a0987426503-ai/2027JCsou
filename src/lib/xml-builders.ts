import {
  clientArticles,
  compareMatchups,
  guidePosts,
  issueArticles,
  nexusSite,
  rawBrands,
  topicDefinitions,
  tutorialArticles,
} from './nexus-data.ts';

export interface UrlXmlRecord {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
}

export function escapeXml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function buildUrlsetXml(records: readonly UrlXmlRecord[]): string {
  const entries = records
    .map(
      (r) => `  <url>
    <loc>${escapeXml(r.loc)}</loc>${
        r.lastmod ? `\n    <lastmod>${escapeXml(r.lastmod)}</lastmod>` : ''
      }${
        r.changefreq
          ? `\n    <changefreq>${escapeXml(r.changefreq)}</changefreq>`
          : ''
      }${
        r.priority ? `\n    <priority>${escapeXml(r.priority)}</priority>` : ''
      }
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

export function buildSitemapIndexXml(sitemapNames: readonly string[]): string {
  const base = nexusSite.base_url.replace(/\/$/, '');
  const updated = nexusSite.data_updated_at;
  const rows = sitemapNames
    .map(
      (name) => `  <sitemap>
    <loc>${escapeXml(`${base}/${name}`)}</loc>
    <lastmod>${escapeXml(updated)}</lastmod>
  </sitemap>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows}
</sitemapindex>
`;
}

export const SUB_SITEMAP_FILES = [
  'sitemap-0.xml',
  'sitemap-main.xml',
  'sitemap-reviews.xml',
  'sitemap-compare.xml',
  'sitemap-topics.xml',
  'sitemap-guides.xml',
] as const;

export function getMainSitemapRecords(): UrlXmlRecord[] {
  const base = nexusSite.base_url.replace(/\/$/, '');
  const updated = nexusSite.data_updated_at;
  const paths: Array<{ path: string; priority: string; changefreq: string }> = [
    { path: '/', priority: '1.0', changefreq: 'weekly' },
    { path: '/ranking/', priority: '0.9', changefreq: 'weekly' },
    { path: '/providers/', priority: '0.9', changefreq: 'weekly' },
    { path: '/tier-list/', priority: '0.8', changefreq: 'weekly' },
    { path: '/database/', priority: '0.8', changefreq: 'weekly' },
    { path: '/compare/', priority: '0.8', changefreq: 'weekly' },
    { path: '/recommend/', priority: '0.8', changefreq: 'weekly' },
    { path: '/guides/', priority: '0.8', changefreq: 'weekly' },
    { path: '/clients/', priority: '0.8', changefreq: 'weekly' },
    { path: '/issues/', priority: '0.8', changefreq: 'weekly' },
    { path: '/methodology/', priority: '0.7', changefreq: 'monthly' },
    { path: '/about/', priority: '0.5', changefreq: 'monthly' },
    { path: '/disclaimer/', priority: '0.5', changefreq: 'monthly' },
    { path: '/changelog/', priority: '0.5', changefreq: 'monthly' },
  ];

  return paths.map((p) => ({
    loc: `${base}${p.path}`,
    lastmod: updated,
    changefreq: p.changefreq,
    priority: p.priority,
  }));
}

export function getReviewSitemapRecords(): UrlXmlRecord[] {
  const base = nexusSite.base_url.replace(/\/$/, '');
  return rawBrands.map((b) => ({
    loc: `${base}/reviews/${b.slug}/`,
    lastmod: b.data_updated_at,
    changefreq: 'weekly',
    priority: b.featured ? '0.9' : '0.7',
  }));
}

export function getCompareSitemapRecords(): UrlXmlRecord[] {
  const base = nexusSite.base_url.replace(/\/$/, '');
  const updated = nexusSite.data_updated_at;
  return compareMatchups.map((pair) => ({
    loc: `${base}/compare/${pair.pair_slug}/`,
    lastmod: updated,
    changefreq: 'monthly',
    priority: '0.7',
  }));
}

export function getTopicSitemapRecords(): UrlXmlRecord[] {
  const base = nexusSite.base_url.replace(/\/$/, '');
  return topicDefinitions.map((t) => ({
    loc: `${base}/recommend/${t.slug}/`,
    lastmod: t.updated_at,
    changefreq: 'weekly',
    priority: '0.8',
  }));
}

export function getGuideSitemapRecords(): UrlXmlRecord[] {
  const base = nexusSite.base_url.replace(/\/$/, '');
  return [
    ...clientArticles.map((c) => ({
      loc: `${base}/clients/${c.slug}/`,
      lastmod: c.updated_at,
      changefreq: 'monthly',
      priority: '0.8',
    })),
    ...guidePosts.map((p) => ({
      loc: `${base}/guides/${p.slug}/`,
      lastmod: p.updated_at,
      changefreq: 'monthly',
      priority: '0.8',
    })),
    ...tutorialArticles.map((t) => ({
      loc: `${base}/guides/${t.slug}/`,
      lastmod: t.updated_at,
      changefreq: 'monthly',
      priority: '0.8',
    })),
    ...issueArticles.map((i) => ({
      loc: `${base}/issues/${i.slug}/`,
      lastmod: i.updated_at,
      changefreq: 'monthly',
      priority: '0.8',
    })),
  ];
}

export function getAllSitemapRecords(): UrlXmlRecord[] {
  return [
    ...getMainSitemapRecords(),
    ...getReviewSitemapRecords(),
    ...getCompareSitemapRecords(),
    ...getTopicSitemapRecords(),
    ...getGuideSitemapRecords(),
  ];
}
