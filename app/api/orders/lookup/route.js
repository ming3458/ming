import { NextResponse } from 'next/server';
import { findOrderByLookup } from '@/lib/server/orders';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const { id, phone } = await request.json().catch(() => ({}));
  const order = await findOrderByLookup(id, phone);
  if (!order) return NextResponse.json({ order: null }, { status: 404 });
  return NextResponse.json({ order });
}
