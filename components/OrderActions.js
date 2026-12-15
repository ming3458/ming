'use client';

import Link from 'next/link';
import { useState } from 'react';

// 고객이 직접 취소할 수 있는 상태 (서버 정책과 동일하게 유지)
const CUSTOMER_CANCELLABLE = ['결제 대기', '결제 완료'];

// 결제 대기 주문은 결제 화면으로, 취소 가능한 주문은 취소 버튼을 보여줍니다.
export default function OrderActions({ order, token, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cancel = async () => {
    const msg = order.status === '결제 완료'
      ? '결제가 취소되고 환불이 진행됩니다. 취소하시겠습니까?'
      : '예약을 취소하시겠습니까?';
    if (!window.confirm(msg)) return;
    setBusy(true);
    setError('');
    const res = await fetch('/api/orders/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: order.id, token }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.errors?.[0] || '취소 처리에 실패했습니다.');
      return;
    }
    onChanged(body.order);
  };

  return (
    <div>
      {error && <p className="err">{error}</p>}
      <div className="row">
        {order.status === '결제 대기' && (
          <Link className="btn" href={`/pay/${order.id}`}>결제하기</Link>
        )}
        {CUSTOMER_CANCELLABLE.includes(order.status) && (
          <button className="btn ghost" onClick={cancel} disabled={busy}>
            {busy ? '처리 중…' : '예약 취소'}
          </button>
        )}
      </div>
    </div>
  );
}
