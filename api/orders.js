// POST /api/orders : 예약 생성 (결제 대기 상태로 저장하고, 결제창에 넘길 금액을 서버가 계산해서 돌려줍니다)
const { send, readJson } = require('./_lib/http');
const { createPendingOrder } = require('./_lib/orders');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { errors: ['허용되지 않은 요청입니다.'] });

  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { errors: ['요청 형식이 올바르지 않습니다.'] });
  }

  const result = await createPendingOrder(body);
  if (result.errors) return send(res, 400, { errors: result.errors });

  return send(res, 200, result.payment);
};
