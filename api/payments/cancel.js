// POST /api/payments/cancel : 관리자 전액 취소(환불). 토스 결제를 전액 취소하고 예약을 '환불 완료'로 바꿉니다.
// 권한: 관리자 로그인 세션(쿠키 atelier_admin) + 같은 사이트 요청 + Content-Type: application/json (ADMIN.md).
// 본문: { "orderId": "R...", "reason": "..." }. 환불 가능 상태: 예약 접수 · 준비 중 · 픽업 가능 (결제키가 있어야 함).
const { send, readJson } = require('../_lib/http');
const { cancelPayment } = require('../_lib/toss');
const { findById, markRefunded } = require('../_lib/orders');
const admin = require('../_lib/admin');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: '허용되지 않은 요청입니다.', code: 'method_not_allowed' });

  let order;
  let body;
  try {
    const guard = await admin.requireAdmin(req, { write: true });
    if (!guard.ok) return send(res, guard.status, { error: guard.error, code: guard.code });

    try {
      body = await readJson(req);
    } catch {
      return send(res, 400, { error: '요청 형식이 올바르지 않습니다.', code: 'bad_request' });
    }
    if (!body || typeof body !== 'object') body = {};

    order = await findById(body.orderId);
  } catch (err) {
    if (admin.isSchemaMissing(err)) return send(res, 503, { error: admin.ERR.notConfigured.error, code: admin.ERR.notConfigured.code });
    console.error('[admin] 환불 처리 오류', err && (err.code || err.name));
    return send(res, 500, { error: '잠시 후 다시 시도해 주세요.', code: 'server_error' });
  }

  if (!order) return send(res, 404, { error: '주문을 찾을 수 없습니다.', code: 'not_found' });
  if (!admin.REFUNDABLE.includes(order.status) || !order.paymentKey) {
    return send(res, 409, { error: '취소할 수 있는 결제 상태가 아닙니다.', code: 'invalid_state' });
  }

  const reason = String(body.reason || '관리자 취소').slice(0, 200);
  try {
    await cancelPayment(order.paymentKey, reason, 'cancel-' + order.id);
    await markRefunded(order);
    return send(res, 200, { ok: true, status: order.status });
  } catch (err) {
    return send(res, 502, { error: err.message || '토스 취소 요청에 실패했습니다.', code: 'cancel_failed' });
  }
};
