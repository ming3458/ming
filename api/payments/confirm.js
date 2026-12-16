// GET /api/payments/confirm : 토스 결제창이 successUrl로 돌려보내는 요청을 처리합니다.
// 쿼리: paymentKey, orderId, amount
// 흐름: 주문·금액 검증 → 토스 승인 API 호출 → 주문을 '예약 접수'로 변경 → 완료 화면으로 이동
const { send, redirect, queryOf } = require('../_lib/http');
const { confirmPayment, cancelPayment } = require('../_lib/toss');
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

  const begin = await beginConfirm(orderId, amount);
  if (!begin.ok) {
    if (begin.alreadyPaid) return redirect(res, '/#/done/' + begin.order.id); // 새로고침 등 중복 호출
    return failTo(res, begin.message);
  }

  const order = begin.order;
  try {
    const payment = await confirmPayment({ paymentKey, orderId: order.id, amount: order.total });

    // 토스가 승인한 금액이 주문 금액과 다르면 승인을 취소합니다.
    if (Number(payment.totalAmount) !== order.total) {
      await cancelPayment(paymentKey, '주문 금액 불일치 자동 취소', 'cancel-' + order.id);
      await failConfirm(order, '결제 금액 불일치');
      return failTo(res, '결제 금액이 일치하지 않아 자동 취소되었습니다.');
    }

    await finishConfirm(order, { ...payment, paymentKey });
    return redirect(res, '/#/done/' + order.id);
  } catch (err) {
    await failConfirm(order, err.message);
    return failTo(res, err.message || '결제 승인에 실패했습니다.');
  }
};
