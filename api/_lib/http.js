// Vercel Node 함수용 작은 헬퍼.
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

async function readJson(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  }
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function queryOf(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

// 다른 사이트에서 보낸 요청은 거절합니다. Origin 헤더가 있으면 이 서버의 호스트와 같아야 합니다.
function sameOrigin(req) {
  const origin = req.headers && req.headers.origin;
  if (!origin) return true;
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    return new URL(origin).host === String(host || '').split(',')[0].trim();
  } catch {
    return false;
  }
}

// 본문이 JSON 으로 선언된 요청인지 (폼 전송 형태의 다른 사이트 요청을 막는 데 씁니다)
function isJsonRequest(req) {
  return /^application\/json\b/i.test(String((req.headers && req.headers['content-type']) || ''));
}

module.exports = { send, redirect, readJson, queryOf, sameOrigin, isJsonRequest };
