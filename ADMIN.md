# 관리자 로그인 (서버 인증)

관리자 화면(`#/admin`)의 비밀번호는 **서버에서만** 확인합니다. 브라우저 코드(`js/config.js` 등)에는 비밀번호가 없고, 화면은 서버에 "관리자 세션이 있는지"만 묻습니다. 예약 목록·상태 변경·환불은 모두 관리자 세션이 있어야 하는 서버 API 입니다.

## 1. 사장님이 할 일 (배포 전)

1. **SQL 적용**: Vercel 대시보드 → Storage → Postgres → Query 탭(또는 `psql`)에서 `scripts/schema-admin.sql` 을 한 번 실행합니다. 순서는 `schema.sql` → `schema-auth.sql` → `schema-retention.sql` → `schema-admin.sql`. 여러 번 실행해도 안전합니다(`if not exists`, 추가 전용). 적용 전에는 관리자 로그인이 503("관리자 로그인을 사용할 수 없습니다")이고, 고객 화면은 그대로 동작합니다.
2. **환경변수** (Vercel 프로젝트 → Settings → Environment Variables, Production. 로컬은 `.env.local`):

| 이름 | 필수 | 설명 |
|---|---|---|
| `ADMIN_PASSWORD_HASH` | 둘 중 하나 (권장) | 관리자 비밀번호의 scrypt 해시. 아래 명령으로 만듭니다. 이 값이 있으면 `ADMIN_PASSWORD` 는 무시합니다. 형식이 틀리면 관리자 로그인이 꺼집니다(평문으로 넘어가지 않음). |
| `ADMIN_PASSWORD` | 둘 중 하나 (간단) | 관리자 비밀번호 원문. **12자 이상**이어야 하며, 짧으면 관리자 로그인이 꺼집니다. |
| `AUTH_SECRET` | 필수 | 회원 로그인과 같은 값. 관리자 세션·IP 해시에 씁니다 (AUTH.md). 운영에서 없거나 32자보다 짧으면 관리자 로그인도 503 입니다. |

둘 다 없으면 관리자 로그인은 꺼집니다(503). **기본 비밀번호는 없습니다.** 예전 `ADMIN_API_KEY`(환불 API의 `x-admin-key` 헤더)는 더 이상 쓰지 않으니 Vercel 에 있다면 지워도 됩니다.

### 강한 비밀번호와 해시 만들기

무작위 비밀번호와 그 해시를 한 번에 만드는 명령 (권장. 비밀번호를 명령어 기록에 남기지 않습니다):

```
node -e "const c=require('crypto');const pw=c.randomBytes(18).toString('base64url');const s=c.randomBytes(16);const h=c.scryptSync(pw,s,32,{N:16384,r:8,p:1});console.log('PASSWORD: '+pw);console.log('ADMIN_PASSWORD_HASH=scrypt:16384:8:1:'+s.toString('base64url')+':'+h.toString('base64url'))"
```

- `PASSWORD:` 뒤의 값(24자)은 비밀번호 관리 앱에 저장하고, 관리자 화면에서 이 값으로 로그인합니다.
- `ADMIN_PASSWORD_HASH=` 뒤의 값 전체(`scrypt:` 로 시작)를 Vercel 환경변수 `ADMIN_PASSWORD_HASH` 에 넣습니다.

직접 정한 비밀번호를 해시로 바꾸려면 (마지막 따옴표 안에 비밀번호. 명령어 기록에 남으므로 실행 후 터미널 기록을 지우세요):

```
node -e "const c=require('crypto');const s=c.randomBytes(16);console.log(['scrypt',16384,8,1,s.toString('base64url'),c.scryptSync(process.argv[1],s,32,{N:16384,r:8,p:1}).toString('base64url')].join(':'))" "여기에-비밀번호"
```

`ADMIN_PASSWORD` 를 쓸 때도 12자 이상, 다른 곳에서 쓰지 않는 무작위 값을 권장합니다.

### 비밀번호 바꾸기 (교체)

1. 위 명령으로 새 비밀번호·해시를 만들고 Vercel 의 `ADMIN_PASSWORD_HASH`(또는 `ADMIN_PASSWORD`)를 새 값으로 바꿉니다.
2. **재배포**합니다 (Vercel 환경변수는 다음 배포부터 적용됩니다).
3. 설정 값이 바뀌면 기존 관리자 세션은 모두 자동으로 무효가 됩니다(다른 기기 포함). 새 비밀번호로 다시 로그인하세요.
4. 비밀번호가 새었다고 의심되면 바로 1~2를 하세요. `AUTH_SECRET` 을 바꾸면 관리자와 회원 로그인이 모두 풀립니다.

