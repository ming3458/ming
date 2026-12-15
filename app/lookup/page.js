'use client';

import { useState } from 'react';
import OrderDetail from '../../components/OrderDetail';

export default function LookupPage() {
  const [result, setResult] = useState(undefined);

  const onSubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const res = await fetch('/api/orders/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: f.get('id'), phone: f.get('phone') }),
    });
    const body = await res.json();
    setResult(body.order ?? null);
  };

  return (
    <div className="card">
      <h2>예약 조회</h2>
      <form onSubmit={onSubmit}>
        <label>예약번호</label>
        <input name="id" required />
        <label>휴대폰 번호</label>
        <input name="phone" required />
        <button className="btn" type="submit">조회</button>
      </form>
      <div style={{ marginTop: 12 }}>
        {result === null && <p className="err">일치하는 예약이 없습니다.</p>}
        {result && <OrderDetail o={result} />}
      </div>
    </div>
  );
}
