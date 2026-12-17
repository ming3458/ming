// 주문 업무 로직 (서버에서만 실행). 금액·1인 한도를 모두 여기서 판단합니다. (시간대별·주문별 수량 제한은 없음)
// 저장소는 Postgres(db.js)입니다. 동시 요청은 advisory lock과 조건부 UPDATE로 막습니다.
const { CONFIG, product, priceLine } = require('./shared');
const { query, withTx } = require('./db');

const PENDING = '결제 대기';   // 주문 생성 직후, 결제창 호출 전후
const CONFIRMING = '승인 중';  // 토스 승인 요청 중 (중복 승인 방지용 잠금)
const PAID = '예약 접수';      // 결제 승인 완료
const FAILED = '결제 실패';
const CANCELED = '취소';
const REFUNDED = '환불 완료';

const HOLD_MINUTES = 15; // 결제 대기 주문이 수량을 붙잡아 두는 시간

// 1인 한도 계산에 포함되는 주문 조건. 결제 대기는 15분이 지나면 제외됩니다.
const HOLDING_SQL = `(
  status IN ('승인 중', '예약 접수', '준비 중', '픽업 가능', '픽업 완료')
  OR (status = '결제 대기' AND created_at > now() - interval '${HOLD_MINUTES} minutes')
)`;

// 한국 시간(KST, UTC+9) 기준 오늘 날짜 'YYYY-MM-DD'. 지난 픽업 일정을 거르는 데 씁니다. (화면은 js/ui.js 의 kstDate/pickupOptions 가 같은 규칙으로 걸러 보여줍니다.)
const kstDate = (now) => new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
// '10:00-11:00' 시간대가 해당 날짜(KST)에 시작하는 시각(밀리초)
const slotStartMs = (date, slot) => Date.parse(`${date}T${String(slot).split('-')[0]}:00+09:00`);

const normPhone = (s) => String(s || '').replace(/-/g, '');

// 생년월일 검사: YYYY-MM-DD 형식, 실제 존재하는 날짜, 1900년 이후, 오늘 이전
function checkBirthDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return '생년월일을 확인해 주세요.';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const real = dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  if (!real || y < 1900 || dt.getTime() > Date.now()) return '생년월일을 확인해 주세요.';
  return null;
}

// DB 행 → 코드에서 쓰는 주문 객체
function toOrder(r) {
  return {
    id: r.id,
    createdAt: new Date(r.created_at).toISOString(),
    productCode: r.product_code,
    productName: r.product_name,
    qty: r.qty,
    unitPrice: r.unit_price,
    unitDiscount: r.unit_discount,
    total: r.total,
    pricingType: r.pricing_type,
    promoId: r.promo_id,
    pickupDate: r.pickup_date,
    pickupSlot: r.pickup_slot,
    name: r.name,
    phone: r.phone,
    birthDate: r.birth_date,
    marketing: r.marketing,
    status: r.status,
    paymentKey: r.payment_key,
    approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : null,
    method: r.method,
    failMessage: r.fail_message,
    // 1년이 지나 분리 보관된 결제 기록이면 그 시각 (scripts/schema-retention.sql 적용 전에는 컬럼이 없어 항상 null)
    archivedAt: r.archived_at ? new Date(r.archived_at).toISOString() : null,
  };
}

