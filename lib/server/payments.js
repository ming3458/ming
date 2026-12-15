// 테스트 결제(토스페이먼츠) 승인·취소와 주문 상태 연동.
// 모든 금액 검증과 상태 전환은 서버에서만 수행합니다.
import { OrderError, canAccess, fetchRawOrder, toOrder } from './orders.js';
import { tx } from './db.js';

const API_BASE = 'https://api.tosspayments.com/v1/payments';

// 고객이 온라인에서 취소할 수 있는 상태. 준비가 시작되면 매장에 문의해야 합니다. (정책 확정 필요)
export const CUSTOMER_CANCELLABLE = ['결제 대기', '결제 완료'];

export class PaymentError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function authHeader() {
  const key = process.env.PAYMENT_SECRET_KEY;
  if (!key) throw new PaymentError('결제 설정이 되어 있지 않습니다. (PAYMENT_SECRET_KEY)', 'CONFIG');
  return 'Basic ' + Buffer.from(`${key}:`).toString('base64');
}

async function tossPost(path, body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PaymentError(data.message || '결제 처리에 실패했습니다.', data.code || `HTTP_${res.status}`);
  }
  return data;
}

export const confirmWithToss = (paymentKey, orderId, amount) =>
  tossPost('/confirm', { paymentKey, orderId, amount });

export const cancelWithToss = (paymentKey, cancelReason) =>
  tossPost(`/${encodeURIComponent(paymentKey)}/cancel`, { cancelReason });

// 결제 승인. 같은 주문에 대해 여러 번 호출되어도 한 번만 승인됩니다.
export async function confirmOrderPayment({ orderId, paymentKey, amount, token, session }) {
  return tx(async (c) => {
    const row = await fetchRawOrder(orderId, c);
    if (!row || !canAccess(row, { token, session })) {
      throw new OrderError(['주문 정보를 확인할 수 없습니다.']);
    }
    if (row.status === '결제 완료') return toOrder(row); // 중복 요청: 이미 처리됨

    if (row.status !== '결제 대기') {
      throw new OrderError([`결제할 수 없는 상태입니다. (${row.status})`]);
    }
    if (Number(amount) !== row.total) {
      throw new OrderError(['결제 금액이 주문 금액과 일치하지 않습니다.']);
    }

    let payment;
    try {
      payment = await confirmWithToss(paymentKey, orderId, row.total);
    } catch (err) {
      throw new OrderError([err.message || '결제 승인에 실패했습니다.']);
    }

    await c.query(
      `insert into payments (order_id, provider, payment_key, amount, status, approved_at, raw_response)
       values ($1, 'toss', $2, $3, 'done', $4, $5)`,
      [orderId, paymentKey, row.total, payment.approvedAt ?? null, payment],
    );
    await c.query(`update orders set status = '결제 완료' where id = $1`, [orderId]);

    return toOrder({ ...row, status: '결제 완료' });
  });
}

// 예약 취소. 결제 완료 건은 토스 결제 취소(환불)까지 함께 처리합니다.
export async function cancelOrder({ id, reason = '고객 요청 취소', token, session, isAdmin = false }) {
  return tx(async (c) => {
    const row = await fetchRawOrder(id, c);
    if (!row || (!isAdmin && !canAccess(row, { token, session }))) {
      throw new OrderError(['예약 정보를 찾을 수 없습니다.']);
    }
    if (row.status === '취소' || row.status === '환불 완료') return toOrder(row);
    if (!isAdmin && !CUSTOMER_CANCELLABLE.includes(row.status)) {
      throw new OrderError(['픽업 준비가 시작되어 온라인에서 취소할 수 없습니다. 매장에 문의해 주세요.']);
    }

    const paid = await c.query(
      `select payment_key from payments where order_id = $1 and status = 'done'
       order by created_at desc limit 1`,
      [id],
    );

    if (paid.rows[0]) {
      try {
        await cancelWithToss(paid.rows[0].payment_key, reason);
      } catch (err) {
        throw new OrderError([err.message || '결제 취소에 실패했습니다.']);
      }
      await c.query(`update payments set status = 'canceled' where order_id = $1 and status = 'done'`, [id]);
      await c.query(`update orders set status = '환불 완료' where id = $1`, [id]);
      return toOrder({ ...row, status: '환불 완료' });
    }

    await c.query(`update orders set status = '취소' where id = $1`, [id]);
    return toOrder({ ...row, status: '취소' });
  });
}
