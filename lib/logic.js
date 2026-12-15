// 가격·재고·예약 로직. 순수 함수로 두어 2단계에서 서버로 그대로 옮길 수 있게 합니다.
import { CONFIG, STATUSES } from './config';

export const won = (n) => Number(n).toLocaleString('ko-KR') + '원';

export const product = (code) => CONFIG.products.find((p) => p.code === code);

export const fmtDate = (iso) => {
  const [, m, d] = iso.split('-');
  return `${+m}월 ${+d}일`;
};

export const promoActive = (now = Date.now()) =>
  now >= Date.parse(CONFIG.promo.start) && now <= Date.parse(CONFIG.promo.end);

export function priceLine(code, qty, { special = false, now = Date.now() } = {}) {
  const p = product(code);

  if (special && p.special) {
    const unit = p.special.price;
    return { unit, disc: 0, final: unit, total: unit * qty, discTotal: 0, type: 'special' };
  }

  const disc = promoActive(now) && CONFIG.promo.targets.includes(code)
    ? Math.round(p.price * CONFIG.promo.rate) // 원 단위 반올림 정책: 결정 필요
    : 0;

  return {
    unit: p.price,
    disc,
    final: p.price - disc,
    total: (p.price - disc) * qty,
    discTotal: disc * qty,
    type: disc ? 'promo' : 'regular',
  };
}

export const active = (db) => db.orders.filter((o) => o.status !== '취소');

export const soldQty = (db, code) => active(db)
  .filter((o) => o.productCode === code)
  .reduce((s, o) => s + o.qty, 0);

export const slotQty = (db, date, slot) => active(db)
  .filter((o) => o.pickupDate === date && o.pickupSlot === slot)
  .reduce((s, o) => s + o.qty, 0);

export const remaining = (db, code) => (db.soldOut[code] ? 0 : Infinity);

// 반환: { errors } 또는 { db, order }
export function createReservation(db, input, now = Date.now()) {
  const p = product(input.productCode);
  const qty = Number(input.qty);
  const phone = (input.phone || '').replace(/-/g, '');
  const errors = [];

  if (!p) errors.push('상품을 선택해 주세요.');
  if (!Number.isInteger(qty) || qty < 1 || qty > CONFIG.maxPerOrder) {
    errors.push(`수량은 1~${CONFIG.maxPerOrder}개로 입력해 주세요.`);
  }
  if (!CONFIG.pickupDates.includes(input.pickupDate)) errors.push('픽업 날짜를 선택해 주세요.');
  if (!CONFIG.slots.includes(input.pickupSlot)) errors.push('픽업 시간대를 선택해 주세요.');
  if (!input.name?.trim()) errors.push('예약자 이름을 입력해 주세요.');
  if (!/^01[016-9]\d{7,8}$/.test(phone)) errors.push('휴대폰 번호를 확인해 주세요.');
  if (!input.consent) errors.push('개인정보 수집·이용에 동의해 주세요.');
  if (errors.length) return { errors };

  const bought = active(db)
    .filter((o) => o.productCode === p.code && o.phone === phone)
    .reduce((s, o) => s + o.qty, 0);
  if (qty + bought > p.perPerson) errors.push(`1인당 ${p.name} 구매 한도는 ${p.perPerson}개입니다.`);
  if (remaining(db, p.code) < qty) errors.push('선택하신 상품은 현재 판매가 중단되었습니다.');
  if (CONFIG.slotCapacity - slotQty(db, input.pickupDate, input.pickupSlot) < qty) {
    errors.push('선택하신 픽업 시간대의 예약 가능 수량이 부족합니다.');
  }
  if (errors.length) return { errors };

  const special = !!input.special && !!p.special;
  const line = priceLine(p.code, qty, { special, now });
  const order = {
    id: 'R' + now.toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(),
    createdAt: new Date(now).toISOString(),
    productCode: p.code,
    productName: p.name,
    qty,
    unitPrice: line.unit,
    unitDiscount: line.disc,
    total: line.total,
    pricingType: line.type,
    pickupDate: input.pickupDate,
    pickupSlot: input.pickupSlot,
    name: input.name.trim(),
    phone,
    marketing: !!input.marketing,
    status: STATUSES[0],
  };
  return { db: { ...db, orders: [...db.orders, order] }, order };
}

export function findOrder(db, id, phone) {
  const pn = (phone || '').replace(/-/g, '');
  return db.orders.find((o) => o.id === (id || '').trim().toUpperCase() && o.phone === pn);
}
