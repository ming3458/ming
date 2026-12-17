-- 개인정보 보유 기간 자동 정리(api/purge.js)를 위한 추가 스키마 (추가 전용, 기존 데이터는 바꾸지 않습니다).
-- 순서: scripts/schema.sql → scripts/schema-auth.sql → 이 파일.
-- Vercel 대시보드의 Postgres 'Query' 탭(또는 psql)에서 한 번 실행하세요. 여러 번 실행해도 안전합니다 (if not exists).
-- 자세한 설명은 RETENTION.md.

-- 예약일로부터 1년이 지난 결제 기록을 '분리 보관'한 시각.
-- 값이 있으면: 예약 조회·완료 화면·마이페이지·예약 연결·내보내기에서 제외되고, 생년월일·마케팅 동의는 이미 지워진 상태입니다.
-- 결제일(없으면 예약일)로부터 5년이 지나면 행 전체가 삭제됩니다.
alter table orders add column if not exists archived_at timestamptz;

-- 정리 작업이 날짜로 대상을 찾을 때 쓰는 인덱스
create index if not exists orders_created_idx          on orders (created_at) where archived_at is null;
create index if not exists orders_archived_idx         on orders (archived_at) where archived_at is not null;
create index if not exists auth_challenges_created_idx on auth_challenges (created_at);
create index if not exists auth_sessions_expires_idx   on auth_sessions (expires_at);

-- 회원 탈퇴는 members 행을 바로 삭제합니다(탈퇴 표시 컬럼 없음). 세션·회원↔예약 연결은 외래키(on delete cascade)로도 함께 지워집니다.
