import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/admin';
import { OrderError, setOrderStatus } from '@/lib/server/orders';

export const dynamic = 'force-dynamic';

export async function PATCH(request, { params }) {
  if (!requireAdmin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const { status } = await request.json().catch(() => ({}));
  try {
    const order = await setOrderStatus(params.id, status);
    if (!order) return NextResponse.json({ error: 'not found' }, { status: 404 });
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof OrderError) return NextResponse.json({ errors: err.errors }, { status: 400 });
    throw err;
  }
}
