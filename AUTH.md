# 회원 로그인 (백엔드)

회원은 세 가지 방법으로 로그인할 수 있습니다. 비회원은 지금처럼 기기에 저장한 예약번호로 조회합니다.

1. 휴대폰 번호 + 인증번호(6자리)
2. 이메일 + 인증번호(6자리, 링크 방식 아님)
3. 카카오 로그인

실제 문자·이메일 발송은 **아직 연결하지 않았습니다.** 기본값은 테스트 모드이며, 운영(`VERCEL_ENV=production`)에서는 발송 업체를 연결하기 전까지 자동으로 꺼집니다(503). 로그인 화면은 다음 단계에서 붙입니다.

## 파일

| 파일 | 내용 |
|---|---|
| `api/auth.js` | 로그인 API 하나. `?action=...` 으로 나눕니다 (Vercel Hobby 함수 12개 제한 때문에 하나로 묶음) |
| `api/_lib/auth.js` | 인증번호·해시·세션·쿠키·요청 제한·회원 생성/연결 |
| `api/_lib/providers/sms.js` | 문자 발송 어댑터 (지금은 `test` / `none`) |
| `api/_lib/providers/email.js` | 이메일 발송 어댑터 (지금은 `test` / `none`) |
| `api/_lib/providers/kakao.js` | 카카오 OAuth (토큰 교환, 사용자 정보 조회) |
| `scripts/schema-auth.sql` | 회원 테이블 4개 (추가 전용, 기존 `orders` 는 그대로) |

API 함수 파일 수: `api/` 아래 7개 (auth, lookup, order-status, orders, payments/cancel, payments/confirm, purge). `_lib` 은 함수로 세지 않습니다. 회원 탈퇴·자동 파기는 RETENTION.md 를 보세요.

관리자 로그인도 같은 `api/auth.js` 의 `admin-*` 동작으로 처리하지만 회원과 **쿠키·세션·테이블이 모두 따로**입니다 (`atelier_admin`, `admin_sessions`, `admin_login_attempts`, 로직은 `api/_lib/admin.js`). 자세한 내용은 ADMIN.md.

## 환경변수

| 이름 | 필수 | 설명 |
|---|---|---|
| `AUTH_SECRET` | 운영 필수 | 인증번호·세션·IP 해시와 카카오 state 서명에 쓰는 비밀값. **운영에서는 32자 이상**이어야 하며, 없거나 짧으면 모든 로그인 API가 503입니다. 개발 환경에서 없으면 `DEV_ONLY_INSECURE_AUTH_SECRET` 임시 값을 쓰고 경고를 한 번 출력합니다. 만들기: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. 바꾸면 기존 로그인과 발송 중인 인증번호가 모두 무효가 됩니다. |
| `AUTH_TEST_MODE` | 선택 | `1` 이고 운영이 아닐 때만 `*/start` 응답에 `testCode`(인증번호)를 넣어 줍니다. 화면 개발용. 운영에서는 값과 상관없이 절대 넣지 않습니다. |
| `AUTH_SMS_PROVIDER` | 선택 | `test`(기본) 또는 `none`. `test`: 실제로 보내지 않고, 운영이 아닐 때만 서버 로그에 인증번호를 남김(번호는 `010-****-1234` 로 가림). 운영에서는 `test`·`none` 모두 503 "문자 발송이 아직 연결되지 않았습니다." |
| `AUTH_EMAIL_PROVIDER` | 선택 | `test`(기본) 또는 `none`. 동작은 위와 같고, 운영에서는 503 "이메일 발송이 아직 연결되지 않았습니다." |
| `KAKAO_REST_API_KEY` | 카카오 필수 | 카카오 개발자 콘솔의 REST API 키. 없으면 `kakao/url` 이 503 "카카오 로그인 설정이 필요합니다." |
| `KAKAO_REDIRECT_URI` | 카카오 필수 | 카카오 콘솔에 등록한 Redirect URI와 **완전히 같은 값**. 권장: `https://<도메인>/api/auth` (로컬: `http://localhost:3000/api/auth`). action 없이 `code`·`state` 가 붙어 돌아오면 자동으로 `kakao/callback` 으로 처리합니다. `https://<도메인>/api/auth?action=kakao/callback` 형태도 동작합니다. |
| `KAKAO_CLIENT_SECRET` | 선택 | 카카오 콘솔에서 Client Secret 을 '사용'으로 켠 경우에만 넣습니다. |

