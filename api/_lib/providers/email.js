// 이메일 발송 어댑터. 실제 발송 서비스는 아직 연결하지 않았습니다.
//
// 환경변수 AUTH_EMAIL_PROVIDER
//   test (기본) : 아무것도 보내지 않습니다. 운영(VERCEL_ENV=production)에서는 꺼집니다.
//   none        : 이메일 발송을 끕니다. email/start 가 503을 돌려줍니다.
//
// ── 실제 발송 서비스를 연결할 때 (사장님이 발송 계정·보내는 주소를 만든 뒤) ──────
// 1) 서비스 문서에 맞춰 아래 형태의 함수를 하나 만듭니다.
//      async function send({ to, subject, text }) { ... }
//        to      : 소문자로 정리된 받는 주소
//        subject : 제목,  text : 본문 (인증번호 포함, 링크 없음)
//      성공하면 아무것도 돌려주지 않고, 실패하면 Error를 throw 합니다.
//      주소·본문·서비스 응답 본문을 console 에 찍지 마세요.
// 2) PROVIDERS 에 live: true 로 등록하고, 키·보내는 주소는 환경변수에서만 읽습니다.
//      PROVIDERS.mymailer = {
//        live: true,
//        async send({ to, subject, text }) {
//          // const key = process.env.MYMAILER_API_KEY;
//          // const res = await fetch('<서비스 문서의 발송 주소>', { method: 'POST', ... });
//          // if (!res.ok) throw new Error('email send failed: ' + res.status);
//        },
//      };
// 3) Vercel 환경변수 AUTH_EMAIL_PROVIDER=mymailer 로 바꿉니다.
// ─────────────────────────────────────────────────────────────────────────────

const PROVIDERS = {
  test: {
    live: false,
    async send() {
      // 테스트 모드: 실제로 보내지 않습니다.
    },
  },
};

const isProduction = () => process.env.VERCEL_ENV === 'production';

function resolveEmail() {
  const name = String(process.env.AUTH_EMAIL_PROVIDER || 'test').trim().toLowerCase();
  if (name === 'none') return null;
  const p = PROVIDERS[name];
  if (!p) return null;
  if (!p.live && isProduction()) return null;
  return { name, isTest: !p.live, send: p.send };
}

module.exports = { resolveEmail, PROVIDERS };
