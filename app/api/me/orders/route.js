import { NextResponse } from 'next/server';
import { listUserOrders } from '@/lib/server/orders';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const s = getSession(request);
  if (!s) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({ orders: await listUserOrders(s.uid) });
}
