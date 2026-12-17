// GET /api/order-status?id=R... : 결제 완료 화면에서 주문 상태를 확인합니다 (휴대폰 번호 없이 보여줄 항목만)
const { send, queryOf } = require('./_lib/http');
const { findActiveById, publicView } = require('./_lib/orders');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });

  const order = await findActiveById(queryOf(req).get('id')); // 1년이 지나 분리 보관된 예약은 보여주지 않습니다
  if (!order) return send(res, 404, { error: '주문을 찾을 수 없습니다.' });

  return send(res, 200, publicView(order));
};
