// 로컬 개발 서버: 정적 파일 + api/ 함수를 함께 실행합니다 (Vercel dev 없이 동작).
// 실행: node scripts/dev-server.js  →  http://localhost:3000
// 시크릿 키는 .env.local 에서 읽습니다 (커밋되지 않음).
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// .env.local 로드 (이미 설정된 환경변수는 덮어쓰지 않음)
const envFile = path.join(ROOT, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname.startsWith('/api/')) {
    const rel = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
    const file = [path.join(ROOT, 'api', rel + '.js'), path.join(ROOT, 'api', rel, 'index.js')]
      .find((f) => fs.existsSync(f) && !f.includes(path.sep + '_lib' + path.sep));
    if (!file) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'API를 찾을 수 없습니다.' }));
    }
    try {
      delete require.cache[require.resolve(file)];
      await require(file)(req, res);
    } catch (err) {
      console.error('[api error]', url.pathname, err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const full = path.normalize(path.join(ROOT, pathname));
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  res.setHeader('Content-Type', MIME[path.extname(full)] || 'application/octet-stream');
  fs.createReadStream(full).pipe(res);
});

server.listen(PORT, () => {
  console.log(`http://localhost:${PORT}`);
  console.log(process.env.TOSS_SECRET_KEY ? 'TOSS_SECRET_KEY: 설정됨' : 'TOSS_SECRET_KEY: 없음 (승인 API는 실패합니다)');
});
