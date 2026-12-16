/* ============ 화면 렌더링 (문자열 템플릿 반환) ============ */
function notFound() {
  return `<div class="card"><p>페이지를 찾을 수 없습니다.</p><a class="btn ghost" href="#/">목록으로</a></div>`;
}

function discountText(o) {
  if (o.pricingType === 'special') return 'HAPPY EVE DAY 특별가 적용';
  if (o.unitDiscount) return '-' + won(o.unitDiscount * o.qty) + ' (20%)';
  return '없음';
}

// 서버가 내려준 주문 정보(휴대폰 번호 제외)를 표로 보여줍니다.
function orderDetail(o) {
  return `
<table>
  <tr><th>예약번호</th><td><b>${esc(o.id)}</b></td></tr>
  <tr><th>상품</th><td>${esc(o.productName)} × ${o.qty}</td></tr>
  <tr><th>판매가</th><td>${won(o.unitPrice * o.qty)}</td></tr>
  <tr><th>할인</th><td>${discountText(o)}</td></tr>
  <tr><th>최종 금액</th><td>${won(o.total)}</td></tr>
  <tr><th>픽업</th><td>${fmtDate(o.pickupDate)} ${esc(o.pickupSlot)}</td></tr>
  <tr><th>상태</th><td>${esc(o.status)}</td></tr>
</table>`;
}

function home() {
  const db = load();
  const now = Date.now();
  const on = promoActive(now);
  const end = new Date(CONFIG.promo.end).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short',
  });

  let banner;
  if (now < Date.parse(CONFIG.promo.start)) {
    banner = `<div class="banner">사전예약 오픈 예정입니다.</div>`;
  } else if (on) {
    banner = `<div class="banner"><b>${esc(CONFIG.promo.name)}</b><br>${esc(end)}까지 접수된 A·B·C 상품에 한해 20% 할인이 적용됩니다.</div>`;
  } else {
    banner = `<div class="banner">사전예약 할인 기간이 종료되었습니다. 정상가로 예약할 수 있습니다.</div>`;
  }

  const cards = CONFIG.products.map((p) => {
    const sold = remaining(db, p.code) <= 0;
    const discounted = on && CONFIG.promo.targets.includes(p.code);
    const price = discounted
      ? `<s>${won(p.price)}</s> <b>${won(priceLine(p.code, 1).final)}</b>`
      : `<b>${won(p.price)}</b>`;
    const special = p.special ? `<p class="notice">${esc(p.special.label)} (체크 시 적용)</p>` : '';
    const btn = sold
      ? `<span class="badge">판매 중지</span>`
      : `<a class="btn" href="#/reserve/${p.code}">예약하기</a>`;

    return `<div class="card product">
      ${img(p)}
      <h3>${esc(p.name)} ${discounted ? '<span class="badge">20% 할인 대상</span>' : ''}</h3>
      <p class="muted">${esc(p.desc)}</p>
      <p class="price">${price}</p>
      ${special}
      ${btn}
    </div>`;
  }).join('');

  const hero = `<section class="hero">
    <h1>크리스마스 케이크 사전 예약</h1>
    <p>픽업 날짜와 시간을 고르고, 결제까지 마치면 예약이 확정됩니다.</p>
  </section>`;

  return hero + banner + cards
    + `<p class="notice">픽업 날짜: ${CONFIG.pickupDates.map(fmtDate).join(', ')} (결정 필요)</p>`;
}

