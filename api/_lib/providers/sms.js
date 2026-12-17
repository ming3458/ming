// 문자(SMS) 발송 어댑터. 실제 업체는 아직 연결하지 않았습니다.
//
// 환경변수 AUTH_SMS_PROVIDER
//   test (기본) : 아무것도 보내지 않습니다. 운영(VERCEL_ENV=production)에서는 꺼집니다.
//   none        : 문자 발송을 끕니다. phone/start 가 503을 돌려줍니다.
//
// ── 실제 업체를 연결할 때 (사장님이 업체 계정을 만든 뒤) ──────────────────────
// 1) 업체 문서에 맞춰 아래 형태의 함수를 하나 만듭니다.
//      async function send({ to, text }) { ... }
//        to   : 숫자만 있는 휴대폰 번호 (예: '01012345678')
//        text : 보낼 문자 내용 (인증번호 포함)
//      성공하면 아무것도 돌려주지 않고, 실패하면 Error를 throw 합니다.
//      번호·내용·업체 응답 본문을 console 에 찍지 마세요.
// 2) PROVIDERS 에 live: true 로 등록하고, 업체 키는 환경변수에서만 읽습니다.
//      PROVIDERS.myvendor = {
//        live: true,
//        async send({ to, text }) {
//          // const key = process.env.MYVENDOR_API_KEY;  // 키는 코드에 넣지 않습니다
//          // const res = await fetch('<업체 문서의 발송 주소>', { method: 'POST', ... });
//          // if (!res.ok) throw new Error('sms send failed: ' + res.status);
//        },
//      };
// 3) Vercel 환경변수 AUTH_SMS_PROVIDER=myvendor 로 바꿉니다.
// ─────────────────────────────────────────────────────────────────────────────

const PROVIDERS = {
  test: {
    live: false,
    async send() {
      // 테스트 모드: 실제로 보내지 않습니다. 인증번호 출력은 api/auth.js 가 개발 환경에서만 합니다.
    },
  },
};

const isProduction = () => process.env.VERCEL_ENV === 'production';

// 지금 쓸 수 있는 발송 수단. 쓸 수 없으면 null (→ 503).
function resolveSms() {
  const name = String(process.env.AUTH_SMS_PROVIDER || 'test').trim().toLowerCase();
  if (name === 'none') return null;
  const p = PROVIDERS[name];
  if (!p) return null;
  if (!p.live && isProduction()) return null; // 운영에서는 test 업체를 절대 쓰지 않습니다
  return { name, isTest: !p.live, send: p.send };
}

module.exports = { resolveSms, PROVIDERS };