async function createPendingOrder(input) {
  const p = product(input.productCode);
  const qty = Number(input.qty);
  const phone = normPhone(input.phone);
  const name = String(input.name || '').trim();
  const birthDate = String(input.birthDate || '').trim();
  const errors = [];

  if (!p) errors.push('상품을 선택해 주세요.');
  // 수량의 상한은 상품별 1인 한도(perPerson)뿐이며, 아래 트랜잭션에서 확인합니다.
  if (!Number.isInteger(qty) || qty < 1) errors.push('수량은 1개 이상으로 입력해 주세요.');
  // 픽업 날짜·시간대는 설정 범위 안이어야 하고, 오늘(KST)보다 이르거나 이미 시작 시각이 지난 일정은 받지 않습니다.
  const pickupNow = Date.now();
  const dateOk = CONFIG.pickupDates.includes(input.pickupDate);
  const slotOk = CONFIG.slots.includes(input.pickupSlot);
  if (!dateOk) errors.push('픽업 날짜를 선택해 주세요.');
  else if (input.pickupDate < kstDate(pickupNow)) errors.push('이미 지난 픽업 날짜입니다. 오늘 이후 날짜를 선택해 주세요.');
  if (!slotOk) errors.push('픽업 시간대를 선택해 주세요.');
  else if (dateOk && input.pickupDate >= kstDate(pickupNow) && slotStartMs(input.pickupDate, input.pickupSlot) <= pickupNow) {
    errors.push('이미 지난 픽업 시간대입니다. 다른 시간대를 선택해 주세요.');
  }
  if (!name) errors.push('예약자 이름을 입력해 주세요.');
  if (!/^01[016-9]\d{7,8}$/.test(phone)) errors.push('휴대폰 번호를 확인해 주세요.');
  if (input.consent !== true) errors.push('개인정보 수집·이용에 동의해 주세요.');

  // 생년월일은 특별가를 신청한 경우에만 받습니다 (개인정보 최소 수집).
  const wantsSpecial = input.special === true && !!p && !!p.special;
  let storedBirth = null;
  if (wantsSpecial) {
    const birthErr = checkBirthDate(birthDate);
    if (birthErr) errors.push(birthErr);
    if (input.birthConsent !== true) errors.push('생년월일 수집·이용에 동의해 주세요.');
    // 특별가는 12월 24일 출생자만 적용됩니다. 생년월일이 유효할 때만 확인합니다.
    if (!birthErr && birthDate.slice(5) !== '12-24') {
      errors.push('특별가는 12월 24일 출생자에게만 적용됩니다.');
    }
    storedBirth = birthDate;
  }
  if (errors.length) return { errors };

  const now = Date.now();
  const special = wantsSpecial;
  const line = priceLine(p.code, qty, { special, now });
  const id = 'R' + now.toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();

  // 같은 사람(휴대폰)·같은 상품의 동시 요청이 1인 한도를 넘지 못하도록 트랜잭션 안에서 잠금을 겁니다.
  const txErrors = await withTx(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`person:${phone}|${p.code}`]);

    // 1인 한도는 캠페인(픽업 연도)마다 따로 셉니다. 지난해 예약(1년이 지나 분리 보관된 예약 포함)은 올해 구매를 막지 않습니다.
    // 같은 해 안에서는 예전과 똑같이 셉니다. (분리 보관은 예약 후 1년이 지나야 일어나므로 항상 지난 연도 예약입니다)
    const bought = await client.query(
      `SELECT COALESCE(SUM(qty), 0)::int AS n FROM orders
       WHERE product_code = $1 AND phone = $2 AND left(pickup_date, 4) = $3 AND ${HOLDING_SQL}`,
      [p.code, phone, input.pickupDate.slice(0, 4)],
    );
    const errs = [];
    if (qty + bought.rows[0].n > p.perPerson) {
      errs.push(`1인당 ${p.name} 구매 한도는 ${p.perPerson}개입니다.`);
    }

    if (errs.length) return errs;

    await client.query(
      `INSERT INTO orders (id, created_at, product_code, product_name, qty, unit_price, unit_discount,
         total, pricing_type, promo_id, pickup_date, pickup_slot, name, phone, birth_date, marketing, status)
       VALUES ($1, to_timestamp($2 / 1000.0), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [
        id, now, p.code, p.name, qty, line.unit, line.disc, line.total, line.type,
        line.type === 'promo' ? CONFIG.promo.id : null,
        input.pickupDate, input.pickupSlot, name, phone, storedBirth, input.marketing === true, PENDING,
      ],
    );
    return null;
  });

  if (txErrors) return { errors: txErrors };

  const order = await findById(id);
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

async function findById(id) {
  const key = String(id || '').trim().toUpperCase();
  if (!key) return null;
  const { rows } = await query('SELECT * FROM orders WHERE id = $1', [key]);
  return rows[0] ? toOrder(rows[0]) : null;
}

// 승인 전 검증. 조건부 UPDATE 한 번으로 '결제 대기 → 승인 중'을 원자적으로 바꿉니다.
async function beginConfirm(orderId, amount) {
  const key = String(orderId || '').trim().toUpperCase();
  const upd = await query(
    `UPDATE orders SET status = $3
     WHERE id = $1 AND status = $2
       AND created_at > now() - interval '${HOLD_MINUTES} minutes'
       AND total = $4
     RETURNING *`,
    [key, PENDING, CONFIRMING, Number(amount)],
  );
  if (upd.rows[0]) return { ok: true, order: toOrder(upd.rows[0]) };

  // 실패 이유를 구분해서 알려주기 위해 현재 상태를 확인합니다.
  const order = await findById(key);
  if (!order) return { ok: false, message: '주문을 찾을 수 없습니다.' };
  if (order.status === PAID) return { ok: false, alreadyPaid: true, order };
  if (order.status !== PENDING) return { ok: false, message: '결제를 진행할 수 없는 주문입니다.' };
  if (Date.now() - Date.parse(order.createdAt) >= HOLD_MINUTES * 60 * 1000) {
    await failConfirm(order, '결제 시간이 만료되었습니다.');
    return { ok: false, message: '결제 시간이 만료되었습니다.' };
  }
  return { ok: false, message: '결제 금액이 주문 금액과 다릅니다.' };
}

async function finishConfirm(order, payment) {
  await query(
    `UPDATE orders SET status = $2, payment_key = $3, approved_at = $4, method = $5 WHERE id = $1`,
    [order.id, PAID, payment.paymentKey, payment.approvedAt || new Date().toISOString(), payment.method || null],
  );
  order.status = PAID;
}

async function failConfirm(order, message) {
  await query(
    `UPDATE orders SET status = $2, fail_message = $3 WHERE id = $1`,
    [order.id, FAILED, message || '결제 승인에 실패했습니다.'],
  );
  order.status = FAILED;
}

async function markRefunded(order) {
  await query(`UPDATE orders SET status = $2 WHERE id = $1`, [order.id, REFUNDED]);
  order.status = REFUNDED;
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

// 고객 화면(예약 조회·완료 화면·마이페이지·예약 연결)용 조회. 분리 보관된 예약은 없는 것으로 봅니다.
async function findActiveById(id) {
  const order = await findById(id);
  return order && !order.archivedAt ? order : null;
}

async function findByPhoneAndId(id, phone) {
  const order = await findActiveById(id);
  if (!order || order.phone !== normPhone(phone)) return null;
  return order;
}

module.exports = {
  PENDING, CONFIRMING, PAID, FAILED, CANCELED, REFUNDED,
  createPendingOrder, findById, findActiveById, findByPhoneAndId, beginConfirm, finishConfirm, failConfirm,
  markRefunded, publicView, normPhone,
};
