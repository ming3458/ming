#!/usr/bin/env node
// 사전예약 주문 내보내기 (읽기 전용).
// 결제가 끝난 예약(예약 접수/준비 중/픽업 가능/픽업 완료)과, 결제 후 취소·환불된 예약을 JSON 파일로 저장합니다.
// 이 스크립트는 SELECT만 실행합니다. 트랜잭션도 READ ONLY로 열기 때문에 DB를 바꿀 수 없습니다.
//
// 사용법:  node scripts/export-preorders.js <출력파일.json>
// 연결 주소: 환경변수 POSTGRES_URL (없으면 프로젝트 루트의 .env.local을 읽습니다). 값은 화면에 출력하지 않습니다.
//
// 내보내지 않는 것: 결제 키(payment_key), 생년월일(birth_date), 결제 실패 메시지.
// 1년이 지나 분리 보관된 예약(archived_at 있음)도 내보내지 않습니다 (RETENTION.md).
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// 사이트의 api/_lib/orders.js와 같은 상태 이름입니다.
const PAID_STATUSES = ['예약 접수', '준비 중', '픽업 가능', '픽업 완료'];
const CANCELED_STATUSES = ['취소', '환불 완료'];

function loadEnvLocal() {
  if (process.env.POSTGRES_URL || process.env.DATABASE_URL) return;
  const file = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

// 오류 메시지에 연결 주소가 섞여 나와도 가립니다.
function redact(text) {
  return String(text || '').replace(/postgres(?:ql)?:\/\/\S+/gi, '[연결 주소 숨김]');
}

const SQL = `
  SELECT id, created_at, product_code, product_name, qty, unit_price, unit_discount, total,
         pricing_type, pickup_date, pickup_slot, name, phone, marketing, status, approved_at, method
  FROM orders
  WHERE (status = ANY($1::text[])
     OR (status = ANY($2::text[]) AND payment_key IS NOT NULL))
    -- 1년이 지나 분리 보관된 결제 기록(archived_at)은 내보내지 않습니다.
    -- to_jsonb 로 읽으므로 scripts/schema-retention.sql 을 적용하기 전(컬럼 없음)에도 그대로 동작합니다.
    AND (to_jsonb(orders) ->> 'archived_at') IS NULL
  ORDER BY pickup_date, pickup_slot, created_at
`;

async function main() {
  const outPath = process.argv[2];
  if (!outPath) {
    console.error('사용법: node scripts/export-preorders.js <출력파일.json>');
    process.exit(2);
  }
  loadEnvLocal();
  const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('POSTGRES_URL 환경변수(또는 .env.local)가 없습니다.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  let rows;
  try {
    await client.query('BEGIN READ ONLY'); // 이 연결에서는 쓰기가 거부됩니다.
    rows = (await client.query(SQL, [PAID_STATUSES, CANCELED_STATUSES])).rows;
    await client.query('ROLLBACK');
  } finally {
    client.release();
    await pool.end();
  }

  const iso = (v) => (v ? new Date(v).toISOString() : null);
  const records = rows.map((r) => ({
    id: r.id,
    createdAt: iso(r.created_at),
    approvedAt: iso(r.approved_at),
    productCode: r.product_code,
    productName: r.product_name,
    qty: r.qty,
    unitPrice: r.unit_price,
    unitDiscount: r.unit_discount,
    total: r.total,
    pricingType: r.pricing_type,
    pickupDate: r.pickup_date,
    pickupSlot: r.pickup_slot,
    name: r.name,
    phone: r.phone,
    marketing: r.marketing,
    status: r.status,
    method: r.method,
  }));

  const payload = { exportedAt: new Date().toISOString(), source: 'bakery-preorder', count: records.length, preorders: records };
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  const byStatus = {};
  for (const r of records) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
  console.log(`내보내기 완료: ${records.length}건 -> ${outPath}`);
  console.log('상태별: ' + (Object.entries(byStatus).map(([k, v]) => `${k} ${v}`).join(', ') || '없음'));
}

main().catch((err) => {
  console.error('내보내기 실패: ' + redact(err && err.message));
  process.exit(1);
});
