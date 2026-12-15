'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { won } from '../../../lib/logic';

const TOSS_SDK = 'https://js.tosspayments.com/v1/payment';
// 테스트 키(test_ck_...)를 넣으면 테스트 결제창이 열립니다. 실제 결제가 아닙니다.
const CLIENT_KEY = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY || '';

function loadTossSdk() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TOSS_SDK;
    s.onload = () => resolve(window.TossPayments);
    s.onerror = () => reject(new Error('결제 모듈을 불러오지 못했습니다.'));
    document.head.appendChild(s);
  });
}

export default function PayPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem(`token:${id}`);
    if (!token) {
      setOrder(null);
      return;
    }
    fetch('/api/orders/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, token }),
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
        <p>{error || '결제할 예약 정보가 이 기기에 없습니다.'}</p>
        <Link className="btn ghost" href="/lookup">예약 조회</Link>
      </div>
    );
  }

  if (order.status !== '결제 대기') {
    return (
      <div className="card">
        <h2>이미 처리된 예약입니다</h2>
        <p>현재 상태: <b>{order.status}</b></p>
        <Link className="btn ghost" href={`/done/${order.id}`}>예약 내용 보기</Link>
      </div>
    );
  }

  const pay = async () => {
    setError('');
    if (!CLIENT_KEY) {
      setError('테스트 결제 키(NEXT_PUBLIC_TOSS_CLIENT_KEY)가 설정되지 않았습니다. 설정 안내를 확인해 주세요.');
      return;
    }
    setBusy(true);
    try {
      const TossPayments = await loadTossSdk();
      const toss = TossPayments(CLIENT_KEY);
      const origin = window.location.origin;
      // 금액 표시용 값이며, 실제 승인 금액은 서버에서 주문 금액과 다시 비교합니다.
      await toss.requestPayment('카드', {
        amount: order.total,
        orderId: order.id,
        orderName: order.productName,
        customerName: order.customerName,
        successUrl: `${origin}/pay/success`,
        failUrl: `${origin}/pay/fail?orderId=${encodeURIComponent(order.id)}`,
      });
    } catch (e) {
      setError(e.message || '결제창을 열지 못했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <p className="notice">[테스트 결제] 실제 금액이 청구되지 않는 테스트 환경입니다.</p>
      <h2>결제하기</h2>
      <table className="summary">
        <tbody>
          <tr><th>상품</th><td>{order.productName}</td></tr>
          <tr><th>수량</th><td>{order.qty}개</td></tr>
          <tr><th>픽업</th><td>{order.pickupDate} {order.pickupSlot}</td></tr>
          <tr><th>예약번호</th><td>{order.id}</td></tr>
          <tr><th>결제 금액</th><td><b>{won(order.total)}</b></td></tr>
        </tbody>
      </table>
      {error && <p className="err">{error}</p>}
      <div className="row">
        <button className="btn" onClick={pay} disabled={busy}>
          {busy ? '결제창 여는 중…' : `${won(order.total)} 테스트 결제`}
        </button>
        <Link className="btn ghost" href={`/done/${order.id}`}>나중에 결제</Link>
      </div>
    </div>
  );
}
