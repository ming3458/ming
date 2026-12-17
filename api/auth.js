// /api/auth?action=... : 회원 로그인 (휴대폰 인증번호, 이메일 인증번호, 카카오) 한 곳에서 처리합니다.
// Vercel Hobby 함수 개수 제한(12개) 때문에 작은 함수 여러 개 대신 action 으로 나눕니다.
// 요청·응답 형식은 AUTH.md 를 보세요. 오류는 다른 API와 같이 { error: '한국어 메시지', code } 입니다.
const { send, redirect, readJson, queryOf, sameOrigin, isJsonRequest } = require('./_lib/http');
const auth = require('./_lib/auth');
const { resolveSms } = require('./_lib/providers/sms');
const { resolveEmail } = require('./_lib/providers/email');
const kakao = require('./_lib/providers/kakao');

const LOGIN_FAIL_PATH = '/#/login?error=';
const LOGIN_DONE_PATH = '/#/my';

const fail = (res, r) => send(res, r.status, { error: r.error, code: r.code, ...(r.remaining !== undefined ? { remaining: r.remaining } : {}) });

// ── 인증번호 발송 / 확인 (휴대폰·이메일 공통) ─────────────────────────────────
const CHANNELS = {
  phone: {
    normalize: auth.normalizePhone,
    invalid: '휴대폰 번호를 확인해 주세요.',
    resolve: resolveSms,
    disabled: '문자 발송이 아직 연결되지 않았습니다.',
    mask: auth.maskPhone,
    message: (code) => ({ text: `[아뜰리에 드 수아] 인증번호 [${code}]를 5분 안에 입력해 주세요.` }),
    field: 'phone',
  },
  email: {
    normalize: auth.normalizeEmail,
    invalid: '이메일 주소를 확인해 주세요.',
    resolve: resolveEmail,
    disabled: '이메일 발송이 아직 연결되지 않았습니다.',
    mask: auth.maskEmail,
    message: (code) => ({
      subject: '[아뜰리에 드 수아] 로그인 인증번호',
      text: `인증번호는 ${code} 입니다.\n5분 안에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시해 주세요.`,
    }),
    field: 'email',
  },
};

function startHandler(kind) {
  const ch = CHANNELS[kind];
  return async ({ req, res, body }) => {
    const target = ch.normalize(body[ch.field]);
    if (!target) return send(res, 400, { error: ch.invalid, code: 'invalid_input' });

    const provider = ch.resolve();
    if (!provider) return send(res, 503, { error: ch.disabled, code: 'provider_unavailable' });

    const started = await auth.startChallenge(kind, target, auth.clientIp(req));
    if (started.error) return fail(res, started);

    try {
      await provider.send({ to: target, ...ch.message(started.code) });
    } catch (err) {
      await auth.cancelChallenge(started.id);
      // 업체 오류 내용에 번호·주소가 섞일 수 있어 운영에서는 종류만 남깁니다.
      console.error(`[auth] ${kind} 발송 실패 (${provider.name})`, auth.isProduction() ? (err && err.name) : err);
      return send(res, 502, { error: '인증번호를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.', code: 'send_failed' });
    }

    // 테스트 업체일 때만, 그리고 운영이 아닐 때만 서버 로그에 인증번호를 남깁니다 (대상은 가려서).
    if (provider.isTest && !auth.isProduction()) {
      console.log(`[auth:test] ${kind} ${ch.mask(target)} 인증번호 ${started.code} (실제 발송 안 함)`);
    }
    const out = { ok: true, expiresIn: auth.CODE_TTL_SEC };
    if (provider.isTest && auth.testCodeAllowed()) out.testCode = started.code;
    return send(res, 200, out);
  };
}

function verifyHandler(kind) {
  const ch = CHANNELS[kind];
  return async ({ req, res, body }) => {
    const target = ch.normalize(body[ch.field]);
    if (!target) return send(res, 400, { error: ch.invalid, code: 'invalid_input' });
    const code = String(body.code === undefined || body.code === null ? '' : body.code).trim();
    if (!/^\d{6}$/.test(code)) return send(res, 400, { error: '인증번호 6자리를 입력해 주세요.', code: 'invalid_input' });

    const checked = await auth.verifyChallenge(kind, target, code);
    if (!checked.ok) return fail(res, checked);

    return completeLogin(req, res, {
      kind, value: target,
      displayName: auth.cleanDisplayName(body.displayName),
      marketing: body.marketing === true,
    });
  };
}

