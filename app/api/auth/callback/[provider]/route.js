import { NextResponse } from 'next/server';
import { query } from '@/lib/server/db';
import { PROVIDERS, fetchProfile } from '@/lib/server/oauth';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { provider } = params;
  const url = new URL(request.url);
  const base = process.env.APP_BASE_URL || url.origin;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const savedState = request.cookies.get('oauth_state')?.value;

  // 사용자가 동의를 취소하면 제공자가 error 파라미터를 붙여 돌려보냅니다.
  if (url.searchParams.get('error')) {
    const res = NextResponse.redirect(`${base}/login?error=cancel`);
    res.cookies.delete('oauth_state');
    return res;
  }

  if (!PROVIDERS[provider] || !code || !state || state !== savedState) {
    return NextResponse.redirect(`${base}/login?error=state`);
  }

  try {
    const profile = await fetchProfile(provider, code, state);

    const { rows } = await query(
      `insert into users (provider, provider_id, name, email)
       values ($1, $2, $3, $4)
       on conflict (provider, provider_id)
       do update set name = excluded.name, email = excluded.email
       returning id`,
      [provider, profile.providerId, profile.name, profile.email],
    );

    const token = createSessionToken({
      uid: rows[0].id,
      provider,
      name: profile.name,
      email: profile.email,
    });

    const res = NextResponse.redirect(`${base}/`);
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    res.cookies.delete('oauth_state');
    return res;
  } catch (err) {
    console.error('[auth callback]', provider, err.message);
    return NextResponse.redirect(`${base}/login?error=failed`);
  }
}
