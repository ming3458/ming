// 토스페이먼츠 서버 API 호출. 시크릿 키는 환경변수 TOSS_SECRET_KEY에서만 읽습니다.
// 인증: Authorization: Basic base64(시크릿키 + ":")  (개발자센터 'API 인증 및 기타 헤더 설정' 문서 기준)
const TOSS_API = 'https://api.tosspayments.com';

function authHeader() {
  const secret = process.env.TOSS_SECRET_KEY;
  if (!secret) throw new Error('서버 설정 오류: TOSS_SECRET_KEY 환경변수가 없습니다.');
  return 'Basic ' + Buffer.from(secret + ':').toString('base64');
}

async function tossRequest(path, { method = 'POST', body, idempotencyKey } = {}) {
  const headers = { Authorization: authHeader(), 'Content-Type': 'application/json' };
  // 멱등키: 같은 키로 다시 보내도 토스가 첫 응답을 돌려줘서 중복 승인·취소를 막습니다. 최대 300자.
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey.slice(0, 300);

  const res = await fetch(TOSS_API + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || '토스페이먼츠 요청에 실패했습니다.');
    err.code = data.code;
    throw err;
  }
  return data;
}

// 결제 승인: 결제창에서 successUrl로 돌아온 paymentKey, orderId, amount를 확정합니다.
function confirmPayment({ paymentKey, orderId, amount }) {
  return tossRequest('/v1/payments/confirm', {
    body: { paymentKey, orderId, amount },
    idempotencyKey: 'confirm-' + orderId,
  });
}

// 결제 취소(전액). cancelReason은 필수입니다.
function cancelPayment(paymentKey, cancelReason, idempotencyKey) {
  return tossRequest(`/v1/payments/${encodeURIComponent(paymentKey)}/cancel`, {
    body: { cancelReason },
    idempotencyKey,
  });
}

module.exports = { confirmPayment, cancelPayment };
