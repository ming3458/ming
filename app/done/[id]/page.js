'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import OrderDetail from '../../../components/OrderDetail';
import OrderActions from '../../../components/OrderActions';

export default function DonePage() {
  const { id } = useParams();
  const [order, setOrder] = useState(undefined);
  const [error, setError] = useState('');

  // 서버에서 최신 상태를 가져옵니다. 이 기기의 접근 토큰이나 로그인 세션으로 권한을 확인합니다.
  useEffect(() => {
    const token = sessionStorage.getItem(`token:${id}`) || null;
    fetch('/api/orders/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, token }),
      cache: 'no-store',
    })
      .then((r) => r.json().then((b) => ({ ok: r.ok, body: b })))
      .then(({ ok, body }) => {
        if (!ok) throw new Error(body.errors?.[0] || '예약 정보를 찾을 수 없습니다.');
        setOrder(body.order);
      })
      .catch((e) => {
        setError(e.message);
        setOrder(null);
      });
  }, [id]);

  if (order === undefined) return null;

  if (order === null) {
    return (
      <div className="card">
        <p>{error || '예약 정보를 표시할 수 없습니다.'}</p>
        <p><b>예약번호: {id}</b></p>
        <Link className="btn ghost" href="/lookup">예약 조회</Link>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>{order.status === '결제 완료' ? '결제가 완료되었습니다' : '예약 내용'}</h2>
      {order.status === '결제 대기' && (
        <p className="notice">아직 결제가 완료되지 않았습니다. 결제 대기 상태입니다.</p>
      )}
      <OrderDetail o={order} />
      <OrderActions
        order={order}
        token={sessionStorage.getItem(`token:${id}`) || null}
        onChanged={setOrder}
      />
      <p className="notice">예약번호를 저장해 두세요. 예약 조회 메뉴에서 확인할 수 있습니다.</p>
      <Link className="btn ghost" href="/">홈으로</Link>
    </div>
  );
}
