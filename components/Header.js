'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function Header() {
  const [me, setMe] = useState(undefined);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setMe(d.user))
      .catch(() => setMe(null));
  }, []);

  return (
    <header>
      <Link className="brand" href="/">아틀리에 드 수아</Link>
      <nav>
        <Link href="/lookup">예약 조회</Link>
        {me === null && <Link href="/login">로그인</Link>}
        {me && <Link href="/mypage">내 예약</Link>}
        {me && <a href="/api/auth/logout">로그아웃</a>}
        <Link href="/admin">관리자</Link>
      </nav>
    </header>
  );
}
