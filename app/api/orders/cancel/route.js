import { readJson, errorResponse } from '@/lib/server/http';
import { NextResponse } from 'next/server';
import { cancelOrder } from '@/lib/server/payments';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { id, token } = await readJson(request);
  try {
    const order = await cancelOrder({ id: String(id || ''), token, session: getSession(request) });
    return NextResponse.json({ order });
  } catch (err) {
    return errorResponse(err, '취소 처리 중 오류가 발생했습니다.');
  }
}
