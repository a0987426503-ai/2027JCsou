import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

function collectHtmlFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectHtmlFiles(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('[错误] dist/ 目录不存在，请先运行 npm run build。');
  process.exit(1);
}

const htmlFiles = collectHtmlFiles(DIST_DIR);
const pageCount = htmlFiles.length;
const OFFLINE_FOLDER_NAME = `离线预览-全站${pageCount}页`;
const OFFLINE_DIR = path.join(ROOT_DIR, OFFLINE_FOLDER_NAME);
const SINGLE_HOME_OUT = path.join(ROOT_DIR, '离线预览-首页.html');
const SINGLE_CATALOG_OUT = path.join(ROOT_DIR, '离线预览-全站导航.html');

const cssCache = new Map();
function readCss(cssHref) {
  if (cssCache.has(cssHref)) return cssCache.get(cssHref);
  const cssPath = path.join(DIST_DIR, cssHref.replace(/^\//, ''));
  if (!fs.existsSync(cssPath)) return null;
  const text = fs.readFileSync(cssPath, 'utf8');
  cssCache.set(cssHref, text);
  return text;
}

function toRelativeOfflineHref(rawHref, fromRelDir) {
  if (!rawHref.startsWith('/') || rawHref.startsWith('//')) return rawHref;
  const hashIdx = rawHref.indexOf('#');
  const hashPart = hashIdx !== -1 ? rawHref.slice(hashIdx) : '';
  const beforeHash = hashIdx !== -1 ? rawHref.slice(0, hashIdx) : rawHref;

  const qIdx = beforeHash.indexOf('?');
  const queryPart = qIdx !== -1 ? beforeHash.slice(qIdx) : '';
  const cleanPath = qIdx !== -1 ? beforeHash.slice(0, qIdx) : beforeHash;

  let targetRel;
  if (cleanPath === '/' || cleanPath === '') {
    targetRel = 'index.html';
  } else if (/\.(xml|json|txt|html)$/i.test(cleanPath)) {
    targetRel = cleanPath.replace(/^\//, '');
  } else {
    targetRel = `${cleanPath.replace(/^\/|\/$/g, '')}/index.html`;
  }

  const relPosix = path.posix.relative(fromRelDir, targetRel) || 'index.html';
  return `${relPosix}${queryPart}${hashPart}`;
}

for (const entry of fs.readdirSync(ROOT_DIR, { withFileTypes: true })) {
  if (entry.isDirectory() && entry.name.startsWith('离线预览-全站')) {
    fs.rmSync(path.join(ROOT_DIR, entry.name), { recursive: true, force: true });
  }
}
fs.mkdirSync(OFFLINE_DIR, { recursive: true });

for (const entry of fs.readdirSync(DIST_DIR, { withFileTypes: true })) {
  if (entry.isFile() && /\.(xml|json|txt)$/i.test(entry.name)) {
    fs.copyFileSync(path.join(DIST_DIR, entry.name), path.join(OFFLINE_DIR, entry.name));
  }
}

const directoryItems = [];

for (const srcPath of htmlFiles) {
  const relPosix = path.relative(DIST_DIR, srcPath).replace(/\\/g, '/');
  const fromRelDir = path.posix.dirname(relPosix) === '.' ? '' : path.posix.dirname(relPosix);

  let html = fs.readFileSync(srcPath, 'utf8');

  html = html.replace(
    /<link\s+rel="stylesheet"\s+href="(\/_astro\/[^"]+\.css)"\s*\/?>/gi,
    (match, cssHref) => {
      const css = readCss(cssHref);
      return css !== null ? `<style>\n${css}\n</style>` : match;
    },
  );

  html = html.replace(/<a\b([^>]*?)\bhref="(\/[^"]*)"([^>]*)>/gi, (_m, pre, hrefVal, post) => {
    const offlineHref = toRelativeOfflineHref(hrefVal, fromRelDir);
    return `<a${pre}href="${offlineHref}"${post}>`;
  });

  html = html.replace(/<form\b([^>]*?)\baction="\/search\/"([^>]*)>/gi, (_m, pre, post) => {
    const offlineAction = toRelativeOfflineHref('/search/', fromRelDir);
    return `<form${pre}action="${offlineAction}"${post}>`;
  });

  const outPath = path.join(OFFLINE_DIR, relPosix);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');

  if (relPosix === 'index.html') {
    const rootHomeHtml = html.replace(
      /href="((?!https?:\/\/|#|mailto:)[^"]+)"/g,
      (_m, relHref) => {
        if (relHref === 'index.html') return 'href="离线预览-首页.html"';
        return `href="${OFFLINE_FOLDER_NAME}/${relHref}"`;
      },
    );
    fs.writeFileSync(SINGLE_HOME_OUT, rootHomeHtml, 'utf8');
  }

  const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? titleMatch[1].trim() : relPosix;
  const route = relPosix === 'index.html' ? '/' : `/${relPosix.replace(/index\.html$/, '')}`;
  directoryItems.push({ route, relPosix, title });
}