function reserve(code) {
  const p = product(code);
  if (!p) return notFound();

  const db = load();
  if (remaining(db, code) <= 0) {
    return `<div class="card">${img(p)}<h2>${esc(p.name)}</h2><p>현재 판매가 중단되었습니다.</p><a class="btn ghost" href="#/">목록으로</a></div>`;
  }

  const qtyOpts = Array.from({ length: Math.min(p.perPerson, CONFIG.maxPerOrder) }, (_, i) => `<option>${i + 1}</option>`).join('');
  const dateOpts = CONFIG.pickupDates.map((d) => `<option value="${d}">${fmtDate(d)}</option>`).join('');
  const slotOpts = CONFIG.slots.map((s) => `<option>${esc(s)}</option>`).join('');

  const specialBlock = p.special ? `
    <div class="special">
      <label><input type="checkbox" name="special" id="specialCheck">${esc(p.special.label)}</label>
      <p class="notice">해당하는 경우에만 체크해 주세요. 체크 시 특별가가 적용되며 할인과 중복되지 않습니다.</p>
    </div>` : '';

  return `
  <div class="card">
    ${img(p)}
    <h2>${esc(p.name)}</h2>
    <p class="muted">${esc(p.desc)}</p>
    <p class="muted">1인당 구매 한도: ${p.perPerson}개</p>
  </div>
  <ol class="steps" aria-label="예약 단계">
    <li class="on">1. 수량·픽업</li>
    <li>2. 예약자 정보</li>
    <li>3. 결제</li>
  </ol>
  <form class="card" id="resv" data-code="${p.code}">
    ${specialBlock}
    <div class="row">
      <div><label>수량</label><select name="qty" id="qty">${qtyOpts}</select></div>
      <div><label>픽업 날짜</label><select name="pickupDate">${dateOpts}</select></div>
      <div><label>픽업 시간대</label><select name="pickupSlot">${slotOpts}</select></div>
    </div>
    <div class="row">
      <div><label>예약자 이름</label><input name="name" required maxlength="20"></div>
      <div><label>휴대폰 번호</label><input name="phone" placeholder="010-0000-0000" required></div>
    </div>
    <div id="birthBlock" hidden>
      <div class="row">
        <div><label>생년월일 (연도 포함)</label><input type="date" name="birthDate" min="1900-01-01" max="${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })}"></div>
      </div>
      <p><label><input type="checkbox" name="birthConsent">[특별가 신청 시 필수] 생년월일 수집·이용 동의</label></p>
      <div class="notice">
        <p>· 수집 항목: 생년월일(연도 포함)</p>
        <p>· 수집·이용 목적: 12월 24일 출생자 특별가 자격 확인</p>
        <p>· 보유 기간: 주문 기록과 함께 보관하고, 보관 기간 [결정 필요] 경과 후 파기합니다. 거래기록은 전자상거래법에 따라 5년간 보관됩니다.</p>
        <p>· 동의하지 않으셔도 예약할 수 있습니다. 다만 특별가는 적용되지 않고 정상가로 결제됩니다.</p>
      </div>
    </div>
    <p><label><input type="checkbox" name="consent" required>[필수] 개인정보 수집·이용 동의 (문구 placeholder)</label></p>
    <p><label><input type="checkbox" name="marketing">[선택] 마케팅 정보 수신 동의</label></p>
    <div id="sum" class="card"></div>
    <p class="notice">결제를 완료해야 예약이 확정됩니다. 결제 전 주문은 15분 동안 수량을 잡아 둡니다.</p>
    <p class="err" id="err"></p>
    <button class="btn" type="submit" id="payBtn">결제하기</button>
  </form>`;
}

function updateSum() {
  const form = $('#resv');
  if (!form) return;

  const p = product(form.dataset.code);
  const qty = Number(form.elements.qty.value);
  const special = !!form.elements.special?.checked;
  const l = priceLine(p.code, qty, { special });
  const discText = l.disc
    ? '-' + won(l.discTotal)
    : (l.type === 'special' ? 'HAPPY EVE DAY 특별가' : '없음');

  $('#sum').innerHTML = `
    <div class="row"><div>판매가 ${won(l.unit)} × ${qty}</div><div>할인 ${discText}</div></div>
    <p class="price"><b>결제 예정 금액 ${won(l.total)}</b></p>
    <p class="notice">최종 금액은 서버에서 다시 계산됩니다.</p>`;
}

// 결제 완료 화면: 서버에서 주문 상태를 가져와 채웁니다 (route() 이후 loadDone()이 호출)
function done(id) {
  return `<div class="card" id="done">
    <h2>주문 결과를 확인하는 중입니다...</h2>
    <p class="notice" id="doneErr"></p>
    <a class="btn ghost" href="#/">홈으로</a>
  </div>`;
}

async function loadDone(id) {
  const box = $('#done');
  try {
    const res = await fetch('/api/order-status?id=' + encodeURIComponent(id));
    if (!res.ok) throw new Error('not found');
    const o = await res.json();
    const paid = o.status === '예약 접수';
    box.innerHTML = `
      <h2>${paid ? '예약이 완료되었습니다' : '예약 상태를 확인해 주세요'}</h2>
      ${paid ? '' : '<p class="notice">결제가 확인되지 않았습니다. 예약 조회에서 상태를 확인해 주세요.</p>'}
      ${orderDetail(o)}
      <p class="notice">예약번호를 저장해 두세요. 예약 조회 메뉴에서 확인할 수 있습니다.</p>
      <a class="btn ghost" href="#/">홈으로</a>`;
  } catch {
    box.innerHTML = `<h2>주문을 찾을 수 없습니다</h2><a class="btn ghost" href="#/">홈으로</a>`;
  }
}

