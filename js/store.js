/* ============ 로컬 저장소 (브라우저 localStorage) ============
   예약 생성·조회는 이제 서버 API(api/)를 씁니다. 여기에는 아직 서버로 옮기지 않은
   관리자용 판매 중지 설정과 표시용 헬퍼만 남아 있습니다. 관리자 화면 서버 연동은 다음 단계입니다. */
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

/* ============ 재고 표시 (판매 중지만 지원, 수량 제한은 서버에서 판단) ============ */
const active = (db) => db.orders.filter((o) => o.status !== '취소');

const soldQty = (db, code) => active(db)
  .filter((o) => o.productCode === code)
  .reduce((s, o) => s + o.qty, 0);

const remaining = (db, code) => (db.soldOut[code] ? 0 : Infinity);
