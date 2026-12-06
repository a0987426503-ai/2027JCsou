import fs from 'node:fs';

/**
 * 站点 E（曜石云枢）单处站点域名配置变量：
 * 正式域名已切换为 `https://2027wendingjichang.click`，全站 Sitemap、RSS、Canonical 与 IndexNow 自动同步；
 * 如需临时覆盖可通过环境变量 `SITE_URL` / `SITE_DOMAIN` 注入。
 */
export const NEXUS_SITE_ORIGIN = 'https://2027wendingjichang.click';

export function normalizeOriginUrl(raw: string | undefined | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(candidate).origin;
  } catch {
    return null;
  }
}

export function getNexusSiteOrigin(): string {
  const envOrigin =
    normalizeOriginUrl(process.env.SITE_URL) ??
    normalizeOriginUrl(process.env.SITE_DOMAIN);
  if (envOrigin) return envOrigin;

  const configuredOrigin = normalizeOriginUrl(NEXUS_SITE_ORIGIN);
  if (configuredOrigin) return configuredOrigin;

  try {
    const siteJsonUrl = new URL('../data/site.json', import.meta.url);
    const parsed = JSON.parse(fs.readFileSync(siteJsonUrl, 'utf8')) as {
      base_url?: string;
      domain?: string;
    };
    return (
      normalizeOriginUrl(parsed.base_url) ??
      normalizeOriginUrl(parsed.domain) ??
      NEXUS_SITE_ORIGIN
    );
  } catch {
    return NEXUS_SITE_ORIGIN;
  }
}

export function getNexusSiteHost(): string {
  return new URL(getNexusSiteOrigin()).host;
}
