// 가격 계산 등 순수 함수. 서버와 클라이언트 모두에서 사용합니다.
// 최종 금액은 서버(lib/server/orders.js)에서 다시 계산해 저장합니다.
import { CONFIG } from './config.js';

export const won = (n) => Number(n).toLocaleString('ko-KR') + '원';

export const product = (code) => CONFIG.products.find((p) => p.code === code);

export const fmtDate = (iso) => {
  const [, m, d] = iso.split('-');
  return `${+m}월 ${+d}일`;
};

export const promoActive = (now = Date.now()) =>
  now >= Date.parse(CONFIG.promo.start) && now <= Date.parse(CONFIG.promo.end);

export function priceLine(code, qty, { special = false, now = Date.now() } = {}) {
  const p = product(code);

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