`VERCEL_ENV` 는 Vercel 이 자동으로 넣습니다(`production` / `preview` / `development`). 운영 판단은 이 값이 `production` 인지로만 합니다. **Preview 배포에 `AUTH_TEST_MODE=1` 을 넣으면 그 주소에서는 인증번호가 응답에 보이므로**, Preview 를 외부에 공유할 때는 넣지 마세요.

모든 값은 Vercel 환경변수(로컬은 `.env.local`)에만 넣고 코드·README·채팅에 적지 않습니다.

## DB 적용

1. `scripts/schema.sql` 이 이미 적용되어 있어야 합니다 (`member_orders` 가 `orders(id)` 를 참조).
2. Vercel 대시보드 → Storage → Postgres → Query 탭(또는 `psql`)에서 `scripts/schema-auth.sql` 내용을 한 번 실행합니다. `if not exists` 라서 여러 번 실행해도 안전하고, 기존 테이블은 바꾸지 않습니다.
3. 만들어지는 테이블: `members`, `member_orders`, `auth_challenges`, `auth_sessions`.
4. 오래된 인증번호·세션은 매일 자동으로 정리됩니다 (`scripts/schema-retention.sql` 적용 + `CRON_SECRET` 설정 필요, RETENTION.md).

## 테스트 모드로 확인하기 (로컬)

`.env.local` 예시 (값은 본인이 만든 것):
```
AUTH_SECRET=<위 명령으로 만든 값>
AUTH_TEST_MODE=1
AUTH_SMS_PROVIDER=test
AUTH_EMAIL_PROVIDER=test
```
`node scripts/dev-server.js` 실행 후 `POST /api/auth?action=phone/start` 를 부르면 문자는 가지 않고, 응답의 `testCode` 와 서버 콘솔(`[auth:test] phone 010-****-5678 인증번호 123456`)로 번호를 확인할 수 있습니다.

## 운영 전환에 사장님이 준비할 것

1. **`AUTH_SECRET`**: 32자 이상 임의 값 (위 명령), Vercel Production 환경변수에 등록.
2. **문자 발송 업체 계정**: 발신번호 사전 등록이 필요합니다. 계정이 준비되면 `api/_lib/providers/sms.js` 의 안내 주석대로 `send({ to, text })` 함수를 하나 추가하고 `AUTH_SMS_PROVIDER` 를 그 이름으로 바꿉니다. (업체 API 는 아직 넣지 않았습니다.)
3. **이메일 발송 수단**: 발송 서비스 계정과 보내는 주소(도메인 인증 포함). `api/_lib/providers/email.js` 에 `send({ to, subject, text })` 를 추가하고 `AUTH_EMAIL_PROVIDER` 변경.
4. **카카오 개발자 앱**: developers.kakao.com 에서 앱 생성 → 카카오 로그인 활성화 → Redirect URI 에 `https://<운영 도메인>/api/auth` 등록 → 동의 항목은 **닉네임**(선택: 카카오계정 이메일)만 → REST API 키를 `KAKAO_REST_API_KEY`, 같은 Redirect URI 를 `KAKAO_REDIRECT_URI` 에 등록. Client Secret 을 켰다면 `KAKAO_CLIENT_SECRET` 도.
5. `scripts/schema-auth.sql` 실행.
6. 개인정보 처리방침에 회원 정보(휴대폰·이메일·카카오 회원번호·닉네임, 보관 기간) 추가.

## 보안 메모

