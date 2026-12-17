// 보유 기간이 지난 개인정보 자동 정리 (개인정보처리방침 제1조·제4조와 같은 규칙).
// DB 에 직접 연결하지 않습니다. 호출하는 쪽이 db({ query, withTx }) 와 now(밀리초)를 넘겨 줍니다.
//   - api/purge.js            : Vercel Cron 이 매일 1회 호출 (운영)
//   - scripts/purge-retention.js : 사람이 직접 실행하는 도구 (기본은 미리보기)
// 로그와 결과에는 건수만 담고, 이름·번호·예약번호 같은 개인정보는 절대 담지 않습니다.
//
// 규칙 (RETENTION.md 에 표로 정리)
//   1) 인증 요청 기록(auth_challenges): 요청 후 24시간이 지나면 삭제
//   2) 로그인 세션(auth_sessions): 만료됐거나 로그아웃 등으로 폐기된 세션은 삭제
//   3) 결제되지 않은 예약(결제 대기·결제 실패·취소, 결제키·승인 시각 없음): 예약일로부터 1년이 지나면 삭제
//   4) 그 밖의 예약(결제 완료·결제 후 취소/환불·승인 중 등): 예약일로부터 1년이 지나면
//      생년월일·마케팅 동의를 지우고, 회원 연결을 끊고, archived_at 을 찍어 일반 화면에서 숨김(분리 보관)
//   5) 분리 보관한 예약: 결제일(없으면 예약일)로부터 5년이 지나면 삭제
// 각 단계는 따로 트랜잭션을 쓰고, 한 번에 최대 batchSize 건씩, 최대 maxBatches 번까지만 처리합니다.

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BATCH = 500;
const DEFAULT_MAX_BATCHES = 10;

// 결제가 되지 않은 것으로 확실한 상태. 이 목록에 없는 상태(알 수 없는 값 포함)는 결제 기록으로 보고 5년 보존합니다.
const UNPAID_STATUSES = ['결제 대기', '결제 실패', '취소'];

// 같은 조건을 여러 쿼리에서 씁니다. $u = UNPAID_STATUSES 배열 자리.
const unpaidSql = (u) => `(status = ANY(${u}::text[]) AND payment_key IS NULL AND approved_at IS NULL)`;

// now 기준 n년 전 (달력 기준. 2월 29일은 3월 1일로 넘어갑니다)
function yearsBefore(now, n) {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d;
}

function cutoffs(now) {
  return {
    challenges: new Date(now - DAY_MS), // 이보다 먼저 만든 인증 요청 기록은 삭제
    sessions: new Date(now),            // 이보다 먼저 만료된 세션은 삭제 (폐기된 세션은 시각과 관계없이 삭제)
    oneYear: yearsBefore(now, 1),       // 이보다 먼저 만든 예약은 1년 경과
    fiveYears: yearsBefore(now, 5),     // 이보다 먼저 결제(또는 예약)된 분리 보관 예약은 5년 경과
  };
}

const n = (r) => (r && r.rows && r.rows[0] ? Number(r.rows[0].n) || 0 : 0);
const affected = (r) => (r && typeof r.rowCount === 'number' ? r.rowCount : 0);

