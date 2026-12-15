import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { PROVIDERS, authorizeUrl } from '@/lib/server/oauth';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { provider } = params;
  if (!PROVIDERS[provider]) return NextResponse.json({ error: 'unknown provider' }, { status: 404 });

  const state = randomBytes(16).toString('hex');
  let target;
  try {
    target = authorizeUrl(provider, state);
  } catch (err) {
    console.error('[auth config]', err.message); // 환경변수 누락 등
    const base = process.env.APP_BASE_URL || new URL(request.url).origin;
    return NextResponse.redirect(`${base}/login?error=config`);
  }
  const res = NextResponse.redirect(target);
  res.cookies.set('oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return res;
}
