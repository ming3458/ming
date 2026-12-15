import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/admin';
import { listOrders, listSoldOut } from '@/lib/server/orders';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!requireAdmin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const [orders, soldOut] = await Promise.all([listOrders(), listSoldOut()]);
  return NextResponse.json({ orders, soldOut });
}
