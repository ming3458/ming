/* ============ 화면 틀: 상단 바 + 하단 탭/CTA ============ */
const topbarEl = document.getElementById('topbar');
const dockEl = document.getElementById('dock');
const footerEl = document.getElementById('siteFooter');
let routeCount = 0; // 이 탭에서 앱이 화면을 그린 횟수. 1이면 약관 페이지로 바로 들어온 것이라 '돌아가기'는 홈으로 갑니다.

// 화면별 상단 바 제목과 '뒤로' 목적지. 홈은 워드마크를 보여줍니다.
function chromeFor(page, arg) {
  const p = product(arg);
  switch (page) {
    case 'home': return { home: true };
    case 'cakes': return { title: '케이크', back: '#/' };
    case 'product': return { title: p ? p.name : '안내', back: '#/cakes' };
    case 'reserve': return { title: '예약하기', back: p ? `#/product/${p.code}` : '#/cakes' };
    case 'done': return { title: '예약 완료', back: '#/my' };
    case 'payfail': return { title: '결제 안내', back: '#/' };
    case 'lookup': return { title: '예약 조회', back: '#/my' };
    case 'my':
    case 'login': return { title: '마이페이지', back: '#/' };
    case 'admin': return { title: '관리자', back: '#/' };
    case 'privacy': return { title: '개인정보처리방침', back: '#/', legal: true };
    case 'terms': return { title: '이용약관', back: '#/', legal: true };
    default: return { title: '안내', back: '#/' };
  }
}

function renderChrome(page, arg) {
  const c = chromeFor(page, arg);
  if (c.home) {
    topbarEl.className = 'topbar topbar--home';
    topbarEl.innerHTML = `<a class="brand" href="#/" aria-label="${esc(CONFIG.brand)} 홈">${wordmark()}</a>
      <a class="icon-btn" href="#/my" aria-label="마이페이지 · 내 예약">${icon('receipt')}</a>`;
    document.title = `${CONFIG.brand} 크리스마스 케이크 사전 예약`;
  } else {
    topbarEl.className = 'topbar';
    topbarEl.innerHTML = `<a class="icon-btn" href="${esc(c.back)}"${c.legal ? ' data-legal-back' : ''} aria-label="뒤로 가기">${icon('back')}</a>
      <div class="topbar__title">${esc(c.title)}</div>
      <a class="icon-btn" href="#/" aria-label="홈으로">${icon('home')}</a>`;
    document.title = `${c.title} · ${CONFIG.brand}`;
  }

  // 사이트 하단 약관 링크·사업자 정보. 입력 중인 폼이 있는 화면에서는 링크가 새 창으로 열립니다.
  if (footerEl) footerEl.innerHTML = siteFooter(page);

  // 상품 상세·예약 화면은 하단 탭 대신 CTA 바를 보여줍니다.
  const dock = page === 'product' ? productDock(arg) : page === 'reserve' ? reserveDock(arg) : '';
  dockEl.innerHTML = dock;
  dockEl.hidden = !dock;
  document.body.classList.toggle('has-dock', !!dock);
}

