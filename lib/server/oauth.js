// 카카오·네이버·구글 OAuth 2.0 (Authorization Code 흐름).
// 각 제공자의 콘솔에 리다이렉트 URI `${APP_BASE_URL}/api/auth/callback/<provider>`를 등록해야 합니다.

export const PROVIDERS = {
  kakao: {
    idEnv: 'KAKAO_CLIENT_ID',
    secretEnv: 'KAKAO_CLIENT_SECRET',
    authorize: 'https://kauth.kakao.com/oauth/authorize',
    token: 'https://kauth.kakao.com/oauth/token',
    profile: 'https://kapi.kakao.com/v2/user/me',
    normalize: (d) => ({
      providerId: String(d.id),
      name: d.kakao_account?.profile?.nickname ?? d.properties?.nickname ?? null,
      email: d.kakao_account?.email ?? null,
    }),
  },
  naver: {
    idEnv: 'NAVER_CLIENT_ID',
    secretEnv: 'NAVER_CLIENT_SECRET',
    authorize: 'https://nid.naver.com/oauth2.0/authorize',
    token: 'https://nid.naver.com/oauth2.0/token',
    profile: 'https://openapi.naver.com/v1/nid/me',
    normalize: (d) => ({
      providerId: d.response.id,
      name: d.response.name ?? d.response.nickname ?? null,
      email: d.response.email ?? null,
    }),
  },
  google: {
    idEnv: 'GOOGLE_CLIENT_ID',
    secretEnv: 'GOOGLE_CLIENT_SECRET',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    profile: 'https://openidconnect.googleapis.com/v1/userinfo',
    normalize: (d) => ({
      providerId: d.sub,
      name: d.name ?? null,
      email: d.email ?? null,
    }),
  },
};

const env = (name) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

const redirectUri = (provider) => `${env('APP_BASE_URL')}/api/auth/callback/${provider}`;

export function authorizeUrl(provider, state) {
  const cfg = PROVIDERS[provider];
  const params = new URLSearchParams({
    client_id: env(cfg.idEnv),
    redirect_uri: redirectUri(provider),
    response_type: 'code',
    state,
  });
  if (provider === 'google') params.set('scope', 'openid email profile');
  return `${cfg.authorize}?${params}`;
}

export async function fetchProfile(provider, code, state) {
  const cfg = PROVIDERS[provider];

  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: env(cfg.idEnv),
    redirect_uri: redirectUri(provider),
    code,
  });
  if (provider === 'naver') {
    form.set('client_secret', env(cfg.secretEnv));
    form.set('state', state);
  } else if (provider === 'google') {
    form.set('client_secret', env(cfg.secretEnv));
  } else if (process.env.KAKAO_CLIENT_SECRET) {
    form.set('client_secret', process.env.KAKAO_CLIENT_SECRET); // 카카오는 시크릿 사용이 선택 사항
  }

  const tokenRes = await fetch(cfg.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
    cache: 'no-store',
  });
  const token = await tokenRes.json();
  if (!tokenRes.ok || !token.access_token) throw new Error(`${provider} token exchange failed`);

  const profileRes = await fetch(cfg.profile, {
    headers: { Authorization: `Bearer ${token.access_token}` },
    cache: 'no-store',
  });
  const data = await profileRes.json();
  if (!profileRes.ok) throw new Error(`${provider} profile fetch failed`);

  return cfg.normalize(data);
}
