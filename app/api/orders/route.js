import { NextResponse } from 'next/server';
import { readJson, errorResponse } from '@/lib/server/http';
import { createOrder } from '@/lib/server/orders';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

// 비회원도 예약할 수 있습니다. 응답의 accessToken은 이 브라우저에만 보관해 결제·조회에 사용합니다.
export async function POST(request) {
  const input = await readJson(request);
  try {
    const result = await createOrder(input, getSession(request));
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err, '예약 처리 중 오류가 발생했습니다.');
  }
}
