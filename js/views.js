/* ============ 화면 렌더링 (문자열 템플릿 반환) ============
   화면 틀(상단 바·하단 탭/CTA)은 app.js 가 맡고, 여기서는 본문 HTML만 만듭니다. */
function notFound() {
  return `<div class="state state--error">
    <div class="state__code" aria-hidden="true">404</div>
    <h1 class="h2">페이지를 찾을 수 없어요</h1>
    <p>주소가 바뀌었거나 존재하지 않는 페이지예요.</p>
    <div class="state__actions"><a class="btn btn--primary" href="#/">홈으로</a><a class="btn btn--ghost" href="#/cakes">케이크 보기</a></div>
  </div>`;
}

function discountText(o) {
  if (o.pricingType === 'special') return 'HAPPY EVE DAY 특별가 적용';
  if (o.unitDiscount) return '-' + won(o.unitDiscount * o.qty) + ' (20%)';
  return '없음';
}

// 서버가 내려준 주문 정보(휴대폰 번호 제외)를 요약표로 보여줍니다. withId=false 이면 예약번호 줄을 뺍니다.
function orderDetail(o, { withId = true } = {}) {
  return `<dl class="rows">
    ${withId ? rowHtml('예약번호', `<b>${esc(o.id)}</b>`) : ''}
    ${rowHtml('상품', `${esc(o.productName)} × ${o.qty}`)}
    ${rowHtml('판매가', `<span class="won">${won(o.unitPrice * o.qty)}</span>`)}
    ${rowHtml('할인', esc(discountText(o)), o.unitDiscount || o.pricingType === 'special' ? 'row--minus' : '')}
    ${rowHtml('최종 금액', `<b class="won">${won(o.total)}</b>`)}
    ${rowHtml('픽업', `${fmtDate(o.pickupDate)} (${weekdayOf(o.pickupDate)})<small>${esc(slotLabel(o.pickupSlot))}</small>`)}
    ${rowHtml('픽업 장소', '확정 예정<small>확정 후 안내드려요</small>')}
    ${rowHtml('상태', statusBadge(o.status))}
  </dl>`;
}

// 픽업 정보 표시용: 설정의 날짜 범위와 시간대에서 안내 문구를 만듭니다.
function pickupSummary() {
  const dates = CONFIG.pickupDates;
  const slots = CONFIG.slots;
  const md = (iso) => iso.slice(5).replace('-', '.');
  return {
    range: dates.length > 1 ? `${fmtDate(dates[0])} ~ ${fmtDate(dates[dates.length - 1])}` : fmtDate(dates[0]),
    short: dates.length > 1 ? `${md(dates[0])} – ${md(dates[dates.length - 1])}` : md(dates[0]),
    days: dates.length,
    hours: `${slots[0].split('-')[0]} ~ ${slots[slots.length - 1].split('-')[1]}`,
    hoursShort: `${slots[0].split('-')[0]} – ${slots[slots.length - 1].split('-')[1]}`,
  };
}

const perPersonLimit = () => Math.min(...CONFIG.products.map((p) => p.perPerson));

function placeCard() {
  return `<div class="place-card">${icon('pin')}<div><b>픽업 장소 (확정 예정)</b><p>픽업 매장과 주소는 확정되는 대로 예약하신 분께 안내드릴 예정입니다.</p></div></div>`;
}

// 홈 큐레이션: 상품 순서대로 세 가지 배치를 돌려 씁니다.
function curated(p, i, now) {
  const no = productNo(p);
  const layout = ['wide', 'split', 'tall'][i % 3];
  const on = promoApplies(p.code, now);
  const price = on
    ? `<span class="pct">${promoPct()}%</span><b class="won">${won(priceLine(p.code, 1, { now }).final)}</b><s class="strike won"><span class="sr-only">정상가 </span>${won(p.price)}</s>`
    : `<b class="won">${won(p.price)}</b>`;
  const body = `<div class="cur__body">
      <h3 class="h3 cur__name">${esc(p.name)}</h3>
      <p class="cur__desc">${esc(p.desc)}</p>
      <div class="cur__price">${price}</div>
      ${p.special ? '<span class="ribbon">HAPPY EVE DAY</span>' : ''}
      <span class="text-link cur__more"><span>자세히 보기</span>${icon('arrow')}</span>
    </div>`;
  const pl = plate(p);
  return `<a class="cur cur--${layout}" href="#/product/${esc(p.code)}" aria-label="${esc(p.name)} 자세히 보기">${layout === 'split' ? body + pl : pl + body}</a>`;
}

function home() {
  const now = Date.now();
  const on = promoActive(now);
  const state = campaignState(now);
  const pick = pickupSummary();
  const day = (iso) => fmtDate(iso.slice(0, 10));
  const hero = CONFIG.products.find((p) => p.special) || CONFIG.products[0];

  // 12월 한시 판매 기간이 아니면 예약 버튼을 숨깁니다 (config.js의 campaign).
  let lede;
  let cta;
  if (state === 'open') {
    lede = `한 해의 마지막 테이블을 위한 케이크.<br>${esc(day(CONFIG.promo.end))}까지 사전 예약으로 만나보세요.`;
    cta = `<div class="hero__cta"><a class="btn btn--primary" href="#/cakes"><span>케이크 예약하기</span>${icon('arrow')}</a></div>
      <p class="small hero__deadline">주문 마감 ${esc(day(CONFIG.campaign.end))} ${esc(CONFIG.campaign.deadlineNote)}</p>`;
  } else {
    lede = state === 'before'
      ? `크리스마스 케이크 사전 예약은 ${esc(day(CONFIG.campaign.start))}에 오픈합니다.`
      : '올해 크리스마스 케이크 예약이 마감되었습니다. 감사합니다.';
    cta = `<div class="hero__cta"><a class="btn btn--ghost" href="#/cakes"><span>케이크 둘러보기</span>${icon('arrow')}</a></div>`;
  }

  let banner = '';
  if (state === 'open') {
    if (now < Date.parse(CONFIG.promo.start)) banner = '사전예약 오픈 예정입니다.';
    else if (!on) banner = '사전예약 할인 기간이 종료되었습니다. 정상가로 예약할 수 있습니다.';
  }

  const pct = on
    ? `<div class="hero__pct"><span class="num">${promoPct()}<sup>%</sup></span><p>사전 예약<br>할인</p></div>`
    : '';

  const notes = [
    on || now < Date.parse(CONFIG.promo.start)
      ? `<li><div><b>사전 예약 ${promoPct()}% 할인</b><span>${esc(day(CONFIG.promo.end))}까지 접수된 예약 중 대상 케이크에 적용됩니다.</span></div></li>` : '',
    `<li><div><b>상품별 1인 ${perPersonLimit()}개</b><span>같은 케이크는 한 분당 ${perPersonLimit()}개씩 예약할 수 있어요. 다른 케이크는 함께 예약 가능합니다.</span></div></li>`,
    `<li><div><b>픽업 ${esc(pick.range)}</b><span>매일 ${esc(pick.hours)}, 1시간 단위로 시간을 고를 수 있어요. 오늘 이전 날짜와 이미 지난 시간대는 고를 수 없어요.</span></div></li>`,
    hero.special ? `<li><div><b>${esc(hero.name)} HAPPY EVE DAY</b><span>12월 24일 출생자 한정 특별가 ${won(hero.special.price)}. 사전 예약 할인과 중복되지 않습니다.</span></div></li>` : '',
    '<li><div><b>테스트 결제</b><span>현재 결제는 테스트 결제로 진행되며 실제 금액이 청구되지 않습니다.</span></div></li>',
  ].join('');

  const n = CONFIG.products.length;
  return `<div class="page page-home">
  <section class="hero" aria-labelledby="hero-title">
    <div class="hero__meta"><span class="eyebrow eyebrow--ink">Christmas Collection</span><span class="eyebrow">Noël ${esc(CAMPAIGN_YEAR)}</span></div>
    <h1 class="hero__title" id="hero-title">크리스마스<em>컬렉션</em></h1>
    <p class="hero__lede">${lede}</p>
    <div class="hero__stage">
      <div class="hero__side">
        <span class="hero__vertical" aria-hidden="true">ATELIER DE SOIE</span>
        ${pct}
      </div>
      <figure class="hero__figure frame">${hero.image ? `<img src="${esc(hero.image)}" alt="${esc(hero.name)}" class="${CUT[hero.code] || ''}" decoding="async" onerror="this.remove()">` : ''}<span class="ribbon">${esc(hero.name)}</span></figure>
    </div>
    ${cta}
  </section>
  ${banner ? `<p class="banner" role="status">${esc(banner)}</p>` : ''}

  <dl class="strip" aria-label="픽업 안내">
    <div><dt>PICK-UP</dt><dd>${esc(pick.short)}<small>${pick.days}일간</small></dd></div>
    <div><dt>HOURS</dt><dd>${esc(pick.hoursShort)}<small>1시간 단위</small></dd></div>
    <div><dt>PLACE</dt><dd>확정 예정<small>추후 안내</small></dd></div>
  </dl>

  <section class="section" aria-labelledby="col-title">
    <div class="section-head"><div><span class="eyebrow">The Collection</span><h2 class="h2" id="col-title">홀리데이 시즌 케이크 출시</h2></div>
      <a class="text-link" href="#/cakes"><span>전체</span>${icon('arrow')}</a></div>
    <div class="collection">${CONFIG.products.map((p, i) => curated(p, i, now)).join('')}</div>
  </section>

  <section class="section" aria-labelledby="note-title">
    <div class="section-head"><div><span class="eyebrow">Notes</span><h2 class="h2" id="note-title">예약 안내</h2></div></div>
    <ol class="notes">${notes}</ol>
    ${placeCard()}
  </section>

  <footer class="colophon">${wordmark()}<p>크리스마스 케이크 사전 예약<br><a class="admin-link" href="#/admin">관리자</a></p></footer>
  </div>`;
}

// 목록 필터는 실제 데이터 속성으로만 나눕니다. (카테고리 필드는 없음)
const CAKE_FILTERS = [
  { key: 'all', label: '전체', href: '#/cakes' },
  { key: 'promo', label: '할인 적용', href: '#/cakes?filter=promo' },
  { key: 'special', label: '특별가 대상', href: '#/cakes?filter=special' },
];

function filterProducts(key, now = Date.now()) {
  const list = Array.isArray(CONFIG.products) ? CONFIG.products : null;
  if (!list) return null;
  if (key === 'promo') return list.filter((p) => promoApplies(p.code, now));
  if (key === 'special') return list.filter((p) => p.special);
  return list;
}

function cakes(filterKey = 'all') {
  const key = CAKE_FILTERS.some((f) => f.key === filterKey) ? filterKey : 'all';
  const now = Date.now();
  const list = filterProducts(key, now);

  let body;
  if (list === null) {
    body = stateBlock('loading', '케이크를 불러오는 중입니다');
  } else if (!list.length) {
    const msg = key === 'promo' ? '지금은 할인이 적용되는 케이크가 없습니다.' : '조건에 맞는 케이크가 없습니다.';
    body = stateBlock('empty', '표시할 케이크가 없습니다', msg, '<a class="btn btn--ghost" href="#/cakes">전체 보기</a>');
  } else {
    body = `<div class="cards" id="cakeList">${list.map((p) => productCard(p, now)).join('')}</div>`;
  }

  const items = CAKE_FILTERS.map((f) => ({ ...f, count: (filterProducts(f.key, now) || []).length }));
  return `<div class="page page-cakes">
    <div class="page-head"><div><span class="eyebrow">Christmas Collection</span><h1 class="h1">케이크</h1></div>
    </div>
    ${chips(items, key)}
    ${body}
  </div>`;
}

const TALL_CODES = ['CAKE_C']; // 세로로 긴 사진은 상세 화면에서 4:5 틀을 씁니다.

function accItem(k, title, items, open = false) {
  return `<details${open ? ' open' : ''}><summary><span>${esc(title)}</span>${icon('chev')}</summary>
    <ul class="acc__body">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>`;
}

