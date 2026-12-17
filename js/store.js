/* ============ 로컬 저장소 (브라우저 localStorage) ============
   예약 생성·조회와 관리자 예약 목록·상태 변경·환불은 서버 API(api/)를 씁니다. 여기에는 아직 서버로 옮기지 않은
   관리자용 판매 중지 표시(이 기기에만 저장)와 표시용 헬퍼만 남아 있습니다. */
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

/* ============ 재고 표시 (판매 중지만 지원, 수량 제한은 서버에서 판단) ============
   상품별 예약 수량은 관리자 화면이 서버(admin-orders)에서 받아 보여줍니다. */
const remaining = (db, code) => (db.soldOut[code] ? 0 : Infinity);

/* ============ 비회원 예약번호 (이 브라우저의 localStorage) ============
   예약번호(id)만 목록으로 저장합니다. 휴대폰 번호 등 개인정보는 저장하지 않습니다.
   /api/order-status 는 예약번호만으로 공개 항목(상품·금액·픽업·상태)을 돌려줍니다. */
const MY_ORDERS_KEY = 'bakery-my-orders';
const ORDER_ID_RE = /^[A-Z0-9]{1,40}$/;

// 저장된 예약번호 목록(최신순). 형식이 올바르지 않은 값은 걸러냅니다.
function getMyOrders() {
  try {
    const list = JSON.parse(localStorage.getItem(MY_ORDERS_KEY));
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    return list
      .map((x) => String(x || '').trim().toUpperCase())
      .filter((x) => ORDER_ID_RE.test(x) && !seen.has(x) && seen.add(x));
  } catch {
    return [];
  }
}

// 새 예약번호는 맨 앞에 넣고, 이미 있으면 순서를 바꾸지 않습니다. 저장에 성공하면 true.
function addMyOrder(id) {
  const key = String(id || '').trim().toUpperCase();
  if (!ORDER_ID_RE.test(key)) return false;
  try {
    const list = getMyOrders();
    if (!list.includes(key)) list.unshift(key);
    localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// 이 브라우저의 목록에서만 지웁니다. 서버의 예약에는 영향이 없습니다.
function removeMyOrder(id) {
  const key = String(id || '').trim().toUpperCase();
  try {
    localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(getMyOrders().filter((x) => x !== key)));
    return true;
  } catch {
    return false;
  }
}
