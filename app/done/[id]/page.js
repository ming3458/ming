'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import OrderDetail from '../../../components/OrderDetail';
import { loadDb } from '../../../lib/db-local';

export default function DonePage() {
  const { id } = useParams();
  const [order, setOrder] = useState(undefined);

  useEffect(() => {
    setOrder(loadDb().orders.find((x) => x.id === id) ?? null);
  }, [id]);

  if (order === undefined) return null;

  if (order === null) {
    return (
      <div className="card">
        <p>예약을 찾을 수 없습니다.</p>
        <Link className="btn ghost" href="/">목록으로</Link>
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
