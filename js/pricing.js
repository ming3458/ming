/* ============ 가격 / 프로모션 (브라우저와 서버가 함께 씁니다) ============
   금액의 최종 판단은 서버(api/_lib/orders.js)에서 합니다. 브라우저의 계산은 화면 표시용입니다.
   CONFIG는 브라우저에서는 config.js의 전역 변수, 서버에서는 global.CONFIG로 제공됩니다. */
const product = (code) => CONFIG.products.find((p) => p.code === code);

function promoActive(now = Date.now()) {
  return now >= Date.parse(CONFIG.promo.start) && now <= Date.parse(CONFIG.promo.end);
}

function priceLine(code, qty, { special = false, now = Date.now() } = {}) {
  const p = product(code);

  // 특별가는 할인과 중복되지 않음
  if (special && p.special) {
    const unit = p.special.price;
    return { unit, disc: 0, final: unit, total: unit * qty, discTotal: 0, type: 'special' };
  }

  const disc = promoActive(now) && CONFIG.promo.targets.includes(code)
    ? Math.round(p.price * CONFIG.promo.rate) // 원 단위 반올림 정책: 결정 필요
    : 0;

  return {
    unit: p.price,
    disc,
    final: p.price - disc,
    total: (p.price - disc) * qty,
    discTotal: disc * qty,
    type: disc ? 'promo' : 'regular',
  };
}

if (typeof module !== 'undefined') module.exports = { product, promoActive, priceLine };
