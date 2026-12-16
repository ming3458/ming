// POST /api/payments/cancel : 관리자 전액 취소
// 헤더 x-admin-key 가 환경변수 ADMIN_API_KEY와 같아야 합니다. 본문: { "orderId": "R...", "reason": "..." }
const { send, readJson } = require('../_lib/http');
const { cancelPayment } = require('../_lib/toss');
const { findById, markRefunded, PAID } = require('../_lib/orders');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });

  const adminKey = process.env.ADMIN_API_KEY;
  if (!adminKey || req.headers['x-admin-key'] !== adminKey) {
    return send(res, 401, { error: '권한이 없습니다.' });
  }

  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { error: '요청 형식이 올바르지 않습니다.' });
  }

  const order = await findById(body.orderId);
  if (!order) return send(res, 404, { error: '주문을 찾을 수 없습니다.' });
  if (order.status !== PAID || !order.paymentKey) {
    return send(res, 409, { error: '취소할 수 있는 결제 상태가 아닙니다.' });
  }

  const reason = String(body.reason || '관리자 취소').slice(0, 200);
  try {
    await cancelPayment(order.paymentKey, reason, 'cancel-' + order.id);
    await markRefunded(order);
    return send(res, 200, { ok: true, status: order.status });
  } catch (err) {
    return send(res, 502, { error: err.message || '토스 취소 요청에 실패했습니다.' });
  }
};
