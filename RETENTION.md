# 개인정보 보유 기간 관리 (회원 탈퇴 + 자동 파기)

개인정보처리방침(`js/legal.js`) 제1조·제4조·제5조에 적은 내용을 코드로 실행하는 부분입니다. 방침 문구와 이 문서의 규칙은 같아야 합니다. 한쪽을 바꾸면 다른 쪽도 바꾸세요.

## 1. 회원 탈퇴

- 화면: 마이페이지(로그인 상태) 맨 아래 **회원 탈퇴** → 확인 창 → **탈퇴하기**
- API: `POST /api/auth?action=withdraw`, 본문 `{ "confirm": "탈퇴" }`, `Content-Type: application/json` 필수 (자세한 응답은 AUTH.md)
- 한 트랜잭션에서 삭제: 회원↔예약 연결(`member_orders`), 그 회원의 모든 세션(`auth_sessions`, 다른 기기 포함), 그 회원의 휴대폰·이메일로 요청된 인증 기록(`auth_challenges`), 회원 행(`members`: 휴대폰·이메일·카카오 회원번호·이름·마케팅 동의·가입/로그인 일시)
- 남기는 것: 예약(`orders`) 행. 법정 보존 대상이라 지우지 않고 회원과의 연결만 끊습니다. 예약번호 + 휴대폰 번호로 조회는 계속 됩니다(1년 뒤 분리 보관 전까지).
- 탈퇴 표시 컬럼(`withdrawn_at`)은 두지 않았습니다. 회원 행을 바로 지우기 때문에 남길 정보가 없고, 같은 번호로 다시 로그인하면 새 회원이 됩니다.
- 브라우저에 저장된 비회원 예약번호(localStorage `bakery-my-orders`)는 건드리지 않습니다.
- 카카오 "연결 끊기"(카카오 쪽 앱 연결 해제)는 하지 않습니다. 카카오 토큰을 저장하지 않기 때문입니다. 이용자는 카카오 계정 설정에서 직접 연결을 끊을 수 있습니다.

## 2. 자동 파기 규칙

매일 1회 `api/purge.js` 가 실행합니다 (로직: `api/_lib/retention.js`). "예약일"은 `orders.created_at`, "결제일"은 `orders.approved_at` 입니다.

| 대상 | 기준 | 처리 |
|---|---|---|
| 인증 요청 기록 `auth_challenges` | 요청 후 24시간 경과 | 삭제 |
| 로그인 세션 `auth_sessions` | 만료됐거나(30일) 로그아웃 등으로 폐기됨 | 삭제 |
| 결제되지 않은 예약 (상태 `결제 대기`·`결제 실패`·`취소` 이면서 결제키·승인 시각 없음) | 예약일로부터 1년 경과 | 행 삭제 (회원 연결은 외래키로 함께 삭제) |
| 그 밖의 예약 (결제 완료, 결제 후 취소·환불, `승인 중` 등 결제 여부가 불확실한 것 포함) | 예약일로부터 1년 경과 | **분리 보관**: `archived_at` 기록, `birth_date`·`marketing` 삭제, 회원 연결 삭제 |
| 분리 보관한 예약 | 결제일(없으면 예약일)로부터 5년 경과 | 행 삭제 |
| 회원 (`members`, 마케팅 동의 포함) | 시간 기준 없음 | 탈퇴할 때만 삭제 |

- 기준 시각을 "지나야" 처리합니다 (정확히 1년이 된 순간은 아직 유지).
- 분리 보관된 예약에 남는 항목: 예약번호, 이름, 휴대폰 번호, 상품·수량·금액·가격 유형(특별가 여부), 픽업 날짜·시간, 상태, 결제키·결제수단·승인 시각, 생성 시각. 생년월일·마케팅 동의는 없습니다.
- 분리 보관된 예약은 예약 조회(`/api/lookup`), 완료 화면·비회원 목록(`/api/order-status`), 마이페이지(`my-orders`), 예약 연결(`link-order`), 내보내기(`scripts/export-preorders.js`)에서 **없는 예약과 똑같이** 처리됩니다. 관리자 환불 API(`/api/payments/cancel`, 관리자 로그인 필요)는 분리 보관된 예약도 예약번호로 환불 시도는 가능합니다(토스 쪽 환불 기한이 지나 실제로는 실패합니다).
- 서버의 관리자 예약 목록(`admin-orders`, ADMIN.md)과 관리자 상태 변경은 분리 보관된 예약을 빼고 보여 줍니다(`archived_at IS NULL`). 관리자 화면에도 생년월일·마케팅 동의·결제키는 보내지 않습니다.
- 관리자 로그인 시도 기록(`admin_login_attempts`, IP 는 해시)은 하루, 끝난 관리자 세션(`admin_sessions`)은 만료·로그아웃 즉시 정리 대상이며, 관리자가 로그인할 때 함께 지웁니다 (`scripts/schema-admin.sql`).
- 3년(소비자 불만·분쟁 기록), 6개월(표시·광고 기록): 이 기록을 저장하는 테이블이 없어서 자동 처리하지 않습니다. 고객센터에서 따로 기록한다면 그 기록은 수동으로 관리해야 합니다.

### 1인 한도와의 관계