/* ============ 라우팅 ============ */
function route(fromNav = false) {
  routeCount += 1;
  const path = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [seg = '', arg = ''] = path.split('/');
  const page = seg || 'home';
  const query = new URLSearchParams(location.hash.split('?')[1] || '');
  const views = {
    home: () => home(),
    cakes: () => cakes(query.get('filter') || 'all'),
    product: () => productDetail(arg),
    reserve: () => reserve(arg),
    done: () => done(arg),
    payfail: () => payfail(query.get('message')),
    lookup: () => lookup(),
    my: () => my(query.get('error')),
    admin: () => admin(),
    privacy: () => legalPage('privacy', query.has('tab')),
    terms: () => legalPage('terms', query.has('tab')),
  };

  // 예약 화면에서 단계(?step=)만 바뀐 경우: 폼을 다시 그리지 않고 단계만 바꿔 입력값을 지킵니다.
  if (page === 'reserve') {
    const form = $('#resv');
    if (form && form.dataset.code === arg) {
      goStep(form, Number(query.get('step')) || 1);
      return;
    }
  }

  // 로그인 화면은 따로 없고 마이페이지가 대신합니다. 카카오 로그인 실패 시 서버가 /#/login?error=… 로 보내므로 쿼리를 그대로 넘깁니다.
  if (page === 'login') {
    const qs = location.hash.split('?')[1];
    location.replace('#/my' + (qs ? '?' + qs : ''));
    return;
  }

  const known = !!views[page];
  app.innerHTML = known ? views[page]() : notFound();
  const navPage = known ? page : '';
  setActiveNav(navPage);
  renderChrome(navPage || '404', arg);
  if (page === 'reserve') {
    const form = $('#resv');
    if (form) goStep(form, Number(query.get('step')) || 1, { focus: false });
  }
  if (page === 'done') loadDone(arg);
  if (page === 'admin') loadAdmin();
  if (page === 'my') {
    loadMy();
    // 오류 표시는 한 번만: 화면에 그린 뒤 주소에서 ?error= 를 지웁니다 (hashchange 없이 주소만 바꿈).
    if (query.has('error')) history.replaceState(null, '', location.pathname + location.search + '#/my');
  }

  app.classList.remove('view--enter');
  void app.offsetWidth; // 애니메이션 재시작
  app.classList.add('view--enter');
  window.scrollTo(0, 0);
  if (fromNav) {
    const h1 = app.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  }
}

/* ============ 예약 + 결제 ============
   1) 서버에 예약 생성 요청(금액·재고 검증은 서버) → 2) 토스 결제창 호출
   → 3) 결제 성공 시 토스가 /api/payments/confirm 으로 보내고, 서버가 승인 후 완료 화면으로 이동 */
async function startPayment(form) {
  const err = $('#err');
  const btn = $('#payBtn');
  err.textContent = '';

  const f = new FormData(form);
  const payload = {
    productCode: form.dataset.code,
    qty: Number(f.get('qty')),
    pickupDate: f.get('pickupDate'),
    pickupSlot: f.get('pickupSlot'),
    name: f.get('name'),
    phone: f.get('phone'),
    birthDate: f.get('birthDate'),
    birthConsent: f.get('birthConsent') === 'on',
    consent: f.get('consent') === 'on',
    marketing: f.get('marketing') === 'on',
    special: f.get('special') === 'on',
  };

  btn.disabled = true;

  // 1단계: 서버에 예약 생성 (실패 원인을 구분해서 보여줍니다)
  let data;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    data = await res.json().catch(() => ({}));
    if (!res.ok) {
      err.textContent = (data.errors || ['예약을 접수하지 못했습니다.']).join(' ');
      btn.disabled = false;
      return;
    }
  } catch (e) {
    err.textContent = '서버에 연결하지 못했습니다. 개발 서버(node scripts/dev-server.js)가 켜져 있고, http://localhost:3000 으로 접속했는지 확인해 주세요. (' + e.message + ')';
    btn.disabled = false;
    return;
  }

  // 2단계: 토스 결제창 호출
  try {
    const toss = TossPayments(CONFIG.tossClientKey);
    await toss.requestPayment('카드', {
      amount: data.amount,
      orderId: data.orderId,
      orderName: data.orderName,
      customerName: data.customerName,
      successUrl: location.origin + '/api/payments/confirm',
      failUrl: location.origin + '/#/payfail',
    });
  } catch (e) {
    // 결제창을 닫은 경우(USER_CANCEL)는 오류 문구 없이 버튼만 다시 켭니다.
    if (e && e.code !== 'USER_CANCEL') {
      err.textContent = '결제창을 열지 못했습니다. ' + (e.code ? '[' + e.code + '] ' : '') + (e.message || String(e));
    }
    btn.disabled = false;
  }
}


/* ============ 예약 단계 (1 픽업 일시 → 2 예약자 정보 → 3 확인·결제) ============
   폼은 하나이고 모든 입력이 항상 DOM에 있습니다. 단계 섹션만 보이고 숨기므로 FormData 키는 그대로입니다. */
