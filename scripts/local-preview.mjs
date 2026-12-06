import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function resolveDistFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const safeRel = path.normalize(clean).replace(/^(\.\.[/\\])+/, '');
  const candidate = path.join(DIST_DIR, safeRel);

  if (!candidate.startsWith(DIST_DIR)) return null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;

  const indexCandidate = path.join(candidate, 'index.html');
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) {
    return indexCandidate;
  }
  return null;
}

function openInBrowser(url) {
  if (process.platform === 'win32') {
    exec(`cmd /c start "" "${url}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

function startServer(port, shouldOpen) {
  const server = http.createServer((req, res) => {
    const filePath = resolveDistFile(req.url ?? '/');
    if (!filePath) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && port < 4360) {
      startServer(port + 1, shouldOpen);
      return;
    }
    console.error(`[预览服务启动失败] ${err.message}`);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}/`;
    console.log('====================================================');
    console.log('站点 E（曜石云枢）2027 全站本地预览服务已启动');
    console.log(`访问地址: ${url}`);
    console.log('说明: 保持窗口运行即可本地浏览全站 127 个静态页面与站内搜索。');
    console.log('====================================================');
    if (shouldOpen) openInBrowser(url);
  });
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('[错误] 未找到 dist/ 目录，请先运行 npm run build。');
  process.exit(1);
}

const shouldOpen = process.argv.includes('--open');
const portArg = process.argv.find((a) => a.startsWith('--port='));
const startPort = portArg ? Number(portArg.split('=')[1]) || 4321 : 4321;
startServer(startPort, shouldOpen);