- 인증번호: `crypto.randomInt` 6자리, 5분 유효, **틀리면 5회까지**(5번째에 잠김), 새로 받으면 이전 번호는 즉시 무효, 한 번 쓰면 끝.
- 발송 제한: 같은 번호/주소 **1시간 5회**, 같은 IP **1시간 20회** (DB `auth_challenges` 기준이라 서버리스 인스턴스가 여러 개여도 적용).
- 저장: 인증번호·대상(번호/주소)·IP·세션 토큰은 모두 `AUTH_SECRET` HMAC-SHA256 해시로만 저장합니다. 비교는 상수 시간 비교.
- 세션 쿠키 `atelier_session`: `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000(30일)`, 운영(또는 https)에서는 `Secure`. 로그인할 때마다 이전 세션은 폐기하고 새 토큰을 발급합니다. 로그아웃은 DB 에서 세션을 폐기합니다.
- POST 는 `Origin` 헤더가 있으면 같은 호스트인지 확인합니다(다른 사이트 요청 403).
- 카카오: `state` 는 서명 + 10분 만료 + 브라우저 쿠키(`atelier_kakao_state`)의 nonce 와 일치해야 통과합니다(CSRF 방지). 카카오 토큰은 사용자 정보 조회에만 쓰고 저장하지 않습니다. 카카오가 "유효하고 인증된" 이메일이라고 준 경우에만, 다른 회원이 쓰지 않는 이메일일 때 저장합니다.
- 발송(start) 응답은 회원 여부와 관계없이 같습니다(회원 존재 여부 노출 없음).
- 로그: 운영 경로에서는 번호·이메일·인증번호·토큰·시크릿을 남기지 않습니다. 오류도 종류(코드/이름)만 남깁니다. 개발 환경에서만 테스트 인증번호를 가린 번호와 함께 출력합니다.
- 주문 연결(`link-order`)은 예약번호만으로는 절대 되지 않고, 그 주문의 휴대폰 번호와 일치해야 합니다. 한 주문은 한 회원에게만 연결됩니다.

## API (프런트 연결용)

모든 요청: `/api/auth?action=<이름>`. POST 본문은 JSON (`Content-Type: application/json`). 쿠키를 쓰므로 같은 도메인에서 `fetch` 하면 됩니다(기본 `credentials: 'same-origin'`).
오류 응답 공통 형식: `{ "error": "한국어 메시지", "code": "기계용 코드" }` (+ 필요 시 `remaining`).

공통 오류: `400 bad_request`(JSON 아님), `404 unknown_action`, `405 method_not_allowed`, `403 forbidden`(다른 사이트), `503 auth_not_configured`(운영에 AUTH_SECRET 없음), `500 server_error`.

### POST `phone/start`
요청 `{ "phone": "010-1234-5678" }` (하이픈 있어도 됨)
- 200 `{ "ok": true, "expiresIn": 300 }` — 테스트 모드(`AUTH_TEST_MODE=1`, 운영 아님)면 `"testCode": "123456"` 추가
- 400 `invalid_input` "휴대폰 번호를 확인해 주세요."
- 429 `too_many_sends` "인증번호 요청이 너무 많습니다. 1시간 뒤 다시 시도해 주세요." / "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."
- 502 `send_failed` "인증번호를 보내지 못했습니다. 잠시 후 다시 시도해 주세요."
- 503 `provider_unavailable` "문자 발송이 아직 연결되지 않았습니다."

### POST `phone/verify`
요청 `{ "phone": "01012345678", "code": "123456", "displayName": "수아"(선택, 최대 20자), "marketing": true(선택) }`
- 200 `{ "ok": true, "isNew": true, "linked": false, "member": { ...회원 } }` + 세션 쿠키 설정
  - `isNew`: 이번에 새로 가입됨 (화면에서 이름 입력·환영 문구 등에 사용)
  - `linked`: 이미 로그인한 상태에서 이 번호를 지금 계정에 연결함
  - `displayName`·`marketing` 은 **새 회원을 만들 때만** 저장됩니다.
- 400 `invalid_input` "인증번호 6자리를 입력해 주세요." / 휴대폰 형식 오류
- 400 `wrong_code` "인증번호가 올바르지 않습니다. (남은 횟수 N회)" + `"remaining": N`
- 400 `code_expired` "인증번호가 만료되었거나 요청되지 않았습니다. 인증번호를 다시 받아 주세요."
- 429 `too_many_attempts` "입력 횟수를 초과했습니다. 인증번호를 다시 받아 주세요."

### POST `email/start`
요청 `{ "email": "me@example.com" }` (대소문자·앞뒤 공백 정리)
- 응답은 `phone/start` 와 같음. 오류 문구: 400 "이메일 주소를 확인해 주세요.", 503 "이메일 발송이 아직 연결되지 않았습니다."

### POST `email/verify`
요청 `{ "email": "me@example.com", "code": "123456", "displayName"?, "marketing"? }`
- 응답은 `phone/verify` 와 같음.

