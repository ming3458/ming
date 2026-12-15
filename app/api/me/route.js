import { NextResponse } from 'next/server';
import { isAdminEmail } from '@/lib/server/admin';
import { getSession } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const s = getSession(request);
  if (!s) return NextResponse.json({ user: null });
  return NextResponse.json({
    user: { name: s.name, email: s.email, provider: s.provider, admin: isAdminEmail(s.email) },
  });
}
