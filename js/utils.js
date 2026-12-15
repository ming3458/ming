/* ============ 유틸 ============ */
const $ = (s) => document.querySelector(s);
const app = $('#app');

const won = (n) => Number(n).toLocaleString('ko-KR') + '원';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const product = (code) => CONFIG.products.find((p) => p.code === code);

const fmtDate = (iso) => {
  const [, m, d] = iso.split('-');
  return `${+m}월 ${+d}일`;
};

const img = (p) => (p.image
  ? `<img class="thumb" src="${esc(p.image)}" alt="${esc(p.name)}" onerror="this.remove()">`
  : '');
