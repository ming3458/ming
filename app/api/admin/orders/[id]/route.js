import { NextResponse } from 'next/server';
import { readJson, errorResponse } from '@/lib/server/http';
import { requireAdmin } from '@/lib/server/admin';
import { MANUAL_STATUSES, setOrderStatusManual } from '@/lib/server/orders';
import { cancelOrder } from '@/lib/server/payments';

export const dynamic = 'force-dynamic';

// 관리자 상태 변경. 취소는 결제 취소(환불)까지 함께 처리합니다.
export async function PATCH(request, { params }) {
  if (!requireAdmin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const { status } = await readJson(request);
  try {
    const order = status === '취소'
      ? await cancelOrder({ id: params.id, reason: '매장 취소', isAdmin: true })
      : MANUAL_STATUSES.includes(status)
        ? await setOrderStatusManual(params.id, status)
        : null;
    if (!order) return NextResponse.json({ errors: ['허용되지 않은 상태 변경입니다.'] }, { status: 400 });
    return NextResponse.json({ order });
  } catch (err) {
    return errorResponse(err);
  }
}