### GET `kakao/url`
- 200 `{ "url": "https://kauth.kakao.com/oauth/authorize?..." }` + state 쿠키 설정 → 화면에서 `location.href = url`
- `&redirect=1` 을 붙이면 JSON 대신 바로 302 로 카카오에 보냅니다 (`<a href="/api/auth?action=kakao/url&redirect=1">` 로도 가능)
- 503 `provider_unavailable` "카카오 로그인 설정이 필요합니다."

### GET `kakao/callback` (카카오가 브라우저를 보내는 주소, 화면에서 직접 부르지 않음)
- 성공: 세션 쿠키 설정 후 302 → `/#/my`
- 실패: 302 → `/#/login?error=<사유>`
  - `kakao_state`: state 불일치·만료·쿠키 없음 (다시 시도 안내)
  - `kakao_cancel`: 사용자가 동의 화면에서 취소
  - `kakao`: 카카오 서버 통신 실패
  - `kakao_config`: 서버 설정 누락

### GET `me`
- 200 `{ "member": { ...회원 } }`
- 401 `unauthorized` "로그인이 필요합니다."

회원 객체 (번호·이메일은 가려서 내보냄):
```json
{
  "displayName": "수아",
  "phone": "010-****-5678",
  "email": "me***@example.com",
  "kakao": true,
  "marketing": false,
  "createdAt": "2026-12-17T03:00:00.000Z"
}
```
`phone`·`email` 은 연결되지 않았으면 `null`.

### POST `logout`
요청 본문 없음(`{}`)
- 200 `{ "ok": true }` + 세션 쿠키 삭제 (로그인 안 된 상태여도 200)

### GET `my-orders`
- 200 `{ "orders": [ 주문, ... ] }` (연결한 순서의 최신순, 최대 50개)
- 401 `unauthorized`

주문 객체는 `/api/order-status` 와 같은 공개 항목만 (휴대폰 번호·결제 키 없음):
```json
{ "id": "R...", "productName": "...", "qty": 1, "unitPrice": 50000, "unitDiscount": 0,
  "total": 50000, "pricingType": "normal", "pickupDate": "2026-12-24", "pickupSlot": "12:00", "status": "예약 접수" }
```

### POST `withdraw` (회원 탈퇴)
요청 `{ "confirm": "탈퇴" }` — `Content-Type: application/json` 이어야 합니다 (폼 전송 형태의 다른 사이트 요청 차단). 다른 사이트 Origin 이면 403 (공통).
- 200 `{ "ok": true }` + 세션 쿠키 삭제. 한 트랜잭션에서 회원 행, 그 회원의 모든 세션(다른 기기 포함), 그 회원의 휴대폰·이메일 인증 기록, 회원↔예약 연결을 삭제합니다. 예약(`orders`)은 법정 보존 대상이라 남깁니다.
- 400 `bad_request` "요청 형식이 올바르지 않습니다." (JSON 이 아님)
- 400 `confirm_required` "탈퇴 확인이 필요합니다." (`confirm` 이 정확히 `"탈퇴"` 가 아님, 아무것도 지우지 않음)
- 401 `unauthorized` + 세션 쿠키 삭제 (로그인 안 됨, 이미 탈퇴함 — 두 번 불러도 안전)
- 응답에는 다른 계정에 관한 정보가 없습니다. 서버 로그에는 지운 건수만 남깁니다.

### POST `link-order`
요청 `{ "orderId": "R...", "phone": "010-1234-5678" }` — 비회원 때 저장해 둔 예약번호를 회원 계정에 옮길 때 사용
- 200 `{ "ok": true, "order": { 주문 } }` (이미 내 계정에 연결돼 있어도 200)
- 400 `invalid_input` "예약번호를 확인해 주세요." / "휴대폰 번호를 확인해 주세요."
- 401 `unauthorized`
- 404 `not_found` "일치하는 예약이 없습니다." (예약번호가 없거나 휴대폰 번호가 다름 — 구분하지 않음)
- 409 `already_linked` "이미 다른 회원 계정에 연결된 예약입니다."

## 아직 하지 않은 것

- 실제 문자·이메일 발송 업체 연결, 실제 DB 에서의 실행 확인, 실제 카카오 앱과의 연동 확인
- 로그인 화면(프런트) 연결
- 회원 정보 수정(이름·마케팅 동의 변경). (회원 탈퇴는 `withdraw` 로 추가됨)
- `link-order` 시도 횟수 제한 (기존 `/api/lookup` 과 같은 수준의 노출)
