'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

function FailContent() {
  const sp = useSearchParams();
  const orderId = sp.get('orderId');
  const message = sp.get('message');

  return (
    <div className="card">
      <h2>결제가 완료되지 않았습니다</h2>
      <p className="err">{message || '결제가 취소되었거나 승인되지 않았습니다. 예약은 결제 대기 상태로 남아 있습니다.'}</p>
      <div className="row">
        {orderId && <Link className="btn" href={`/pay/${encodeURIComponent(orderId)}`}>다시 결제하기</Link>}
        <Link className="btn ghost" href="/">홈으로</Link>
      </div>
    </div>
  );
}

export default function PayFailPage() {
  return (
    <Suspense fallback={null}>
      <FailContent />
    </Suspense>
  );
}
