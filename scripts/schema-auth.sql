-- 회원 로그인 테이블 (추가 전용: 기존 orders 테이블은 바꾸지 않습니다).
-- scripts/schema.sql 을 먼저 실행한 뒤, Vercel 대시보드의 Postgres 'Query' 탭(또는 psql)에서 한 번 실행하세요.
-- 여러 번 실행해도 안전합니다 (if not exists).

-- 회원. 로그인 수단(휴대폰·이메일·카카오)은 각각 한 회원에게만 연결됩니다.
create table if not exists members (
  id                uuid primary key,              -- 서버에서 crypto.randomUUID() 로 생성
  display_name      text,
  phone             text unique,                   -- 숫자만 (예: 01012345678), 없으면 null
  email             text unique,                   -- 소문자, 없으면 null
  kakao_id          text unique,                   -- 카카오 회원번호, 없으면 null
  marketing_consent boolean not null default false,
  created_at        timestamptz not null default now(),
  last_login_at     timestamptz
);

-- 회원 ↔ 기존 주문 연결 (orders 테이블을 바꾸지 않고 연결만 따로 저장)
create table if not exists member_orders (
  member_id  uuid not null references members(id) on delete cascade,
  order_id   text not null references orders(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member_id, order_id)
);
-- 한 주문은 한 회원에게만 연결됩니다.
create unique index if not exists member_orders_order_uidx on member_orders (order_id);

-- 휴대폰·이메일 인증번호. 번호/주소·인증번호·IP는 모두 AUTH_SECRET HMAC 해시로만 저장합니다.
create table if not exists auth_challenges (
  id          uuid primary key,
  kind        text not null check (kind in ('phone', 'email')),
  target      text not null,                       -- HMAC(번호 또는 이메일), 원문 아님
  code_hash   text not null,                       -- HMAC(챌린지 id + 인증번호)
  attempts    integer not null default 0,          -- 틀린 횟수 (5회면 잠김)
  expires_at  timestamptz not null,                -- 발급 후 5분
  consumed_at timestamptz,                         -- 사용·무효 처리 시각
  created_at  timestamptz not null default now(),
  ip_hash     text                                 -- HMAC(IP), IP별 요청 제한용
);
create index if not exists auth_challenges_target_idx on auth_challenges (kind, target, created_at desc);
create index if not exists auth_challenges_ip_idx     on auth_challenges (ip_hash, created_at desc);

-- 로그인 세션. 쿠키의 토큰 원문은 저장하지 않고 HMAC 해시만 id 로 저장합니다.
create table if not exists auth_sessions (
  id         text primary key,                     -- HMAC(세션 토큰)
  member_id  uuid not null references members(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,                 -- 발급 후 30일
  revoked_at timestamptz                           -- 로그아웃 시각
);
create index if not exists auth_sessions_member_idx on auth_sessions (member_id);

-- 오래된 기록 정리는 이제 매일 자동으로 합니다 (api/purge.js, RETENTION.md). 아래는 예전 수동 정리 예시입니다.
-- delete from auth_challenges where created_at < now() - interval '1 day';
-- delete from auth_sessions where expires_at < now() - interval '7 days' or revoked_at < now() - interval '7 days';
