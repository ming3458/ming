import { NextResponse } from 'next/server';
import { readJson, errorResponse } from '@/lib/server/http';
import { confirmOrderPayment } from '@/lib/server/payments';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

// 결제창에서 성공 후 돌아온 값(paymentKey, orderId, amount)을 서버에서 승인합니다.
export async function POST(request) {
  const { orderId, paymentKey, amount, token } = await readJson(request);
  if (!orderId || !paymentKey) {
    return NextResponse.json({ errors: ['결제 정보가 올바르지 않습니다.'] }, { status: 400 });
  }
  try {
    const order = await confirmOrderPayment({
      orderId: String(orderId), paymentKey: String(paymentKey), amount, token, session: getSession(request),
    });
    return NextResponse.json({ order });
  } catch (err) {
    return errorResponse(err, '결제 승인 중 오류가 발생했습니다.');
  }
}
