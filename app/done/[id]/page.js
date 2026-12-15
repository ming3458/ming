'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import OrderDetail from '../../../components/OrderDetail';

export default function DonePage() {
  const { id } = useParams();
  const [order, setOrder] = useState(undefined);

  // 예약 직후 저장해 둔 주문 정보를 사용합니다. 다른 기기에서는 예약 조회를 이용해 주세요.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('last-order') || 'null');
      setOrder(saved && saved.id === id ? saved : null);
    } catch {
      setOrder(null);
    }
  }, [id]);

  if (order === undefined) return null;

  if (order === null) {
    return (
      <div className="card">
        <p>예약 정보를 표시할 수 없습니다. 예약번호와 휴대폰 번호로 조회해 주세요.</p>
        <p><b>예약번호: {id}</b></p>
        <Link className="btn ghost" href="/lookup">예약 조회</Link>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>예약 접수가 완료되었습니다</h2>
      <p className="notice">결제 완료가 아닌 '예약 접수' 상태입니다.</p>
      <OrderDetail o={order} />
      <p className="notice">예약번호를 저장해 두세요. 예약 조회 메뉴에서 확인할 수 있습니다.</p>
      <Link className="btn ghost" href="/">홈으로</Link>
    </div>
  );
}
