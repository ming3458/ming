-- 관리자 로그인(api/auth.js 의 admin-* 동작, api/_lib/admin.js)을 위한 추가 스키마 (추가 전용, 기존 테이블은 바꾸지 않습니다).
-- 순서: scripts/schema.sql → scripts/schema-auth.sql → scripts/schema-retention.sql → 이 파일.
-- Vercel 대시보드의 Postgres 'Query' 탭(또는 psql)에서 한 번 실행하세요. 여러 번 실행해도 안전합니다 (if not exists).
-- 자세한 설명은 ADMIN.md. 적용 전에는 관리자 로그인과 관리자 API 가 503 을 돌려줍니다 (고객 화면은 그대로 동작).

-- 관리자 로그인 세션. 쿠키의 토큰 원문은 저장하지 않고 HMAC 해시만 id 로 저장합니다.
create table if not exists admin_sessions (
  id         text primary key,                     -- HMAC(설정 지문 + 세션 토큰)
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,                 -- 발급 후 8시간
  revoked_at timestamptz                           -- 로그아웃 시각
);
create index if not exists admin_sessions_expires_idx on admin_sessions (expires_at);

-- 관리자 로그인 시도 기록 (무차별 대입 방지). IP 는 HMAC 해시로만 저장하고, 하루가 지나면 지웁니다.
create table if not exists admin_login_attempts (
  id         uuid primary key,
  ip_hash    text not null,                        -- HMAC(IP), 원문 아님
  ok         boolean,                              -- null: 확인 중, false: 실패, true: 성공
  created_at timestamptz not null default now()
);
create index if not exists admin_login_attempts_ip_idx      on admin_login_attempts (ip_hash, created_at desc);
create index if not exists admin_login_attempts_created_idx on admin_login_attempts (created_at);