## 2. 동작

- 로그인: `POST /api/auth?action=admin-login`, 본문 `{ "password": "..." }`. 성공하면 쿠키 `atelier_admin` 발급 (`HttpOnly; SameSite=Strict; Path=/api; Max-Age=28800`(8시간), 운영·https 에서는 `Secure`). 회원 쿠키(`atelier_session`)와 별개입니다. 8시간이 지나면 다시 로그인합니다(연장 없음).
- 쿠키의 토큰 원문은 저장하지 않고 `AUTH_SECRET` HMAC 만 `admin_sessions` 에 저장합니다. 로그아웃(`admin-logout`)하면 DB 에서 폐기되고 쿠키도 지워집니다.
- 비밀번호 비교는 상수 시간 비교(`crypto.timingSafeEqual`)입니다. 해시는 scrypt(N=16384, r=8, p=1)입니다.
- 무차별 대입 방지: 같은 IP(해시)에서 **15분에 5번** 틀리면 15분 동안 잠깁니다(맞는 비밀번호도 거절). 모든 IP 합계로 **1시간에 100번** 틀리면 모두 잠깁니다(분산 공격 대비, 이때는 사장님도 최대 1시간 기다려야 합니다). 시도 기록(`admin_login_attempts`)에는 IP 원문 대신 HMAC 해시만 남고, 하루가 지나면 로그인할 때 지워집니다.
- CSRF: 상태를 바꾸는 관리자 요청(로그인·로그아웃·상태 변경·환불)은 같은 사이트 `Origin` 이어야 하고 `Content-Type: application/json` 이어야 합니다. 쿠키도 `SameSite=Strict` 입니다.
- 응답·로그에는 비밀번호·해시·토큰을 남기지 않습니다. 잘못된 비밀번호는 "비밀번호가 올바르지 않습니다."(401), 설정이 없으면 "관리자 로그인을 사용할 수 없습니다. 서버 설정을 확인해 주세요."(503)만 돌려줍니다.

## 3. 관리자 API (모두 관리자 세션 필요, 없으면 401 `admin_unauthorized`)

| 요청 | 내용 |
|---|---|
| `GET /api/auth?action=admin-session` | 200 `{ admin: true, expiresAt }` / 401 |
| `GET /api/auth?action=admin-orders&limit=50&offset=0` | 예약 목록(최신순, `limit` 최대 100) + 결제 완료 예약 합계. 1년이 지나 분리 보관된 예약(`archived_at`)은 빠집니다. 이름·휴대폰 번호 전체는 보이고, 생년월일·마케팅 동의·결제키는 보내지 않습니다. |
| `POST /api/auth?action=admin-order-status` | 본문 `{ orderId, status }`. 결제가 끝난 예약만, `예약 접수`·`준비 중`·`픽업 가능`·`픽업 완료` 사이에서만 바꿉니다. 취소·환불은 여기서 하지 않습니다. |
| `POST /api/payments/cancel` | 본문 `{ orderId, reason }`. 토스 전액 취소 후 `환불 완료`. `예약 접수`·`준비 중`·`픽업 가능` 이고 결제키가 있는 예약만(그 밖은 409). |
| `POST /api/auth?action=admin-login` / `admin-logout` | 위 1·2 참고 |

공통: 다른 사이트 `Origin` 403, JSON 이 아닌 POST 400, 설정·테이블 없음 503.

## 4. 관리자 화면

- `#/admin` 에 들어오면 서버에 세션을 묻고, 없으면 비밀번호 입력, 있으면 바로 예약 목록을 보여 줍니다. 비밀번호는 입력칸에서도 바로 지우고 어디에도 저장하지 않습니다.
- 요약(유효 예약 건수·예약 기준 금액·할인 총액)과 상품별 예약 수량은 서버의 결제 완료 예약 기준입니다.
- 예약 목록: 50건씩 이전/다음, 상태 선택(결제 완료 예약만), 환불 버튼(환불 가능한 예약만), 새로고침, 로그아웃.
- **판매 중지 버튼은 아직 서버로 옮기지 않았습니다.** 이 기기(브라우저 localStorage)에만 저장되고 고객 화면·서버 주문 접수에는 반영되지 않습니다(화면에도 그렇게 표시). 서버 판매 중지가 필요하면 별도 작업입니다.

## 5. 로컬에서 확인

`.env.local` 에 `ADMIN_PASSWORD=<12자 이상 테스트 값>` (또는 해시)와 `POSTGRES_URL` 을 넣고 `node scripts/dev-server.js` → `http://localhost:3000/#/admin`. 로컬(http)에서는 쿠키에 `Secure` 가 붙지 않습니다.
