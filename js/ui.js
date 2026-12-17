/* ============ 공용 UI 헬퍼 (화면 조각 문자열 + 하단 탭 상태 + 한국 시간 헬퍼) ============
   views.js에서 쓰는 카드·태그·상태 블록 등 재사용 조각입니다. 금액 계산은 pricing.js의 함수를 그대로 씁니다. */

/* ---------- 하단 탭 ----------
   라우트 이름 -> 탭 이름. 목록에 없는 라우트(done, payfail, admin)는 어떤 탭도 켜지 않습니다.
   예약 조회(lookup)·마이페이지(my)·로그인(login, 곧바로 my 로 이동)은 같은 '마이페이지' 탭을 켭니다. */
const NAV_TAB = { home: 'home', cakes: 'cakes', product: 'cakes', reserve: 'cakes', lookup: 'my', my: 'my', login: 'my' };

function setActiveNav(page) {
  const tab = NAV_TAB[page] || '';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === tab;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

/* ---------- 한국 시간(KST) 헬퍼 ----------
   예약 화면의 '오늘 이후만 보여주기'에 쓰는 유일한 기준입니다. (서버는 api/_lib/orders.js 에서 같은 규칙으로 다시 검사합니다.) */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

// now(밀리초)를 한국 시간 기준 날짜 문자열 'YYYY-MM-DD'로 바꿉니다.
function kstDate(now = Date.now()) {
  return new Date(now + KST_OFFSET_MS).toISOString().slice(0, 10);
}

// '10:00-11:00' 시간대가 date(KST)에 시작하는 시각(밀리초)
function slotStartMs(date, slot) {
  return Date.parse(`${date}T${String(slot).split('-')[0]}:00+09:00`);
}

/* 지금 고를 수 있는 픽업 날짜와 시간대. 설정 범위(CONFIG.pickupDates/slots)에서 런타임에 걸러냅니다.
   - 오늘(KST)보다 이른 날짜는 아예 넣지 않습니다.
   - 오늘은 시작 시각이 이미 지난 시간대를 뺍니다.
   - 남은 시간대가 없는 날짜는 뺍니다. 결과가 빈 배열이면 화면에서 '선택 가능한 일정 없음'을 보여줍니다. */
function pickupOptions(now = Date.now()) {
  const today = kstDate(now);
  return CONFIG.pickupDates
    .filter((d) => d >= today)
    .map((date) => ({ date, slots: CONFIG.slots.filter((s) => slotStartMs(date, s) > now) }))
    .filter((o) => o.slots.length > 0);
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const weekdayOf = (iso) => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];
const slotLabel = (s) => String(s).replace('-', ' – ');

/* ---------- 아이콘 (24 격자, 얇은 선) ---------- */
const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z"/>',
  receipt: '<path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"/><path d="M9 8.5h6M9 12h6M9 15.5h3.5"/>',
  arrow: '<path d="M4 12h15"/><path d="M14 7l5 5-5 5"/>',
  chev: '<path d="M6 9.5l6 6 6-6"/>',
  chevR: '<path d="M9.5 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>',
  alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.8v5"/><path d="M12 16.2v.1"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  box: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="M4 8.5 12 13l8-4.5M12 13v7"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
  cake: '<path d="M5 20h14v-7.5H5z"/><path d="M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0"/><path d="M12 12.5V9"/><path d="M12 7.2c-.9-.7-.9-1.8 0-3.2.9 1.4.9 2.5 0 3.2z"/><path d="M3 20h18"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  kakao: '<path d="M12 4.5c-4.7 0-8.5 2.9-8.5 6.5 0 2.3 1.5 4.3 3.8 5.5l-.8 3 3.5-2.2c.6.1 1.3.2 2 .2 4.7 0 8.5-2.9 8.5-6.5S16.7 4.5 12 4.500z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
const bigMark = (name) => `<div class="state__mark" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[name] || ''}</svg></div>`;

const wordmark = (lg = false) => `<span class="wordmark${lg ? ' wordmark--lg' : ''}"><span class="wordmark__ko">${esc(CONFIG.brand)}</span><span class="wordmark__en">ATELIER DE SOIE</span></span>`;

/* ---------- 상태 블록: 로딩·빈 화면·오류 ---------- */
// kind: 'loading' | 'empty' | 'error'
function stateBlock(kind, title, message = '', action = '') {
  const role = kind === 'error' ? 'alert' : 'status';
  const mark = kind === 'loading' ? '<span class="spinner" aria-hidden="true"></span>'
    : bigMark(kind === 'error' ? 'alert' : 'box');
  return `<div class="state state--box state--${kind} state-${kind}" role="${role}">
    ${mark}
    <p class="state__title">${esc(title)}</p>
    ${message ? `<p class="state__msg">${esc(message)}</p>` : ''}
    ${action ? `<div class="state__actions">${action}</div>` : ''}
  </div>`;
}

// 주문 상태 배지. 서버 상태 문자열을 모양 클래스로 옮깁니다.
const STATUS_CLASS = {
  '예약 접수': 'received', '준비 중': 'preparing', '픽업 가능': 'ready', '픽업 완료': 'done',
  '취소': 'cancel', '환불 완료': 'cancel', '결제 대기': 'preparing', '승인 중': 'preparing', '결제 실패': 'cancel',
};
const statusBadge = (s) => `<span class="status status--${STATUS_CLASS[s] || 'done'}">${esc(s)}</span>`;

// 테스트 결제 안내. 실제 카드 청구가 일어나지 않는 토스 테스트 키(test_)로 결제되는 동안 결제 관련 화면에 표시합니다.
function testPayBadge() {
  return `<p class="test-note" role="note"><span class="tag tag--test">테스트 결제</span><span>실제 결제가 이루어지지 않는 테스트 결제입니다.</span></p>`;
}

/* ---------- 가격·할인 표시 ---------- */
// 20% 할인 배지는 할인 기간 중 대상 상품에만 표시합니다.
const promoApplies = (code, now = Date.now()) => promoActive(now) && CONFIG.promo.targets.includes(code);
const promoPct = () => Math.round(CONFIG.promo.rate * 100);

function promoBadge(code, now = Date.now()) {
  return promoApplies(code, now) ? `<span class="tag tag--sale">${promoPct()}% 할인</span>` : '';
}

// 가격 한 줄: 할인 중이면 할인율 + 할인가 + 정가 취소선, 아니면 정가만
function priceBlock(code, now = Date.now()) {
  const p = product(code);
  if (!promoApplies(code, now)) return `<p class="price"><span class="price__now won">${won(p.price)}</span></p>`;
  return `<p class="price"><span class="price__pct">${promoPct()}%</span><span class="price__now won">${won(priceLine(code, 1, { now }).final)}</span><s class="price__was strike won"><span class="sr-only">정상가 </span>${won(p.price)}</s></p>`;
}

/* ---------- 이미지 ---------- */
// 제공된 PNG 오른쪽 아래의 작은 반짝이 표식은 CSS clip-path(cut-A/cut-B)로 가립니다.
const CUT = { CAKE_A: 'cut-A', CAKE_B: 'cut-B' };

// 이미지 틀: 이미지가 없거나 불러오지 못해도 비율이 유지됩니다.
function plate(p, extra = '', inner = '') {
  const im = p.image
    ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" class="${CUT[p.code] || ''}" decoding="async" onerror="this.remove()">`
    : '';
  return `<div class="plate${extra}">${im}${inner}</div>`;
}

const productNo = (p) => CONFIG.products.findIndex((x) => x.code === p.code) + 1;

// 상품 카드(목록용). 홈 큐레이션은 views.js 의 curated() 가 따로 그립니다.
function productCard(p, now = Date.now()) {
  const no = productNo(p);
  const sale = promoApplies(p.code, now) ? `<span class="plate__corner tag tag--sale">${promoPct()}% 할인</span>` : '';
  const special = p.special ? `<span class="price__special"><span class="ribbon">HAPPY EVE DAY · 특별가 ${won(p.special.price)}</span></span>` : '';
  return `<a class="card" href="#/product/${esc(p.code)}">
    <div class="frame">${plate(p, '', sale)}</div>
    <div class="card__row">
      <div><h2 class="h3">${esc(p.name)}</h2><p class="card__desc">${esc(p.desc)}</p></div>
      <span class="card__go" aria-hidden="true">${icon('chevR')}</span>
    </div>
    ${priceBlock(p.code, now).replace('</p>', `${special}</p>`)}
  </a>`;
}

// 필터 칩. 링크라서 새로고침·공유가 되고 별도 이벤트 코드가 필요 없습니다.
function chips(items, activeKey) {
  return `<nav class="chips" aria-label="케이크 필터">${items.map((c) => {
    const on = c.key === activeKey;
    return `<a class="chip${on ? ' on' : ''}" href="${c.href}"${on ? ' aria-current="true"' : ''}>${esc(c.label)}${c.count === undefined ? '' : ` <small>${c.count}</small>`}</a>`;
  }).join('')}</nav>`;
}

// 폼 값을 문자열로 읽습니다. 없는 칸(예: 날짜를 고르기 전의 시간대)은 빈 문자열입니다.
const formVal = (form, key) => { const v = new FormData(form).get(key); return v === null ? '' : String(v); };

// 정의 목록 한 줄 (요약표). value는 이미 이스케이프된 HTML 문자열입니다.
const rowHtml = (k, v, cls = '') => `<div class="row${cls ? ' ' + cls : ''}"><dt>${k}</dt><dd>${v}</dd></div>`;

if (typeof module !== 'undefined') module.exports = { stateBlock, promoApplies, kstDate, slotStartMs, pickupOptions };
