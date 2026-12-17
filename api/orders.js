// POST /api/orders : 예약 생성 (결제 대기 상태로 저장하고, 결제창에 넘길 금액을 서버가 계산해서 돌려줍니다)
const { send, readJson } = require('./_lib/http');
const { createPendingOrder } = require('./_lib/orders');
const { classifyDbError, safeMessage } = require('./_lib/dberr');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { errors: ['허용되지 않은 요청입니다.'] });

  let body;
  try {
    body = await readJson(req);
  } catch {
    return send(res, 400, { errors: ['요청 형식이 올바르지 않습니다.'] });
  }

  let result;
  try {
    result = await createPendingOrder(body);
  } catch (err) {
    // 원인은 서버 로그에만 남기고(요청 내용·개인정보는 기록하지 않음), 응답에는 코드만 담습니다.
    console.error('[orders] create failed', (err && err.code) || '', safeMessage(err));
    return send(res, 500, {
      errors: ['예약 서버에 일시적인 문제가 있어 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
      code: classifyDbError(err),
    });
  }
  if (result.errors) return send(res, 400, { errors: result.errors });

  return send(res, 200, result.payment);
};