// 상품 상세: 예약 입력은 #/reserve/CODE 에서 처리합니다. 하단 CTA는 productDock() 이 그립니다.
function productDetail(code) {
  const p = product(code);
  if (!p) return notFound();

  const now = Date.now();
  const sold = remaining(load(), code) <= 0;
  const on = promoApplies(code, now);
  const line = priceLine(code, 1, { now });
  const no = productNo(p);
  const pick = pickupSummary();

  const priceBox = on
    ? `<div class="pd-price">
        <div class="pd-price__label"><span class="kicker">사전 예약가</span><span class="tag tag--sale">${esc(CONFIG.promo.name)}</span></div>
        <div class="pd-price__pct" aria-label="${promoPct()}% 할인">${promoPct()}<sup>%</sup></div>
        <div><div class="pd-price__was strike won"><span class="sr-only">정상가 </span>${won(p.price)}</div><div class="pd-price__now won">${won(line.final)}</div></div>
      </div>`
    : `<div class="pd-price pd-price--plain">
        <div class="pd-price__label"><span class="kicker">판매가</span></div>
        <div><div class="pd-price__now won">${won(p.price)}</div></div>
      </div>`;

  const special = p.special
    ? `<div class="special-box"><span class="ribbon">HAPPY EVE DAY</span><p>${esc(p.special.label)}</p>
        <small>예약 단계에서 직접 선택할 수 있어요. 사전 예약 할인과 중복되지 않습니다.</small></div>`
    : '';

  const acc = [
    accItem('i', '픽업', [`${pick.range} 중 하루 (오늘 이후만 선택)`, pick.hours, `1인 ${p.perPerson}개 구매 가능`], true),
  ].join('');

  return `<div class="page page-product">
    <div class="pd-hero${TALL_CODES.includes(p.code) ? ' pd-hero--tall' : ''}">
      <div class="frame">${plate(p)}</div>
    </div>
    <div class="pd-body">
      <div class="badges">${sold ? '<span class="tag">판매 중지</span>' : ''}</div>
      <span class="eyebrow">Christmas Collection</span>
      <h1 class="h1">${esc(p.name)}</h1>
      <p class="lede">${esc(p.desc)}</p>
      ${priceBox}
      ${special}
      <div class="acc">${acc}</div>
    </div>
  </div>`;
}

// 상품 상세 하단 CTA (가격 + 예약하기)
function productDock(code) {
  const p = product(code);
  if (!p) return '';
  const now = Date.now();
  const state = campaignState(now);
  const sold = remaining(load(), code) <= 0;
  const line = priceLine(code, 1, { now });

  let cta;
  if (state !== 'open') {
    cta = `<span class="btn btn--primary" aria-disabled="true">${state === 'before' ? '예약 오픈 전입니다' : '예약이 마감되었습니다'}</span>`;
  } else if (sold) {
    cta = '<span class="btn btn--primary" aria-disabled="true">판매 중지</span>';
  } else {
    cta = `<a class="btn btn--primary" href="#/reserve/${esc(p.code)}">예약하기${icon('arrow')}</a>`;
  }
  return `<div class="cta-bar"><div class="cta-bar__price"><small>${promoApplies(code, now) ? '사전 예약가' : '판매가'}</small><b class="won">${won(line.final)}</b></div>${cta}</div>`;
}

/* ============ 예약 (3단계) ============
   하나의 <form id="resv"> 안에 모든 입력이 항상 들어 있고, 단계 섹션만 보이고 숨깁니다. (단계 전환은 app.js) */
const STEP_NAMES = ['픽업 일시', '예약자 정보', '확인 · 결제'];

// 예약 가능 여부와 선택 가능한 픽업 일정을 한곳에서 판단합니다. (reserve / reserveDock 공용)
function reserveState(code) {
  const p = product(code);
  if (!p) return { notFound: true };
  if (campaignState() !== 'open') return { p, blocked: '지금은 크리스마스 케이크 예약 기간이 아닙니다.' };
  if (remaining(load(), code) <= 0) return { p, blocked: '현재 판매가 중단되었습니다.' };
  const opts = pickupOptions(Date.now());
  if (!opts.length) {
    return { p, empty: true, blocked: '오늘 이후로 선택할 수 있는 픽업 날짜·시간대가 없습니다. 픽업 가능 기간이 지났거나 오늘 남은 시간대가 없어요.' };
  }
  return { p, opts };
}

function dateRadios(opts) {
  return opts.map((o) => `<label class="date"${o.date.endsWith('-12-24') ? ' data-eve' : ''}>
      <input class="vh" type="radio" name="pickupDate" value="${o.date}">
      <span class="date__face"><b><span class="sr-only">${+o.date.slice(5, 7)}월 </span>${+o.date.slice(8)}<span class="sr-only">일</span></b><small>${o.date.endsWith('-12-24') ? 'EVE' : weekdayOf(o.date)}<span class="sr-only">요일</span></small></span>
    </label>`).join('');
}

// 선택한 날짜의 시간대 버튼. date가 없으면 안내 문구만 보여줍니다.
function slotRadios(opts, date, selected = '') {
  const o = opts.find((x) => x.date === date);
  if (!o) return '<p class="hint">날짜를 먼저 골라 주세요.</p>';
  return `<div class="slot-grid">${o.slots.map((s) => `<label class="slot">
      <input class="vh" type="radio" name="pickupSlot" value="${esc(s)}"${s === selected ? ' checked' : ''}>
      <span class="slot__face">${esc(slotLabel(s))}</span>
    </label>`).join('')}</div>`;
}

function errSlot(key) {
  return `<p class="err" data-err="${key}" id="e-${key}" role="alert" hidden></p>`;
}

function reserve(code) {
  const st = reserveState(code);
  if (st.notFound) return notFound();
  const { p } = st;
  if (st.blocked) {
    return `<div class="page page-reserve">
      <div class="rv-product">${plate(p)}<div><b>${esc(p.name)}</b></div></div>
      ${stateBlock(st.empty ? 'empty' : 'error', st.empty ? '선택할 수 있는 일정이 없어요' : '지금은 예약할 수 없어요', st.blocked,
        `<a class="btn btn--primary" href="#/cakes">케이크 목록으로</a><a class="btn btn--ghost" href="#/">홈</a>`)}
    </div>`;
  }

  // 수량은 상품별 1인 한도(perPerson)까지만 고를 수 있습니다. (시간대·주문별 수량 제한은 없음)
  const qtyOpts = Array.from({ length: p.perPerson }, (_, i) => `<option>${i + 1}</option>`).join('');
  const now = Date.now();
  const line = priceLine(p.code, 1, { now });
  const today = kstDate(now);
  const first = st.opts[0].date;
  const range = st.opts.length > 1 ? `${fmtDate(first)} – ${fmtDate(st.opts[st.opts.length - 1].date)}` : fmtDate(first);

  const specialBlock = p.special ? `
    <div class="fieldset"><div class="toggle-card">
      <label class="toggle"><span><b>12월 24일에 태어났어요</b><small>${esc(p.special.label)} 특별가가 적용돼요. 해당하는 경우에만 켜 주세요. 사전 예약 할인과 중복되지 않습니다.</small></span>
      <input type="checkbox" name="special" id="specialCheck"><span class="toggle__track" aria-hidden="true"></span></label>
    </div></div>` : '';

  return `<div class="page page-reserve">
  <div class="rv-product">${plate(p)}<div><b>${esc(p.name)}</b><span class="won">${promoApplies(p.code, now) ? '사전 예약가 ' : '판매가 '}${won(line.final)}</span></div></div>
  <ol class="stepper" id="stepper" aria-label="예약 단계">${STEP_NAMES.map((n, i) => `<li data-state="${i === 0 ? 'current' : 'todo'}"${i === 0 ? ' aria-current="step"' : ''}><b>0${i + 1}</b><span>${n}</span></li>`).join('')}</ol>
  <h1 class="sr-only">${esc(p.name)} 예약하기</h1>

  <form id="resv" data-code="${esc(p.code)}" data-today="${today}" novalidate>
    <section class="step" data-step="1" aria-labelledby="st-1">
      <fieldset class="fieldset" aria-describedby="e-pickupDate">
        <legend><span class="legend-title" id="st-1" tabindex="-1">픽업 날짜</span><span class="legend-meta">${esc(range)}</span></legend>
        <div class="date-grid">${dateRadios(st.opts)}</div>
        ${errSlot('pickupDate')}
        <p class="hint">오늘(${fmtDate(today)}) 이후 날짜만 보여요.</p>
      </fieldset>
      <fieldset class="fieldset" aria-describedby="e-pickupSlot">
        <legend><span class="legend-title">픽업 시간</span><span class="legend-meta" id="slotMeta">날짜를 먼저 골라 주세요</span></legend>
        <div id="slotBox">${slotRadios(st.opts, '')}</div>
        ${errSlot('pickupSlot')}
      </fieldset>
      <div class="fieldset">
        <div class="field"><label for="qty">수량</label>
          <select class="input" name="qty" id="qty">${qtyOpts}</select>
          <p class="hint">상품별 1인 ${p.perPerson}개까지 예약할 수 있어요.</p></div>
      </div>
      ${specialBlock}
    </section>

    <section class="step" data-step="2" aria-labelledby="st-2" hidden>
      <div class="fieldset">
        <div class="field-title"><span class="legend-title" id="st-2" tabindex="-1">예약자 정보</span><span class="legend-meta">픽업 시 확인해요</span></div>
        <div class="field"><label for="f-name">예약자 이름<i aria-hidden="true">*</i></label>
          <input class="input" id="f-name" name="name" required maxlength="20" autocomplete="name" placeholder="예) 김수아">
          ${errSlot('name')}</div>
        <div class="field"><label for="f-phone">휴대폰 번호<i aria-hidden="true">*</i></label>
          <input class="input" id="f-phone" name="phone" type="tel" inputmode="numeric" required autocomplete="tel" placeholder="010-0000-0000" maxlength="13">
          ${errSlot('phone')}</div>
      </div>
      <div id="birthBlock" class="fieldset" hidden>
        <div class="field-title"><span class="legend-title">생년월일 확인</span><span class="legend-meta">특별가 신청 시</span></div>
        <div class="field"><label for="f-birth">생년월일 (연도 포함)</label>
          <input class="input" id="f-birth" type="date" name="birthDate" min="1900-01-01" max="${today}">
          ${errSlot('birthDate')}</div>
        <div class="checks"><div class="check-row"><label class="check"><input type="checkbox" name="birthConsent"><span class="check__box" aria-hidden="true">${icon('check')}</span><span><em>[필수]</em>생년월일 수집·이용 동의 (특별가 신청 시)</span></label>${legalMoreLink('privacy')}</div></div>
        ${errSlot('birthConsent')}
        <div class="notice">
          <p>· 수집 항목: 생년월일(연도 포함)</p>
          <p>· 수집·이용 목적: 12월 24일 출생자 특별가 자격 확인</p>
          <p>· 보유 기간: 예약일로부터 1년 후 파기 (결제 기록을 법령에 따라 5년 보존하는 경우에도 생년월일은 1년 후 삭제)</p>
          <p>· 동의하지 않으셔도 예약할 수 있습니다. 다만 특별가는 적용되지 않고 정상가로 결제됩니다.</p>
        </div>
      </div>
      <div class="fieldset">
        <div class="field-title"><span class="legend-title">약관 동의</span></div>
        <div class="checks">
          <div class="check-row"><label class="check"><input type="checkbox" name="consent" required><span class="check__box" aria-hidden="true">${icon('check')}</span><span><em>[필수]</em>개인정보 수집·이용 동의</span></label>${legalMoreLink('privacy')}</div>
          <div class="notice consent-detail">
            <p>· 수집·이용 목적: 예약 접수·확인, 결제·환불 처리, 픽업 안내, 문의 응대</p>
            <p>· 수집 항목: 이름, 휴대폰 번호 (카드번호는 저장하지 않으며 결제대행사가 처리합니다)</p>
            <p>· 보유·이용 기간: 예약일로부터 1년 후 파기 (결제한 예약의 거래 기록은 전자상거래법에 따라 5년 보존 후 삭제)</p>
            <p>· 동의를 거부할 수 있으나, 거부하면 예약할 수 없습니다.</p>
          </div>
          <label class="check"><input type="checkbox" name="marketing"><span class="check__box" aria-hidden="true">${icon('check')}</span><span><em>[선택]</em>마케팅 정보 수신 동의</span></label>
        </div>
        ${errSlot('consent')}
        <p class="notice consent-terms">예약 시 ${legalNewTabLink('terms', '이용약관')}에 동의한 것으로 봅니다. 링크는 새 창으로 열려 입력한 내용이 그대로 유지돼요.</p>
      </div>
    </section>

    <section class="step" data-step="3" aria-labelledby="st-3" hidden>
      <div class="fieldset">
        <div class="field-title"><span class="legend-title" id="st-3" tabindex="-1">예약 내용 확인</span><span class="tag tag--test">테스트 결제</span></div>
        <div id="sum">${testPayBadge()}</div>
        <p class="notice">결제를 완료해야 예약이 확정됩니다. 결제 전 주문은 15분 동안 수량을 잡아 둡니다.</p>
        <p class="err form-alert" id="err" role="alert"></p>
      </div>
    </section>
  </form>
  </div>`;
}

// 예약 화면 하단 CTA. 이전 링크의 주소와 다음/결제 버튼은 app.js 의 showStep() 이 단계에 맞게 바꿉니다.
function reserveDock(code) {
  const st = reserveState(code);
  if (st.notFound || st.blocked) return '';
  return `<div class="step-bar">
    <a class="btn btn--ghost" id="stepPrev" href="#/product/${esc(code)}">이전</a>
    <button type="button" class="btn btn--primary" id="stepNext" data-step-next>다음${icon('arrow')}</button>
    <button type="submit" form="resv" class="btn btn--primary" id="payBtn" hidden>테스트 결제하기${icon('arrow')}</button>
  </div>`;
}

