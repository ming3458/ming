import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../lib/config.js';
import { priceLine, promoActive } from '../lib/logic.js';
import { validate } from '../lib/server/orders.js';

const during = Date.parse(CONFIG.promo.start) + 1000;
const before = Date.parse(CONFIG.promo.start) - 1000;
const after = Date.parse(CONFIG.promo.end) + 1000;

test('할인 기간 안에서는 A·B·C에 20%가 적용된다', () => {
  const l = priceLine('CAKE_A', 1, { now: during });
  assert.equal(l.disc, Math.round(165000 * 0.2));
  assert.equal(l.total, 165000 - Math.round(165000 * 0.2));
  assert.equal(l.type, 'promo');
});

test('할인 기간 전후에는 정상가가 적용된다', () => {
  assert.equal(priceLine('CAKE_B', 1, { now: before }).disc, 0);
  assert.equal(priceLine('CAKE_B', 1, { now: after }).disc, 0);
  assert.equal(promoActive(after), false);
});

test('특별가는 체크 시 240,000원이고 할인과 중복되지 않는다', () => {
  const l = priceLine('CAKE_C', 1, { special: true, now: during });
  assert.equal(l.unit, 240000);
  assert.equal(l.disc, 0);
  assert.equal(l.total, 240000);
  assert.equal(l.type, 'special');
});

test('특별가가 없는 상품은 체크해도 정상 계산된다', () => {
  const l = priceLine('CAKE_A', 1, { special: true, now: before });
  assert.equal(l.unit, 165000);
  assert.equal(l.type, 'regular');
});

test('수량에 따라 총액이 곱해진다', () => {
  const l = priceLine('CAKE_A', 3, { now: before });
  assert.equal(l.total, 165000 * 3);
});

const valid = {
  productCode: 'CAKE_A', qty: 1, pickupDate: CONFIG.pickupDates[0], pickupSlot: CONFIG.slots[0],
  name: '홍길동', phone: '010-1234-5678', consent: true,
};

test('정상 입력은 검증을 통과한다', () => {
  assert.deepEqual(validate(valid), []);
});

test('잘못된 입력은 각각 오류를 돌려준다', () => {
  assert.ok(validate({ ...valid, phone: '02-123-4567' }).length > 0);
  assert.ok(validate({ ...valid, consent: false }).length > 0);
  assert.ok(validate({ ...valid, qty: 0 }).length > 0);
  assert.ok(validate({ ...valid, pickupDate: '2026-12-31' }).length > 0);
  assert.ok(validate({ ...valid, productCode: 'NOPE' }).length > 0);
});
