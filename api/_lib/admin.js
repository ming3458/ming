// 관리자 로그인·세션·권한 확인과 관리자용 예약 조회 (서버 전용). node:crypto 만 씁니다. 사용법은 ADMIN.md.
//
// 비밀번호: 환경변수 ADMIN_PASSWORD_HASH(scrypt 해시, 권장) 또는 ADMIN_PASSWORD(12자 이상).
//   둘 다 없거나, 해시 형식이 틀렸거나, 비밀번호가 12자보다 짧으면 관리자 로그인은 꺼집니다(503). 기본 비밀번호는 없습니다.
// 세션: 쿠키 atelier_admin (HttpOnly, SameSite=Strict, Path=/api, 8시간, 운영·https 에서는 Secure).
//   쿠키의 토큰 원문은 저장하지 않고 AUTH_SECRET HMAC 만 admin_sessions.id 로 저장합니다. 로그아웃하면 DB 에서 폐기합니다.
//   비밀번호(또는 해시)나 AUTH_SECRET 을 바꾸면 기존 관리자 세션은 모두 무효가 됩니다.
// 무차별 대입 방지: IP(해시)별 15분에 5회 실패하면 잠깁니다. 전체 실패가 1시간에 100회를 넘으면 모든 IP가 잠깁니다.
// 비밀번호·해시·토큰은 응답과 로그에 절대 담지 않습니다.
const crypto = require('node:crypto');
const { query } = require('./db');
const auth = require('./auth');
const { sameOrigin, isJsonRequest } = require('./http');

const ADMIN_COOKIE = 'atelier_admin';
const ADMIN_SESSION_TTL_SEC = 8 * 60 * 60;   // 관리자 로그인 유지 8시간 (연장 없음)
const MIN_PASSWORD_LEN = 12;                 // ADMIN_PASSWORD 최소 길이
const MAX_INPUT_LEN = 256;                   // 입력 비밀번호 최대 길이
const LOCK_WINDOW_MIN = 15;                  // IP별 실패 횟수를 세는 시간
const MAX_FAILS_PER_IP = 5;                  // 이 시간 안에 허용되는 실패 횟수
const GLOBAL_WINDOW_MIN = 60;
const MAX_FAILS_GLOBAL = 100;                // 모든 IP 합계 (분산 공격 대비)
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

// 결제가 끝난 예약의 진행 상태. 관리자가 이 안에서만 바꿀 수 있습니다.
const FULFILLMENT = ['예약 접수', '준비 중', '픽업 가능', '픽업 완료'];
// 토스 전액 취소(환불)를 할 수 있는 상태 (픽업 완료 전, 결제키 있음)
const REFUNDABLE = ['예약 접수', '준비 중', '픽업 가능'];

const ERR = {
  notConfigured: { status: 503, code: 'admin_not_configured', error: '관리자 로그인을 사용할 수 없습니다. 서버 설정을 확인해 주세요.' },
  unauthorized: { status: 401, code: 'admin_unauthorized', error: '관리자 로그인이 필요합니다.' },
  forbidden: { status: 403, code: 'forbidden', error: '허용되지 않은 요청입니다.' },
  badRequest: { status: 400, code: 'bad_request', error: '요청 형식이 올바르지 않습니다.' },
  wrongPassword: { status: 401, code: 'wrong_password', error: '비밀번호가 올바르지 않습니다.' },
  locked: { status: 429, code: 'too_many_attempts', error: `로그인 시도가 너무 많습니다. ${LOCK_WINDOW_MIN}분 뒤 다시 시도해 주세요.` },
};

// ── 비밀번호 설정 ──────────────────────────────────────────────────────────
// 해시 형식: scrypt:N:r:p:소금(base64url):해시(base64url, 32바이트). 만드는 명령은 ADMIN.md.
function parseHash(s) {
  const parts = s.split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return null;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const powerOfTwo = Number.isInteger(N) && N >= 2 ** 14 && N <= 2 ** 17 && (N & (N - 1)) === 0;
  if (!powerOfTwo || !Number.isInteger(r) || r < 1 || r > 16 || !Number.isInteger(p) || p < 1 || p > 4) return null;
  const salt = Buffer.from(parts[4], 'base64url');
  const hash = Buffer.from(parts[5], 'base64url');
  if (salt.length < 16 || hash.length !== 32) return null;
  return { kind: 'scrypt', N, r, p, salt, hash };
}