// 결제 실패·취소 화면. 토스가 failUrl에 붙여 준 message를 보여줍니다.
function payfail(message) {
  return `<div class="card">
    <h2>결제가 완료되지 않았습니다</h2>
    <p class="err">${esc(message || '결제 중 문제가 발생했습니다.')}</p>
    <p class="notice">예약은 확정되지 않았습니다. 다시 시도해 주세요.</p>
    <a class="btn ghost" href="#/">목록으로</a>
  </div>`;
}

function lookup() {
  return `<div class="card">
    <h2>예약 조회</h2>
    <p class="notice">예약번호는 결제 완료 화면에서 확인할 수 있습니다. 예약할 때 입력한 휴대폰 번호로 조회합니다.</p>
    <form id="lookup">
      <label>예약번호</label><input name="id" required>
      <label>휴대폰 번호</label><input name="phone" required>
      <button class="btn" type="submit">조회</button>
    </form>
    <div id="res" style="margin-top:12px"></div>
  </div>`;
}

function admin() {
  if (sessionStorage.getItem('bakery-admin') !== '1') {
    return `<div class="card"><h2>관리자 로그인</h2>
      <form id="adminLogin"><label>비밀번호</label><input type="password" name="pw" required>
      <button class="btn" type="submit">로그인</button><p class="err" id="err"></p></form>
      <p class="notice">개발용 임시 인증입니다.</p></div>`;
  }

  // 주의: 아래 목록은 아직 이 브라우저의 localStorage를 읽습니다.
  // 결제 연동 후 예약은 서버에 저장되므로 관리자 화면은 서버 API로 바꿔야 합니다(다음 단계).
  const db = load();
  const act = active(db);
  const revenue = act.reduce((s, o) => s + o.total, 0);
  const discount = act.reduce((s, o) => s + o.unitDiscount * o.qty, 0);

  const stockRows = CONFIG.products.map((p) => `
    <tr>
      <td>${esc(p.name)}</td>
      <td>${soldQty(db, p.code)}개</td>
      <td>${db.soldOut[p.code] ? '판매 중지' : '판매 중'}</td>
      <td><button class="btn small ghost" data-action="soldout" data-code="${p.code}">${db.soldOut[p.code] ? '판매 재개' : '판매 중지'}</button></td>
    </tr>`).join('');

  const orderRows = [...db.orders].reverse().map((o) => {
    let amountNote = '';
    if (o.pricingType === 'special') amountNote = '<br><span class="muted">(HAPPY EVE DAY 특별가)</span>';
    else if (o.unitDiscount) amountNote = '<br><span class="muted">(20% 할인)</span>';

    const options = STATUSES.map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('');
    const cancelBtn = o.status === '취소'
      ? ''
      : `<button class="btn small ghost" data-action="cancel" data-id="${esc(o.id)}">취소</button>`;

    return `
    <tr>
      <td>${esc(o.id)}</td>
      <td>${fmtDate(o.pickupDate)}<br>${esc(o.pickupSlot)}</td>
      <td>${esc(o.productName)} × ${o.qty}</td>
      <td>${esc(o.name)}<br><span class="muted">${esc(o.phone)}</span></td>
      <td>${won(o.total)}${amountNote}</td>
      <td><select data-order="${esc(o.id)}">${options}</select></td>
      <td>${cancelBtn}</td>
    </tr>`;
  }).join('');

  return `
  <div class="card"><b>유효 예약 ${act.length}건</b> · 예약 기준 금액 ${won(revenue)} · 할인 총액 ${won(discount)}</div>
  <div class="card">
    <h3>상품별 판매 현황</h3>
    <div class="scroll"><table>
      <tr><th>상품</th><th>예약 수량</th><th>상태</th><th>판매</th></tr>${stockRows}
    </table></div>
  </div>
  <div class="card">
    <h3>예약 목록</h3>
    <div class="scroll"><table>
      <tr><th>예약번호</th><th>픽업</th><th>상품</th><th>예약자</th><th>금액</th><th>상태</th><th></th></tr>
      ${orderRows || '<tr><td colspan="7" class="muted">예약이 없습니다.</td></tr>'}
    </table></div>
  </div>`;
}
