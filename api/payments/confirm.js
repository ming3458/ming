// GET /api/payments/confirm : 토스 결제창이 successUrl로 돌려보내는 요청을 처리합니다.
// 쿼리: paymentKey, orderId, amount
// 흐름: 주문·금액 검증 → 토스 승인 API 호출 → 주문을 '예약 접수'로 변경 → 완료 화면으로 이동
const { send, redirect, queryOf } = require('../_lib/http');
const { confirmPayment, cancelPayment } = require('../_lib/toss');
const { safeMessage } = require('../_lib/dberr');
const { beginConfirm, finishConfirm, failConfirm } = require('../_lib/orders');

const failTo = (res, message) =>
  redirect(res, '/#/payfail?' + new URLSearchParams({ message }).toString());

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });

  const q = queryOf(req);
  const paymentKey = q.get('paymentKey');
  const orderId = q.get('orderId');
  const amount = q.get('amount');
  if (!paymentKey || !orderId || !amount) return failTo(res, '결제 정보가 올바르지 않습니다.');

  let begin;
  try {
    begin = await beginConfirm(orderId, amount);
  } catch (err) {
    // 토스 승인 호출 전이므로 결제는 승인되지 않았습니다.
    console.error('[confirm] db failed before approval', (err && err.code) || '', safeMessage(err));
    return failTo(res, '결제는 승인되지 않았습니다. 서버에 일시적인 문제가 있어 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  if (!begin.ok) {
    if (begin.alreadyPaid) return redirect(res, '/#/done/' + begin.order.id); // 새로고침 등 중복 호출
    return failTo(res, begin.message);
  }

  const order = begin.order;
  // 주문을 실패로 표시합니다. DB가 안 되면 기록만 남기고 넘어갑니다.
  const markFailed = async (message) => {
    try {
      await failConfirm(order, message);
    } catch (e) {
      console.error('[confirm] db failed while marking failure', (e && e.code) || '', safeMessage(e));
    }
  };

  let payment;
  try {
    payment = await confirmPayment({ paymentKey, orderId: order.id, amount: order.total });
  } catch (err) {
    await markFailed(err.message);
    return failTo(res, err.message || '결제 승인에 실패했습니다.');
  }

  // 토스가 승인한 금액이 주문 금액과 다르면 승인을 취소합니다.
  if (Number(payment.totalAmount) !== order.total) {
    try {
      await cancelPayment(paymentKey, '주문 금액 불일치 자동 취소', 'cancel-' + order.id);
    } catch (err) {
      await markFailed(err.message);
      return failTo(res, err.message || '결제 승인에 실패했습니다.');
    }
    await markFailed('결제 금액 불일치');
    return failTo(res, '결제 금액이 일치하지 않아 자동 취소되었습니다.');
  }

  // 여기부터는 토스가 이미 승인한 상태입니다. DB 오류가 나도 실패로 단정하지 않습니다.
  try {
    await finishConfirm(order, { ...payment, paymentKey });
  } catch (err) {
    console.error('[confirm] db failed after approval', (err && err.code) || '', safeMessage(err));
    return failTo(
      res,
      '결제는 승인되었을 수 있으나 서버에서 예약 기록을 확인하지 못했습니다. 다시 결제하지 마시고 예약번호 ' + order.id + ' 와 함께 매장으로 문의해 주세요.',
    );
  }
  return redirect(res, '/#/done/' + order.id);
};
