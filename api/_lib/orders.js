// 주문 업무 로직 (서버에서만 실행). 금액·재고·1인 한도를 모두 여기서 판단합니다.
const { CONFIG, product, priceLine } = require('./shared');
const { orders } = require('./db');

const PENDING = '결제 대기';   // 주문 생성 직후, 결제창 호출 전후
const CONFIRMING = '승인 중';  // 토스 승인 요청 중 (중복 승인 방지용 잠금)
const PAID = '예약 접수';      // 결제 승인 완료
const FAILED = '결제 실패';
const CANCELED = '취소';
const REFUNDED = '환불 완료';

const HOLD_MS = 15 * 60 * 1000; // 결제 대기 주문이 수량을 붙잡아 두는 시간

// 재고·수용량 계산에 포함되는 주문인지
function holdsStock(o, now) {
  if (o.status === PENDING) return now - Date.parse(o.createdAt) < HOLD_MS;
  if (o.status === CONFIRMING) return true;
  return ![FAILED, CANCELED, REFUNDED].includes(o.status);
}

const normPhone = (s) => String(s || '').replace(/-/g, '');

function createPendingOrder(input, now = Date.now()) {
  const p = product(input.productCode);
  const qty = Number(input.qty);
  const phone = normPhone(input.phone);
  const name = String(input.name || '').trim();
  const errors = [];

  if (!p) errors.push('상품을 선택해 주세요.');
  if (!Number.isInteger(qty) || qty < 1 || qty > CONFIG.maxPerOrder) {
    errors.push(`수량은 1~${CONFIG.maxPerOrder}개로 입력해 주세요.`);
  }
  if (!CONFIG.pickupDates.includes(input.pickupDate)) errors.push('픽업 날짜를 선택해 주세요.');
  if (!CONFIG.slots.includes(input.pickupSlot)) errors.push('픽업 시간대를 선택해 주세요.');
  if (!name) errors.push('예약자 이름을 입력해 주세요.');
  if (!/^01[016-9]\d{7,8}$/.test(phone)) errors.push('휴대폰 번호를 확인해 주세요.');
  if (input.consent !== true) errors.push('개인정보 수집·이용에 동의해 주세요.');
  if (errors.length) return { errors };

  const live = orders.filter((o) => holdsStock(o, now));
  const bought = live
    .filter((o) => o.productCode === p.code && o.phone === phone)
    .reduce((s, o) => s + o.qty, 0);
  if (qty + bought > p.perPerson) errors.push(`1인당 ${p.name} 구매 한도는 ${p.perPerson}개입니다.`);

  const slotUsed = live
    .filter((o) => o.pickupDate === input.pickupDate && o.pickupSlot === input.pickupSlot)
    .reduce((s, o) => s + o.qty, 0);
  if (CONFIG.slotCapacity - slotUsed < qty) {
    errors.push('선택하신 픽업 시간대의 예약 가능 수량이 부족합니다.');
  }
  if (errors.length) return { errors };

  // 특별가는 서버가 상품에 특별가가 있을 때만 적용합니다.
  const special = input.special === true && !!p.special;
  const line = priceLine(p.code, qty, { special, now });
  const id = 'R' + now.toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();

  const order = {
    id,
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
    name,
    phone,
    marketing: input.marketing === true,
    status: PENDING,
    paymentKey: null,
    approvedAt: null,
    failMessage: null,
  };
  orders.push(order);

  return {
    order,
    payment: {
      orderId: id,
      amount: line.total,
      orderName: qty > 1 ? `${p.name} ${qty}개` : p.name,
      customerName: name,
    },
  };
}

function findById(id) {
  const key = String(id || '').trim().toUpperCase();
  return orders.find((o) => o.id === key) || null;
}

// 승인 전 검증. 금액이 다르거나 이미 처리된 주문이면 토스를 호출하지 않습니다.
function beginConfirm(orderId, amount, now = Date.now()) {
  const order = findById(orderId);
  if (!order) return { ok: false, message: '주문을 찾을 수 없습니다.' };
  if (order.status === PAID) return { ok: false, alreadyPaid: true, order };
  if (order.status !== PENDING) return { ok: false, message: '결제를 진행할 수 없는 주문입니다.' };
  if (now - Date.parse(order.createdAt) >= HOLD_MS) {
    order.status = FAILED;
    order.failMessage = '결제 시간이 만료되었습니다.';
    return { ok: false, message: order.failMessage };
  }
  if (Number(amount) !== order.total) {
    return { ok: false, message: '결제 금액이 주문 금액과 다릅니다.' };
  }
  order.status = CONFIRMING; // 두 번째 승인 요청이 같은 주문을 다시 잡지 못하게 잠급니다.
  return { ok: true, order };
}

function finishConfirm(order, payment) {
  order.status = PAID;
  order.paymentKey = payment.paymentKey;
  order.approvedAt = payment.approvedAt || new Date().toISOString();
  order.method = payment.method || null;
}

function failConfirm(order, message) {
  order.status = FAILED;
  order.failMessage = message || '결제 승인에 실패했습니다.';
}

// 고객·조회 화면에 내보내는 값. 휴대폰 번호와 결제 키는 빼고 보냅니다.
function publicView(o) {
  return {
    id: o.id,
    productName: o.productName,
    qty: o.qty,
    unitPrice: o.unitPrice,
    unitDiscount: o.unitDiscount,
    total: o.total,
    pricingType: o.pricingType,
    pickupDate: o.pickupDate,
    pickupSlot: o.pickupSlot,
    status: o.status,
  };
}

module.exports = {
  PENDING, CONFIRMING, PAID, FAILED, CANCELED, REFUNDED,
  createPendingOrder, findById, beginConfirm, finishConfirm, failConfirm, publicView, normPhone,
};