`api/_lib/orders.js` 의 1인 한도(상품별 1개)는 이제 **픽업 연도(캠페인)마다** 셉니다(`left(pickup_date, 4) = 올해`). 같은 해 안에서는 예전과 똑같이 셉니다. 지난해 예약(분리 보관 여부와 관계없이)은 올해 구매를 막지 않습니다. 분리 보관은 예약 후 1년이 지나야 일어나므로 분리 보관된 예약은 항상 지난 연도 예약이고, 따라서 `archived_at` 컬럼이 없어도 이 규칙은 동작합니다.

## 3. 일정과 배포 준비 (사장님이 할 일)

1. **SQL 적용**: Vercel 대시보드 → Storage → Postgres → Query 탭(또는 `psql`)에서 `scripts/schema-retention.sql` 내용을 한 번 실행합니다. 순서는 `schema.sql` → `schema-auth.sql` → `schema-retention.sql`. 여러 번 실행해도 안전합니다(`if not exists`). 적용 전에도 사이트(예약·조회·로그인·탈퇴)는 그대로 동작하지만, 자동 파기는 분리 보관 단계에서 멈추고 오류(`42703`, 안내 포함)를 돌려줍니다.
2. **`CRON_SECRET` 환경변수**: Vercel 프로젝트 → Settings → Environment Variables 에 Production 으로 등록합니다. 16자 이상 임의 값. 만들기: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Vercel 은 이 값이 있으면 Cron 호출에 `Authorization: Bearer <CRON_SECRET>` 헤더를 자동으로 붙입니다. 값이 없거나 짧으면 `/api/purge` 는 아무것도 하지 않고 503 을 돌려줍니다.
3. **재배포**: `vercel.json` 의 `crons` 는 배포할 때 등록됩니다. 일정: `0 18 * * *` (UTC 18:00 = 한국 시간 새벽 3시). Vercel Hobby 요금제는 Cron 을 하루 1번까지 허용하고 실행 시각이 그 1시간 안에서 달라질 수 있습니다(Pro 는 정확한 시각). Cron 은 Production 배포에서만 돕니다.
4. 확인: Vercel 대시보드 → Settings → Cron Jobs 에서 `/api/purge` 가 보이는지, 로그(Logs)에 `[purge] purge challenges=… sessions=…` 줄이 매일 남는지 봅니다.

환경변수 값은 Vercel(로컬은 `.env.local`)에만 넣고 코드·문서·채팅에 적지 않습니다.

## 4. 미리보기(dry-run)와 수동 실행

- 운영 미리보기: `curl -H "Authorization: Bearer <CRON_SECRET>" "https://<도메인>/api/purge?dry=1"` → 단계별 대상 건수만 돌려주고 아무것도 바꾸지 않습니다.
- 운영 즉시 실행: 같은 요청에서 `?dry=1` 을 빼면 실제로 처리합니다 (Cron 과 같음).
- 로컬/수동 도구: `node scripts/purge-retention.js` → 기본이 미리보기(READ ONLY 트랜잭션, count 만). 실제 처리는 `--apply`. 옵션 `--batch=500`, `--max-batches=10`. 연결 주소는 `POSTGRES_URL`(없으면 `.env.local`).

응답 예 (`?dry=1`):
```json
{ "ok": true, "dryRun": true, "now": "...", "cutoffs": { "challenges": "...", "sessions": "...", "oneYear": "...", "fiveYears": "..." },
  "counts": { "challenges": 12, "sessions": 3, "unpaidOrders": 0, "archivedOrders": 0, "expiredArchivedOrders": 0 } }
```
`more: { 단계: true }` 가 있으면 한 번에 다 못 해서 다음 실행에서 이어서 처리한다는 뜻입니다.

## 5. 안전장치

- 각 단계는 따로 트랜잭션이고, 한 배치 500건, 단계당 최대 10배치(5,000건)까지만 처리합니다. 앞 단계가 실패하면 뒤 단계는 다음 날로 미룹니다.
- 결제 여부가 확실히 "없음"인 예약만 1년에 삭제합니다. 알 수 없는 상태나 결제키가 있는 예약은 5년 보존 쪽으로 분류합니다.
- 로그·응답에는 단계별 건수만 남기고 이름·번호·예약번호를 남기지 않습니다.
- `/api/purge` 인증은 상수 시간 비교, 헤더가 정확히 `Bearer <CRON_SECRET>` 이어야 합니다.
- 데이터베이스 업체의 자동 백업(시점 복구)에는 삭제된 데이터가 그 업체의 백업 보관 기간 동안 남을 수 있습니다. 보관 기간은 DB 업체 설정에서 확인하세요.

## 테스트

로컬 테스트는 실제 DB 없이 가짜 DB로 돌렸습니다 (경계: 1년 하루 전/후, 5년 하루 전/후, 24시간, 세션 만료/폐기, 미결제 삭제, 배치 한도, 미리보기 무변경, 권한 401/503, 탈퇴 트랜잭션 롤백, 분리 보관 숨김, 1인 한도). 실제 Postgres 에서의 실행은 아직 확인하지 않았습니다. 처음에는 `?dry=1` 로 건수를 먼저 확인하세요.
