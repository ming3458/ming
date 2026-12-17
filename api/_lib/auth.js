// 회원 로그인 공용 로직 (휴대폰·이메일 인증번호, 카카오, 세션). node:crypto 만 씁니다.
// 인증번호·세션 토큰·대상(번호/주소)·IP는 AUTH_SECRET 으로 만든 HMAC 해시로만 저장합니다.
// 운영(VERCEL_ENV=production) 경로에서는 번호·이메일·인증번호·토큰을 로그에 남기지 않습니다.
const crypto = require('node:crypto');
const { query, withTx } = require('./db');

const CODE_TTL_SEC = 5 * 60;                 // 인증번호 유효 시간
const MAX_ATTEMPTS = 5;                      // 인증번호 하나당 틀릴 수 있는 횟수
const MAX_SENDS_PER_TARGET_HOUR = 5;         // 같은 번호/주소로 1시간에 보낼 수 있는 횟수
const MAX_SENDS_PER_IP_HOUR = 20;            // 같은 IP에서 1시간에 요청할 수 있는 횟수
const SESSION_TTL_SEC = 30 * 24 * 60 * 60;   // 로그인 유지 30일
const KAKAO_STATE_TTL_SEC = 10 * 60;         // 카카오 state 유효 시간
const SESSION_COOKIE = 'atelier_session';
const KAKAO_STATE_COOKIE = 'atelier_kakao_state';
const DEV_FALLBACK_SECRET = 'DEV_ONLY_INSECURE_AUTH_SECRET__set_AUTH_SECRET_before_deploy';
const MIN_PROD_SECRET_LEN = 32;

const PHONE_RE = /^01[016-9]\d{7,8}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isProduction = () => process.env.VERCEL_ENV === 'production';
// 응답에 testCode 를 넣어도 되는지: AUTH_TEST_MODE=1 이고 운영이 아닐 때만
const testCodeAllowed = () => process.env.AUTH_TEST_MODE === '1' && !isProduction();

// ── 비밀 키 ───────────────────────────────────────────────────────────────
let warnedDevSecret = false;
// 운영에서 AUTH_SECRET 이 없거나 너무 짧으면 null (→ 모든 로그인 기능 503).
function authSecret() {
  const s = process.env.AUTH_SECRET || '';
  if (isProduction()) return s.length >= MIN_PROD_SECRET_LEN ? s : null;
  if (s) return s;
  if (!warnedDevSecret) {
    warnedDevSecret = true;
    console.warn('[auth] AUTH_SECRET 이 없어 개발용 임시 키(DEV_ONLY_INSECURE_AUTH_SECRET)를 씁니다. 배포 전에 꼭 설정하세요.');
  }
  return DEV_FALLBACK_SECRET;
}

function requireSecret() {
  const s = authSecret();
  if (!s) throw Object.assign(new Error('AUTH_SECRET missing'), { code: 'AUTH_NOT_CONFIGURED' });
  return s;
}

// 용도(label)별로 분리된 HMAC-SHA256 (hex)
function hmac(label, value) {
  return crypto.createHmac('sha256', requireSecret()).update(label + '\u0000' + String(value)).digest('hex');
}

// 길이가 달라도 시간이 새지 않도록 SHA-256 으로 맞춘 뒤 비교
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb) && String(a).length === String(b).length;
}

const randomCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const randomToken = () => crypto.randomBytes(32).toString('base64url'); // 43자

// ── 입력 정리 ──────────────────────────────────────────────────────────────
// 주문과 같은 규칙: 숫자만 남기고 국내 휴대폰 형식만 허용
function normalizePhone(s) {
  const d = String(s || '').replace(/\D/g, '');
  return PHONE_RE.test(d) ? d : null;
}

function normalizeEmail(s) {
  const e = String(s || '').trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

function cleanDisplayName(s) {
  const n = String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20);
  return n || null;
}

function maskPhone(p) {
  if (!p) return null;
  return p.slice(0, 3) + '-****-' + p.slice(-4);
}

function maskEmail(e) {
  if (!e) return null;
  const [local, domain] = e.split('@');
  return local.slice(0, 2) + '***@' + domain;
}

