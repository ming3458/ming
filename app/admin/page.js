'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CONFIG, STATUSES } from '../../lib/config';
import { won, fmtDate } from '../../lib/logic';

// 관리자 여부는 서버(/api/admin/*)에서 ADMIN_EMAILS로 확인합니다. 이 화면은 결과만 보여 줍니다.
export default function AdminPage() {
  const [state, setState] = useState({ loading: true, allowed: false, orders: [], soldOut: {} });

  const load = async () => {
    const res = await fetch('/api/admin/orders', { cache: 'no-store' });
    if (!res.ok) {
      setState({ loading: false, allowed: false, orders: [], soldOut: {} });
      return;
    }
    const d = await res.json();
    setState({ loading: false, allowed: true, orders: d.orders, soldOut: d.soldOut });
  };

  useEffect(() => { load(); }, []);

  const patchOrder = async (id, body) => {
    await fetch(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    load();
  };

  const patchProduct = async (code, soldOut) => {
    await fetch(`/api/admin/products/${code}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soldOut }),
    });
    load();
  };

  if (state.loading) return null;

  if (!state.allowed) {
    return (
      <div className="card">
        <h2>관리자 전용</h2>
        <p className="muted">관리자 이메일로 로그인해야 이용할 수 있습니다.</p>
        <Link className="btn" href="/login">로그인</Link>
      </div>
    );
  }

  const active = state.orders.filter((o) => o.status !== '취소');
  const revenue = active.reduce((s, o) => s + o.total, 0);
  const discount = active.reduce((s, o) => s + o.unitDiscount * o.qty, 0);

  return (
    <>
      <div className="card">
        <b>유효 예약 {active.length}건</b> · 예약 기준 금액 {won(revenue)} · 할인 총액 {won(discount)}
      </div>

      <div className="card">
        <h3>상품별 판매 현황</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>상품</th><th>예약 수량</th><th>상태</th><th>판매</th></tr>
            </thead>
            <tbody>
              {CONFIG.products.map((p) => {
                const qty = active
                  .filter((o) => o.productCode === p.code)
                  .reduce((s, o) => s + o.qty, 0);
                const off = !!state.soldOut[p.code];
                return (
                  <tr key={p.code}>
                    <td>{p.name}</td>
                    <td>{qty}개</td>
                    <td>{off ? '판매 중지' : '판매 중'}</td>
                    <td>
                      <button className="btn small ghost" onClick={() => patchProduct(p.code, !off)}>
                        {off ? '판매 재개' : '판매 중지'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>예약 목록</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>예약번호</th><th>픽업</th><th>상품</th><th>예약자</th><th>금액</th><th>상태</th><th></th></tr>
            </thead>
            <tbody>
              {state.orders.map((o) => (
                <tr key={o.id}>
                  <td>{o.id}</td>
                  <td>{fmtDate(o.pickupDate)}<br />{o.pickupSlot}</td>
                  <td>{o.productName} × {o.qty}</td>
                  <td>{o.name}<br /><span className="muted">{o.phone}</span></td>
                  <td>
                    {won(o.total)}
                    {o.pricingType === 'special' && <><br /><span className="muted">(HAPPY EVE DAY 특별가)</span></>}
                    {o.pricingType !== 'special' && o.unitDiscount > 0 && <><br /><span className="muted">(20% 할인)</span></>}
                  </td>
                  <td>
                    <select value={o.status} onChange={(e) => patchOrder(o.id, { status: e.target.value })}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    {o.status !== '취소' && (
                      <button
                        className="btn small ghost"
                        onClick={() => {
                          if (confirm('이 예약을 취소 처리할까요?')) patchOrder(o.id, { status: '취소' });
                        }}
                      >
                        취소
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {state.orders.length === 0 && (
                <tr><td colSpan={7} className="muted">예약이 없습니다.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
