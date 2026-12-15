'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { won, priceLine } from '../../../lib/logic';

const INITIAL = {
  qty: '1',
  pickupDate: '',
  pickupSlot: '',
  name: '',
  phone: '',
  consent: false,
  marketing: false,
  special: false,
};

export default function ReservePage() {
  const { code } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [form, setForm] = useState(INITIAL);
  const [errors, setErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/products', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setForm((f) => ({ ...f, pickupDate: d.pickupDates[0], pickupSlot: d.slots[0] }));
      });
  }, []);

  if (!data) return null;
  const p = data.products.find((x) => x.code === code);

  if (!p) {
    return (
      <div className="card">
        <p>페이지를 찾을 수 없습니다.</p>
        <Link className="btn ghost" href="/">목록으로</Link>
      </div>
    );
  }

  if (p.soldOut) {
    return (
      <div className="card">
        <h2>{p.name}</h2>
        <p>현재 판매가 중단되었습니다.</p>
        <Link className="btn ghost" href="/">목록으로</Link>
      </div>
    );
  }

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // 화면 표시용 미리보기. 실제 금액은 서버에서 다시 계산합니다.
  const line = priceLine(p.code, Number(form.qty), { special: form.special });
  const qtyMax = Math.min(p.perPerson, data.maxPerOrder);

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrors([]);
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, productCode: p.code }),
    });
    const body = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      setErrors(body.errors || ['예약에 실패했습니다.']);
      return;
    }
    // 접근 토큰은 이 브라우저에만 보관합니다. 결제와 예약 상태 조회에 사용합니다.
    sessionStorage.setItem('last-order', JSON.stringify(body.order));
    sessionStorage.setItem(`token:${body.order.id}`, body.accessToken);
    router.push(`/pay/${body.order.id}`);
  };

  return (
    <>
      <div className="card">
        <img className="thumb" src={p.image} alt={p.name} />
        <h2>{p.name}</h2>
        <p className="muted">{p.desc}</p>
        <p className="muted">1인당 구매 한도: {p.perPerson}개</p>
      </div>

      <form className="card" onSubmit={onSubmit}>
        {p.special && (
          <div className="special">
            <label>
              <input type="checkbox" checked={form.special} onChange={set('special')} />
              {p.special.label}
            </label>
            <p className="notice">해당하는 경우에만 체크해 주세요. 체크 시 특별가가 적용되며 할인과 중복되지 않습니다.</p>
          </div>
        )}

        <div className="row">
          <div>
            <label>수량</label>
            <select value={form.qty} onChange={set('qty')}>
              {Array.from({ length: qtyMax }, (_, i) => (
                <option key={i + 1} value={i + 1}>{i + 1}</option>
              ))}
            </select>
          </div>
          <div>
            <label>픽업 날짜</label>
            <select value={form.pickupDate} onChange={set('pickupDate')}>
              {data.pickupDates.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label>픽업 시간대</label>
            <select value={form.pickupSlot} onChange={set('pickupSlot')}>
              {data.slots.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <div className="row">
          <div>
            <label>예약자 이름</label>
            <input value={form.name} onChange={set('name')} required maxLength={20} />
          </div>
          <div>
            <label>휴대폰 번호</label>
            <input value={form.phone} onChange={set('phone')} placeholder="010-0000-0000" required />
          </div>
        </div>

        <p>
          <label>
            <input type="checkbox" checked={form.consent} onChange={set('consent')} />
            [필수] 개인정보 수집·이용 동의 (문구 placeholder)
          </label>
        </p>
        <p>
          <label>
            <input type="checkbox" checked={form.marketing} onChange={set('marketing')} />
            [선택] 마케팅 정보 수신 동의
          </label>
        </p>

        <div className="card">
          <div className="row">
            <div>판매가 {won(line.unit)} × {form.qty}</div>
            <div>할인 {line.disc ? `-${won(line.discTotal)}` : (line.type === 'special' ? 'HAPPY EVE DAY 특별가' : '없음')}</div>
          </div>
          <p className="price"><b>결제 예정 금액 {won(line.total)}</b></p>
        </div>

        <p className="notice">결제 방식과 취소 정책이 확정되기 전이므로 '예약 접수' 상태로 저장됩니다.</p>
        {errors.length > 0 && <p className="err">{errors.join(' ')}</p>}
        <button className="btn" type="submit" disabled={submitting}>
          {submitting ? '접수 중...' : '예약 접수하기'}
        </button>
      </form>
    </>
  );
}
