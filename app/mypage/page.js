'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { won, fmtDate } from '../../lib/logic';

export default function MyPage() {
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    fetch('/api/me/orders', { cache: 'no-store' })
      .then(async (r) => {
        if (r.status === 401) return setState({ status: 'guest' });
        const body = await r.json();
        setState({ status: 'ok', orders: body.orders });
      })
      .catch(() => setState({ status: 'error' }));
  }, []);

  if (state.status === 'loading') return <div className="card"><p>불러오는 중…</p></div>;

  if (state.status === 'guest') {
    return (
      <div className="card">
        <p>로그인하면 내 예약·결제 내역을 볼 수 있습니다.</p>
        <Link className="btn" href="/login">로그인</Link>
      </div>
    );
  }

  if (state.status === 'error') {
    return <div className="card"><p className="err">내역을 불러오지 못했습니다. 다시 시도해 주세요.</p></div>;
  }

  return (
    <div className="card">
      <h2>내 예약·결제 내역</h2>
      {state.orders.length === 0 && <p className="muted">아직 예약 내역이 없습니다.</p>}
      {state.orders.map((o) => (
        <div key={o.id} className="order-row">
          <p>
            <b>{o.productName}</b> × {o.qty} · {won(o.total)}
            <br />
            <span className="muted">{fmtDate(o.pickupDate)} {o.pickupSlot} · {o.status} · {o.id}</span>
          </p>
          <Link className="btn small ghost" href={`/done/${o.id}`}>자세히</Link>
        </div>
      ))}
    </div>
  );
}
