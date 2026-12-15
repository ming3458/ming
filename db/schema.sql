-- 아틀리에 드 수아 사전예약 DB 스키마 (초안, Supabase/Postgres 기준)
-- 2단계에서 적용합니다. 금액은 모두 원 단위 정수입니다.

create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  provider      text not null check (provider in ('kakao', 'naver', 'google')),
  provider_id   text not null,
  name          text,
  email         text,
  phone         text,
  created_at    timestamptz not null default now(),
  unique (provider, provider_id)
);

create table if not exists products (
  code          text primary key,
  name          text not null,
  price         integer not null,
  special_price integer,
  special_label text,
  description   text,
  image_path    text,
  per_person    integer not null default 1,
  on_sale       boolean not null default true
);

create table if not exists orders (
  id              text primary key,
  user_id         uuid references users(id),
  product_code    text not null references products(code),
  product_name    text not null,
  qty             integer not null check (qty > 0),
  unit_price      integer not null,
  unit_discount   integer not null default 0,
  pricing_type    text not null check (pricing_type in ('regular', 'promo', 'special')),
  total           integer not null,
  pickup_date     date not null,
  pickup_slot     text not null,
  customer_name   text not null,
  customer_phone  text not null,
  marketing_opt_in boolean not null default false,
  status          text not null default '결제 대기',
  access_token    text not null,
  created_at      timestamptz not null default now()
);

create index if not exists orders_product_idx on orders(product_code) where status <> '취소';
create index if not exists orders_slot_idx on orders(pickup_date, pickup_slot) where status <> '취소';

create table if not exists payments (
  id             uuid primary key default gen_random_uuid(),
  order_id       text not null references orders(id),
  provider       text not null default 'toss',
  payment_key    text unique,
  amount         integer not null,
  status         text not null check (status in ('ready', 'done', 'failed', 'canceled')),
  approved_at    timestamptz,
  raw_response   jsonb,
  created_at     timestamptz not null default now()
);

create table if not exists slot_capacity (
  pickup_date    date not null,
  pickup_slot    text not null,
  capacity       integer not null,
  primary key (pickup_date, pickup_slot)
);

create table if not exists product_sales (
  product_code   text primary key references products(code),
  sold_out       boolean not null default false
);

-- 상품 시드 (lib/config.js와 동일하게 유지. 변경 시 함께 수정)
insert into products (code, name, price, special_price, special_label, description, image_path, per_person) values
  ('CAKE_A', '다크체리 쇼콜라 케이크', 165000, null, null,
   '진한 초콜릿과 상큼한 다크체리가 조화롭게 어우러진 케이크.', '/images/cake-a.png', 1),
  ('CAKE_B', '레드벨벳 루미너스 레드', 243000, null, null,
   '은은한 코코아 풍미와 부드러운 크림이 어우러진 레드벨벳 케이크.', '/images/cake-b.png', 1),
  ('CAKE_C', '화이트스완', 324000, 240000, '[HAPPY EVE DAY] 12월 24일 출생자 한정 240,000원',
   '새하얀 크림과 섬세한 장식이 돋보이는 케이크.', '/images/cake-c.png', 1)
on conflict (code) do nothing;