const stepHash = (code, n) => `#/reserve/${code}?step=${n}`;

// 단계 번호 n 을 화면에 보여줍니다. 아직 거치지 않은 단계(maxStep 초과)는 허용하지 않습니다.
function goStep(form, want, { focus = true } = {}) {
  const code = form.dataset.code;
  const max = Number(form.dataset.maxStep || 1);
  const n = Math.min(Math.max(1, want), max);
  if (n !== want) { location.replace(stepHash(code, n)); return; }

  form.dataset.step = String(n);
  form.querySelectorAll('.step').forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
  document.querySelectorAll('#stepper li').forEach((li, i) => {
    const state = i + 1 < n ? 'done' : i + 1 === n ? 'current' : 'todo';
    li.dataset.state = state;
    if (state === 'current') li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });

  const prev = $('#stepPrev');
  if (prev) prev.href = n === 1 ? `#/product/${code}` : stepHash(code, n - 1);
  const next = $('#stepNext');
  const pay = $('#payBtn');
  if (next) next.hidden = n === 3;
  if (pay) pay.hidden = n !== 3;

  if (n === 3) updateSum();
  if (focus) {
    window.scrollTo(0, 0);
    const h = $(`#st-${n}`);
    if (h) h.focus({ preventScroll: true });
  }
}

/* ---- 검증 (한국어 메시지) ---- */
const PHONE_RE = /^01[016-9]\d{7,8}$/; // 서버(api/_lib/orders.js)와 같은 규칙

function validateStep(form, n) {
  const e = {};
  const v = (k) => formVal(form, k);
  const today = kstDate();
  if (n === 1) {
    const date = v('pickupDate');
    const slot = v('pickupSlot');
    if (!date) {
      e.pickupDate = '픽업 날짜를 선택해 주세요.';
    } else if (date < today) {
      e.pickupDate = '이미 지난 날짜예요. 다른 날짜를 선택해 주세요.';
    } else if (!slot) {
      e.pickupSlot = '픽업 시간을 선택해 주세요.';
    } else if (slotStartMs(date, slot) <= Date.now()) {
      e.pickupSlot = '선택하신 시간이 이미 지났어요. 다른 시간을 선택해 주세요.';
    }
  }
  if (n === 2) {
    if (!v('name').trim()) e.name = '예약자 이름을 입력해 주세요.';
    const phone = v('phone').trim();
    if (!phone) e.phone = '휴대폰 번호를 입력해 주세요.';
    else if (!PHONE_RE.test(phone.replace(/-/g, ''))) e.phone = '휴대폰 번호를 확인해 주세요. 예) 010-1234-5678';
    if (form.elements.special?.checked) {
      const birth = v('birthDate');
      if (!birth) e.birthDate = '생년월일을 입력해 주세요.';
      else if (birth > today || birth < '1900-01-01') e.birthDate = '생년월일을 확인해 주세요.';
      else if (birth.slice(5) !== '12-24') e.birthDate = '특별가는 12월 24일 출생자에게만 적용돼요. 해당하지 않으면 특별가를 꺼 주세요.';
      if (v('birthConsent') !== 'on') e.birthConsent = '생년월일 수집·이용에 동의해 주세요.';
    }
    if (v('consent') !== 'on') e.consent = '개인정보 수집·이용에 동의해 주세요.';
  }
  return e;
}

function clearErr(form, key) {
  const el = form.querySelector(`[data-err="${key}"]`);
  if (el) { el.textContent = ''; el.hidden = true; }
  const input = form.elements[key];
  const nodes = input && input.length !== undefined && !input.tagName ? Array.from(input) : [input];
  nodes.forEach((i) => { if (i && i.removeAttribute) { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); } });
}

