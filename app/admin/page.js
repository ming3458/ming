'use client';

import { useEffect, useState } from 'react';
import { CONFIG, STATUSES } from '../../lib/config';
import { won, fmtDate, active, soldQty } from '../../lib/logic';
import { loadDb, saveDb } from '../../lib/db-local';

// 개발용 임시 인증. 2단계에서 서버 인증(관리자 이메일 목록)으로 교체합니다.
const DEV_PASSWORD = 'change-me';
const AUTH_KEY = 'bakery-admin';

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [pw, setPw] = useState('');
  const [pwError, setPwError] = useState('');
  const [db, setDb] = useState(null);

  useEffect(() => {
    const ok = sessionStorage.getItem(AUTH_KEY) === '1';
    setAuthed(ok);
    if (ok) setDb(loadDb());
  }, []);

  const update = (mutator) => {
    const next = mutator(loadDb());
    saveDb(next);
    setDb(next);
  };

  if (!authed) {
    return (
      <div className="card">
        <h2>관리자 로그인</h2>
        <form onSubmit={(e) => {
          e.preventDefault();
          if (pw === DEV_PASSWORD) {
            sessionStorage.setItem(AUTH_KEY, '1');
            setAuthed(true);
            setDb(loadDb());
          } else {
            setPwError('비밀번호가 올바르지 않습니다.');
          }
        }}>
          <label>비밀번호</label>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required />
          <button className="btn" type="submit">로그인</button>
          {pwError && <p className="err">{pwError}</p>}
        </form>
        <p className="notice">개발용 임시 인증입니다.</p>
      </div>
    );
  }

  if (!db) return null;

  const act = active(db);
  const revenue = act.reduce((s, o) => s + o.total, 0);
  const discount = act.reduce((s, o) => s + o.unitDiscount * o.qty, 0);

  return (
    <>
      <div className="card">
        <b>유효 예약 {act.length}건</b> · 예약 기준 금액 {won(revenue)} · 할인 총액 {won(discount)}
      </div>

      <div className="card">
        <h3>상품별 판매 현황</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>상품</th><th>예약 수량</th><th>상태</th><th>판매</th></tr>
            </thead>
            <tbody>
              {CONFIG.products.map((p) => (
                <tr key={p.code}>
                  <td>{p.name}</td>
                  <td>{soldQty(db, p.code)}개</td>
                  <td>{db.soldOut[p.code] ? '판매 중지' : '판매 중'}</td>
                  <td>
                    <button
                      className="btn small ghost"
                      onClick={() => update((d) => ({
                        ...d,
                        soldOut: { ...d.soldOut, [p.code]: !d.soldOut[p.code] },
                      }))}
                    >
                      {db.soldOut[p.code] ? '판매 재개' : '판매 중지'}
                    </button>
                  </td>
                </tr>
              ))}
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
              {[...db.orders].reverse().map((o) => (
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
                    <select value={o.status} onChange={(e) => update((d) => ({
                      ...d,
                      orders: d.orders.map((x) => (x.id === o.id ? { ...x, status: e.target.value } : x)),
                    }))}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    {o.status !== '취소' && (
                      <button
                        className="btn small ghost"
                        onClick={() => {
                          if (!confirm('이 예약을 취소 처리할까요?')) return;
                          update((d) => ({
                            ...d,
                            orders: d.orders.map((x) => (x.id === o.id ? { ...x, status: '취소' } : x)),
                          }));
                        }}
                      >
                        취소
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {db.orders.length === 0 && (
                <tr><td colSpan={7} className="muted">예약이 없습니다.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
