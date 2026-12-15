import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/admin';
import { OrderError, setSoldOut } from '@/lib/server/orders';

export const dynamic = 'force-dynamic';

export async function PATCH(request, { params }) {
  if (!requireAdmin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const { soldOut } = await request.json().catch(() => ({}));
  try {
    await setSoldOut(params.code, soldOut);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof OrderError) return NextResponse.json({ errors: err.errors }, { status: 400 });
    throw err;
  }
}