// 오류를 화면에 띄우고 첫 오류 위치로 초점을 옮깁니다. 오류가 없으면 true.
function showErrors(form, errors) {
  form.querySelectorAll('[data-err]').forEach((el) => clearErr(form, el.dataset.err));
  const keys = Object.keys(errors);
  keys.forEach((k) => {
    const el = form.querySelector(`[data-err="${k}"]`);
    if (!el) return;
    el.textContent = errors[k];
    el.hidden = false;
    const input = form.elements[k];
    const nodes = input && input.length !== undefined && !input.tagName ? Array.from(input) : [input];
    nodes.forEach((i) => { if (i && i.setAttribute) { i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', el.id); } });
  });
  if (!keys.length) return true;
  const first = form.querySelector(`[data-err="${keys[0]}"]`);
  const target = form.querySelector(`input[name="${keys[0]}"]`);
  if (target) target.focus();
  else if (first) first.scrollIntoView({ block: 'center' });
  return false;
}

// 다음 단계로: 현재 단계를 검사하고 통과하면 주소(?step=)를 바꿔 단계를 넘깁니다.
function nextStep(form) {
  const n = Number(form.dataset.step || 1);
  if (n >= 3) return;
  const errors = validateStep(form, n);
  if (!showErrors(form, errors)) {
    if (errors.pickupSlot) renderSlots(form); // 지난 시간대가 남아 있지 않도록 목록을 새로 그립니다.
    return;
  }
  form.dataset.maxStep = String(Math.max(Number(form.dataset.maxStep || 1), n + 1));
  location.hash = stepHash(form.dataset.code, n + 1);
}

// 결제 전 전체 검사. 오류가 있는 가장 앞 단계로 돌아가 메시지를 보여줍니다.
function validateAll(form) {
  for (const n of [1, 2]) {
    const errors = validateStep(form, n);
    if (Object.keys(errors).length) {
      form.dataset.maxStep = String(Math.max(Number(form.dataset.maxStep || 1), n));
      history.replaceState(null, '', stepHash(form.dataset.code, n)); // hashchange 없이 주소만 맞춥니다.
      goStep(form, n, { focus: false });
      showErrors(form, errors);
      return false;
    }
  }
  return true;
}

// 선택한 날짜의 시간대 목록을 지금 시각 기준으로 다시 그립니다. (이미 고른 시간대가 아직 유효하면 유지)
function renderSlots(form) {
  const date = formVal(form, 'pickupDate');
  const keep = formVal(form, 'pickupSlot');
  $('#slotBox').innerHTML = slotRadios(pickupOptions(Date.now()), date, keep);
  const meta = $('#slotMeta');
  if (meta) meta.textContent = date ? `${fmtDate(date)} (${weekdayOf(date)})` : '날짜를 먼저 골라 주세요';
}

/* ============ 이벤트 ============ */
app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;

  if (form.id === 'resv') {
    // 1·2단계에서 Enter 를 누르면 '다음'으로 처리합니다. 결제는 3단계에서만 시작됩니다.
    if (Number(form.dataset.step || 1) < 3) { nextStep(form); return; }
    if (validateAll(form)) await startPayment(form);
  }

  // 마이페이지 회원 로그인·예약 연결 폼 (views.js)
  if (form.dataset.myForm) await mySubmit(form);

  // 주의: 예약조회 폼에는 name="id" 입력칸이 있어 form.id 가 그 입력칸을 가리킵니다. 그래서 속성값으로 비교합니다.
  if (form.getAttribute('id') === 'lookup') {
    const f = new FormData(form);
    const out = $('#res');
    const btn = form.querySelector('button[type="submit"]');
    out.innerHTML = stateBlock('loading', '조회 중입니다');
    if (btn) btn.disabled = true;
    try {
      const res = await fetch('/api/lookup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: f.get('id'), phone: f.get('phone') }),
      });
      const data = await res.json().catch(() => ({}));
      out.innerHTML = res.ok
        ? `<div class="lookup-found"><span class="eyebrow">Result</span>${orderDetail(data)}</div>`
        : stateBlock('error', '조회하지 못했어요', data.error || '조회에 실패했습니다.');
    } catch {
      out.innerHTML = stateBlock('error', '서버에 연결하지 못했어요', '잠시 후 다시 시도해 주세요.');
    }
    if (btn) btn.disabled = false;
  }

  // 관리자 로그인: 비밀번호는 서버가 확인합니다 (views.js adminSubmit, ADMIN.md).
  if (form.id === 'adminLogin') await adminSubmit(form);
});