// 선택한 값으로 요약(상품·픽업·예약자·금액)을 다시 그립니다. 단계 3 진입과 수량·특별가 변경 때 호출됩니다.
function updateSum() {
  const form = $('#resv');
  if (!form) return;

  const p = product(form.dataset.code);
  const qty = Number(form.elements.qty.value);
  const special = !!form.elements.special?.checked;
  const l = priceLine(p.code, qty, { special });
  const date = formVal(form, 'pickupDate');
  const slot = formVal(form, 'pickupSlot');
  const when = date ? `${fmtDate(date)} (${weekdayOf(date)})<small>${slot ? esc(slotLabel(slot)) : '시간 미선택'}</small>` : '선택 전';
  const name = formVal(form, 'name').trim();
  const phone = formVal(form, 'phone').trim();

  $('#sum').innerHTML = `
    <dl class="rows">
      ${rowHtml('케이크', esc(p.name))}
      ${rowHtml('픽업 일시', when)}
      ${rowHtml('픽업 장소', '확정 예정<small>확정 후 안내드려요</small>')}
      ${rowHtml('예약자', name || phone ? `${esc(name)}<small>${esc(phone)}</small>` : '입력 전')}
      ${rowHtml('수량', `${qty}개<small>상품별 1인 ${p.perPerson}개 한정</small>`)}
    </dl>
    <div class="field-title sum-title"><span class="legend-title">결제 금액</span></div>
    <dl class="rows">
      ${rowHtml('판매가', `<span class="won">${won(l.unit)} × ${qty}</span>`)}
      ${l.disc ? rowHtml('사전예약 할인', `<span class="won">-${won(l.discTotal)}</span><small>${esc(CONFIG.promo.name)}</small>`, 'row--minus')
        : rowHtml('할인', l.type === 'special' ? 'HAPPY EVE DAY 특별가<small>할인 중복 불가</small>' : '없음', l.type === 'special' ? 'row--minus' : '')}
    </dl>
    <div class="total"><span>결제 예정 금액</span><b class="won">${Number(l.total).toLocaleString('ko-KR')}<small>원</small></b></div>
    ${testPayBadge()}
    <p class="hint">최종 금액은 서버에서 다시 계산됩니다.</p>`;
}

/* ============ 결제 완료 / 실패 ============ */
// 결제 완료 화면: 서버에서 주문 상태를 가져와 채웁니다 (route() 이후 loadDone()이 호출)
function done(id) {
  return `<div class="page page-done" id="done">
    ${stateBlock('loading', '주문 결과를 확인하는 중입니다')}
  </div>`;
}

// 결제가 끝나지 않은 서버 내부 상태. 이 상태의 예약번호는 저장하지 않습니다.
const UNFINISHED_STATUSES = ['결제 대기', '승인 중', '결제 실패'];

async function loadDone(id) {
  const box = $('#done');
  try {
    const res = await fetch('/api/order-status?id=' + encodeURIComponent(id));
    if (!res.ok) throw new Error('not found');
    const o = await res.json();
    const paid = o.status === '예약 접수';

    // 비회원도 다시 볼 수 있도록 예약번호만 이 브라우저에 저장합니다. (휴대폰 번호는 저장하지 않음)
    let saveMsg = '';
    if (!UNFINISHED_STATUSES.includes(o.status)) {
      saveMsg = addMyOrder(o.id)
        ? `<div class="saved-note" role="status">${icon('check')}<span><b>예약번호를 저장해 두었어요</b> 이 브라우저의 <a href="#/my">마이페이지</a>에서 다시 확인할 수 있어요. 다른 기기에서는 보이지 않으니 예약번호 <b>${esc(o.id)}</b>도 따로 메모해 주세요.</span></div>`
        : `<div class="saved-note saved-note--fail" role="alert">${icon('alert')}<span><b>예약번호를 이 브라우저에 저장하지 못했어요</b> 예약번호 <b>${esc(o.id)}</b>를 꼭 따로 메모해 주세요.</span></div>`;
    }

    if (!box || !box.isConnected) return;
    box.innerHTML = `
      <div class="done">
        <div class="done__top"><div class="done__mark" aria-hidden="true">${icon(paid ? 'check' : 'alert')}</div><span class="tag tag--test">테스트 결제</span></div>
        <h1 class="h1">${paid ? '예약이<br>접수되었어요' : '예약 상태를<br>확인해 주세요'}</h1>
        ${paid ? '<p class="small">크리스마스에 뵙겠습니다. 테스트 결제로 진행되어 실제 청구는 없습니다.</p>'
          : '<p class="small">결제가 확인되지 않았습니다. 예약 조회에서 상태를 확인해 주세요.</p>'}
        <div class="done__no"><span class="eyebrow">예약번호 · Reservation N°</span><b>${esc(o.id)}</b></div>
        ${orderDetail(o, { withId: false })}
        ${saveMsg}
        ${testPayBadge()}
        <div class="done__actions">
          <a class="btn btn--primary btn--block" href="#/my">마이페이지에서 보기</a>
          <a class="btn btn--ghost btn--block" href="#/lookup">예약 조회 (휴대폰 번호 필요)</a>
          <a class="btn btn--quiet btn--block" href="#/">홈으로</a>
        </div>
      </div>`;
  } catch {
    if (box && box.isConnected) {
      box.innerHTML = stateBlock('error', '주문을 찾을 수 없습니다', '예약번호를 다시 확인해 주세요.',
        '<a class="btn btn--primary" href="#/my">마이페이지</a><a class="btn btn--ghost" href="#/">홈으로</a>');
    }
  }
}

// 결제 실패·취소 화면. 토스가 failUrl에 붙여 준 message를 보여줍니다.
function payfail(message) {
  return `<div class="state state--error page-payfail">
    ${bigMark('alert')}
    <span class="tag tag--test">테스트 결제</span>
    <h1 class="h2">결제가 완료되지 않았습니다</h1>
    <p class="err-msg" role="alert">${esc(message || '결제 중 문제가 발생했습니다.')}</p>
    <p>예약은 확정되지 않았습니다. 다시 시도해 주세요.</p>
    <p class="small">실제 결제가 이루어지지 않는 테스트 결제입니다.</p>
    <div class="state__actions"><a class="btn btn--primary" href="#/cakes">다시 예약하기</a><a class="btn btn--ghost" href="#/">홈으로</a></div>
  </div>`;
}

/* ============ 예약 조회 ============ */
function lookup() {
  return `<div class="page page-lookup">
    <div class="page-head"><div><span class="eyebrow">Reservation Lookup</span><h1 class="h1">예약 조회</h1></div></div>
    <p class="lede lookup-lede">예약번호는 결제 완료 화면에서 확인할 수 있어요. 예약할 때 입력한 휴대폰 번호로 조회합니다.</p>
    <form id="lookup" class="fieldset" novalidate>
      <div class="field"><label for="lk-id">예약번호</label><input class="input" id="lk-id" name="id" required autocomplete="off" autocapitalize="characters" placeholder="예) R1ABC2DEF"></div>
      <div class="field"><label for="lk-phone">휴대폰 번호</label><input class="input" id="lk-phone" name="phone" type="tel" inputmode="numeric" required autocomplete="tel" placeholder="010-0000-0000"></div>
      <button class="btn btn--primary btn--block lookup-btn" type="submit">${icon('search')}조회</button>
    </form>
    <div id="res" class="lookup-res" aria-live="polite"></div>
    <p class="small lookup-note">이 브라우저에 저장된 예약번호는 <a class="u" href="#/my">마이페이지</a>에서 볼 수 있어요.</p>
  </div>`;
}

/* ============ 마이페이지 (회원 + 비회원) ============
   위쪽 '회원' 영역: 로그인 여부를 서버에 묻고(GET me) 로그인 카드 또는 회원 카드·내 예약을 보여줍니다. API 호출은 js/auth.js 가 맡습니다.
   아래쪽 '비회원' 영역: 이 브라우저(localStorage)에 저장된 예약번호 목록 (기존 그대로).
   화면 상태(MY)는 메모리에만 둡니다. 세션·인증번호·휴대폰 번호·이메일은 저장하지도, 콘솔에 남기지도 않습니다.
   이벤트는 app.js 가 위임으로 받아 myClick / mySubmit / myInput 으로 넘깁니다. */
const MY_RESEND_WAIT = 30; // 인증번호를 다시 받기까지 기다리는 시간(초). 서버는 1시간 5회로 따로 제한합니다.
const MY_METHODS = [
  { key: 'phone', label: '휴대폰' },
  { key: 'email', label: '이메일' },
  { key: 'kakao', label: '카카오' },
];
const MY_META = {
  phone: { label: '휴대폰 번호', attrs: 'type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-0000-0000" maxlength="13"' },
  email: { label: '이메일 주소', attrs: 'type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="name@example.com" maxlength="254"' },
};
// 카카오 로그인이 실패하면 서버가 /#/login?error=… 로 돌려보냅니다. 모르는 값은 보여주지 않습니다.
const MY_LOGIN_ERRORS = {
  kakao_state: '카카오 로그인 확인에 실패했어요. 처음부터 다시 시도해 주세요.',
  kakao_cancel: '카카오 로그인을 취소하셨어요.',
  kakao: '카카오와 통신하지 못했어요. 잠시 후 다시 시도해 주세요.',
  kakao_config: '카카오 로그인 설정이 아직 끝나지 않았어요. 다른 방법으로 로그인해 주세요.',
};
const MY_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let MY = null; // 지금 마이페이지 화면의 상태. my() 가 화면을 그릴 때마다 새로 만듭니다.
let MY_GEN = 0; // 화면이 바뀐 뒤 늦게 도착한 응답을 버리기 위한 번호
let MY_TIMER = null;

const mySecLeft = (ts) => Math.max(0, Math.ceil((ts - Date.now()) / 1000));
const myFlow = () => MY.flows[MY.method];
const myById = (id) => document.getElementById(id);

function myNewFlow() {
  return { step: 'input', target: '', code: '', displayName: '', marketing: false, testCode: '', expiresAt: 0, resendAt: 0, resendBlocked: false, locked: false, info: null, said: {} };
}

function myInit(errorCode) {
  MY_GEN += 1;
  myStopTimer();
  const notice = MY_LOGIN_ERRORS[errorCode] || '';
  MY = {
    gen: MY_GEN,
    busy: false,
    afterFocus: '',
    status: 'loading', // loading | out | in | error
    loadError: '',
    member: null,
    orders: null,
    ordersError: '',
    welcome: '',
    note: '',
    notice,
    method: notice ? 'kakao' : 'phone',
    flows: { phone: myNewFlow(), email: myNewFlow(), kakao: myNewFlow() },
    guestHtml: new Map(), // 예약번호 -> 상태를 채운 카드 HTML
    guestFetch: new Map(), // 예약번호 -> 진행 중이거나 끝난 요청
  };
}

/* ---------- 비회원 목록 ---------- */
// 내 계정에 이미 연결된 예약번호는 비회원 목록에서 숨깁니다 (localStorage 에서 지우지는 않습니다).
function myLinkedSet() {
  return new Set(MY && MY.status === 'in' && Array.isArray(MY.orders) ? MY.orders.map((o) => String(o.id).toUpperCase()) : []);
}

function myVisibleGuestIds() {
  const linked = myLinkedSet();
  return getMyOrders().filter((id) => !linked.has(id));
}

// 주문 한 건의 카드. 비회원 목록과 '내 예약' 목록이 같은 모양을 씁니다.
function myOrderCard(o, id = o.id) {
  const p = CONFIG.products.find((x) => x.name === o.productName);
  return `<a class="oitem" href="#/done/${esc(encodeURIComponent(id))}">
    ${p ? plate(p) : '<div class="plate"></div>'}
    <div><span class="oitem__no">${esc(id)}</span><span class="oitem__name">${esc(o.productName)} × ${o.qty}</span>
      <span class="oitem__when">${fmtDate(o.pickupDate)} (${weekdayOf(o.pickupDate)}) · ${esc(String(o.pickupSlot).split('-')[0])} · ${won(o.total)}</span></div>
    <div class="oitem__side">${statusBadge(o.status)}<span class="sr-only">상세 보기</span>${icon('chevR')}</div>
  </a>`;
}