// 로그인 마무리: 회원 확정 → 기존 세션 폐기 → 새 세션 쿠키
async function completeLogin(req, res, identity, { redirectTo } = {}) {
  const current = await auth.getSession(req);
  const result = await auth.loginWithIdentity({ ...identity, currentMemberId: current ? current.member.id : null });
  await auth.revokeSessionByReq(req);
  const token = await auth.createSession(result.member.id);
  auth.appendSetCookie(res, auth.sessionCookie(token, req));
  if (redirectTo) return redirect(res, redirectTo);
  return send(res, 200, { ok: true, isNew: result.isNew, linked: result.linked, member: auth.publicMember(result.member) });
}

// ── 카카오 ─────────────────────────────────────────────────────────────────
async function kakaoUrl({ req, res }) {
  const cfg = kakao.kakaoConfig();
  if (!cfg) return send(res, 503, { error: '카카오 로그인 설정이 필요합니다.', code: 'provider_unavailable' });
  const nonce = auth.newNonce();
  const url = kakao.authorizeUrl(cfg, auth.signState(nonce));
  auth.appendSetCookie(res, auth.kakaoStateCookie(nonce, req));
  if (queryOf(req).get('redirect') === '1') return redirect(res, url);
  return send(res, 200, { url });
}

async function kakaoCallback({ req, res }) {
  const q = queryOf(req);
  const cookieNonce = auth.parseCookies(req)[auth.KAKAO_STATE_COOKIE];
  auth.appendSetCookie(res, auth.clearKakaoStateCookie(req)); // state 는 한 번만 씁니다

  if (!auth.verifyState(q.get('state'), cookieNonce)) return redirect(res, LOGIN_FAIL_PATH + 'kakao_state');
  if (q.get('error')) return redirect(res, LOGIN_FAIL_PATH + 'kakao_cancel');
  const cfg = kakao.kakaoConfig();
  if (!cfg) return redirect(res, LOGIN_FAIL_PATH + 'kakao_config');
  const code = q.get('code');
  if (!code) return redirect(res, LOGIN_FAIL_PATH + 'kakao');

  let profile;
  try {
    const accessToken = await kakao.exchangeCode(cfg, code);
    profile = await kakao.fetchProfile(accessToken);
  } catch (err) {
    console.error('[auth] 카카오 로그인 실패', err && err.message ? err.message.slice(0, 80) : '');
    return redirect(res, LOGIN_FAIL_PATH + 'kakao');
  }

  return completeLogin(req, res, {
    kind: 'kakao', value: profile.kakaoId,
    displayName: auth.cleanDisplayName(profile.nickname),
    marketing: false,
    extra: { email: profile.email ? auth.normalizeEmail(profile.email) : null },
  }, { redirectTo: LOGIN_DONE_PATH });
}

// ── 로그인 상태 / 주문 ─────────────────────────────────────────────────────
const UNAUTHORIZED = { error: '로그인이 필요합니다.', code: 'unauthorized' };

async function me({ req, res }) {
  const s = await auth.getSession(req);
  if (!s) return send(res, 401, UNAUTHORIZED);
  return send(res, 200, { member: auth.publicMember(s.member) });
}

async function logout({ req, res }) {
  await auth.revokeSessionByReq(req);
  auth.appendSetCookie(res, auth.clearSessionCookie(req));
  return send(res, 200, { ok: true });
}

