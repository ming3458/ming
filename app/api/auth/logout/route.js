import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const base = process.env.APP_BASE_URL || new URL(request.url).origin;
  const res = NextResponse.redirect(`${base}/`);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
