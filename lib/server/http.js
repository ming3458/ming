// 라우트 핸들러 공통 응답 헬퍼
import { NextResponse } from 'next/server';
import { OrderError } from './orders.js';
import { PaymentError } from './payments.js';

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

// 예상 가능한 오류(검증 실패 등)는 400, 나머지는 500으로 응답합니다.
export function errorResponse(err, fallback = '요청을 처리하지 못했습니다.') {
  if (err instanceof OrderError) {
    return NextResponse.json({ errors: err.errors }, { status: 400 });
  }
  if (err instanceof PaymentError) {
    return NextResponse.json({ errors: [err.message] }, { status: 400 });
  }
  console.error('[api]', err);
  return NextResponse.json({ errors: [fallback] }, { status: 500 });
}