directoryItems.sort((a, b) => a.route.localeCompare(b.route));

const groups = [
  {
    label: '首页与核心栏目',
    test: (r) => !/^\/(reviews|compare|recommend|clients|guides|issues)\/.+/.test(r),
  },
  { label: '服务商评测档案（20 家）', test: (r) => r.startsWith('/reviews/') },
  {
    label: '1v1 对比横评（66 组）',
    test: (r) => r.startsWith('/compare/') && r !== '/compare/',
  },
  {
    label: '场景选型专题（8 大专题）',
    test: (r) => r.startsWith('/recommend/') && r !== '/recommend/',
  },
  {
    label: '客户端适配指南（6 篇）',
    test: (r) => r.startsWith('/clients/') && r !== '/clients/',
  },
  {
    label: '技术指南与教程（7 篇）',
    test: (r) => r.startsWith('/guides/') && r !== '/guides/',
  },
  {
    label: '常见故障排障（5 篇）',
    test: (r) => r.startsWith('/issues/') && r !== '/issues/',
  },
];

function buildCatalogHtml(prefixPath, homeHref) {
  const sectionsHtml = groups
    .map((g) => {
      const list = directoryItems.filter((x) => g.test(x.route));
      const cards = list
        .map(
          (x) =>
            `<a href="${prefixPath}${x.relPosix}" style="display:block;padding:12px 14px;border:1px solid #d8dee9;border-radius:12px;background:#ffffff;text-decoration:none;color:#111827;">
              <div style="font-family:monospace;font-size:12px;color:#4c1d95;font-weight:700;">${x.route}</div>
              <div style="margin-top:4px;font-size:13px;font-weight:600;line-height:1.45;color:#111827;">${x.title}</div>
            </a>`,
        )
        .join('\n');
      return `<section style="margin-top:26px;">
        <h2 style="font-size:16px;font-weight:800;color:#111827;border-bottom:2px solid #4c1d95;padding-bottom:6px;">${g.label}（${list.length} 页）</h2>
        <div style="margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px;">${cards}</div>
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>曜石云枢（站点E）全站 ${directoryItems.length} 页离线导航目录</title>
</head>
<body style="margin:0;background:#f5f6f8;color:#111827;font-family:'PingFang SC','Microsoft YaHei',sans-serif;">
  <header style="background:linear-gradient(135deg,#3b0764,#4c1d95,#1e1b4b);color:#ffffff;padding:22px 24px;">
    <div style="max-width:1240px;margin:0 auto;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
      <div>
        <div style="font-size:12px;color:#67e8f9;font-weight:700;">站点 E（曜石云枢）2027 全站离线预览索引</div>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:800;">全站 ${directoryItems.length} 个静态页面直达目录</h1>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <a href="${homeHref}" style="background:#e11d48;color:#ffffff;padding:9px 16px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:700;white-space:nowrap;">打开首页总览 →</a>
      </div>
    </div>
  </header>
  <main style="max-width:1240px;margin:0 auto;padding:20px 24px 48px;">
    ${sectionsHtml}
  </main>
</body>
</html>`;
}

const innerDirOut = path.join(OFFLINE_DIR, `全站${pageCount}页目录.html`);
fs.writeFileSync(innerDirOut, buildCatalogHtml('./', './index.html'), 'utf8');
fs.writeFileSync(
  SINGLE_CATALOG_OUT,
  buildCatalogHtml(`./${OFFLINE_FOLDER_NAME}/`, `./${OFFLINE_FOLDER_NAME}/index.html`),
  'utf8',
);

console.log(`[PASS] 已生成全站 ${pageCount} 页离线可点击镜像目录: ${OFFLINE_DIR}`);
console.log(`[PASS] 已生成全站目录导航页 (根目录): ${SINGLE_CATALOG_OUT}`);
console.log(`[PASS] 已生成全站目录导航页 (包内): ${innerDirOut}`);
console.log(`[PASS] 已生成首页离线单文件: ${SINGLE_HOME_OUT}`);
