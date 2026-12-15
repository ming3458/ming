import { won, fmtDate } from '../lib/logic';

export default function OrderDetail({ o }) {
  let discount = '없음';
  if (o.pricingType === 'special') discount = 'HAPPY EVE DAY 특별가 적용';
  else if (o.unitDiscount) discount = `-${won(o.unitDiscount * o.qty)} (20%)`;

  return (
    <table>
      <tbody>
        <tr><th>예약번호</th><td><b>{o.id}</b></td></tr>
        <tr><th>상품</th><td>{o.productName} × {o.qty}</td></tr>
        <tr><th>판매가</th><td>{won(o.unitPrice * o.qty)}</td></tr>
        <tr><th>할인</th><td>{discount}</td></tr>
        <tr><th>최종 금액</th><td>{won(o.total)}</td></tr>
        <tr><th>픽업</th><td>{fmtDate(o.pickupDate)} {o.pickupSlot}</td></tr>
        <tr><th>상태</th><td>{o.status}</td></tr>
      </tbody>
    </table>
  );
}