async function myOrders({ req, res }) {
  const s = await auth.getSession(req);
  if (!s) return send(res, 401, UNAUTHORIZED);
  const { findActiveById, publicView } = require('./_lib/orders'); // 주문 모듈은 필요할 때만 불러옵니다
  const { query } = require('./_lib/db');
  const { rows } = await query(
    `SELECT order_id FROM member_orders WHERE member_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [s.member.id],
  );
  const orders = [];
  for (const r of rows) {
    const o = await findActiveById(r.order_id); // 1년이 지나 분리 보관된 예약은 빼고 보여줍니다
    if (o) orders.push(publicView(o));
  }
  return send(res, 200, { orders });
}

async function linkOrder({ req, res, body }) {
  const s = await auth.getSession(req);
  if (!s) return send(res, 401, UNAUTHORIZED);
  const orderId = String(body.orderId || '').trim().toUpperCase();
  const phone = auth.normalizePhone(body.phone);
  if (!orderId || orderId.length > 40) return send(res, 400, { error: '예약번호를 확인해 주세요.', code: 'invalid_input' });
  if (!phone) return send(res, 400, { error: '휴대폰 번호를 확인해 주세요.', code: 'invalid_input' });

  const { findActiveById, publicView } = require('./_lib/orders');
  const { query } = require('./_lib/db');
  const order = await findActiveById(orderId); // 분리 보관된 예약은 연결할 수 없습니다 (없는 예약과 같은 응답)
  // 예약번호만으로는 절대 연결하지 않습니다. 주문의 휴대폰 번호와 일치해야 합니다.
  const orderPhone = order ? String(order.phone || '').replace(/\D/g, '') : '';
  if (!order || !auth.safeEqual(orderPhone, phone)) {
    return send(res, 404, { error: '일치하는 예약이 없습니다.', code: 'not_found' });
  }

  await query(
    `INSERT INTO member_orders (member_id, order_id, created_at) VALUES ($1, $2, now())
     ON CONFLICT DO NOTHING`,
    [s.member.id, order.id],
  );
  const owner = await query(`SELECT member_id FROM member_orders WHERE order_id = $1`, [order.id]);
  if (!owner.rows[0] || owner.rows[0].member_id !== s.member.id) {
    return send(res, 409, { error: '이미 다른 회원 계정에 연결된 예약입니다.', code: 'already_linked' });
  }
  return send(res, 200, { ok: true, order: publicView(order) });
}

// ── 회원 탈퇴 ──────────────────────────────────────────────────────────────
// 로그인 세션 + 본문 { "confirm": "탈퇴" } + JSON 요청일 때만 처리합니다 (실수·다른 사이트 요청 방지).
// 회원 정보·세션·인증 기록·예약 연결을 한 트랜잭션에서 지우고 세션 쿠키를 지웁니다. 예약(orders)은 법정 보존 대상이라 남깁니다.
// 이미 탈퇴했거나 로그인이 끝난 상태에서 다시 부르면 401 + 쿠키 삭제 (아무것도 지우지 않음).
const WITHDRAW_CONFIRM = '탈퇴';

async function withdraw({ req, res, body }) {
  const contentType = String((req.headers && req.headers['content-type']) || '');
  if (!/^application\/json\b/i.test(contentType)) {
    return send(res, 400, { error: '요청 형식이 올바르지 않습니다.', code: 'bad_request' });
  }
  const s = await auth.getSession(req);
  if (!s) {
    auth.appendSetCookie(res, auth.clearSessionCookie(req));
    return send(res, 401, UNAUTHORIZED);
  }
  if (body.confirm !== WITHDRAW_CONFIRM) {
    return send(res, 400, { error: '탈퇴 확인이 필요합니다.', code: 'confirm_required' });
  }
  const done = await auth.deleteMember(s.member);
  auth.appendSetCookie(res, auth.clearSessionCookie(req));
  console.log('[auth] 회원 탈퇴 처리', `links=${done.links} sessions=${done.sessions} challenges=${done.challenges} members=${done.members}`); // 건수만
  return send(res, 200, { ok: true });
}

// ── 관리자 (ADMIN.md) ─────────────────────────────────────────────────────
// 회원 로그인과 쿠키·세션이 따로입니다. 비밀번호는 서버 환경변수(ADMIN_PASSWORD_HASH 또는 ADMIN_PASSWORD)와만 비교합니다.
const admin = require('./_lib/admin');
const adminFail = (res, r) => send(res, r.status, { error: r.error, code: r.code });

async function adminLogin({ req, res, body }) {
  const r = await admin.login(req, body.password);
  if (!r.ok) return adminFail(res, r);
  await admin.revokeAdminSession(req); // 이전 관리자 세션이 있으면 폐기
  auth.appendSetCookie(res, admin.sessionCookie(r.token, req));
  return send(res, 200, { ok: true, expiresAt: r.expiresAt });
}

async function adminLogout({ req, res }) {
  auth.appendSetCookie(res, admin.clearCookie(req)); // 먼저 쿠키를 지웁니다 (아래에서 오류가 나도 쿠키는 지워짐)
  await admin.revokeAdminSession(req);
  return send(res, 200, { ok: true });
}

async function adminSession({ req, res }) {
  const g = await admin.requireAdmin(req);
  if (!g.ok) return adminFail(res, g);
  return send(res, 200, { admin: true, expiresAt: g.session.expiresAt });
}

async function adminOrders({ req, res }) {
  const g = await admin.requireAdmin(req);
  if (!g.ok) return adminFail(res, g);
  const q = queryOf(req);
  return send(res, 200, await admin.listOrders({ limit: q.get('limit') || 50, offset: q.get('offset') || 0 }));
}

async function adminOrderStatus({ req, res, body }) {
  const g = await admin.requireAdmin(req, { write: true });
  if (!g.ok) return adminFail(res, g);
  const orderId = String(body.orderId || '').trim().toUpperCase();
  if (!orderId || orderId.length > 40) return send(res, 400, { error: '예약번호를 확인해 주세요.', code: 'invalid_input' });
  const r = await admin.setOrderStatus(orderId, String(body.status || ''));
  if (!r.ok) return adminFail(res, r);
  return send(res, 200, { ok: true, order: r.order });
}

// ── 라우팅 ────────────────────────────────────────────────────────────────
// admin: true → 관리자 동작 (POST 는 JSON 요청이어야 하고, 관리자 테이블이 없으면 503)
const ACTIONS = {
  'admin-login': { method: 'POST', run: adminLogin, admin: true },
  'admin-logout': { method: 'POST', run: adminLogout, admin: true },
  'admin-session': { method: 'GET', run: adminSession, admin: true },
  'admin-orders': { method: 'GET', run: adminOrders, admin: true },
  'admin-order-status': { method: 'POST', run: adminOrderStatus, admin: true },
  'phone/start': { method: 'POST', run: startHandler('phone') },
  'phone/verify': { method: 'POST', run: verifyHandler('phone') },
  'email/start': { method: 'POST', run: startHandler('email') },
  'email/verify': { method: 'POST', run: verifyHandler('email') },
  'kakao/url': { method: 'GET', run: kakaoUrl },
  'kakao/callback': { method: 'GET', run: kakaoCallback },
  me: { method: 'GET', run: me },
  logout: { method: 'POST', run: logout },
  'my-orders': { method: 'GET', run: myOrders },
  'link-order': { method: 'POST', run: linkOrder },
  withdraw: { method: 'POST', run: withdraw },
};

// 다른 사이트에서 보낸 POST 는 sameOrigin(_lib/http.js)으로 거절합니다 (SameSite 쿠키에 더한 이중 방어).
module.exports = async (req, res) => {
  const q = queryOf(req);
  let action = q.get('action');
  // 카카오에 등록한 Redirect URI 가 /api/auth 이면 action 없이 code·state 가 붙어 돌아옵니다.
  if (!action && req.method === 'GET' && q.has('state') && (q.has('code') || q.has('error'))) action = 'kakao/callback';

  let body = {};
  if (req.method === 'POST') {
    try {
      body = await readJson(req);
    } catch {
      return send(res, 400, { error: '요청 형식이 올바르지 않습니다.', code: 'bad_request' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
    if (!action && typeof body.action === 'string') action = body.action;
  }

  const route = Object.prototype.hasOwnProperty.call(ACTIONS, action || '') ? ACTIONS[action] : null;
  if (!route) return send(res, 404, { error: '알 수 없는 요청입니다.', code: 'unknown_action' });
  if (req.method !== route.method) return send(res, 405, { error: '허용되지 않은 요청입니다.', code: 'method_not_allowed' });
  if (req.method === 'POST' && !sameOrigin(req)) return send(res, 403, { error: '허용되지 않은 요청입니다.', code: 'forbidden' });
  if (route.admin && req.method === 'POST' && !isJsonRequest(req)) {
    return send(res, 400, { error: '요청 형식이 올바르지 않습니다.', code: 'bad_request' });
  }

  if (!auth.authSecret()) {
    return send(res, 503, { error: '로그인 기능 설정이 아직 완료되지 않았습니다.', code: 'auth_not_configured' });
  }

  try {
    return await route.run({ req, res, body });
  } catch (err) {
    if (route.admin && admin.isSchemaMissing(err)) {
      console.error('[admin] 관리자 테이블이 없습니다. scripts/schema-admin.sql 을 적용하세요.', err.code);
      if (res.headersSent) return res.end();
      return adminFail(res, admin.ERR.notConfigured);
    }
    // 오류 메시지에 번호·주소가 섞일 수 있어 운영에서는 종류만 남깁니다.
    if (auth.isProduction()) console.error('[auth] 처리 오류', action, err && (err.code || err.name));
    else console.error('[auth] 처리 오류', action, err);
    if (res.headersSent) return res.end();
    return send(res, 500, { error: '잠시 후 다시 시도해 주세요.', code: 'server_error' });
  }
};
