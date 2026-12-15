import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startDb, mockToss, TEST_SECRET } from './helpers.mjs';
import { CONFIG } from '../lib/config.js';
import { priceLine } from '../lib/logic.js';
import { createOrder, fetchRawOrder, OrderError } from '../lib/server/orders.js';
import { confirmOrderPayment, cancelOrder } from '../lib/server/payments.js';
import { closePool, query } from '../lib/server/db.js';

const REAL_DB = !!process.env.TEST_DATABASE_URL;

let env;
let toss;
const phoneOf = (i) => `010${String(20000000 + i)}`;
const baseInput = (over = {}) => ({
  productCode: 'CAKE_A', qty: 1, pickupDate: CONFIG.pickupDates[5], pickupSlot: CONFIG.slots[5],
  name: '테스터', phone: phoneOf(1), consent: true, ...over,
});

before(async () => { env = await startDb(); });
after(async () => { await closePool(); await env.stop(); });
afterEach(() => { toss?.restore(); toss = null; });

test('예약은 결제 대기 상태로 만들고 금액은 서버에서 계산한다', async () => {
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(1) }));
  const expected = priceLine('CAKE_A', 1);
  assert.equal(order.status, '결제 대기');
  assert.equal(order.total, expected.total);
  assert.ok(accessToken.length >= 30);
  assert.equal(order.accessToken, undefined, '응답에 접근 토큰이 섞이면 안 된다');
});

test('동시에 몰려도 시간대 수용량(10개)을 넘기지 않는다', { skip: !REAL_DB && 'TEST_DATABASE_URL 필요 (PGlite는 동시 트랜잭션을 지원하지 않음)' }, async () => {
  const slot = { pickupDate: CONFIG.pickupDates[0], pickupSlot: CONFIG.slots[0] };
  const results = await Promise.allSettled(
    Array.from({ length: 12 }, (_, i) => createOrder(baseInput({ ...slot, phone: phoneOf(100 + i) }))),
  );
  const ok = results.filter((r) => r.status === 'fulfilled').length;
  const failed = results.filter((r) => r.status === 'rejected');
  assert.equal(ok, 10);
  assert.equal(failed.length, 2);
  assert.ok(failed.every((r) => r.reason instanceof OrderError));
});

test('같은 휴대폰 번호로 같은 상품을 두 번 예약할 수 없다 (1인 1개)', async () => {
  const phone = phoneOf(200);
  await createOrder(baseInput({ phone, pickupDate: CONFIG.pickupDates[1] }));
  await assert.rejects(
    createOrder(baseInput({ phone, pickupDate: CONFIG.pickupDates[1] })),
    (err) => err instanceof OrderError && err.errors[0].includes('1인당'),
  );
});

test('결제 금액이 주문 금액과 다르면 승인하지 않는다', async () => {
  toss = mockToss(() => ({ body: { status: 'DONE' } }));
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(300), pickupDate: CONFIG.pickupDates[2] }));
  await assert.rejects(
    confirmOrderPayment({ orderId: order.id, paymentKey: 'pk_bad', amount: 1, token: accessToken }),
    /일치하지 않습니다/,
  );
  assert.equal(toss.calls.length, 0, '금액이 틀리면 토스를 호출하지 않아야 한다');
});

test('결제 승인 성공 시 주문이 결제 완료가 되고 승인은 한 번만 일어난다', async () => {
  toss = mockToss((url, body) => ({
    body: { status: 'DONE', paymentKey: body.paymentKey, totalAmount: body.amount, approvedAt: '2026-12-15T10:00:00+09:00' },
  }));
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(400), pickupDate: CONFIG.pickupDates[3] }));

  const first = await confirmOrderPayment({ orderId: order.id, paymentKey: 'pk_ok_1', amount: order.total, token: accessToken });
  assert.equal(first.status, '결제 완료');

  const second = await confirmOrderPayment({ orderId: order.id, paymentKey: 'pk_ok_1', amount: order.total, token: accessToken });
  assert.equal(second.status, '결제 완료', '중복 요청은 같은 결과를 돌려준다');
  assert.equal(toss.calls.length, 1, '토스 승인은 한 번만 호출되어야 한다');

  const expectedAuth = 'Basic ' + Buffer.from(`${TEST_SECRET}:`).toString('base64');
  assert.equal(toss.calls[0].auth, expectedAuth);
  assert.equal(toss.calls[0].url, 'https://api.tosspayments.com/v1/payments/confirm');
});

test('토스가 승인을 거절하면 주문은 결제 대기 상태로 남는다', async () => {
  toss = mockToss(() => ({ status: 400, body: { code: 'REJECT_CARD_PAYMENT', message: '카드 승인이 거절되었습니다.' } }));
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(500), pickupDate: CONFIG.pickupDates[4] }));
  await assert.rejects(
    confirmOrderPayment({ orderId: order.id, paymentKey: 'pk_fail', amount: order.total, token: accessToken }),
    /거절/,
  );
  const row = await fetchRawOrder(order.id);
  assert.equal(row.status, '결제 대기');
});

test('접근 토큰이 틀리면 주문에 접근할 수 없다', async () => {
  toss = mockToss(() => ({ body: { status: 'DONE' } }));
  const { order } = await createOrder(baseInput({ phone: phoneOf(600), pickupDate: CONFIG.pickupDates[6] }));
  await assert.rejects(
    confirmOrderPayment({ orderId: order.id, paymentKey: 'pk_x', amount: order.total, token: 'wrong-token' }),
    /확인할 수 없습니다/,
  );
  await assert.rejects(cancelOrder({ id: order.id, token: 'wrong-token' }), /찾을 수 없습니다/);
  assert.equal(toss.calls.length, 0);
});

test('결제 완료 건을 취소하면 토스 결제 취소 후 환불 완료가 된다', async () => {
  toss = mockToss((url, body) => ({
    body: url.endsWith('/cancel') ? { status: 'CANCELED' } : { status: 'DONE', paymentKey: body.paymentKey, approvedAt: null },
  }));
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(700), pickupDate: CONFIG.pickupDates[7] }));
  await confirmOrderPayment({ orderId: order.id, paymentKey: 'pk_cancel_me', amount: order.total, token: accessToken });

  const canceled = await cancelOrder({ id: order.id, token: accessToken });
  assert.equal(canceled.status, '환불 완료');
  assert.ok(toss.calls.some((c) => c.url.endsWith('/pk_cancel_me/cancel')));
});

test('결제 전 예약은 토스 호출 없이 취소된다', async () => {
  toss = mockToss(() => ({ body: {} }));
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(800), pickupDate: CONFIG.pickupDates[8] }));
  const canceled = await cancelOrder({ id: order.id, token: accessToken });
  assert.equal(canceled.status, '취소');
  assert.equal(toss.calls.length, 0);
});

test('픽업 준비가 시작된 주문은 고객이 온라인에서 취소할 수 없다', async () => {
  toss = mockToss(() => ({ body: {} }));
  const { order, accessToken } = await createOrder(baseInput({ phone: phoneOf(900), pickupDate: CONFIG.pickupDates[9] }));
  await query(`update orders set status = '준비 중' where id = $1`, [order.id]);
  await assert.rejects(cancelOrder({ id: order.id, token: accessToken }), /매장에 문의/);
});