function myItem(id) {
  const sid = esc(id);
  const loaded = MY.guestHtml.get(id);
  const canLink = MY.status === 'in';
  return `<li class="my-item" data-id="${sid}">
    <div class="my-main">${loaded || `<a class="oitem" href="#/done/${esc(encodeURIComponent(id))}">
      <div class="plate"></div>
      <div><span class="oitem__no">${sid}</span><span class="oitem__when">상태 확인 중…</span></div>
      <div class="oitem__side"><span class="spinner spinner--sm" aria-hidden="true"></span></div>
    </a>`}</div>
    <div class="my-actions">
      ${canLink ? `<button class="text-link my-linkbtn" type="button" data-my-link="${sid}" aria-expanded="false" aria-controls="gl-slot-${sid}">${icon('link')}<span>내 계정에 연결<span class="sr-only"> (예약번호 ${sid})</span></span></button>` : ''}
      <button class="text-link my-remove" type="button" data-my-remove="${sid}" aria-label="예약번호 ${sid} 삭제">${icon('trash')}<span>이 브라우저에서 삭제</span></button>
    </div>
    <div class="my-linkslot" id="gl-slot-${sid}"></div>
  </li>`;
}

function myGuestHtml() {
  const all = getMyOrders();
  const ids = myVisibleGuestIds();
  let body;
  if (ids.length) {
    body = `<ul class="olist">${ids.map(myItem).join('')}</ul>`;
  } else if (all.length) {
    body = stateBlock('empty', '모두 내 계정에 연결되어 있어요', '이 기기에 저장된 예약번호는 모두 위의 “내 예약”에서 볼 수 있어요.');
  } else {
    body = stateBlock('empty', '저장된 예약번호가 없습니다', '예약을 완료하면 예약번호가 이 브라우저에 저장됩니다.', '<a class="btn btn--primary" href="#/cakes">케이크 보러 가기</a>');
  }
  return `<div class="group-head"><h2 class="h3" id="myGuestTitle" tabindex="-1">비회원</h2></div>
    ${body}
    <div class="my-lookup"><a class="btn btn--quiet btn--block" href="#/lookup">${icon('search')}예약번호·휴대폰으로 조회</a></div>
    <p class="small my-note">예약번호는 이 브라우저에만 저장됩니다. 삭제해도 예약은 취소되지 않으며, 예약번호와 휴대폰 번호로 <a class="u" href="#/lookup">예약 조회</a>할 수 있어요.</p>`;
}

function myCount() {
  const n = myVisibleGuestIds().length + (MY.status === 'in' && MY.orders ? MY.orders.length : 0);
  const signed = MY.status === 'in';
  return { label: `${signed ? '예약' : '저장된 예약'} ${n}건`, html: `${String(n).padStart(2, '0')}<small>${signed ? 'TOTAL' : 'SAVED'}</small>` };
}

function myUpdateCount() {
  const el = myById('myCount');
  if (!el || !MY) return;
  const c = myCount();
  el.setAttribute('aria-label', c.label);
  el.innerHTML = c.html;
}

function my(errorCode) {
  myInit(errorCode);
  const c = myCount();
  return `<div class="page page-my">
    <div class="page-head"><div><span class="eyebrow">My Page</span><h1 class="h1">마이페이지</h1></div>
      <div class="page-head__count" id="myCount" aria-label="${esc(c.label)}">${c.html}</div></div>
    <section class="my-area" id="memberArea" aria-labelledby="myMemberTitle">${myMemberAreaHtml()}</section>
    <section class="my-area" id="guestArea" aria-labelledby="myGuestTitle">${myGuestHtml()}</section>
  </div>`;
}

/* ---------- 회원 영역 그리기 ---------- */
function myMemberAreaHtml() {
  const head = '<div class="group-head"><h2 class="h3" id="myMemberTitle" tabindex="-1">회원</h2><span class="small">로그인하면 어느 기기에서나 확인</span></div>';
  if (MY.status === 'loading') return head + stateBlock('loading', '회원 정보를 확인하는 중입니다');
  if (MY.status === 'error') {
    return head + stateBlock('error', '회원 정보를 확인하지 못했어요', MY.loadError, '<button class="btn btn--ghost" type="button" data-my-retry>다시 시도</button>')
      + '<p class="small my-note">회원 기능을 쓸 수 없어도 아래 비회원 예약은 그대로 볼 수 있어요.</p>';
  }
  return head + (MY.status === 'in' ? myMemberHtml() : myLoginHtml());
}

function mySegHtml() {
  return `<div class="seg" role="group" aria-label="로그인 방법">${MY_METHODS.map((m) =>
    `<button class="seg__btn" type="button" data-my-method="${m.key}" aria-pressed="${m.key === MY.method}">${m.label}</button>`).join('')}</div>`;
}

function myLoginHtml() {
  return `<div class="member login" id="loginCard">
    <span class="eyebrow">Member</span>
    <h3 class="h3" id="myLoginTitle" tabindex="-1">회원으로 로그인</h3>
    <p class="login__lede">로그인하면 예약 내역을 여러 기기에서 볼 수 있어요. 처음이면 인증 후 바로 회원이 됩니다.</p>
    <p class="form-alert login__alert" id="loginNotice" role="alert"${MY.notice ? '' : ' hidden'}>${esc(MY.notice)}</p>
    ${mySegHtml()}
    <div class="login__panel" id="loginPanel">${myPanelHtml()}</div>
    <p class="small login__legal">로그인·가입 시 ${legalNewTabLink('terms', '이용약관')}과 ${legalNewTabLink('privacy', '개인정보처리방침')}이 적용돼요. 새 창으로 열려 입력한 내용이 유지돼요.</p>
  </div>`;
}

function myPanelHtml() {
  const f = myFlow();
  if (MY.method === 'kakao') return myKakaoHtml(f);
  return f.step === 'code' ? myVerifyHtml(MY.method, f) : myStartHtml(MY.method, f);
}

// 서버가 503(발송 수단 미연결 등)으로 답했을 때 보여주는 안내. 오류가 아니라 '지금은 이 방법을 쓸 수 없다'는 안내입니다.
function myInfoInner(info) {
  if (!info) return '';
  const offers = (info.offer || []).map((k) => `<button class="text-link" type="button" data-my-method="${k}"><span>${esc(MY_METHODS.find((m) => m.key === k).label)}(으)로 로그인</span></button>`).join('');
  return `<p>${esc(info.msg)}</p><p class="login__info-hint">${esc(info.hint)}</p>${offers ? `<div class="login__info-actions">${offers}</div>` : ''}`;
}

const myInfoBox = (f) => `<div class="login__info" id="lg-info" role="status"${f.info ? '' : ' hidden'}>${myInfoInner(f.info)}</div>`;

function myStartHtml(method, f) {
  const m = MY_META[method];
  return `<form class="login__form" id="loginStart" data-my-form="start" novalidate>
    <div class="field"><label for="lg-target">${m.label}</label>
      <input class="input" id="lg-target" name="target" ${m.attrs} value="${esc(f.target)}" data-err-id="lg-e-target" aria-describedby="lg-e-target">
      <p class="err" id="lg-e-target" role="alert"></p></div>
    ${myInfoBox(f)}
    <p class="err" id="lg-e-form" role="alert" data-form-err></p>
    <button class="btn btn--primary btn--block login__submit" type="submit">인증번호 받기</button>
  </form>`;
}

function myTestBox(f) {
  if (!f.testCode) return '';
  return `<div class="testcode" role="note">
    <span class="tag tag--test">테스트 모드</span>
    <p class="testcode__line">테스트 인증번호: <b class="testcode__num">${esc(f.testCode)}</b> <span class="testcode__note">(개발 모드에서만 표시됩니다)</span></p>
    <button class="btn btn--quiet" type="button" data-my-autofill>자동 입력</button>
  </div>`;
}

