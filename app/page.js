'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CONFIG } from '../lib/config';
import { won, fmtDate, promoActive, priceLine, remaining } from '../lib/logic';
import { loadDb } from '../lib/db-local';

export default function HomePage() {
  const [db, setDb] = useState(null);
  useEffect(() => { setDb(loadDb()); }, []);
  if (!db) return null;

  const now = Date.now();
  const on = promoActive(now);
  const end = new Date(CONFIG.promo.end).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short',
  });

  let banner;
  if (now < Date.parse(CONFIG.promo.start)) {
    banner = <div className="banner">사전예약 오픈 예정입니다.</div>;
  } else if (on) {
    banner = (
      <div className="banner">
        <b>{CONFIG.promo.name}</b><br />
        {end}까지 접수된 A·B·C 상품에 한해 20% 할인이 적용됩니다.
      </div>
    );
  } else {
    banner = <div className="banner">사전예약 할인 기간이 종료되었습니다. 정상가로 예약할 수 있습니다.</div>;
  }

  return (
    <>
      {banner}
      {CONFIG.products.map((p) => {
        const sold = remaining(db, p.code) <= 0;
        const discounted = on && CONFIG.promo.targets.includes(p.code);
        return (
          <div className="card" key={p.code}>
            <img className="thumb" src={p.image} alt={p.name} />
            <h3>
              {p.name} {discounted && <span className="badge">20% 할인 대상</span>}
            </h3>
            <p className="muted">{p.desc}</p>
            <p className="price">
              {discounted ? (
                <>
                  <s>{won(p.price)}</s> <b>{won(priceLine(p.code, 1).final)}</b>
                </>
              ) : (
                <b>{won(p.price)}</b>
              )}
            </p>
            {p.special && <p className="notice">{p.special.label} (체크 시 적용)</p>}
            {sold
              ? <span className="badge">판매 중지</span>
              : <Link className="btn" href={`/reserve/${p.code}`}>예약하기</Link>}
          </div>
        );
      })}
      <p className="notice">
        픽업 날짜: {CONFIG.pickupDates.map(fmtDate).join(', ')} (결정 필요)
      </p>
    </>
  );
}
