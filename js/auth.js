/* ============ 회원 로그인 API 호출 (화면 코드 없음) ============
   서버: api/auth.js (요청·응답 형식은 AUTH.md). 모든 호출은 같은 도메인으로 보내고 쿠키(세션)는 브라우저가 알아서 보냅니다.
   세션·인증번호·토큰은 어디에도 저장하지 않습니다 (localStorage 사용 안 함, 콘솔 출력 안 함).
   모든 함수는 예외를 던지지 않고 { ok, status, data, error, network } 를 돌려줍니다.
     ok      HTTP 2xx 여부
     status  HTTP 상태 (네트워크 오류면 0)
     data    JSON 본문 (없거나 JSON 이 아니면 {})
     error   화면에 보여줄 한국어 메시지 (서버 메시지가 있으면 그대로, 없으면 상태별 기본 문구)
     network 서버에 닿지 못했으면 true */
const Auth = (() => {
  const ENDPOINT = '/api/auth';
  const NET_ERROR = '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
  const FALLBACK = {
    400: '입력한 내용을 확인해 주세요.',
    401: '로그인이 필요합니다.',
    403: '허용되지 않은 요청입니다.',
    404: '일치하는 정보를 찾지 못했어요.',
    409: '이미 처리된 요청입니다.',
    429: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
    502: '인증번호를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.',
    503: '지금은 사용할 수 없어요. 잠시 후 다시 시도해 주세요.',
  };

  // query: 추가 쿼리 값 { 이름: 값 }. url: action 대신 다른 주소로 보낼 때 (관리자 환불 API).
  async function call(action, { method = 'GET', body, query, url } = {}) {
    const init = { method, credentials: 'same-origin', cache: 'no-store' };
    if (method !== 'GET') {
      init.headers = { 'content-type': 'application/json' };
      init.body = JSON.stringify(body || {});
    }
    const extra = query ? '&' + new URLSearchParams(query).toString() : '';
    try {
      const res = await fetch(url || `${ENDPOINT}?action=${action}${extra}`, init);
      let data = await res.json().catch(() => ({}));
      if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
      const error = res.ok ? '' : (typeof data.error === 'string' && data.error) || FALLBACK[res.status] || '잠시 후 다시 시도해 주세요.';
      return { ok: res.ok, status: res.status, data, error, network: false };
    } catch {
      return { ok: false, status: 0, data: {}, error: NET_ERROR, network: true };
    }
  }

  // kind: 'phone' | 'email'. 서버 필드 이름은 종류와 같습니다 ({ phone } 또는 { email }).
  const start = (kind, target) => call(`${kind}/start`, { method: 'POST', body: { [kind]: target } });

  // extra: { displayName?, marketing? } — 새 회원을 만들 때만 서버가 저장합니다.
  function verify(kind, target, code, extra = {}) {
    const body = { [kind]: target, code };
    if (extra.displayName) body.displayName = extra.displayName;
    if (extra.marketing === true) body.marketing = true;
    return call(`${kind}/verify`, { method: 'POST', body });
  }

  return {
    // 카카오: 화면의 버튼이 먼저 kakaoUrl() 로 설정 여부를 확인하고, 문제가 없으면 이 주소로 이동합니다.
    KAKAO_REDIRECT_URL: `${ENDPOINT}?action=kakao/url&redirect=1`,
    me: () => call('me'),
    start,
    verify,
    kakaoUrl: () => call('kakao/url'),
    logout: () => call('logout', { method: 'POST' }),
    myOrders: () => call('my-orders'),
    linkOrder: (orderId, phone) => call('link-order', { method: 'POST', body: { orderId, phone } }),
    // 회원 탈퇴: 서버는 확인 문구('탈퇴')가 있어야만 처리합니다. 성공하면 세션 쿠키도 지워집니다.
    withdraw: () => call('withdraw', { method: 'POST', body: { confirm: '탈퇴' } }),
    // 관리자 (회원 로그인과 별개). 비밀번호는 서버만 확인하고, 브라우저는 '관리자 세션이 있는지'만 서버에 묻습니다.
    adminSession: () => call('admin-session'),
    adminLogin: (password) => call('admin-login', { method: 'POST', body: { password } }),
    adminLogout: () => call('admin-logout', { method: 'POST' }),
    adminOrders: (offset = 0) => call('admin-orders', { query: { offset } }),
    adminSetStatus: (orderId, status) => call('admin-order-status', { method: 'POST', body: { orderId, status } }),
    adminRefund: (orderId) => call('', { method: 'POST', url: '/api/payments/cancel', body: { orderId, reason: '관리자 취소' } }),
    // 화면 이동은 한 곳에 모아 둡니다 (테스트에서 바꿔 끼울 수 있게).
    navigate: (url) => { window.location.href = url; },
  };
})();