// ── 요청 정보 ──────────────────────────────────────────────────────────────
function clientIp(req) {
  const h = req.headers || {};
  const xff = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  return String(h['x-real-ip'] || '').trim() || xff || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function parseCookies(req) {
  const out = {};
  const raw = (req.headers && req.headers.cookie) || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

// ── 쿠키 ──────────────────────────────────────────────────────────────────
function isSecureRequest(req) {
  if (isProduction()) return true;
  const proto = String((req && req.headers && req.headers['x-forwarded-proto']) || '').split(',')[0].trim();
  return proto === 'https';
}

function cookieString(name, value, maxAge, req) {
  const parts = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

function appendSetCookie(res, cookie) {
  const prev = res.getHeader('Set-Cookie');
  const list = prev ? (Array.isArray(prev) ? prev : [prev]) : [];
  res.setHeader('Set-Cookie', [...list, cookie]);
}

const sessionCookie = (token, req) => cookieString(SESSION_COOKIE, token, SESSION_TTL_SEC, req);
const clearSessionCookie = (req) => cookieString(SESSION_COOKIE, '', 0, req);

// ── 인증번호 (auth_challenges) ─────────────────────────────────────────────
const targetHash = (kind, target) => hmac('target', kind + ':' + target);
const codeHash = (challengeId, code) => hmac('code', challengeId + ':' + code);

// 새 인증번호를 만듭니다. 한도 초과면 { status, error, code } 를 돌려줍니다.
async function startChallenge(kind, target, ip) {
  const tHash = targetHash(kind, target);
  const ipHash = hmac('ip', ip);

  const byTarget = await query(
    `SELECT count(*)::int AS n FROM auth_challenges
     WHERE kind = $1 AND target = $2 AND created_at > now() - interval '1 hour'`,
    [kind, tHash],
  );
  if (byTarget.rows[0].n >= MAX_SENDS_PER_TARGET_HOUR) {
    return { status: 429, code: 'too_many_sends', error: '인증번호 요청이 너무 많습니다. 1시간 뒤 다시 시도해 주세요.' };
  }
  const byIp = await query(
    `SELECT count(*)::int AS n FROM auth_challenges
     WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'`,
    [ipHash],
  );
  if (byIp.rows[0].n >= MAX_SENDS_PER_IP_HOUR) {
    return { status: 429, code: 'too_many_sends', error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' };
  }

  // 이전에 보낸 번호는 더 이상 쓰지 못하게 합니다 (가장 최근 번호만 유효).
  await query(
    `UPDATE auth_challenges SET consumed_at = now()
     WHERE kind = $1 AND target = $2 AND consumed_at IS NULL`,
    [kind, tHash],
  );

  const id = crypto.randomUUID();
  const code = randomCode();
  await query(
    `INSERT INTO auth_challenges (id, kind, target, code_hash, attempts, expires_at, ip_hash)
     VALUES ($1, $2, $3, $4, 0, now() + $5::int * interval '1 second', $6)`,
    [id, kind, tHash, codeHash(id, code), CODE_TTL_SEC, ipHash],
  );
  return { id, code };
}

// 발송 실패 시 만든 인증번호를 무효로 돌립니다.
async function cancelChallenge(id) {
  await query(`UPDATE auth_challenges SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL`, [id]);
}

async function verifyChallenge(kind, target, code) {
  const tHash = targetHash(kind, target);
  const { rows } = await query(
    `SELECT id, code_hash, attempts FROM auth_challenges
     WHERE kind = $1 AND target = $2 AND consumed_at IS NULL AND expires_at > now()
     ORDER BY created_at DESC LIMIT 1`,
    [kind, tHash],
  );
  const ch = rows[0];
  if (!ch) {
    return { status: 400, code: 'code_expired', error: '인증번호가 만료되었거나 요청되지 않았습니다. 인증번호를 다시 받아 주세요.' };
  }
  if (ch.attempts >= MAX_ATTEMPTS) {
    return { status: 429, code: 'too_many_attempts', error: '입력 횟수를 초과했습니다. 인증번호를 다시 받아 주세요.' };
  }

  if (!safeEqual(codeHash(ch.id, code), ch.code_hash)) {
    const upd = await query(
      `UPDATE auth_challenges SET attempts = attempts + 1
       WHERE id = $1 AND attempts < $2 RETURNING attempts`,
      [ch.id, MAX_ATTEMPTS],
    );
    const used = upd.rows[0] ? upd.rows[0].attempts : MAX_ATTEMPTS;
    if (used >= MAX_ATTEMPTS) {
      return { status: 429, code: 'too_many_attempts', error: '입력 횟수를 초과했습니다. 인증번호를 다시 받아 주세요.' };
    }
    return {
      status: 400, code: 'wrong_code', remaining: MAX_ATTEMPTS - used,
      error: `인증번호가 올바르지 않습니다. (남은 횟수 ${MAX_ATTEMPTS - used}회)`,
    };
  }

  // 한 번만 쓸 수 있도록 조건부로 사용 처리합니다 (동시 요청 방지).
  const done = await query(
    `UPDATE auth_challenges SET consumed_at = now()
     WHERE id = $1 AND consumed_at IS NULL AND attempts < $2 AND expires_at > now()
     RETURNING id`,
    [ch.id, MAX_ATTEMPTS],
  );
  if (!done.rows[0]) {
    return { status: 400, code: 'code_expired', error: '인증번호가 만료되었거나 요청되지 않았습니다. 인증번호를 다시 받아 주세요.' };
  }
  return { ok: true };
}

// ── 회원 (members) ─────────────────────────────────────────────────────────
const IDENTITY_COLUMN = { phone: 'phone', email: 'email', kakao: 'kakao_id' };

async function findMember(column, value) {
  if (!['id', 'phone', 'email', 'kakao_id'].includes(column)) throw new Error('bad column');
  const { rows } = await query(`SELECT * FROM members WHERE ${column} = $1`, [value]);
  return rows[0] || null;
}

async function touchLogin(id) {
  const { rows } = await query(`UPDATE members SET last_login_at = now() WHERE id = $1 RETURNING *`, [id]);
  return rows[0] || null;
}

async function insertMember(fields) {
  const { rows } = await query(
    `INSERT INTO members (id, display_name, phone, email, kakao_id, marketing_consent, created_at, last_login_at)
     VALUES ($1, $2, $3, $4, $5, $6, now(), now())
     ON CONFLICT DO NOTHING RETURNING *`,
    [crypto.randomUUID(), fields.displayName || null, fields.phone || null, fields.email || null,
      fields.kakaoId || null, fields.marketing === true],
  );
  return rows[0] || null;
}

// 인증된 수단(kind/value)으로 로그인합니다.
//  1) 이 수단을 가진 회원이 있으면 그 회원으로 로그인
//  2) 없고 이미 로그인 중이면 지금 계정에 이 수단을 연결
//  3) 둘 다 아니면 새 회원 생성
// extra: { email } (카카오가 인증된 이메일을 줄 때, 다른 회원이 안 쓰는 경우에만 저장)
async function loginWithIdentity({ kind, value, displayName, marketing, currentMemberId, extra }) {
  const column = IDENTITY_COLUMN[kind];
  const existing = await findMember(column, value);
  if (existing) return { member: await touchLogin(existing.id) || existing, isNew: false, linked: false };

  if (currentMemberId) {
    try {
      const { rows } = await query(
        `UPDATE members SET ${column} = $2, last_login_at = now() WHERE id = $1 RETURNING *`,
        [currentMemberId, value],
      );
      if (rows[0]) return { member: rows[0], isNew: false, linked: true };
    } catch (err) {
      if (err.code !== '23505') throw err; // 동시에 다른 회원이 같은 수단을 가져간 경우
      const owner = await findMember(column, value);
      if (owner) return { member: await touchLogin(owner.id) || owner, isNew: false, linked: false };
      throw err;
    }
  }

  const fields = { displayName, marketing, [kind === 'kakao' ? 'kakaoId' : kind]: value };
  if (extra && extra.email && kind !== 'email' && !(await findMember('email', extra.email))) {
    fields.email = extra.email;
  }
  let created = await insertMember(fields);
  if (!created) {
    // 동시 생성 경합: 같은 수단의 회원이 먼저 생겼으면 그 회원으로, 이메일 충돌이면 이메일 없이 다시 생성
    const raced = await findMember(column, value);
    if (raced) return { member: await touchLogin(raced.id) || raced, isNew: false, linked: false };
    delete fields.email;
    if (kind === 'email') fields.email = value;
    created = await insertMember(fields);
    if (!created) throw new Error('member insert failed');
  }
  return { member: created, isNew: true, linked: false };
}

// 화면에 내보내는 회원 정보 (번호·이메일은 가려서)
function publicMember(m) {
  return {
    displayName: m.display_name || null,
    phone: maskPhone(m.phone),
    email: maskEmail(m.email),
    kakao: !!m.kakao_id,
    marketing: m.marketing_consent === true,
    createdAt: m.created_at ? new Date(m.created_at).toISOString() : null,
  };
}

// ── 세션 (auth_sessions) ───────────────────────────────────────────────────
const sessionId = (token) => hmac('session', token);
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

async function createSession(memberId) {
  const token = randomToken();
  await query(
    `INSERT INTO auth_sessions (id, member_id, created_at, expires_at)
     VALUES ($1, $2, now(), now() + $3::int * interval '1 second')`,
    [sessionId(token), memberId, SESSION_TTL_SEC],
  );
  return token;
}

function sessionTokenFrom(req) {
  const t = parseCookies(req)[SESSION_COOKIE];
  return t && TOKEN_RE.test(t) ? t : null;
}

// 유효한 세션이면 { id, member }, 아니면 null
async function getSession(req) {
  const token = sessionTokenFrom(req);
  if (!token) return null;
  const id = sessionId(token);
  const { rows } = await query(
    `SELECT m.* FROM auth_sessions s JOIN members m ON m.id = s.member_id
     WHERE s.id = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
    [id],
  );
  return rows[0] ? { id, member: rows[0] } : null;
}

async function revokeSessionByReq(req) {
  const token = sessionTokenFrom(req);
  if (!token) return false;
  await query(`UPDATE auth_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [sessionId(token)]);
  return true;
}

// ── 회원 탈퇴 ──────────────────────────────────────────────────────────────
// 한 트랜잭션에서 회원과 그 회원에게 딸린 기록을 지웁니다.
//  - member_orders: 회원↔예약 연결 (예약 자체(orders)는 법정 보존 대상이라 지우지 않고 연결만 끊습니다)
//  - auth_sessions: 이 회원의 모든 로그인 세션 (다른 기기 포함)
//  - auth_challenges: 이 회원의 휴대폰·이메일로 요청된 인증번호 기록 (해시로 찾습니다)
//  - members: 휴대폰·이메일·카카오 회원번호·이름·마케팅 동의·가입/로그인 일시
// 이미 지워진 회원이면 모두 0건으로 끝납니다 (두 번 불러도 안전).
async function deleteMember(member) {
  const id = member.id;
  const targets = [];
  if (member.phone) targets.push(['phone', targetHash('phone', member.phone)]);
  if (member.email) targets.push(['email', targetHash('email', member.email)]);
  return withTx(async (client) => {
    const links = await client.query(`DELETE FROM member_orders WHERE member_id = $1`, [id]);
    const sessions = await client.query(`DELETE FROM auth_sessions WHERE member_id = $1`, [id]);
    let challenges = 0;
    for (const [kind, target] of targets) {
      const r = await client.query(`DELETE FROM auth_challenges WHERE kind = $1 AND target = $2`, [kind, target]);
      challenges += r.rowCount || 0;
    }
    const members = await client.query(`DELETE FROM members WHERE id = $1`, [id]);
    return { links: links.rowCount || 0, sessions: sessions.rowCount || 0, challenges, members: members.rowCount || 0 };
  });
}

// ── 카카오 state (CSRF 방지: 서명 + 만료 + 브라우저 쿠키 nonce 일치) ───────────
function signState(nonce, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ n: nonce, e: now + KAKAO_STATE_TTL_SEC * 1000 })).toString('base64url');
  return payload + '.' + hmac('kakao-state', payload);
}

function verifyState(state, cookieNonce, now = Date.now()) {
  const s = String(state || '');
  const dot = s.indexOf('.');
  if (dot < 1 || !cookieNonce) return false;
  const payload = s.slice(0, dot);
  if (!safeEqual(s.slice(dot + 1), hmac('kakao-state', payload))) return false;
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return false;
  }
  if (!data || typeof data.n !== 'string' || typeof data.e !== 'number' || data.e < now) return false;
  return safeEqual(data.n, cookieNonce);
}

const kakaoStateCookie = (nonce, req) => cookieString(KAKAO_STATE_COOKIE, nonce, KAKAO_STATE_TTL_SEC, req);
const clearKakaoStateCookie = (req) => cookieString(KAKAO_STATE_COOKIE, '', 0, req);
const newNonce = () => crypto.randomBytes(16).toString('base64url');

module.exports = {
  CODE_TTL_SEC, MAX_ATTEMPTS, MAX_SENDS_PER_TARGET_HOUR, MAX_SENDS_PER_IP_HOUR, SESSION_TTL_SEC,
  SESSION_COOKIE, KAKAO_STATE_COOKIE,
  isProduction, testCodeAllowed, authSecret, hmac, safeEqual, randomCode,
  normalizePhone, normalizeEmail, cleanDisplayName, maskPhone, maskEmail,
  clientIp, parseCookies, appendSetCookie, sessionCookie, clearSessionCookie, isSecureRequest, randomToken,
  startChallenge, cancelChallenge, verifyChallenge,
  findMember, loginWithIdentity, publicMember, deleteMember,
  createSession, getSession, revokeSessionByReq,
  signState, verifyState, kakaoStateCookie, clearKakaoStateCookie, newNonce,
};
