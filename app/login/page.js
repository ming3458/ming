'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

const LOGIN_ERRORS = {
  cancel: '로그인이 취소되었습니다. 비회원으로 예약하실 수도 있습니다.',
  config: '이 로그인 방식은 아직 준비되지 않았습니다. 다른 방법을 이용해 주세요.',
  state: '로그인 요청이 만료되었습니다. 다시 시도해 주세요.',
  failed: '로그인에 실패했습니다. 다시 시도해 주세요.',
};

function LoginContent() {
  const error = useSearchParams().get('error');

  return (
    <div className="card">
      <h2>로그인</h2>
      <p className="muted">로그인하면 예약 정보를 계정에 연결할 수 있습니다. 비회원도 예약할 수 있습니다.</p>
      {error && <p className="err">{LOGIN_ERRORS[error] || LOGIN_ERRORS.failed}</p>}
      <div className="row">
        <a className="btn" href="/api/auth/kakao">카카오로 로그인</a>
        <a className="btn" href="/api/auth/naver">네이버로 로그인</a>
        <a className="btn" href="/api/auth/google">구글로 로그인</a>
      </div>
      <p><Link href="/">홈으로</Link></p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
