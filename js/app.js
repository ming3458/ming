/* ============ 라우팅 ============ */
function route() {
  const [page = 'home', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const views = {
    home: () => home(),
    product: () => reserve(arg),
    reserve: () => reserve(arg),
    done: () => done(arg),
    lookup: () => lookup(),
    admin: () => admin(),
  };

  app.innerHTML = (views[page] || home)();
  if (page === 'reserve' || page === 'product') updateSum();
  window.scrollTo(0, 0);
}

/* ============ 이벤트 ============ */
app.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;

  if (form.id === 'resv') {
    const f = new FormData(form);
    const res = createReservation({
      productCode: form.dataset.code,
      qty: f.get('qty'),
      pickupDate: f.get('pickupDate'),
      pickupSlot: f.get('pickupSlot'),
      name: f.get('name'),
      phone: f.get('phone'),
      consent: f.get('consent') === 'on',
      marketing: f.get('marketing') === 'on',
      special: f.get('special') === 'on',
    });
    if (res.errors) {
      $('#err').textContent = res.errors.join(' ');
      return;
    }
    location.hash = '#/done/' + res.order.id;
  }

  if (form.id === 'lookup') {
    const f = new FormData(form);
    const o = findOrder(f.get('id'), f.get('phone'));
    $('#res').innerHTML = o ? orderDetail(o) : '<p class="err">일치하는 예약이 없습니다.</p>';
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
  if (e.target.id === 'qty' || e.target.id === 'specialCheck') updateSum();
});

window.addEventListener('hashchange', route);
route();