function myTimerText(left) {
  if (left <= 0) return '인증번호가 만료되었어요. “다시 받기”를 눌러 새 번호를 받아 주세요.';
  return `남은 시간 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

function myVerifyHtml(method, f) {
  const m = MY_META[method];
  const left = mySecLeft(f.expiresAt);
  return `<form class="login__form" id="loginVerify" data-my-form="verify" novalidate>
    <p class="login__sent">인증번호를 보냈어요. 6자리를 입력해 주세요.</p>
    <p class="login__target"><span class="small">${m.label}</span> <b>${esc(f.target)}</b></p>
    ${myTestBox(f)}
    <div class="field"><label for="lg-code">인증번호 6자리</label>
      <input class="input input--code" id="lg-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="000000" value="${esc(f.code)}" data-err-id="lg-e-code" aria-describedby="lg-timer lg-e-code">
      <p class="hint login__timer${left === 0 ? ' is-expired' : ''}" id="lg-timer" role="timer" aria-live="off">${esc(myTimerText(left))}</p>
      <p class="err" id="lg-e-code" role="alert"></p></div>
    <div class="login__first">
      <p class="login__first-title">처음 이용하시나요? <span class="small">(선택)</span></p>
      <div class="field"><label for="lg-name">이름</label>
        <input class="input" id="lg-name" name="displayName" maxlength="20" autocomplete="name" placeholder="예) 김수아" value="${esc(f.displayName)}">
        <p class="hint">처음 가입할 때만 저장돼요. 비워 두면 “회원님”으로 보여요.</p></div>
      <div class="checks"><label class="check"><input type="checkbox" name="marketing"${f.marketing ? ' checked' : ''}><span class="check__box" aria-hidden="true">${icon('check')}</span><span><em>[선택]</em>마케팅 정보 수신 동의</span></label></div>
      <p class="hint">회원 정보는 회원 탈퇴 시까지 보유하며(탈퇴는 마이페이지에서), 마케팅 수신 동의는 서비스 이용과 별도로 철회하거나 탈퇴할 때까지 보유합니다. ${legalMoreLink('privacy')}</p>
    </div>
    ${myInfoBox(f)}
    <p class="err" id="lg-e-form" role="alert" data-form-err></p>
    <p class="sr-only" id="lg-live" role="status" aria-live="polite"></p>
    <button class="btn btn--primary btn--block login__submit" type="submit" data-my-verify>확인</button>
    <div class="login__sub">
      <button class="btn btn--ghost" type="button" data-my-resend>다시 받기</button>
      <button class="text-link" type="button" data-my-back><span>${method === 'phone' ? '번호' : '주소'} 다시 입력</span></button>
    </div>
  </form>`;
}

function myKakaoHtml(f) {
  return `<div class="login__form login__kakao">
    <p class="small">카카오 계정으로 간편하게 로그인해요. 카카오 화면으로 이동했다가 돌아옵니다.</p>
    ${myInfoBox(f)}
    <p class="err" id="lg-e-form" role="alert" data-form-err></p>
    <button class="btn btn--quiet btn--block btn--kakao" type="button" data-my-kakao>${icon('kakao', 'icon--kakao')}<span>카카오로 계속하기</span></button>
  </div>`;
}

function myMemberHtml() {
  const m = MY.member || {};
  const name = m.displayName ? `${esc(m.displayName)}님` : '회원님';
  const via = [m.phone && '휴대폰', m.email && '이메일', m.kakao && '카카오'].filter(Boolean).join(' · ');
  const rows = [
    m.phone ? rowHtml('휴대폰', esc(m.phone)) : '',
    m.email ? rowHtml('이메일', esc(m.email)) : '',
    rowHtml('로그인 수단', esc(via || '—')),
  ].join('');
  return `<div class="member member--in">
    ${MY.welcome ? `<p class="member__welcome" role="status">${icon('check')}<span>${esc(MY.welcome)}</span></p>` : ''}
    <span class="eyebrow">Member</span>
    <h3 class="h3 member__name" id="myMemberName" tabindex="-1">${name}</h3>
    <dl class="rows member__rows">${rows}</dl>
    <button class="btn btn--ghost" type="button" data-my-logout>로그아웃</button>
    <p class="err" id="my-logout-err" role="alert"></p>
  </div>
  <div class="my-orders" id="memberOrders">${myOrdersHtml()}</div>
  <p class="small my-note-live" id="myNote" role="status" tabindex="-1">${esc(MY.note)}</p>
  <form class="member member--link" id="linkForm" data-my-form="link" novalidate>
    <span class="eyebrow">Link</span>
    <h3 class="h3">예약 연결하기</h3>
    <p class="small">비회원으로 예약했다면 예약번호와 예약할 때 입력한 휴대폰 번호로 내 계정에 연결할 수 있어요.</p>
    <div class="field"><label for="ln-id">예약번호</label>
      <input class="input" id="ln-id" name="orderId" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="예) R1ABC2DEF" data-err-id="ln-e-id" aria-describedby="ln-e-id">
      <p class="err" id="ln-e-id" role="alert"></p></div>
    <div class="field"><label for="ln-phone">예약 시 입력한 휴대폰 번호</label>
      <input class="input" id="ln-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-0000-0000" maxlength="13" data-err-id="ln-e-phone" aria-describedby="ln-e-phone">
      <p class="err" id="ln-e-phone" role="alert"></p></div>
    <p class="err" id="ln-e-form" role="alert" data-form-err></p>
    <button class="btn btn--primary btn--block" type="submit">연결하기</button>
    <p class="small">휴대폰 번호는 연결을 확인하는 데만 쓰고 저장하지 않아요.</p>
  </form>
  <div class="my-withdraw"><button class="text-link" type="button" data-my-withdraw aria-haspopup="dialog"><span>회원 탈퇴</span></button></div>`;
}

function myOrdersHtml() {
  const n = MY.orders ? MY.orders.length : 0;
  let body;
  if (MY.ordersError) {
    body = stateBlock('error', '내 예약을 불러오지 못했어요', MY.ordersError, '<button class="btn btn--ghost" type="button" data-my-retry-orders>다시 시도</button>');
  } else if (MY.orders === null) {
    body = stateBlock('loading', '내 예약을 불러오는 중입니다');
  } else if (!n) {
    body = stateBlock('empty', '연결된 예약이 없습니다', '비회원으로 예약했다면 아래에서 예약번호와 휴대폰 번호로 연결해 보세요.');
  } else {
    body = `<ul class="olist">${MY.orders.map((o) => `<li class="mem-item" data-id="${esc(o.id)}">${myOrderCard(o)}</li>`).join('')}</ul>`;
  }
  return `<div class="group-head group-head--sub"><h3 class="h3" id="myOrdersTitle">내 예약</h3><span class="small">${MY.orders ? `${n}건` : ''}</span></div>${body}`;
}

/* ---------- 다시 그리기 / 컨트롤 상태 ---------- */
function myStopTimer() {
  if (MY_TIMER) clearInterval(MY_TIMER);
  MY_TIMER = null;
}

// 입력 단계는 타이머가 필요 없고, 인증번호 단계에서만 1초마다 남은 시간을 갱신합니다.
function myStartTimerIfNeeded() {
  myStopTimer();
  if (MY && MY.status === 'out' && MY.method !== 'kakao' && myFlow().step === 'code' && myById('loginVerify')) {
    MY_TIMER = setInterval(myTick, 1000);
    myTick();
  }
}

function myAnnounce(msg) {
  const live = myById('lg-live');
  if (live) live.textContent = msg;
}

function myTick() {
  if (!MY || MY.status !== 'out' || MY.method === 'kakao' || !myById('loginVerify')) { myStopTimer(); return; }
  const f = myFlow();
  const left = mySecLeft(f.expiresAt);
  const t = myById('lg-timer');
  if (t) {
    t.textContent = myTimerText(left);
    t.classList.toggle('is-expired', left === 0);
  }
  // 화면 낭독기에는 1초마다 읽지 않고 중요한 순간(1분 전, 만료)에만 알립니다.
  if (left > 0 && left <= 60 && !f.said.warn) { f.said.warn = true; myAnnounce('인증번호 유효 시간이 1분 남았어요.'); }
  if (left === 0 && !f.said.expired) { f.said.expired = true; myAnnounce('인증번호가 만료되었어요. 다시 받기를 눌러 주세요.'); }
  mySync();
}

// 요청 중·쿨다운·만료·잠김에 따라 버튼을 켜고 끕니다. (화면을 다시 그리지 않으므로 입력과 초점이 유지됩니다)
function mySync() {
  if (!MY) return;
  const f = MY.flows[MY.method];
  const wait = mySecLeft(f.resendAt);
  const expired = mySecLeft(f.expiresAt) === 0;
  app.querySelectorAll('#memberArea button, .my-linkform button').forEach((b) => {
    let off = MY.busy;
    if (b.matches('[data-my-resend]')) {
      off = off || wait > 0 || f.resendBlocked;
      b.textContent = wait > 0 ? `다시 받기 (${wait}초)` : '다시 받기';
    }
    if (b.matches('[data-my-verify]')) off = off || expired || f.locked;
    b.disabled = off;
  });
}

async function myRunBusy(btn, fn) {
  if (!MY || MY.busy) return;
  const cur = MY;
  cur.busy = true;
  if (btn) btn.setAttribute('aria-busy', 'true');
  mySync();
  let keep = false;
  try {
    keep = (await fn()) === 'keep'; // 'keep': 다른 화면으로 이동하는 중이라 요청 중 상태를 유지
  } finally {
    if (MY === cur && !keep) {
      cur.busy = false;
      if (btn) btn.removeAttribute('aria-busy');
      mySync();
      // 요청 중에 꺼져 있던 버튼으로는 초점을 못 옮기므로, 끝난 뒤에 지정한 곳(없으면 눌렀던 버튼)으로 옮깁니다.
      const want = cur.afterFocus;
      cur.afterFocus = '';
      if (want) myFocus(want);
      else if (btn && btn.isConnected && (!document.activeElement || document.activeElement === document.body)) btn.focus();
    }
  }
}

function myRenderMember() {
  const area = myById('memberArea');
  if (!area || !MY) return;
  area.innerHTML = myMemberAreaHtml();
  myStartTimerIfNeeded();
  mySync();
  myUpdateCount();
}

function myRenderPanel() {
  const panel = myById('loginPanel');
  if (!panel || !MY) return;
  panel.innerHTML = myPanelHtml();
  myStartTimerIfNeeded();
  mySync();
}

function myRenderGuest() {
  const area = myById('guestArea');
  if (!area || !MY) return;
  area.innerHTML = myGuestHtml();
  myUpdateCount();
  myLoadGuest();
}

// 비회원 목록만 다시 그립니다 (삭제 후). 회원 영역의 입력은 건드리지 않습니다.
function refreshGuest() {
  if (!MY) { route(); return; }
  myRenderGuest();
  const h = myById('myGuestTitle');
  if (h) h.focus();
}

function myFocus(sel) {
  const el = app.querySelector(sel);
  if (el) el.focus();
}

/* ---------- 오류 표시 도우미 ---------- */
function myFieldErr(input, msg) {
  if (!input) return;
  const el = myById(input.dataset.errId);
  if (el) el.textContent = msg || '';
  if (msg) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function myFormErr(form, msg) {
  const el = form && form.querySelector('[data-form-err]');
  if (el) el.textContent = msg || '';
}

function myClearErrors(form) {
  if (!form) return;
  form.querySelectorAll('.err').forEach((el) => { el.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  const info = form.querySelector('#lg-info');
  if (info) { info.hidden = true; info.innerHTML = ''; }
}

function myShowInfo(f, info) {
  f.info = info;
  const box = myById('lg-info');
  if (!box) return;
  box.innerHTML = myInfoInner(info);
  box.hidden = !info;
}

const myOtherMethods = (method) => ['phone', 'email', 'kakao'].filter((k) => k !== method);

/* ---------- 입력 검사 (서버가 같은 규칙으로 다시 검사합니다) ---------- */
function myValidateTarget(method, v) {
  if (method === 'phone') {
    if (!v) return '휴대폰 번호를 입력해 주세요.';
    if (!PHONE_RE.test(v.replace(/\D/g, ''))) return '휴대폰 번호를 확인해 주세요. 예) 010-1234-5678';
    return '';
  }
  if (!v) return '이메일 주소를 입력해 주세요.';
  if (v.length > 254 || !MY_EMAIL_RE.test(v)) return '이메일 주소를 확인해 주세요. 예) name@example.com';
  return '';
}

const myTarget = (method, v) => (method === 'phone' ? v.replace(/\D/g, '') : v.trim());

function myValidateLink(orderId, phone) {
  const e = {};
  if (!orderId) e.orderId = '예약번호를 입력해 주세요.';
  else if (!ORDER_ID_RE.test(orderId)) e.orderId = '예약번호를 확인해 주세요. 영문 대문자와 숫자로 되어 있어요.';
  if (!phone) e.phone = '휴대폰 번호를 입력해 주세요.';
  else if (!PHONE_RE.test(phone.replace(/\D/g, ''))) e.phone = '휴대폰 번호를 확인해 주세요. 예) 010-1234-5678';
  return e;
}

/* ---------- 데이터 불러오기 ---------- */
// 저장된 각 예약번호의 상태를 /api/order-status 로 가져와 카드에 채웁니다.
function myFetchGuest(id) {
  if (!MY.guestFetch.has(id)) {
    const cur = MY;
    MY.guestFetch.set(id, (async () => {
      let html;
      try {
        const res = await fetch('/api/order-status?id=' + encodeURIComponent(id));
        if (res.status === 404) {
          html = stateBlock('error', '예약을 찾을 수 없습니다', '서버에 없는 예약번호입니다. 필요 없으면 삭제해 주세요.');
        } else if (!res.ok) {
          throw new Error('status ' + res.status);
        } else {
          html = myOrderCard(await res.json(), id);
        }
      } catch {
        html = stateBlock('error', '상태를 불러오지 못했습니다', '잠시 후 다시 열어 주세요.');
      }
      cur.guestHtml.set(id, html);
      return html;
    })());
  }
  return MY.guestFetch.get(id);
}

async function myLoadGuest() {
  const cur = MY;
  await Promise.all(Array.from(app.querySelectorAll('#guestArea .my-item')).map(async (el) => {
    const html = await myFetchGuest(el.dataset.id);
    const body = el.querySelector('.my-main');
    if (MY === cur && body && el.isConnected) body.innerHTML = html;
  }));
}

async function myLoadMember() {
  const cur = MY;
  const r = await Auth.me();
  if (MY !== cur) return;
  if (r.ok && r.data.member) {
    cur.status = 'in';
    cur.member = r.data.member;
  } else if (r.status === 401) {
    cur.status = 'out';
  } else {
    cur.status = 'error';
    cur.loadError = r.error;
  }
  myRenderMember();
  if (cur.status === 'in') await myLoadOrders();
}

async function myLoadOrders() {
  const cur = MY;
  const r = await Auth.myOrders();
  if (MY !== cur) return;
  if (r.status === 401) { myExpired(); return; }
  if (r.ok) {
    cur.orders = Array.isArray(r.data.orders) ? r.data.orders : [];
    cur.ordersError = '';
  } else {
    cur.ordersError = r.error;
  }
  const box = myById('memberOrders');
  if (box) box.innerHTML = myOrdersHtml();
  myRenderGuest(); // 연결된 예약번호는 비회원 목록에서 숨깁니다
}

// 서버가 로그인 정보를 모른다고 할 때 (세션 만료 등): 로그아웃 상태로 돌립니다.
function myExpired() {
  MY.status = 'out';
  MY.member = null;
  MY.orders = null;
  MY.welcome = '';
  MY.notice = '로그인이 만료되었어요. 다시 로그인해 주세요.';
  myRenderMember();
  myRenderGuest();
}

async function loadMy() {
  await Promise.all([myLoadGuest(), myLoadMember()]);
}

/* ---------- 로그인 동작 ---------- */
function myDoSwitch(method) {
  if (MY.busy || MY.method === method) return;
  MY.method = method;
  document.querySelectorAll('#loginCard [data-my-method].seg__btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.myMethod === method)));
  myRenderPanel();
}

// 인증번호 발송 성공(처음 보내기·다시 받기 공통)을 상태에 반영합니다.
function myApplyStart(f, data) {
  f.step = 'code';
  f.testCode = /^\d{6}$/.test(String(data.testCode || '')) ? String(data.testCode) : ''; // 서버가 주지 않으면 절대 보여주지 않습니다
  const ttl = Number(data.expiresIn) > 0 ? Number(data.expiresIn) : 300;
  f.expiresAt = Date.now() + ttl * 1000;
  f.resendAt = Date.now() + MY_RESEND_WAIT * 1000;
  f.resendBlocked = false;
  f.locked = false;
  f.code = '';
  f.info = null;
  f.said = {};
}

// 발송 요청이 실패했을 때: 503 은 안내, 그 외는 오류 문구. (입력값은 그대로 둡니다)
function myStartFailed(f, form, r, method) {
  if (r.status === 503) {
    myShowInfo(f, { msg: r.error, hint: '다른 방법으로 로그인할 수 있어요.', offer: myOtherMethods(method) });
    return;
  }
  if (r.status === 400 && r.data.code === 'invalid_input') {
    const t = form.querySelector('[name=target]');
    if (t) myFieldErr(t, r.error);
    else myFormErr(form, r.error);
    return;
  }
  myFormErr(form, r.error);
}

async function myDoStart(form) {
  const method = MY.method;
  const f = myFlow();
  const input = form.querySelector('[name=target]');
  f.target = input.value.trim();
  myClearErrors(form);
  const bad = myValidateTarget(method, f.target);
  if (bad) { myFieldErr(input, bad); input.focus(); return; }
  MY.notice = '';
  const n = myById('loginNotice');
  if (n) { n.hidden = true; n.textContent = ''; }
  f.info = null;

  await myRunBusy(form.querySelector('[type=submit]'), async () => {
    const cur = MY;
    const r = await Auth.start(method, myTarget(method, f.target));
    if (MY !== cur) return;
    if (r.ok) {
      myApplyStart(f, r.data);
      myRenderPanel();
      myAnnounce('인증번호를 보냈어요. 5분 안에 입력해 주세요.');
      myFocus('#lg-code');
    } else {
      myStartFailed(f, myById('loginStart') || form, r, method);
      if (r.status === 400 && r.data.code === 'invalid_input') myFocus('#lg-target');
    }
  });
}

async function myDoResend(btn) {
  const method = MY.method;
  const f = myFlow();
  if (mySecLeft(f.resendAt) > 0 || f.resendBlocked) return;
  const form = myById('loginVerify');
  myClearErrors(form);

  await myRunBusy(btn, async () => {
    const cur = MY;
    const r = await Auth.start(method, myTarget(method, f.target));
    if (MY !== cur) return;
    if (r.ok) {
      myApplyStart(f, r.data);
      myRenderPanel();
      myAnnounce('인증번호를 다시 보냈어요. 이전 번호는 쓸 수 없어요.');
      myFocus('#lg-code');
    } else {
      if (r.status === 429) f.resendBlocked = true; // 서버 제한에 걸리면 이 화면에서는 더 받지 않습니다
      myStartFailed(f, myById('loginVerify') || form, r, method);
      mySync();
    }
  });
}

function myVerifyFailed(f, form, r) {
  const input = form.querySelector('[name=code]');
  const code = r.data.code;
  let msg = r.error;
  if (code === 'wrong_code') {
    if (Number.isInteger(r.data.remaining) && !/남은 횟수/.test(msg)) msg += ` (남은 횟수 ${r.data.remaining}회)`;
    myFieldErr(input, msg);
    input.focus();
    input.select();
    return;
  }
  if (code === 'code_expired') {
    f.expiresAt = 0; // 화면의 남은 시간도 만료로 맞춥니다
    f.resendAt = 0;
    f.said.expired = true;
    myFieldErr(input, msg);
    mySync();
    myTick();
    MY.afterFocus = '[data-my-resend]';
    return;
  }
  if (code === 'too_many_attempts') {
    f.locked = true;
    f.resendAt = 0;
    myFieldErr(input, msg);
    mySync();
    MY.afterFocus = '[data-my-resend]';
    return;
  }
  if (code === 'invalid_input') { myFieldErr(input, msg); input.focus(); return; }
  myFormErr(form, msg);
}

async function myDoVerify(form) {
  const method = MY.method;
  const f = myFlow();
  const input = form.querySelector('[name=code]');
  f.code = input.value.trim();
  f.displayName = form.querySelector('[name=displayName]').value.trim();
  f.marketing = form.querySelector('[name=marketing]').checked;
  myClearErrors(form);
  if (!/^\d{6}$/.test(f.code)) { myFieldErr(input, '인증번호 6자리를 입력해 주세요.'); input.focus(); return; }

  await myRunBusy(form.querySelector('[type=submit]'), async () => {
    const cur = MY;
    const r = await Auth.verify(method, myTarget(method, f.target), f.code, { displayName: f.displayName, marketing: f.marketing });
    if (MY !== cur) return;
    if (!r.ok) { myVerifyFailed(f, myById('loginVerify') || form, r); return; }
    // 로그인 성공: 입력해 둔 번호·인증번호·테스트 번호는 바로 비웁니다.
    MY.flows = { phone: myNewFlow(), email: myNewFlow(), kakao: myNewFlow() };
    myStopTimer();
    MY.notice = '';
    MY.welcome = r.data.isNew ? '가입이 완료되었어요. 환영합니다!' : '';
    if (r.data.member) {
      MY.status = 'in';
      MY.member = r.data.member;
      MY.orders = null;
      MY.ordersError = '';
      myRenderMember();
      myFocus('#myMemberName');
      await myLoadOrders();
    } else {
      await myLoadMember(); // 응답에 회원 정보가 없으면 서버에 다시 물어봅니다
      myFocus('#myMemberName');
    }
  });
}

async function myDoKakao(btn) {
  const f = MY.flows.kakao;
  MY.notice = '';
  const n = myById('loginNotice');
  if (n) { n.hidden = true; n.textContent = ''; }
  myClearErrors(btn.closest('.login__kakao'));
  f.info = null;

  await myRunBusy(btn, async () => {
    const cur = MY;
    const r = await Auth.kakaoUrl(); // 설정이 안 된 서버(503)에서 빈 화면으로 가지 않도록 먼저 확인합니다
    if (MY !== cur) return undefined;
    if (r.ok) {
      const url = typeof r.data.url === 'string' && /^https:\/\//.test(r.data.url) ? r.data.url : Auth.KAKAO_REDIRECT_URL;
      Auth.navigate(url);
      return 'keep';
    }
    if (r.status === 503) {
      myShowInfo(f, { msg: r.error, hint: '다른 방법으로 로그인할 수 있어요.', offer: ['phone', 'email'] });
    } else {
      myFormErr(btn.closest('.login__kakao'), r.error);
    }
    return undefined;
  });
}

function myDoAutofill() {
  const f = myFlow();
  const input = myById('lg-code');
  if (!f.testCode || !input) return;
  input.value = f.testCode;
  f.code = f.testCode;
  myFieldErr(input, '');
  myFocus('[data-my-verify]');
}

function myDoBack() {
  if (MY.busy) return;
  const f = myFlow();
  f.step = 'input';
  f.code = '';
  f.testCode = '';
  f.info = null;
  myRenderPanel();
  myFocus('#lg-target');
}

async function myDoLogout(btn) {
  await myRunBusy(btn, async () => {
    const cur = MY;
    const r = await Auth.logout();
    if (MY !== cur) return;
    if (!r.ok) {
      const el = myById('my-logout-err');
      if (el) el.textContent = r.error;
      return;
    }
    MY.status = 'out';
    MY.member = null;
    MY.orders = null;
    MY.ordersError = '';
    MY.welcome = '';
    MY.note = '';
    MY.method = 'phone';
    MY.flows = { phone: myNewFlow(), email: myNewFlow(), kakao: myNewFlow() };
    myRenderMember();
    myRenderGuest();
    myFocus('#myLoginTitle');
  });
}

// link-order 의 결과를 처리합니다 (회원 폼·비회원 카드 공통). 성공하면 true.
async function myLinkOrder(orderId, phone, showErr) {
  const cur = MY;
  const r = await Auth.linkOrder(orderId, phone);
  if (MY !== cur) return false;
  if (r.ok) return true;
  if (r.status === 401) { myExpired(); return false; }
  if (r.status === 404) showErr(r.error || '일치하는 예약이 없습니다.');
  else if (r.status === 409) showErr(r.error || '이미 다른 회원 계정에 연결된 예약입니다.');
  else showErr(r.error);
  return false;
}

async function myAfterLink(orderId) {
  await myLoadOrders();
  if (MY.status !== 'in') return;
  MY.note = `예약번호 ${orderId}를 내 계정에 연결했어요.`;
  const note = myById('myNote');
  if (note) { note.textContent = MY.note; note.focus(); }
}

async function myDoLink(form) {
  const idEl = form.querySelector('[name=orderId]');
  const phoneEl = form.querySelector('[name=phone]');
  const orderId = idEl.value.trim().toUpperCase();
  const phone = phoneEl.value.trim();
  myClearErrors(form);
  const bad = myValidateLink(orderId, phone);
  if (bad.orderId) myFieldErr(idEl, bad.orderId);
  if (bad.phone) myFieldErr(phoneEl, bad.phone);
  if (bad.orderId || bad.phone) { (bad.orderId ? idEl : phoneEl).focus(); return; }

  await myRunBusy(form.querySelector('[type=submit]'), async () => {
    const done = await myLinkOrder(orderId, phone.replace(/\D/g, ''), (msg) => { myFormErr(myById('linkForm') || form, msg); myFocus('#ln-e-form'); });
    if (!done) return;
    const f = myById('linkForm');
    if (f) { f.reset(); } // 휴대폰 번호를 화면에도 남기지 않습니다
    await myAfterLink(orderId);
  });
}

function myOpenGuestLink(btn) {
  if (MY.busy) return;
  const id = btn.dataset.myLink;
  const slot = myById(`gl-slot-${id}`);
  if (!slot) return;
  const opening = !slot.firstElementChild;
  // 한 번에 하나만 열어 둡니다.
  app.querySelectorAll('.my-linkslot').forEach((s) => { s.innerHTML = ''; });
  app.querySelectorAll('[data-my-link]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  if (!opening) return;
  slot.innerHTML = `<form class="my-linkform" data-my-form="guestlink" data-link-id="${esc(id)}" novalidate>
    <div class="field"><label for="gl-phone-${esc(id)}">예약 시 입력한 휴대폰 번호</label>
      <input class="input" id="gl-phone-${esc(id)}" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-0000-0000" maxlength="13" data-err-id="gl-e-${esc(id)}" aria-describedby="gl-e-${esc(id)}">
      <p class="err" id="gl-e-${esc(id)}" role="alert"></p></div>
    <p class="err" id="gl-f-${esc(id)}" role="alert" data-form-err></p>
    <div class="my-linkform__actions"><button class="btn btn--primary" type="submit">연결하기</button><button class="btn btn--quiet" type="button" data-my-linkcancel="${esc(id)}">취소</button></div>
    <p class="small">휴대폰 번호는 연결을 확인하는 데만 쓰고 저장하지 않아요.</p>
  </form>`;
  btn.setAttribute('aria-expanded', 'true');
  myFocus(`#gl-phone-${id}`);
}

