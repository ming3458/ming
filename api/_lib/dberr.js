// DB 오류를 사장님이 원인을 추적할 수 있는 코드로 분류하고, 로그에 민감한 값이 남지 않게 정리합니다.
// 응답 본문에는 코드(db_*)만 내보내고 SQL·테이블명·환경변수명·스택은 절대 넣지 않습니다.
function classifyDbError(err) {
  const code = String((err && err.code) || '');
  const msg = String((err && err.message) || '');
  if (/POSTGRES_URL|DATABASE_URL/.test(msg)) return 'db_not_configured';
  if (code === '42P01' || code === '42703') return 'db_schema_missing';
  if (
    /^(ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN)$/.test(code) ||
    /^(08|57P|53|28)/.test(code) ||
    /timeout exceeded when trying to connect|Connection terminated|ECONNREFUSED|ENOTFOUND|ETIMEDOUT/i.test(msg)
  ) return 'db_unavailable';
  return 'server_error';
}

// 로그용 메시지: 접속 주소·URL을 지우고 200자로 자릅니다.
function safeMessage(err) {
  return String((err && err.message) || '')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S*/gi, '[url]')
    .replace(/\s+/g, ' ')
    .slice(0, 200);
}

module.exports = { classifyDbError, safeMessage };
