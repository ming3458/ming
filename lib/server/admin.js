// 관리자 권한: ADMIN_EMAILS(쉼표 구분) 목록에 있는 이메일의 세션만 허용합니다.
import { getSession } from './session.js';

export function isAdminEmail(email) {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

// 관리자면 세션 객체, 아니면 null
export function requireAdmin(request) {
  const session = getSession(request);
  return session && isAdminEmail(session.email) ? session : null;
}