function myCloseGuestLink(id) {
  const slot = myById(`gl-slot-${id}`);
  if (slot) slot.innerHTML = '';
  const b = app.querySelector(`[data-my-link="${id}"]`);
  if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
}

async function myDoGuestLink(form) {
  const id = form.dataset.linkId;
  const phoneEl = form.querySelector('[name=phone]');
  const phone = phoneEl.value.trim();
  myClearErrors(form);
  const bad = myValidateLink(id, phone);
  if (bad.phone) { myFieldErr(phoneEl, bad.phone); phoneEl.focus(); return; }

  await myRunBusy(form.querySelector('[type=submit]'), async () => {
    const done = await myLinkOrder(id, phone.replace(/\D/g, ''), (msg) => {
      myFormErr(app.querySelector(`.my-linkform[data-link-id="${id}"]`) || form, msg);
      phoneEl.focus();
    });
    if (!done) return;
    phoneEl.value = '';
    await myAfterLink(id); // 목록을 다시 불러오면 이 예약번호는 비회원 목록에서 빠집니다
  });
}

/* ---------- 회원 탈퇴 (확인 창) ----------
   마이페이지 맨 아래 '회원 탈퇴' → 화면 아래에서 올라오는 확인 창(role=dialog, aria-modal).
   창이 열려 있는 동안 뒤 화면은 inert 로 막고, Tab 은 창 안에서만 돌며, Esc·배경·취소로 닫힙니다.
   '탈퇴하기'를 누르면 POST /api/auth?action=withdraw → 로그아웃 상태로 바꾸고 안내를 띄운 뒤 홈으로 갑니다.
   이 기기(localStorage)에 저장된 비회원 예약번호는 건드리지 않습니다. */
let MY_WD = null; // 열려 있는 확인 창 { root, opener, busy, bg }

function myWithdrawHtml() {
  return `<div class="sheet-backdrop" data-wd-cancel></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wd-title" aria-describedby="wd-desc">
    <span class="eyebrow">Member</span>
    <h2 class="h3" id="wd-title">회원 탈퇴</h2>
    <div class="sheet__body" id="wd-desc">
      <p>휴대폰·이메일·카카오 로그인 정보, 이름, 마케팅 수신 동의와 내 예약 연결이 바로 삭제되며 되돌릴 수 없어요.</p>
      <p>예약은 취소되지 않아요. 결제한 예약 기록은 법(전자상거래법)에 따라 최대 5년 동안 따로 보관한 뒤 삭제돼요. 이 기기에 저장된 비회원 예약번호는 그대로 남아요.</p>
    </div>
    <p class="small sheet__more">자세한 내용은 ${legalNewTabLink('privacy', '개인정보처리방침')}에서 볼 수 있어요.</p>
    <p class="err" id="wd-err" role="alert"></p>
    <div class="sheet__actions">
      <button class="btn btn--quiet" type="button" data-wd-cancel>취소</button>
      <button class="btn btn--primary" type="button" data-wd-confirm>탈퇴하기</button>
    </div>
  </div>`;
}

function myOpenWithdraw(btn) {
  if (MY_WD || !MY || MY.status !== 'in' || MY.busy) return;
  const root = document.createElement('div');
  root.className = 'sheet-root';
  root.id = 'withdrawDialog';
  root.innerHTML = myWithdrawHtml();
  document.body.appendChild(root);
  // 뒤 화면(본문·하단 탭)은 창이 열려 있는 동안 누르거나 초점을 옮길 수 없게 합니다.
  const bg = ['.app', '#navdock', '#dock'].map((s) => document.querySelector(s)).filter(Boolean);
  bg.forEach((el) => { el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); });
  document.body.classList.add('has-sheet');
  MY_WD = { root, opener: btn, busy: false, bg };
  btn.setAttribute('aria-expanded', 'true');
  root.addEventListener('click', myWdClick);
  document.addEventListener('keydown', myWdKey, true);
  root.querySelector('.sheet [data-wd-cancel]').focus(); // 되돌릴 수 없는 동작이라 처음 초점은 '취소'
}

