# 합정 베이커리 크리스마스 케이크 사전예약 MVP

기획서(기획서.md) 기준의 프로토타입입니다. 정적 페이지(`index.html`) + Vercel 서버리스 API(`api/`)로 구성되며, 이미지는 `images/` 폴더에 있습니다.

## 구조
```
index.html            진입점 (토스 결제창 SDK 로드)
css/style.css
js/config.js          설정 (상품, 할인, 픽업, 토스 클라이언트 키). 관리자 비밀번호는 여기 없고 서버 환경변수로만 (ADMIN.md)
js/pricing.js         가격·할인 계산 (브라우저와 서버가 같이 씀)
js/utils.js           DOM·포맷 유틸
js/store.js           localStorage (관리자 판매 중지 설정 등)
js/views.js           화면 템플릿
js/app.js             라우팅, 예약·결제 흐름, 이벤트
api/orders.js         POST  예약 생성 (금액 계산·재고 확인은 서버)
api/payments/confirm.js  GET  토스 successUrl 처리 → 승인 → 완료 화면
api/payments/cancel.js   POST 관리자 전액 취소·환불 (관리자 로그인 세션 필요, ADMIN.md)
api/auth.js           회원 로그인(AUTH.md) + 관리자 로그인·예약 목록·상태 변경 (?action=admin-*, ADMIN.md)
api/order-status.js   GET   완료 화면용 주문 상태
api/lookup.js         POST  예약 조회 (예약번호 + 휴대폰)
api/purge.js          GET   보유 기간 지난 개인정보 자동 정리 (Vercel Cron 매일 1회, CRON_SECRET 필요, RETENTION.md)
api/_lib/             공용 로직 (orders, toss, db, http, shared)
```

## 로컬 실행
- 정적 화면만 보려면 `index.html`을 브라우저로 엽니다. 다만 예약·결제·조회는 `/api/*`가 필요하므로 동작하지 않습니다.
- API까지 확인하려면 Vercel CLI로 `vercel dev`를 실행합니다.

## 환경변수 (절대 코드·README·채팅에 넣지 않습니다)
| 이름 | 용도 | 위치 |
|---|---|---|
| `TOSS_SECRET_KEY` | 토스 승인·취소 API 인증 (`test_sk_...` 또는 `live_sk_...`) | Vercel 환경변수, 로컬은 `.env.local` |
| `ADMIN_PASSWORD_HASH` 또는 `ADMIN_PASSWORD` | 관리자 로그인 비밀번호 (해시 권장, 평문은 12자 이상). 없으면 관리자 로그인이 꺼집니다 (ADMIN.md) | 〃 |
| `AUTH_SECRET` | 회원·관리자 세션 해시. 운영 32자 이상 (AUTH.md) | 〃 |
| `CRON_SECRET` | 자동 파기(`/api/purge`) Cron 인증. 16자 이상. Vercel 이 Cron 호출에 자동으로 붙입니다 (RETENTION.md) | 〃 |

클라이언트 키(`test_ck_...`)는 `js/config.js`의 `tossClientKey`에 넣습니다. 공개돼도 되는 키이지만, 테스트 키 값을 커밋하기 전에 본인이 발급한 키인지 확인하세요.

`.env.local`과 `.env*`는 `.gitignore`에 넣어 커밋하지 않습니다.

## 결제 흐름
1. 고객이 "결제하기"를 누르면 `POST /api/orders`가 호출됩니다. 서버가 금액·재고·1인 한도를 검증하고 `결제 대기` 주문을 만듭니다. 이 주문은 15분 동안 수량을 잡아 둡니다.
2. 브라우저가 토스 결제창(카드, `TossPayments(clientKey).requestPayment`)을 엽니다. 금액은 서버가 돌려준 값을 씁니다.
3. 결제가 끝나면 토스가 `/api/payments/confirm?paymentKey&orderId&amount`로 돌려보냅니다. 서버는 다음을 확인합니다.
   - 주문이 존재하고 결제 대기 상태인지, 15분이 지나지 않았는지
   - 금액이 주문 금액과 같은지 (다르면 토스를 호출하지 않음)
   - 토스 승인 응답의 금액이 주문 금액과 같은지 (다르면 자동 취소)
4. 승인되면 주문을 `예약 접수`로 바꾸고 완료 화면(`#/done/예약번호`)으로 보냅니다.
5. 같은 주문을 다시 승인 요청하면 토스를 다시 부르지 않고 완료 화면으로 보냅니다(멱등).

토스 요청에는 `Idempotency-Key`를 붙입니다 (`confirm-{orderId}`, 취소는 `cancel-{orderId}`).

