// 카카오 로그인 (OAuth 2.0 인가 코드 방식). 토큰은 사용자 정보를 읽는 데만 쓰고 저장하지 않습니다.
// 환경변수: KAKAO_REST_API_KEY (필수), KAKAO_REDIRECT_URI (필수), KAKAO_CLIENT_SECRET (콘솔에서 켠 경우만)
// 동의 항목은 카카오 개발자 콘솔에서 '닉네임'(선택: 카카오계정 이메일)만 켜 두세요. 여기서 scope를 더 요청하지 않습니다.

const AUTHORIZE_URL = 'https://kauth.kakao.com/oauth/authorize';
const TOKEN_URL = 'https://kauth.kakao.com/oauth/token';
const USER_URL = 'https://kapi.kakao.com/v2/user/me';
const TIMEOUT_MS = 8000;

function kakaoConfig() {
  const restKey = String(process.env.KAKAO_REST_API_KEY || '').trim();
  const redirectUri = String(process.env.KAKAO_REDIRECT_URI || '').trim();
  if (!restKey || !redirectUri) return null;
  const clientSecret = String(process.env.KAKAO_CLIENT_SECRET || '').trim() || null;
  return { restKey, redirectUri, clientSecret };
}

function authorizeUrl(cfg, state) {
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set('client_id', cfg.restKey);
  u.searchParams.set('redirect_uri', cfg.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('state', state);
  return u.toString();
}

// 인가 코드 → 액세스 토큰
async function exchangeCode(cfg, code) {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: cfg.restKey,
    redirect_uri: cfg.redirectUri,
    code,
  });
  if (cfg.clientSecret) form.set('client_secret', cfg.clientSecret);
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: form.toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    // 응답 본문(토큰·오류 설명)은 남기지 않고 상태 코드만 씁니다.
    throw new Error('kakao token exchange failed: ' + res.status);
  }
  return data.access_token;
}

// 액세스 토큰 → 카카오 회원번호, 닉네임(선택), 인증된 이메일(선택)
async function fetchProfile(accessToken) {
  const res = await fetch(USER_URL, {
    method: 'GET',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.id === undefined || data.id === null) {
    throw new Error('kakao user lookup failed: ' + res.status);
  }
  const account = data.kakao_account || {};
  const nickname = (account.profile && account.profile.nickname)
    || (data.properties && data.properties.nickname) || null;
  // 카카오가 '유효하고 인증된' 이메일이라고 알려 준 경우에만 씁니다.
  const email = account.email && account.is_email_valid === true && account.is_email_verified === true
    ? account.email : null;
  return { kakaoId: String(data.id), nickname, email };
}

module.exports = { kakaoConfig, authorizeUrl, exchangeCode, fetchProfile };
