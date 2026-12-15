'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

function SuccessContent() {
  const sp = useSearchParams();
  const [state, setState] = useState({ status: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // 개발 모드 이중 실행 방지 (서버도 중복 승인을 막습니다)
    started.current = true;

    const orderId = sp.get('orderId');
    const paymentKey = sp.get('paymentKey');
    const amount = Number(sp.get('amount'));
    const token = orderId ? sessionStorage.getItem(`token:${orderId}`) : null;

    if (!orderId || !paymentKey || !token) {
      setState({ status: 'error', message: '결제 정보를 확인할 수 없습니다. 예약 조회에서 상태를 확인해 주세요.' });
      return;
    }

    fetch('/api/payments/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, paymentKey, amount, token }),
    })
      .then((r) => r.json().then((b) => ({ ok: r.ok, body: b })))
      .then(({ ok, body }) => {
        if (!ok) throw new Error(body.errors?.[0] || '결제 승인에 실패했습니다.');
        setState({ status: 'done', order: body.order });
      })
      .catch((e) => setState({ status: 'error', message: e.message, orderId }));
  }, [sp]);

  if (state.status === 'loading') {
    return <div className="card"><p>결제를 확인하고 있습니다. 잠시만 기다려 주세요…</p></div>;
  }

  if (state.status === 'error') {
    return (
      <div className="card">
        <h2>결제를 완료하지 못했습니다</h2>
        <p className="err">{state.message}</p>
        <p className="notice">결제 금액이 청구되었는지 확인이 필요하면 예약 조회에서 상태를 확인해 주세요.</p>
        <Link className="btn ghost" href={state.orderId ? `/pay/${state.orderId}` : '/lookup'}>다시 시도</Link>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>결제가 완료되었습니다</h2>
      <p>예약번호 <b>{state.order.id}</b> · {state.order.productName} {state.order.qty}개</p>
      <p>픽업 {state.order.pickupDate} {state.order.pickupSlot}</p>
      <Link className="btn" href={`/done/${state.order.id}`}>예약 내용 보기</Link>
    </div>
  );
}

export default function PaySuccessPage() {
  return (
    <Suspense fallback={null}>
      <SuccessContent />
    </Suspense>
  );
}