## 현재 한계 (실서비스 전 필수 작업)
- **주문 저장소가 메모리입니다** (`api/_lib/db.js`). Vercel 서버리스 인스턴스가 바뀌거나 재시작되면 주문이 사라집니다. DB(Vercel Postgres, Supabase 등)로 교체해야 합니다.
- **토스 승인 응답을 받기 전에 서버가 죽으면** 토스에는 승인됐는데 주문은 `결제 실패`로 남을 수 있습니다. 토스 결제 조회 API로 대사하는 작업이 필요합니다. 웹훅 처리도 아직 없습니다.
- 관리자 화면은 서버 인증(ADMIN.md)과 서버 예약 목록을 씁니다. 단, **판매 중지 버튼은 아직 이 기기(localStorage)에만 저장**되어 고객 화면·서버 주문 접수에는 반영되지 않습니다.
- 예전 `ADMIN_API_KEY`(`x-admin-key` 헤더)는 더 이상 쓰지 않습니다. 환불은 관리자 로그인 세션으로만 됩니다.
- 할인 판정은 서버 시간 기준입니다. 단, 예약 오픈일(`promo.start`)은 확정되지 않은 placeholder입니다.
- 1인 한도는 휴대폰 번호 기준입니다. 번호를 바꾸면 우회할 수 있습니다.
- 특별가(화이트 스완 240,000원)는 고객이 체크하는 방식이며, 서버는 체크값을 그대로 믿고 금액을 계산합니다. 본인 확인이 필요하면 별도 작업이 필요합니다.
- 결제 취소·환불 정책, 알림(SMS 등), 예약 변경은 미구현입니다.

## 결정 필요 항목 (placeholder 값)
- 토스 클라이언트 키 (`js/config.js`의 `tossClientKey`)
- 예약 오픈일 (`promo.start`, 2026-12-01 가정)
- 원 단위 반올림, 할인 중복 정책 (현재 원 단위 반올림)
- 결제 방식 (현재 카드 결제창), 취소·환불 정책
- 개인정보 동의 문구, 상품 설명
- 수량 제한: 시간대별 수용량과 1회 최대 수량 제한은 없앴고, 상품별 1인 1개 제한만 남아 있습니다. 픽업 장소 (결정 필요)


## 12월 크리스마스 케이크 한시 판매
이 사이트는 원래 크리스마스 케이크 3종(A·B·C)만 파는 사전예약 사이트라서 상품을 새로 추가하지 않았습니다. 12월 한시 판매 기간(campaign)만 추가했습니다.

### 바뀐 것
- `js/config.js`: `campaign`(시작·종료일, 제목, 마감 문구) 설정 추가. 기본값은 올해 12월 1일 00:00 ~ 12월 31일 23:59:59 (한국 시간).
- `js/pricing.js`: `campaignState()` 추가 (`before` / `open` / `closed`).
- `js/views.js`: 판매 기간 중에는 홈 상단에 "12월 한정 판매" 히어로와 주문 마감 문구를 보여 줍니다. 기간 밖에서는 이 배너, 20% 할인 배너, "예약하기" 버튼을 숨기고 오픈 예정·마감 안내만 보여 줍니다. `#/reserve/CAKE_A`처럼 주소로 직접 들어와도 화면에서는 막습니다.
- `css/style.css`: 히어로 스타일.

### 사장님이 바꿔야 할 placeholder
- 주문 마감일: 기본은 12월 31일입니다. 고객 화면에 "(마감일 결정 필요)"가 같이 표시되므로, 확정 후 `campaign.deadlineNote`를 `''`로 비웁니다.
- `campaign.title` 문구, 상품명·가격·설명(`products`), 이미지(`images/`)
- 기존 placeholder: 픽업 날짜(`pickupDates`, 2026-12-15~24 고정), 프로모션 기간(`promo.start`/`promo.end`), 토스 클라이언트 키

### 기간 바꾸는 법
`js/config.js`의 `campaign.start` / `campaign.end`를 ISO 형식으로 수정합니다. 예: `'2026-12-05T00:00:00+09:00'`. 코드를 고치지 않고 기본값(올해 12월)을 쓰면 해마다 자동으로 그 해 12월이 됩니다.

### 주의
기간 제한은 화면에서만 적용됩니다. 서버(`api/orders.js`)는 기간을 검사하지 않으므로 API를 직접 호출하면 기간 밖에도 주문이 접수됩니다. 서버에서도 막으려면 `api/_lib/orders.js`의 `createPendingOrder`에서 `campaignState()`를 확인하는 작업이 추가로 필요합니다.