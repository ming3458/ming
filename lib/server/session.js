// 서명된 쿠키 세션. 값은 HMAC-SHA256으로 서명하며 SESSION_SECRET이 필요합니다.
import { createHmac, timingSafeEqual } from 'crypto';

export const SESSION_COOKIE = 'sid';
const MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7일

function secret() {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  return process.env.SESSION_SECRET;
}

const sign = (body) => createHmac('sha256', secret()).update(body).digest('base64url');

export function createSessionToken(user) {
  const body = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + MAX_AGE_SEC * 1000 })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readSessionToken(token) {
  if (!token || !process.env.SESSION_SECRET) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;

  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  return data.exp > Date.now() ? data : null;
}

export const getSession = (request) => readSessionToken(request.cookies.get(SESSION_COOKIE)?.value);

export const sessionCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE_SEC,
});
