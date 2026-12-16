/* ============ 라우팅 ============ */
function route() {
  const path = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [page = 'home', arg = ''] = path.split('/');
  const query = new URLSearchParams(location.hash.split('?')[1] || '');
  const views = {
    home: () => home(),
    product: () => reserve(arg),
    reserve: () => reserve(arg),
    done: () => done(arg),
    payfail: () => payfail(query.get('message')),
    lookup: () => lookup(),
    admin: () => admin(),
  };

  app.innerHTML = (views[page] || home)();
  if (page === 'reserve' || page === 'product') updateSum();
  if (page === 'done') loadDone(arg);
  window.scrollTo(0, 0);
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

/* ============ 이벤트 ============ */
app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;

  if (form.id === 'resv') {
    await startPayment(form);
  }

  if (form.id === 'lookup') {
    const f = new FormData(form);
    const res = await fetch('/api/lookup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: f.get('id'), phone: f.get('phone') }),
    });
    const data = await res.json().catch(() => ({}));
    $('#res').innerHTML = res.ok ? orderDetail(data) : `<p class="err">${esc(data.error || '조회에 실패했습니다.')}</p>`;
  }

  if (form.id === 'adminLogin') {
    const pw = new FormData(form).get('pw');
    if (pw === CONFIG.adminPassword) {
      sessionStorage.setItem('bakery-admin', '1');
      route();
    } else {
      $('#err').textContent = '비밀번호가 올바르지 않습니다.';
    }
  }
});

app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;

  const db = load();
  if (b.dataset.action === 'soldout') {
    db.soldOut[b.dataset.code] = !db.soldOut[b.dataset.code];
  }
  if (b.dataset.action === 'cancel') {
    if (!confirm('이 예약을 취소 처리할까요?')) return;
    const o = db.orders.find((x) => x.id === b.dataset.id);
    if (o) o.status = '취소';
  }
  save(db);
  route();
});

app.addEventListener('change', (e) => {
  if (e.target.dataset.order) {
    const db = load();
    const o = db.orders.find((x) => x.id === e.target.dataset.order);
    if (o) {
      o.status = e.target.value;
      save(db);
      route();
    }
  }
  if (e.target.id === 'specialCheck') {
    // 특별가를 체크한 경우에만 생년월일 입력과 동의를 받습니다.
    const on = e.target.checked;
    const block = $('#birthBlock');
    if (block) {
      block.hidden = !on;
      block.querySelectorAll('input').forEach((i) => { i.required = on; });
    }
  }
  if (e.target.id === 'qty' || e.target.id === 'specialCheck') updateSum();
});

window.addEventListener('hashchange', route);
route();