// 단계마다 count(미리보기용, 전체 대상 건수)와 apply(실제 처리, 한 배치)를 둡니다.
const STEPS = [
  {
    key: 'challenges',
    label: '인증 요청 기록 (24시간 경과)',
    count: (q, c) => q(`SELECT count(*)::int AS n FROM auth_challenges WHERE created_at < $1`, [c.challenges]),
    apply: async (tx, c, limit) => affected(await tx.query(
      `DELETE FROM auth_challenges WHERE id IN (
         SELECT id FROM auth_challenges WHERE created_at < $1 ORDER BY created_at LIMIT $2)`,
      [c.challenges, limit],
    )),
  },
  {
    key: 'sessions',
    label: '만료·폐기된 로그인 세션',
    count: (q, c) => q(`SELECT count(*)::int AS n FROM auth_sessions WHERE expires_at < $1 OR revoked_at IS NOT NULL`, [c.sessions]),
    apply: async (tx, c, limit) => affected(await tx.query(
      `DELETE FROM auth_sessions WHERE id IN (
         SELECT id FROM auth_sessions WHERE expires_at < $1 OR revoked_at IS NOT NULL LIMIT $2)`,
      [c.sessions, limit],
    )),
  },
  {
    key: 'unpaidOrders',
    label: '결제되지 않은 예약 (1년 경과, 삭제)',
    count: (q, c) => q(
      `SELECT count(*)::int AS n FROM orders WHERE ${unpaidSql('$1')} AND created_at < $2`,
      [UNPAID_STATUSES, c.oneYear],
    ),
    // member_orders 연결은 외래키(on delete cascade)로 함께 지워집니다.
    apply: async (tx, c, limit) => affected(await tx.query(
      `DELETE FROM orders WHERE id IN (
         SELECT id FROM orders WHERE ${unpaidSql('$1')} AND created_at < $2 ORDER BY created_at LIMIT $3)`,
      [UNPAID_STATUSES, c.oneYear, limit],
    )),
  },
  {
    key: 'archivedOrders',
    label: '결제 기록 분리 보관 (1년 경과: 생년월일·마케팅 동의 삭제, 회원 연결 해제)',
    count: (q, c) => q(
      `SELECT count(*)::int AS n FROM orders WHERE archived_at IS NULL AND created_at < $1 AND NOT ${unpaidSql('$2')}`,
      [c.oneYear, UNPAID_STATUSES],
    ),
    apply: async (tx, c, limit, now) => {
      const picked = await tx.query(
        `SELECT id FROM orders WHERE archived_at IS NULL AND created_at < $1 AND NOT ${unpaidSql('$2')}
         ORDER BY created_at LIMIT $3 FOR UPDATE SKIP LOCKED`,
        [c.oneYear, UNPAID_STATUSES, limit],
      );
      const ids = picked.rows.map((r) => r.id);
      if (!ids.length) return 0;
      await tx.query(`DELETE FROM member_orders WHERE order_id = ANY($1::text[])`, [ids]);
      return affected(await tx.query(
        `UPDATE orders SET archived_at = $2, birth_date = NULL, marketing = false
         WHERE id = ANY($1::text[]) AND archived_at IS NULL`,
        [ids, new Date(now)],
      ));
    },
  },
  {
    key: 'expiredArchivedOrders',
    label: '분리 보관 결제 기록 (5년 경과, 삭제)',
    count: (q, c) => q(
      `SELECT count(*)::int AS n FROM orders WHERE archived_at IS NOT NULL AND COALESCE(approved_at, created_at) < $1`,
      [c.fiveYears],
    ),
    apply: async (tx, c, limit) => affected(await tx.query(
      `DELETE FROM orders WHERE id IN (
         SELECT id FROM orders WHERE archived_at IS NOT NULL AND COALESCE(approved_at, created_at) < $1
         ORDER BY created_at LIMIT $2)`,
      [c.fiveYears, limit],
    )),
  },
];

// 스키마가 아직 적용되지 않았을 때(컬럼·테이블 없음) 알아보기 쉬운 안내를 붙입니다.
function errorInfo(step, err) {
  const code = (err && (err.code || err.name)) || 'error';
  const out = { step, code: String(code) };
  if (code === '42703' || code === '42P01') out.hint = 'scripts/schema-retention.sql 을 먼저 적용하세요.';
  return out;
}

// 정리 작업 실행. dryRun 이면 SELECT count 만 실행하고 아무것도 바꾸지 않습니다.
// 반환: { ok, dryRun, now, cutoffs, counts: { 단계: 건수 }, more: { 단계: true }?, error? }
async function runRetention({ db, now = Date.now(), dryRun = true, batchSize = DEFAULT_BATCH, maxBatches = DEFAULT_MAX_BATCHES } = {}) {
  if (!db || typeof db.query !== 'function') throw new Error('db.query 가 필요합니다.');
  if (!dryRun && typeof db.withTx !== 'function') throw new Error('db.withTx 가 필요합니다.');
  const limit = Math.max(1, Math.min(5000, Math.floor(Number(batchSize)) || DEFAULT_BATCH));
  const rounds = Math.max(1, Math.min(100, Math.floor(Number(maxBatches)) || DEFAULT_MAX_BATCHES));
  const c = cutoffs(now);
  const result = {
    ok: true,
    dryRun: !!dryRun,
    now: new Date(now).toISOString(),
    cutoffs: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.toISOString()])),
    counts: {},
    more: {},
  };

  for (const step of STEPS) {
    try {
      if (dryRun) {
        result.counts[step.key] = n(await step.count((s, p) => db.query(s, p), c));
        continue;
      }
      let total = 0;
      for (let i = 0; i < rounds; i += 1) {
        const done = await db.withTx((tx) => step.apply(tx, c, limit, now));
        total += done;
        if (done < limit) break;
        if (i === rounds - 1) result.more[step.key] = true; // 남은 건은 다음 실행에서 이어서 처리
      }
      result.counts[step.key] = total;
    } catch (err) {
      result.ok = false;
      result.error = errorInfo(step.key, err);
      break; // 앞 단계가 실패하면 뒤 단계는 다음 실행으로 미룹니다
    }
  }
  if (!Object.keys(result.more).length) delete result.more;
  return result;
}

// 로그 한 줄 (건수만)
function summaryLine(result) {
  const parts = STEPS.filter((s) => s.key in result.counts).map((s) => `${s.key}=${result.counts[s.key]}`);
  const more = result.more ? ` more=${Object.keys(result.more).join(',')}` : '';
  const err = result.error ? ` error=${result.error.step}:${result.error.code}` : '';
  return `${result.dryRun ? 'dry-run' : 'purge'} ${parts.join(' ')}${more}${err}`;
}

module.exports = { runRetention, summaryLine, cutoffs, yearsBefore, UNPAID_STATUSES, STEPS, DEFAULT_BATCH, DEFAULT_MAX_BATCHES };
