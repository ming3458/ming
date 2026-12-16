// POST /api/lookup : 예약번호 + 휴대폰 번호로 예약 조회
const { send, readJson } = require('./_lib/http');
const { findById, publicView, normPhone } = require('./_lib/orders');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });

  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { error: '요청 형식이 올바르지 않습니다.' });
  }

  const order = findById(body.id);
  if (!order || order.phone !== normPhone(body.phone)) {
    return send(res, 404, { error: '일치하는 예약이 없습니다.' });
  }

  return send(res, 200, publicView(order));
};
