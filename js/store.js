/* ============ 저장소 (브라우저 localStorage: 개발용) ============
   실서비스에서는 이 모듈을 서버 API 호출로 바꿔야 합니다. */
function load() {
  try {
    return { orders: [], soldOut: {}, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { orders: [], soldOut: {} };
  }
}

function save(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

/* ============ 프로모션 / 가격 ============
   실서비스에서는 서버 시간 기준으로 판단해야 합니다. 이 파일은 기기 시간을 사용합니다. */
function promoActive(now = Date.now()) {
  return now >= Date.parse(CONFIG.promo.start) && now <= Date.parse(CONFIG.promo.end);
}

function priceLine(code, qty, { special = false, now = Date.now() } = {}) {
  const p = product(code);

  // 특별가는 할인과 중복되지 않음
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

/* ============ 재고 (생산 수량 제약 없음, 판매 중지만 지원) ============ */
const active = (db) => db.orders.filter((o) => o.status !== '취소');

const soldQty = (db, code) => active(db)
  .filter((o) => o.productCode === code)
  .reduce((s, o) => s + o.qty, 0);

const slotQty = (db, date, slot) => active(db)
  .filter((o) => o.pickupDate === date && o.pickupSlot === slot)
  .reduce((s, o) => s + o.qty, 0);

const remaining = (db, code) => (db.soldOut[code] ? 0 : Infinity);

/* ============ 예약 생성 (검증 + 1인 한도 + 가격 스냅샷) ============ */
function createReservation(input) {
  const db = load();
  const now = Date.now();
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
    promoId: line.type === 'promo' ? CONFIG.promo.id : null,
    pickupDate: input.pickupDate,
    pickupSlot: input.pickupSlot,
    name: input.name.trim(),
    phone,
    marketing: !!input.marketing,
    status: '예약 접수',
  };
  db.orders.push(order);
  save(db);
  return { order };
}

function findOrder(id, phone) {
  const pn = (phone || '').replace(/-/g, '');
  return load().orders.find((o) => o.id === (id || '').trim().toUpperCase() && o.phone === pn);
}
