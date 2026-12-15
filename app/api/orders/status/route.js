import { NextResponse } from 'next/server';
import { readJson, errorResponse } from '@/lib/server/http';
import { fetchOrderFor } from '@/lib/server/orders';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { id, token } = await readJson(request);
  try {
    const order = await fetchOrderFor(String(id || ''), { token, session: getSession(request) });
    if (!order) return NextResponse.json({ errors: ['예약 정보를 찾을 수 없습니다.'] }, { status: 404 });
    return NextResponse.json({ order });
  } catch (err) {
    return errorResponse(err);
  }
}
