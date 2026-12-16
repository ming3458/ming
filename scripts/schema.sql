-- 주문 테이블. Vercel 대시보드의 Postgres 'Query' 탭(또는 psql)에서 한 번 실행하세요.
create table if not exists orders (
  id            text primary key,
  created_at    timestamptz not null default now(),
  product_code  text not null,
  product_name  text not null,
  qty           integer not null,
  unit_price    integer not null,
  unit_discount integer not null default 0,
  total         integer not null,
  pricing_type  text not null,
  promo_id      text,
  pickup_date   text not null,
  pickup_slot   text not null,
  name          text not null,
  phone         text not null,
  birth_date    text,  -- YYYY-MM-DD, 특별가 신청 시에만 저장 (개인정보, 보유기간 경과 시 파기)
  marketing     boolean not null default false,
  status        text not null,
  payment_key   text,
  approved_at   timestamptz,
  method        text,
  fail_message  text
);

create index if not exists orders_slot_idx  on orders (pickup_date, pickup_slot);
create index if not exists orders_phone_idx on orders (phone, product_code);
