import { NextResponse } from 'next/server';
import { createOrder, OrderError } from '@/lib/server/orders';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

// 비회원도 예약할 수 있습니다. 로그인한 상태라면 회원 정보에 연결합니다.
export async function POST(request) {
  let input;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ errors: ['잘못된 요청입니다.'] }, { status: 400 });
  }

  try {
    const order = await createOrder(input, getSession(request));
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) return NextResponse.json({ errors: err.errors }, { status: 400 });
    console.error('[create order]', err);
    return NextResponse.json({ errors: ['예약 처리 중 오류가 발생했습니다.'] }, { status: 500 });
  }
}