// 하단 CTA 영역(dock)은 #app 밖에 있으므로 따로 받습니다. '다음' 버튼.
dockEl.addEventListener('click', (e) => {
  if (!e.target.closest('[data-step-next]')) return;
  const form = $('#resv');
  if (form) nextStep(form);
});

// 마이페이지: 저장된 예약번호를 이 브라우저에서만 지웁니다 (서버의 예약은 그대로).
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-my-remove]');
  if (!b) return;
  if (!confirm('저장된 예약번호를 이 브라우저에서 삭제할까요? 예약 자체는 취소되지 않습니다.')) return;
  removeMyOrder(b.dataset.myRemove);
  refreshGuest(); // 비회원 목록만 다시 그립니다 (회원 영역의 입력·로그인 단계는 그대로)
});

// 마이페이지 회원 영역의 버튼들 (로그인 방법 전환, 인증번호, 로그아웃, 예약 연결 등)
app.addEventListener('click', myClick);

// 관리자 화면 버튼 (판매 중지, 환불, 새로고침, 쪽 이동, 로그아웃) → views.js adminClick
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || b.disabled) return;
  adminClick(b);
});

app.addEventListener('change', (e) => {
  // 관리자 예약 상태 변경 → 서버에 저장 (views.js adminStatusChange)
  if (e.target.dataset.order) adminStatusChange(e.target);
  const form = e.target.form;
  if (form && form.id === 'resv') {
    if (e.target.name === 'pickupDate') {
      clearErr(form, 'pickupDate');
      clearErr(form, 'pickupSlot');
      renderSlots(form);
    }
    if (e.target.name === 'pickupSlot') clearErr(form, 'pickupSlot');
  }
  if (e.target.id === 'specialCheck') {
    // 특별가를 체크한 경우에만 생년월일 입력과 동의를 받습니다.
    const on = e.target.checked;
    const block = $('#birthBlock');
    if (block) {
      block.hidden = !on;
      block.querySelectorAll('input').forEach((i) => { i.required = on; });
      if (!on) ['birthDate', 'birthConsent'].forEach((k) => clearErr(form, k));
    }
  }
  if (e.target.id === 'qty' || e.target.id === 'specialCheck') updateSum();
});

// 입력을 시작하면 그 칸의 오류 메시지를 지웁니다.
app.addEventListener('input', (e) => {
  const form = e.target.form;
  if (form && form.id === 'resv' && e.target.name) clearErr(form, e.target.name);
  if (form && form.dataset.myForm) myInput(e.target);
});

/* ============ 약관 화면: 목차 이동, 돌아가기 ============
   해시(#)는 라우팅에 쓰이므로 목차는 data-legal-goto 로 같은 화면 안에서만 스크롤합니다 (주소는 바뀌지 않습니다). */
function legalBack(fromTab) {
  if (fromTab) {
    // 새 창(탭)에서 열린 경우: 창을 닫으면 입력 중이던 원래 화면으로 돌아갑니다. 닫히지 않으면 홈으로 갑니다.
    window.close();
    setTimeout(() => { if (!window.closed) location.hash = '#/'; }, 150);
    return;
  }
  if (routeCount > 1 && history.length > 1) history.back();
  else location.hash = '#/';
}

document.addEventListener('click', (e) => {
  const goto = e.target.closest('[data-legal-goto]');
  if (goto) {
    e.preventDefault();
    const el = document.getElementById(goto.dataset.legalGoto);
    if (el) { el.scrollIntoView({ block: 'start' }); el.focus({ preventScroll: true }); }
    return;
  }
  const back = e.target.closest('[data-legal-back]');
  if (back) {
    e.preventDefault();
    legalBack(/[?&]tab=1(&|$)/.test(location.hash));
  }
});

window.addEventListener('hashchange', () => route(true));
route();
