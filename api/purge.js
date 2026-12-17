// GET /api/purge : 보유 기간이 지난 개인정보 자동 정리 (Vercel Cron 이 매일 1회 호출, 일정은 vercel.json)
// 인증: Authorization: Bearer <CRON_SECRET>. Vercel 은 프로젝트 환경변수 CRON_SECRET 이 있으면 Cron 호출에 이 헤더를 자동으로 붙입니다.
//   CRON_SECRET 이 없거나 16자보다 짧으면 503 (아무것도 하지 않음), 헤더가 다르면 401.
// ?dry=1 : 미리보기. 지울 대상의 건수만 돌려주고 아무것도 바꾸지 않습니다.
// 규칙과 사용법은 RETENTION.md, 로직은 api/_lib/retention.js 를 보세요. 로그·응답에는 건수만 남깁니다.
const crypto = require('node:crypto');
const { send, queryOf } = require('./_lib/http');
const { runRetention, summaryLine } = require('./_lib/retention');

const MIN_SECRET_LEN = 16;

// 길이가 달라도 시간이 새지 않도록 SHA-256 으로 맞춘 뒤 비교
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb) && String(a).length === String(b).length;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return send(res, 405, { error: '허용되지 않은 요청입니다.', code: 'method_not_allowed' });
  }

  const secret = process.env.CRON_SECRET || '';
  if (secret.length < MIN_SECRET_LEN) {
    return send(res, 503, { error: '자동 정리 설정(CRON_SECRET)이 아직 완료되지 않았습니다.', code: 'not_configured' });
  }
  const header = String((req.headers && req.headers.authorization) || '');
  if (!safeEqual(header, `Bearer ${secret}`)) {
    return send(res, 401, { error: '권한이 없습니다.', code: 'unauthorized' });
  }

  const dryRun = queryOf(req).get('dry') === '1';
  let result;
  try {
    const { query, withTx } = require('./_lib/db'); // 인증을 통과한 뒤에만 DB 모듈을 불러옵니다
    result = await runRetention({ db: { query, withTx }, now: Date.now(), dryRun });
  } catch (err) {
    console.error('[purge] 실행 실패', err && (err.code || err.name));
    return send(res, 500, { error: '정리 작업을 실행하지 못했습니다.', code: 'server_error' });
  }

  // 건수만 기록합니다 (개인정보 없음).
  if (result.ok) console.log('[purge]', summaryLine(result));
  else console.error('[purge]', summaryLine(result));
  return send(res, result.ok ? 200 : 500, result);
};