// 지금 설정된 관리자 비밀번호. 쓸 수 없으면 null (→ 관리자 기능 전체 503).
// fp: 세션 id 에 섞는 설정 지문. 비밀번호를 바꾸면 값이 달라져 기존 세션이 모두 무효가 됩니다.
function adminCredential() {
  if (!auth.authSecret()) return null;
  const hashEnv = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
  if (hashEnv) {
    const parsed = parseHash(hashEnv); // 해시가 있는데 형식이 틀리면 ADMIN_PASSWORD 로 넘어가지 않고 꺼집니다.
    return parsed ? { ...parsed, fp: auth.hmac('admin-cred', hashEnv) } : null;
  }
  const pw = String(process.env.ADMIN_PASSWORD || '');
  if (pw.length < MIN_PASSWORD_LEN) return null;
  return { kind: 'plain', secret: pw, fp: auth.hmac('admin-cred', 'plain:' + pw) };
}

const adminConfigured = () => !!adminCredential();

const scryptAsync = (pw, salt, { N, r, p }) => new Promise((resolve, reject) => {
  crypto.scrypt(pw, salt, 32, { N, r, p, maxmem: 256 * N * r + 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
});

// 상수 시간 비교. 길이가 같은 값(HMAC·scrypt 결과)끼리만 비교합니다.
async function verifyPassword(cred, input) {
  const pw = typeof input === 'string' ? input : '';
  if (cred.kind === 'scrypt') {
    const derived = await scryptAsync(pw, cred.salt, cred);
    return crypto.timingSafeEqual(derived, cred.hash);
  }
  const key = crypto.createHmac('sha256', auth.authSecret()).update('admin-pw').digest();
  const a = crypto.createHmac('sha256', key).update(pw).digest();
  const b = crypto.createHmac('sha256', key).update(cred.secret).digest();
  return crypto.timingSafeEqual(a, b);
}

// ── 요청 제한 (admin_login_attempts) ───────────────────────────────────────
// ok: NULL(확인 중), false(실패), true(성공). 확인 중인 시도도 실패로 셉니다 (동시 요청 방지).
async function failCount(ipHash) {
  const { rows } = await query(
    `SELECT count(*)::int AS n FROM admin_login_attempts
     WHERE ip_hash = $1 AND ok IS NOT TRUE AND created_at > now() - $2::int * interval '1 minute'`,
    [ipHash, LOCK_WINDOW_MIN],
  );
  return rows[0].n;
}

async function globalFailCount() {
  const { rows } = await query(
    `SELECT count(*)::int AS n FROM admin_login_attempts
     WHERE ok IS NOT TRUE AND created_at > now() - $1::int * interval '1 minute'`,
    [GLOBAL_WINDOW_MIN],
  );
  return rows[0].n;
}

// 오래된 시도 기록과 끝난 세션은 로그인할 때마다 조금씩 지웁니다 (IP 해시를 오래 두지 않기 위해).
async function cleanup() {
  await query(`DELETE FROM admin_login_attempts WHERE created_at < now() - interval '1 day'`);
  await query(`DELETE FROM admin_sessions WHERE expires_at < now() OR revoked_at IS NOT NULL`);
}

// ── 세션 (admin_sessions) ─────────────────────────────────────────────────
const sessionId = (cred, token) => auth.hmac('admin-session', cred.fp + ':' + token);

function adminCookie(token, req, maxAge) {
  const parts = [`${ADMIN_COOKIE}=${token}`, 'Path=/api', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (auth.isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}
const sessionCookie = (token, req) => adminCookie(token, req, ADMIN_SESSION_TTL_SEC);
const clearCookie = (req) => adminCookie('', req, 0);

function tokenFrom(req) {
  const t = auth.parseCookies(req)[ADMIN_COOKIE];
  return t && TOKEN_RE.test(t) ? t : null;
}

// 유효한 관리자 세션이면 { id, expiresAt }, 아니면 null
async function getAdminSession(req, cred = adminCredential()) {
  const token = tokenFrom(req);
  if (!cred || !token) return null;
  const id = sessionId(cred, token);
  const { rows } = await query(
    `SELECT id, expires_at FROM admin_sessions WHERE id = $1 AND revoked_at IS NULL AND expires_at > now()`,
    [id],
  );
  return rows[0] ? { id, expiresAt: new Date(rows[0].expires_at).toISOString() } : null;
}

async function revokeAdminSession(req) {
  const cred = adminCredential();
  const token = tokenFrom(req);
  if (!cred || !token) return false;
  await query(`UPDATE admin_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [sessionId(cred, token)]);
  return true;
}

// ── 로그인 ────────────────────────────────────────────────────────────────
// 성공: { ok: true, token, expiresAt }, 실패: { status, code, error }
async function login(req, password) {
  const cred = adminCredential();
  if (!cred) return ERR.notConfigured;
  if (typeof password !== 'string' || !password || password.length > MAX_INPUT_LEN) {
    return { status: 400, code: 'invalid_input', error: '비밀번호를 입력해 주세요.' };
  }

  const ipHash = auth.hmac('admin-ip', auth.clientIp(req));
  await cleanup();
  if (await failCount(ipHash) >= MAX_FAILS_PER_IP || await globalFailCount() >= MAX_FAILS_GLOBAL) return ERR.locked;

  // 시도를 먼저 기록한 뒤 다시 셉니다. 동시에 여러 번 보내도 한도를 넘지 못합니다.
  const attemptId = crypto.randomUUID();
  await query(
    `INSERT INTO admin_login_attempts (id, ip_hash, ok, created_at) VALUES ($1, $2, NULL, now())`,
    [attemptId, ipHash],
  );
  if (await failCount(ipHash) > MAX_FAILS_PER_IP) {
    await query(`UPDATE admin_login_attempts SET ok = false WHERE id = $1`, [attemptId]);
    return ERR.locked;
  }

  const good = await verifyPassword(cred, password);
  await query(`UPDATE admin_login_attempts SET ok = $2 WHERE id = $1`, [attemptId, good]);
  if (!good) return ERR.wrongPassword;

  const token = auth.randomToken();
  const { rows } = await query(
    `INSERT INTO admin_sessions (id, created_at, expires_at)
     VALUES ($1, now(), now() + $2::int * interval '1 second') RETURNING expires_at`,
    [sessionId(cred, token), ADMIN_SESSION_TTL_SEC],
  );
  return { ok: true, token, expiresAt: new Date(rows[0].expires_at).toISOString() };
}

// ── 권한 확인 (관리자 전용 API 공용) ───────────────────────────────────────
// write: 상태를 바꾸는 요청이면 true → 같은 사이트(Origin) + JSON 요청이어야 합니다 (CSRF 방지).
// 통과: { ok: true, session }, 실패: { status, code, error }
async function requireAdmin(req, { write = false } = {}) {
  const cred = adminCredential();
  if (!cred) return ERR.notConfigured;
  if (write) {
    if (!sameOrigin(req)) return ERR.forbidden;
    if (!isJsonRequest(req)) return ERR.badRequest;
  }
  const session = await getAdminSession(req, cred);
  return session ? { ok: true, session } : ERR.unauthorized;
}

// 관리자 테이블이 아직 없을 때(scripts/schema-admin.sql 미적용) 쓰는 판단
const isSchemaMissing = (err) => !!err && (err.code === '42P01' || err.code === '42703');

// ── 관리자 예약 목록 ───────────────────────────────────────────────────────
// 관리자 화면에는 이름·휴대폰 번호 전체를 보여 줍니다. 생년월일·마케팅 동의·결제키는 보내지 않습니다.
function adminOrderView(r) {
  return {
    id: r.id,
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    productCode: r.product_code,
    productName: r.product_name,
    qty: r.qty,
    unitPrice: r.unit_price,
    unitDiscount: r.unit_discount,
    total: r.total,
    pricingType: r.pricing_type,
    pickupDate: r.pickup_date,
    pickupSlot: r.pickup_slot,
    name: r.name,
    phone: r.phone,
    status: r.status,
    paid: !!r.has_payment,
    approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : null,
    method: r.method || null,
    refundable: !!r.has_payment && REFUNDABLE.includes(r.status),
  };
}

const LIST_COLUMNS = `id, created_at, product_code, product_name, qty, unit_price, unit_discount, total, pricing_type,
  pickup_date, pickup_slot, name, phone, status, (payment_key IS NOT NULL) AS has_payment, approved_at, method`;

// 분리 보관(archived_at)된 예약은 빼고 봅니다. schema-retention.sql 적용 전(컬럼 없음)에는 분리 보관된 예약도 없으므로 조건 없이 다시 조회합니다.
async function queryActive(build) {
  try {
    return await query(...build('archived_at IS NULL'));
  } catch (err) {
    if (err && err.code === '42703') return query(...build('TRUE'));
    throw err;
  }
}

// limit: 1~100 (기본 50), offset: 0 이상. 최신 예약부터.
async function listOrders({ limit = 50, offset = 0 } = {}) {
  const lim = Math.max(1, Math.min(100, Math.floor(Number(limit)) || 50));
  const off = Math.max(0, Math.min(1e6, Math.floor(Number(offset)) || 0));
  const list = await queryActive((active) => [
    `SELECT ${LIST_COLUMNS} FROM orders WHERE ${active} ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2`,
    [lim + 1, off],
  ]);
  const total = await queryActive((active) => [`SELECT count(*)::int AS n FROM orders WHERE ${active}`, []]);
  const byProduct = await queryActive((active) => [
    `SELECT product_code, count(*)::int AS orders, COALESCE(sum(qty), 0)::int AS qty,
       COALESCE(sum(total), 0)::bigint AS amount, COALESCE(sum(unit_discount * qty), 0)::bigint AS discount
     FROM orders WHERE ${active} AND status = ANY($1::text[]) GROUP BY product_code`,
    [FULFILLMENT],
  ]);
  const products = {};
  let count = 0;
  let amount = 0;
  let discount = 0;
  for (const r of byProduct.rows) {
    products[r.product_code] = { orders: Number(r.orders) || 0, qty: Number(r.qty) || 0 };
    count += Number(r.orders) || 0;
    amount += Number(r.amount) || 0;
    discount += Number(r.discount) || 0;
  }
  const rows = list.rows.slice(0, lim);
  return {
    orders: rows.map(adminOrderView),
    limit: lim,
    offset: off,
    total: Number(total.rows[0] && total.rows[0].n) || 0,
    hasMore: list.rows.length > lim,
    summary: { count, amount, discount, products },
  };
}

// 결제가 끝난 예약의 진행 상태 변경 (예약 접수 ↔ 준비 중 ↔ 픽업 가능 ↔ 픽업 완료).
// 취소·환불은 여기서 하지 않고 /api/payments/cancel (토스 전액 취소)로만 합니다.
async function setOrderStatus(orderId, status) {
  const { findById } = require('./orders');
  if (!FULFILLMENT.includes(status)) return { status: 400, code: 'invalid_status', error: '바꿀 수 없는 상태입니다.' };
  const order = await findById(orderId);
  if (!order || order.archivedAt) return { status: 404, code: 'not_found', error: '주문을 찾을 수 없습니다.' };
  const { rows } = await query(
    `UPDATE orders SET status = $2 WHERE id = $1 AND status = ANY($3::text[]) AND payment_key IS NOT NULL
     RETURNING ${LIST_COLUMNS}`,
    [order.id, status, FULFILLMENT],
  );
  if (!rows[0]) return { status: 409, code: 'invalid_state', error: '결제가 완료된 예약만 상태를 바꿀 수 있습니다.' };
  return { ok: true, order: adminOrderView(rows[0]) };
}

module.exports = {
  ADMIN_COOKIE, ADMIN_SESSION_TTL_SEC, MIN_PASSWORD_LEN, LOCK_WINDOW_MIN, MAX_FAILS_PER_IP, MAX_FAILS_GLOBAL,
  FULFILLMENT, REFUNDABLE, ERR,
  parseHash, adminCredential, adminConfigured, verifyPassword,
  login, getAdminSession, revokeAdminSession, requireAdmin, sessionCookie, clearCookie,
  isSchemaMissing, adminOrderView, listOrders, setOrderStatus,
};