function myCloseWithdraw({ restoreFocus = true } = {}) {
  if (!MY_WD) return;
  const { root, opener, bg } = MY_WD;
  MY_WD = null;
  document.removeEventListener('keydown', myWdKey, true);
  root.remove();
  bg.forEach((el) => { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); });
  document.body.classList.remove('has-sheet');
  if (opener && opener.isConnected) opener.setAttribute('aria-expanded', 'false');
  if (restoreFocus) {
    const b = opener && opener.isConnected ? opener : app.querySelector('[data-my-withdraw]');
    if (b) b.focus();
  }
}

function myWdClick(e) {
  if (!MY_WD) return;
  if (e.target.closest('[data-wd-confirm]')) { myDoWithdraw(); return; }
  if (e.target.closest('[data-wd-cancel]') && !MY_WD.busy) myCloseWithdraw();
}

// Esc 로 닫기 + Tab 이 창 밖으로 나가지 않게 (요청 중에는 닫지 않습니다)
function myWdKey(e) {
  if (!MY_WD) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (!MY_WD.busy) myCloseWithdraw();
    return;
  }
  if (e.key !== 'Tab') return;
  const items = [...MY_WD.root.querySelectorAll('.sheet a[href], .sheet button:not([disabled])')];
  if (!items.length) { e.preventDefault(); return; }
  const first = items[0];
  const last = items[items.length - 1];
  const cur = document.activeElement;
  const inside = MY_WD.root.contains(cur);
  if (e.shiftKey && (cur === first || !inside)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (cur === last || !inside)) { e.preventDefault(); first.focus(); }
}

// 화면 아래에 잠깐 보이는 안내 (화면을 옮겨도 남아 있도록 #app 밖에 둡니다)
let TOAST_TIMER = null;
function showToast(msg, ms = 6000) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = '';
  clearTimeout(TOAST_TIMER);
  // 빈 상태로 먼저 붙인 뒤 글자를 넣어야 화면 낭독기가 읽습니다.
  setTimeout(() => { el.textContent = msg; }, 50);
  TOAST_TIMER = setTimeout(() => { el.textContent = ''; }, ms);
}

async function myDoWithdraw() {
  const wd = MY_WD;
  if (!wd || wd.busy) return;
  wd.busy = true;
  const ok = wd.root.querySelector('[data-wd-confirm]');
  const cancel = wd.root.querySelector('.sheet [data-wd-cancel]');
  const err = wd.root.querySelector('#wd-err');
  ok.disabled = true;
  cancel.disabled = true;
  ok.setAttribute('aria-busy', 'true');
  err.textContent = '';

  const r = await Auth.withdraw();
  if (MY_WD !== wd) return; // 그 사이 다른 화면으로 이동해 창이 닫힘

  if (r.ok || r.status === 401) {
    myCloseWithdraw({ restoreFocus: false });
    if (MY) {
      MY.status = 'out';
      MY.member = null;
      MY.orders = null;
      MY.ordersError = '';
      MY.welcome = '';
      MY.note = '';
      MY.method = 'phone';
      MY.flows = { phone: myNewFlow(), email: myNewFlow(), kakao: myNewFlow() };
    }
    if (r.ok) {
      showToast('회원 탈퇴가 완료되었어요. 이 기기에 저장된 비회원 예약번호는 그대로 남아 있어요.');
      location.hash = '#/';
    } else {
      // 이미 로그인이 끝난 상태(다른 기기에서 탈퇴·로그아웃 등): 로그인 화면으로 돌립니다.
      myExpired();
      myFocus('#myLoginTitle');
    }
    return;
  }
  wd.busy = false;
  ok.disabled = false;
  cancel.disabled = false;
  ok.removeAttribute('aria-busy');
  err.textContent = r.error;
  ok.focus();
}

// 주소가 바뀌면(뒤로 가기 등) 열려 있던 확인 창을 닫습니다.
window.addEventListener('hashchange', () => myCloseWithdraw({ restoreFocus: false }));

/* ---------- app.js 가 넘겨 주는 이벤트 ---------- */
const MY_CLICKABLE = '[data-my-method],[data-my-resend],[data-my-autofill],[data-my-back],[data-my-kakao],[data-my-logout],[data-my-retry],[data-my-retry-orders],[data-my-link],[data-my-linkcancel],[data-my-withdraw]';

function myClick(e) {
  if (!MY) return;
  const t = e.target.closest(MY_CLICKABLE);
  if (!t || t.disabled) return;
  if (t.dataset.myMethod) {
    myDoSwitch(t.dataset.myMethod);
    if (!t.classList.contains('seg__btn')) myFocus('#lg-target, [data-my-kakao]'); // 안내 안의 버튼은 사라지므로 새 화면 첫 칸으로
    return;
  }
  if (MY.busy) return;
  if (t.matches('[data-my-resend]')) myDoResend(t);
  else if (t.matches('[data-my-autofill]')) myDoAutofill();
  else if (t.matches('[data-my-back]')) myDoBack();
  else if (t.matches('[data-my-kakao]')) myDoKakao(t);
  else if (t.matches('[data-my-logout]')) myDoLogout(t);
  else if (t.matches('[data-my-retry]')) { MY.status = 'loading'; myRenderMember(); myLoadMember(); }
  else if (t.matches('[data-my-retry-orders]')) { MY.ordersError = ''; MY.orders = null; const box = myById('memberOrders'); if (box) box.innerHTML = myOrdersHtml(); myLoadOrders(); }
  else if (t.matches('[data-my-link]')) myOpenGuestLink(t);
  else if (t.matches('[data-my-linkcancel]')) myCloseGuestLink(t.dataset.myLinkcancel);
  else if (t.matches('[data-my-withdraw]')) myOpenWithdraw(t);
}

async function mySubmit(form) {
  if (!MY || MY.busy) return; // 요청 중에는 다시 제출하지 않습니다 (이중 제출 방지)
  const kind = form.dataset.myForm;
  if (kind === 'start') await myDoStart(form);
  else if (kind === 'verify') await myDoVerify(form);
  else if (kind === 'link') await myDoLink(form);
  else if (kind === 'guestlink') await myDoGuestLink(form);
}

// 입력값을 메모리에 보관해 화면을 다시 그려도 지워지지 않게 하고, 그 칸의 오류 문구를 지웁니다.
function myInput(el) {
  if (!MY || !el.form) return;
  const kind = el.form.dataset.myForm;
  if (kind === 'start' || kind === 'verify') {
    const f = myFlow();
    if (el.name === 'target') f.target = el.value;
    else if (el.name === 'code') f.code = el.value;
    else if (el.name === 'displayName') f.displayName = el.value;
    else if (el.name === 'marketing') f.marketing = el.checked;
  }
  if (el.dataset.errId) myFieldErr(el, '');
}

// 뒤로 가기로 돌아왔을 때(bfcache) 카카오 이동 중이던 '요청 중' 상태를 풉니다.
window.addEventListener('pageshow', (e) => {
  if (e.persisted && MY) { MY.busy = false; document.querySelectorAll('[aria-busy]').forEach((b) => b.removeAttribute('aria-busy')); mySync(); }
});

/* ============ 관리자 ============
   비밀번호는 서버만 확인합니다 (api/auth.js 의 admin-* 동작, ADMIN.md). 브라우저 코드에는 비밀번호가 없고,
   관리자 세션(HttpOnly 쿠키)이 있는지만 서버에 묻습니다(admin-session). 세션·비밀번호는 어디에도 저장하지 않습니다.
   예약 목록·상태 변경·환불은 서버 API 를 씁니다. 판매 중지 표시는 아직 서버로 옮기지 않아 이 기기(localStorage)에만 저장됩니다.
   이벤트는 app.js 가 위임으로 받아 adminSubmit / adminClick / adminStatusChange 로 넘깁니다. */
const ADMIN_FLOW = ['예약 접수', '준비 중', '픽업 가능', '픽업 완료']; // 결제 완료 예약의 진행 상태 (서버 api/_lib/admin.js 와 같음)
let ADM = null;   // 지금 관리자 화면의 상태 { data, offset }. admin() 이 화면을 그릴 때마다 새로 만듭니다.
let ADM_GEN = 0;  // 화면이 바뀐 뒤 늦게 도착한 응답을 버리기 위한 번호

