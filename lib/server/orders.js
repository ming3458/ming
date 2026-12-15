// 예약 생성·조회·상태 변경. 가격과 재고는 모두 서버에서 확인합니다.
import { randomBytes } from 'crypto';
import { CONFIG, STATUSES } from '@/lib/config';
import { priceLine, product } from '@/lib/logic';
import { query, tx } from './db';

export class OrderError extends Error {
  constructor(errors) {
    super(errors.join(' '));
    this.errors = errors;
  }
}

const COLS = `id, product_code, product_name, qty, unit_price, unit_discount, total, pricing_type,
  to_char(pickup_date, 'YYYY-MM-DD') as pickup_date, pickup_slot, customer_name, customer_phone,
  status, created_at`;

export function toOrder(r) {
  return {
    id: r.id,
    productCode: r.product_code,
    productName: r.product_name,
    qty: r.qty,
    unitPrice: r.unit_price,
    unitDiscount: r.unit_discount,
    total: r.total,
    pricingType: r.pricing_type,
    pickupDate: r.pickup_date,
    pickupSlot: r.pickup_slot,
    name: r.customer_name,
    phone: r.customer_phone,
    status: r.status,
    createdAt: r.created_at,
  };
}

const normPhone = (s) => (s || '').replace(/-/g, '');

function validate(input) {
  const errors = [];
  const qty = Number(input.qty);
  if (!product(input.productCode)) errors.push('상품을 선택해 주세요.');
  if (!Number.isInteger(qty) || qty < 1 || qty > CONFIG.maxPerOrder) {
    errors.push(`수량은 1~${CONFIG.maxPerOrder}개로 입력해 주세요.`);
  }
  if (!CONFIG.pickupDates.includes(input.pickupDate)) errors.push('픽업 날짜를 선택해 주세요.');
  if (!CONFIG.slots.includes(input.pickupSlot)) errors.push('픽업 시간대를 선택해 주세요.');
  if (!String(input.name || '').trim()) errors.push('예약자 이름을 입력해 주세요.');
  if (!/^01[016-9]\d{7,8}$/.test(normPhone(input.phone))) errors.push('휴대폰 번호를 확인해 주세요.');
  if (input.consent !== true) errors.push('개인정보 수집·이용에 동의해 주세요.');
  return errors;
}

const newOrderId = () =>
  'R' + Date.now().toString(36).toUpperCase() + randomBytes(2).toString('hex').toUpperCase();

export async function createOrder(input, user) {
  const errors = validate(input);
  if (errors.length) throw new OrderError(errors);

  const p = product(input.productCode);
  const qty = Number(input.qty);
  const phone = normPhone(input.phone);
  const special = input.special === true && !!p.special;
  const line = priceLine(p.code, qty, { special });
  const id = newOrderId();

  return tx(async (c) => {
    // 상품 판매 상태 행 보장 후, 상품·시간대 단위로 잠가 동시 예약의 초과 판매를 막습니다.
    await c.query(`insert into product_sales (product_code) values ($1) on conflict do nothing`, [p.code]);
    await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`product:${p.code}`]);
    await c.query(`select pg_advisory_xact_lock(hashtext($1))`, [`slot:${input.pickupDate}:${input.pickupSlot}`]);

    const sale = await c.query(`select sold_out from product_sales where product_code = $1`, [p.code]);
    if (sale.rows[0]?.sold_out) throw new OrderError(['선택하신 상품은 현재 판매가 중단되었습니다.']);

    const bought = await c.query(
      `select coalesce(sum(qty), 0)::int as n from orders
       where product_code = $1 and customer_phone = $2 and status <> '취소'`,
      [p.code, phone],
    );
    if (qty + bought.rows[0].n > p.perPerson) {
      throw new OrderError([`1인당 ${p.name} 구매 한도는 ${p.perPerson}개입니다.`]);
    }

    const slot = await c.query(
      `select coalesce(sum(qty), 0)::int as n from orders
       where pickup_date = $1 and pickup_slot = $2 and status <> '취소'`,
      [input.pickupDate, input.pickupSlot],
    );
    if (CONFIG.slotCapacity - slot.rows[0].n < qty) {
      throw new OrderError(['선택하신 픽업 시간대의 예약 가능 수량이 부족합니다.']);
    }

    await c.query(
      `insert into orders (id, user_id, product_code, product_name, qty, unit_price, unit_discount,
         pricing_type, total, pickup_date, pickup_slot, customer_name, customer_phone,
         marketing_opt_in, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        id, user?.uid ?? null, p.code, p.name, qty, line.unit, line.disc,
        line.type, line.total, input.pickupDate, input.pickupSlot,
        String(input.name).trim(), phone, input.marketing === true, STATUSES[0],
      ],
    );

    const row = await c.query(`select ${COLS} from orders where id = $1`, [id]);
    return toOrder(row.rows[0]);
  });
}

export async function findOrderByLookup(id, phone) {
  const { rows } = await query(
    `select ${COLS} from orders where id = $1 and customer_phone = $2`,
    [(id || '').trim().toUpperCase(), normPhone(phone)],
  );
  return rows[0] ? toOrder(rows[0]) : null;
}

export async function listOrders() {
  const { rows } = await query(`select ${COLS} from orders order by created_at desc`);
  return rows.map(toOrder);
}

export async function setOrderStatus(id, status) {
  if (!STATUSES.includes(status)) throw new OrderError(['알 수 없는 상태입니다.']);
  const { rows } = await query(
    `update orders set status = $2 where id = $1 returning ${COLS}`,
    [id, status],
  );
  return rows[0] ? toOrder(rows[0]) : null;
}

export async function listSoldOut() {
  const { rows } = await query(`select product_code, sold_out from product_sales`);
  return Object.fromEntries(rows.map((r) => [r.product_code, r.sold_out]));
}

export async function setSoldOut(code, soldOut) {
  if (!product(code)) throw new OrderError(['알 수 없는 상품입니다.']);
  await query(
    `insert into product_sales (product_code, sold_out) values ($1, $2)
     on conflict (product_code) do update set sold_out = excluded.sold_out`,
    [code, soldOut === true],
  );
}
