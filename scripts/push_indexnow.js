import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getNexusSiteOrigin, normalizeOriginUrl } from '../src/lib/site-origin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

function parseCliArgs(argv) {
  const args = {};
  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const eq = raw.indexOf('=');
    if (eq !== -1) args[raw.slice(2, eq)] = raw.slice(eq + 1);
    else args[raw.slice(2)] = 'true';
  }
  return args;
}

function readPublicKeyFile() {
  if (!fs.existsSync(PUBLIC_DIR)) return '';
  const hit = fs.readdirSync(PUBLIC_DIR).find((n) => /^[0-9a-f]{32}\.txt$/i.test(n));
  return hit ? fs.readFileSync(path.join(PUBLIC_DIR, hit), 'utf8').trim() : '';
}

function extractXmlUrls(xmlPath, sourceOrigin, targetOrigin, visited = new Set()) {
  if (!fs.existsSync(xmlPath) || visited.has(xmlPath)) return [];
  visited.add(xmlPath);

  const xml = fs.readFileSync(xmlPath, 'utf8');
  const out = [];

  if (/<sitemapindex\b/i.test(xml)) {
    for (const sm of xml.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)) {
      const m = /<loc>(.*?)<\/loc>/i.exec(sm[1]);
      if (!m) continue;
      const loc = m[1].trim();
      const childRel = loc.startsWith(sourceOrigin)
        ? loc.slice(sourceOrigin.length).replace(/^\//, '')
        : path.basename(loc);
      out.push(
        ...extractXmlUrls(path.join(DIST_DIR, childRel), sourceOrigin, targetOrigin, visited),
      );
    }
  }

  if (/<urlset\b/i.test(xml)) {
    for (const u of xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
      const m = /<loc>(.*?)<\/loc>/i.exec(u[1]);
      if (!m) continue;
      const loc = m[1].trim();
      if (!loc || loc.endsWith('.xml')) continue;
      out.push(loc.startsWith(sourceOrigin) ? `${targetOrigin}${loc.slice(sourceOrigin.length)}` : loc);
    }
  }

  return out;
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const dryRun = cli['dry-run'] === 'true';

  const key = cli.key ?? process.env.INDEXNOW_KEY ?? readPublicKeyFile();
  const cliOrigin =
    normalizeOriginUrl(cli['base-url']) ??
    normalizeOriginUrl(cli.host) ??
    normalizeOriginUrl(cli.domain);
  const envOrigin = normalizeOriginUrl(process.env.INDEXNOW_HOST);
  const targetOrigin = cliOrigin ?? envOrigin ?? getNexusSiteOrigin();
  const host = new URL(targetOrigin).host;
  const endpoint =
    cli.endpoint ?? process.env.INDEXNOW_ENDPOINT ?? 'https://api.indexnow.org/indexnow';

  if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    console.error('[IndexNow] 未能读取到合法 8~128 位密钥。');
    process.exit(1);
  }

  const rootSitemap = path.join(DIST_DIR, 'sitemap.xml');
  if (!fs.existsSync(rootSitemap)) {
    console.error(`[IndexNow] 未找到 ${rootSitemap}，请先运行 npm run build。`);
    process.exit(1);
  }

  const sourceOrigin = getNexusSiteOrigin();
  const urlList = [
    ...new Set(extractXmlUrls(rootSitemap, sourceOrigin, targetOrigin.replace(/\/$/, ''))),
  ];

  const payload = {
    host,
    key,
    keyLocation: `${targetOrigin.replace(/\/$/, '')}/${key}.txt`,
    urlList,
  };

  console.log(`[IndexNow] 目标主机: ${host} | 待推送 URL: ${urlList.length} 条`);
  if (dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`[IndexNow] 推送失败 HTTP ${res.status}: ${text}`);
    process.exit(1);
  }
  console.log(`[IndexNow] 推送成功 HTTP ${res.status}`);
}

main().catch((err) => {
  console.error('[IndexNow] 异常:', err);
  process.exit(1);
});