const admRoot = () => document.getElementById('adminRoot');
const admHead = (title, tools = '') => `<div class="page-head"><div><span class="eyebrow">Admin</span><h1 class="h1">${title}</h1></div>${tools}</div>`;
const admPhone = (p) => String(p || '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
const admLoading = (msg) => admHead('관리자') + stateBlock('loading', msg);
const admRetry = '<button class="btn btn--primary" type="button" data-action="admin-retry">다시 시도</button>';

function admin() {
  ADM = { data: null, offset: 0 };
  ADM_GEN += 1;
  return `<div class="page page-admin" id="adminRoot">${admLoading('관리자 로그인 상태를 확인하는 중입니다')}</div>`;
}

function admLoginHtml(msg = '') {
  return `${admHead('관리자 로그인')}
    <form id="adminLogin" class="fieldset" novalidate>
      <div class="field"><label for="ad-pw">비밀번호</label><input class="input" id="ad-pw" type="password" name="pw" required autocomplete="current-password" maxlength="256"></div>
      <p class="err" id="err" role="alert">${esc(msg)}</p>
      <button class="btn btn--primary btn--block" type="submit">로그인</button>
    </form>
    <p class="small lookup-note">비밀번호는 서버에서 확인합니다. 로그인은 이 브라우저에서 최대 8시간 유지되고, 여러 번 틀리면 잠시 잠깁니다.</p>`;
}

function admShow(html) {
  const root = admRoot();
  if (root) root.innerHTML = html;
  return root;
}

const admShowLogin = (msg = '') => admShow(admLoginHtml(msg));

// 화면에 들어올 때: 서버에 관리자 세션이 있는지 묻고, 있으면 예약 목록을 불러옵니다.
async function loadAdmin() {
  const gen = ADM_GEN;
  const r = await Auth.adminSession();
  if (gen !== ADM_GEN || !admRoot()) return;
  if (r.ok) { await admLoadOrders(0); return; }
  if (r.network) { admShow(admHead('관리자') + stateBlock('error', '서버에 연결하지 못했어요', r.error, admRetry)); return; }
  admShowLogin(r.status === 401 || r.status === 404 ? '' : r.error);
}

async function admLoadOrders(offset) {
  const gen = ADM_GEN;
  const r = await Auth.adminOrders(offset);
  if (gen !== ADM_GEN || !admRoot()) return;
  if (r.ok) {
    ADM.data = r.data;
    ADM.offset = Number(r.data.offset) || 0;
    admRender();
    return;
  }
  if (r.status === 401) { admShowLogin('로그인이 끝났습니다. 다시 로그인해 주세요.'); return; }
  admShow(admHead('관리자') + stateBlock('error', '예약 목록을 불러오지 못했어요', r.error, admRetry));
}

function admOrderRow(o) {
  let amountNote = '';
  if (o.pricingType === 'special') amountNote = '<br><span class="muted">(HAPPY EVE DAY 특별가)</span>';
  else if (o.unitDiscount) amountNote = `<br><span class="muted">(${promoPct()}% 할인)</span>`;

  const id = esc(o.id);
  const statusCell = o.paid && ADMIN_FLOW.includes(o.status)
    ? `<select class="input input--sm" data-order="${id}" aria-label="예약 ${id} 상태">${ADMIN_FLOW.map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`
    : statusBadge(o.status);
  const refundBtn = o.refundable
    ? `<button class="btn small ghost" type="button" data-action="refund" data-id="${id}" aria-label="예약 ${id} 결제 전액 취소(환불)">환불</button>`
    : '';

  return `
    <tr>
      <td>${id}</td>
      <td>${o.pickupDate ? fmtDate(o.pickupDate) : ''}<br>${esc(o.pickupSlot)}</td>
      <td>${esc(o.productName)} × ${Number(o.qty) || 0}</td>
      <td>${esc(o.name)}<br><span class="muted">${esc(admPhone(o.phone))}</span></td>
      <td>${won(o.total)}${amountNote}</td>
      <td>${statusCell}</td>
      <td>${refundBtn}</td>
    </tr>`;
}

function admRender() {
  const d = ADM && ADM.data;
  if (!d) return;
  const db = load(); // 판매 중지 표시 (이 기기에만 저장)
  const sum = d.summary || { count: 0, amount: 0, discount: 0, products: {} };
  const products = sum.products || {};

  const stockRows = CONFIG.products.map((p) => `
    <tr>
      <td>${esc(p.name)}</td>
      <td>${(products[p.code] && products[p.code].qty) || 0}개</td>
      <td>${db.soldOut[p.code] ? '판매 중지' : '판매 중'}</td>
      <td><button class="btn small ghost" type="button" data-action="soldout" data-code="${p.code}">${db.soldOut[p.code] ? '판매 재개' : '판매 중지'}</button></td>
    </tr>`).join('');

  const orders = d.orders || [];
  const from = orders.length ? ADM.offset + 1 : 0;
  const to = ADM.offset + orders.length;
  const pager = (ADM.offset > 0 || d.hasMore) ? `<div class="admin-pager">
      ${ADM.offset > 0 ? `<button class="btn small ghost" type="button" data-action="admin-page" data-offset="${Math.max(0, ADM.offset - (d.limit || 50))}">이전</button>` : ''}
      ${d.hasMore ? `<button class="btn small ghost" type="button" data-action="admin-page" data-offset="${ADM.offset + orders.length}">다음</button>` : ''}
    </div>` : '';

  const tools = `<div class="admin-tools">
      <button class="btn small ghost" type="button" data-action="admin-refresh">새로고침</button>
      <button class="btn small ghost" type="button" data-action="admin-logout">로그아웃</button>
    </div>`;

  admShow(`${admHead('관리자', tools)}
  <div class="admin-card admin-summary"><b>유효 예약 ${Number(sum.count) || 0}건</b> · 예약 기준 금액 ${won(sum.amount || 0)} · 할인 총액 ${won(sum.discount || 0)}
    <p class="muted admin-note">결제가 끝난 예약(예약 접수~픽업 완료) 기준입니다. 1년이 지나 분리 보관된 예약은 빠집니다.</p></div>
  <div class="admin-card">
    <h2 class="h3">상품별 판매 현황</h2>
    <div class="scroll"><table>
      <tr><th>상품</th><th>예약 수량</th><th>상태</th><th>판매</th></tr>${stockRows}
    </table></div>
    <p class="muted admin-note">판매 중지 표시는 아직 이 기기(브라우저)에만 저장됩니다. 고객 화면과 서버 주문 접수에는 반영되지 않습니다.</p>
  </div>
  <div class="admin-card">
    <h2 class="h3">예약 목록</h2>
    <p class="muted admin-note">전체 ${Number(d.total) || 0}건${orders.length ? ` 중 ${from}–${to}번째 (최신순)` : ''}. 환불은 토스 결제를 전액 취소하고 상태를 '환불 완료'로 바꿉니다.</p>
    <div class="scroll"><table>
      <tr><th>예약번호</th><th>픽업</th><th>상품</th><th>예약자</th><th>금액</th><th>상태</th><th></th></tr>
      ${orders.map(admOrderRow).join('') || '<tr><td colspan="7" class="muted">예약이 없습니다.</td></tr>'}
    </table></div>
    ${pager}
  </div>`);
}

// 로그인 폼 제출. 비밀번호는 서버로만 보내고 입력칸에서도 바로 지웁니다.
async function adminSubmit(form) {
  const err = form.querySelector('#err');
  const btn = form.querySelector('button[type="submit"]');
  const input = form.elements.pw;
  if (btn.disabled) return;
  if (!input.value) { err.textContent = '비밀번호를 입력해 주세요.'; input.focus(); return; }
  err.textContent = '';
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  const r = await Auth.adminLogin(input.value);
  input.value = '';
  if (r.ok) {
    admShow(admLoading('예약 목록을 불러오는 중입니다'));
    await admLoadOrders(0);
    return;
  }
  btn.disabled = false;
  btn.removeAttribute('aria-busy');
  err.textContent = r.status === 401 ? '비밀번호가 올바르지 않습니다.' : r.error;
  input.focus();
}

// 관리자 화면의 버튼 (data-action)
async function adminClick(b) {
  const a = b.dataset.action;
  if (a === 'soldout') {
    const db = load();
    db.soldOut[b.dataset.code] = !db.soldOut[b.dataset.code];
    save(db);
    admRender();
    return;
  }
  if (a === 'admin-retry') { admShow(admLoading('관리자 로그인 상태를 확인하는 중입니다')); await loadAdmin(); return; }
  if (a === 'admin-refresh') { b.disabled = true; await admLoadOrders(ADM ? ADM.offset : 0); return; }
  if (a === 'admin-page') { b.disabled = true; await admLoadOrders(Number(b.dataset.offset) || 0); return; }
  if (a === 'admin-logout') {
    b.disabled = true;
    await Auth.adminLogout();
    ADM_GEN += 1;
    ADM = { data: null, offset: 0 };
    admShowLogin();
    showToast('로그아웃했습니다.');
    return;
  }
  if (a === 'refund') {
    if (!confirm(`예약 ${b.dataset.id} 의 결제를 전액 취소(환불)할까요? 되돌릴 수 없습니다.`)) return;
    b.disabled = true;
    const r = await Auth.adminRefund(b.dataset.id);
    if (r.status === 401) { admShowLogin('로그인이 끝났습니다. 다시 로그인해 주세요.'); return; }
    showToast(r.ok ? '결제를 취소하고 환불 완료로 바꿨습니다.' : r.error);
    await admLoadOrders(ADM ? ADM.offset : 0);
  }
}

// 예약 상태 선택 변경 → 서버에 저장. 실패하면 원래 값으로 되돌립니다.
async function adminStatusChange(sel) {
  const id = sel.dataset.order;
  const o = ADM && ADM.data && (ADM.data.orders || []).find((x) => x.id === id);
  const prev = o ? o.status : '';
  sel.disabled = true;
  const r = await Auth.adminSetStatus(id, sel.value);
  if (r.status === 401) { admShowLogin('로그인이 끝났습니다. 다시 로그인해 주세요.'); return; }
  if (r.ok && o) {
    Object.assign(o, r.data.order || { status: sel.value });
    showToast(`예약 ${id} 상태를 '${o.status}'(으)로 바꿨습니다.`);
    admRender();
    return;
  }
  showToast(r.error || '상태를 바꾸지 못했습니다.');
  if (sel.isConnected) { sel.value = prev; sel.disabled = false; }
}

/* ============ 개인정보처리방침·이용약관 화면과 사이트 하단(푸터) ============
   본문 데이터는 js/legal.js, 사업자 정보와 시행일은 js/config.js (business, legal) 에서 읽습니다.
   소유자가 채워야 하는 자리는 "[… 입력 필요]" 형태이며 .legal-todo 로 강조됩니다. */
const LEGAL_TODO_RE = /\[[^\[\]]*(?:입력|결정|확인) 필요[^\[\]]*\]/g;
const LEGAL_KEEP_STATE_PAGES = ['reserve', 'my', 'lookup']; // 입력 중인 폼이 있는 화면: 약관 링크를 새 창으로 엽니다.

const bizValue = (key) => String((CONFIG.business || {})[key] ?? '').trim();

// {토큰} 하나를 실제 값으로 바꿉니다. 모르는 토큰이면 null (그대로 둡니다).
function legalToken(key) {
  if (key.startsWith('biz.')) {
    const k = key.slice(4);
    return bizValue(k) || `[${BIZ_LABELS[k] || k} 입력 필요]`;
  }
  if (key.startsWith('legal.')) return String((CONFIG.legal || {})[key.slice(6)] ?? '').trim() || '[시행일 입력 필요]';
  const pick = pickupSummary();
  const vars = { brand: CONFIG.brand, promoPct: String(promoPct()), pickupRange: pick.range, pickupHours: pick.hours, perPerson: String(perPersonLimit()) };
  return Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : null;
}

// 본문 문자열 -> 안전한 HTML (토큰 치환, 이스케이프, 입력 필요 강조, 문서 간 링크)
function legalInline(s) {
  const text = String(s).replace(/\{([\w.]+)\}/g, (m, k) => { const v = legalToken(k); return v === null ? m : v; });
  return esc(text)
    .replace(LEGAL_TODO_RE, (m) => `<span class="legal-todo">${m}</span>`)
    .replace(/\(\((privacy|terms)\|([^)]+)\)\)/g, (m, d, label) => `<a class="u" href="#/${d}">${label}</a>`);
}

function legalBlock(b) {
  if (b.p) return `<p>${legalInline(b.p)}</p>`;
  if (b.h) return `<h3 class="legal-h3">${legalInline(b.h)}</h3>`;
  if (b.note) return `<p class="legal-note">${legalInline(b.note)}</p>`;
  if (b.ul) return `<ul class="legal-list">${b.ul.map((t) => `<li>${legalInline(t)}</li>`).join('')}</ul>`;
  if (b.kv) return `<dl class="legal-kv">${b.kv.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${legalInline(v)}</dd></div>`).join('')}</dl>`;
  if (b.records) {
    const { head, rows } = b.records;
    return `<ul class="legal-recs">${rows.map((r) => `<li class="legal-rec"><p class="legal-rec__title">${legalInline(r[0])}</p><dl>${
      r.slice(1).map((c, i) => `<div><dt>${esc(head[i + 1])}</dt><dd>${legalInline(c)}</dd></div>`).join('')}</dl></li>`).join('')}</ul>`;
  }
  return '';
}

// 새 창으로 여는 약관 주소. 해시 라우팅이라 전체 주소(origin + '/#/…')를 씁니다. ?tab=1 은 '새 창에서 열렸다'는 표시입니다.
const legalUrl = (kind) => `${location.origin}/#/${kind}?tab=1`;
const legalNewTabLink = (kind, label) => `<a class="u legal-link" href="${esc(legalUrl(kind))}" target="_blank" rel="noopener">${label}<span class="sr-only"> (새 창)</span></a>`;
const legalMoreLink = (kind) => `<a class="check-more" href="${esc(legalUrl(kind))}" target="_blank" rel="noopener">자세히 보기<span class="sr-only"> ${LEGAL_DOCS[kind].title} (새 창)</span></a>`;

function legalPage(kind, fromTab = false) {
  const doc = LEGAL_DOCS[kind];
  if (!doc) return notFound();
  const other = kind === 'privacy' ? 'terms' : 'privacy';
  const toc = doc.sections.map((s) => `<li><a href="#/${kind}" data-legal-goto="lg-${s.id}">${esc(s.title)}</a></li>`).join('');
  const sections = doc.sections.map((s) => `<section class="legal-sec" aria-labelledby="lg-${s.id}">
      <h2 class="legal-h2" id="lg-${s.id}" tabindex="-1">${esc(s.title)}</h2>
      ${s.blocks.map(legalBlock).join('')}
      <p class="legal-top"><a href="#/${kind}" data-legal-goto="lg-toc">↑ 목차로</a></p>
    </section>`).join('');
  return `<div class="page page-legal" data-legal="${kind}">
    <div class="legal-head">
      <a class="legal-back" href="#/" data-legal-back${fromTab ? ' data-legal-tab' : ''}><span aria-hidden="true">←</span> 돌아가기</a>
      <span class="eyebrow">${esc(doc.eyebrow)}</span>
      <h1 class="h1">${esc(doc.title)}</h1>
      <p class="legal-meta">시행일 ${legalInline(`{legal.${doc.effectiveKey}}`)}</p>
      <p class="legal-intro">${legalInline(doc.intro)}</p>
    </div>
    <nav class="legal-toc" aria-labelledby="lg-toc">
      <h2 class="legal-toc__title" id="lg-toc" tabindex="-1">목차</h2>
      <ol>${toc}</ol>
    </nav>
    <div class="legal-body">${sections}</div>
    <nav class="legal-more" aria-label="다른 문서"><a class="text-link" href="#/${other}"><span>${esc(LEGAL_DOCS[other].title)} 보기</span>${icon('arrow')}</a></nav>
  </div>`;
}

// 사이트 하단: 약관 링크 + 전자상거래법 사업자 정보 + 저작권. 모든 화면 맨 아래에 한 번만 있습니다 (index.html 의 #siteFooter).
function siteFooter(page = '') {
  const keep = LEGAL_KEEP_STATE_PAGES.includes(page);
  const link = (kind, label) => (keep
    ? `<a href="${esc(legalUrl(kind))}" target="_blank" rel="noopener">${label}<span class="sr-only"> (새 창)</span></a>`
    : `<a href="#/${kind}">${label}</a>`);
  const rows = FOOTER_BIZ_FIELDS.map((f) => {
    const v = bizValue(f.key);
    return `<div><dt>${esc(f.label)}</dt><dd>${v ? esc(v) : '<span class="legal-todo">[입력 필요]</span>'}</dd></div>`;
  }).join('');
  return `<nav class="site-footer__links" aria-label="약관 및 정책">${link('privacy', '개인정보처리방침')}<span class="site-footer__dot" aria-hidden="true">·</span>${link('terms', '이용약관')}</nav>
    <dl class="site-footer__biz">${rows}</dl>
    <p class="site-footer__copy">© ${esc(CONFIG.brand)}</p>`;
}
