#!/usr/bin/env node
// 보유 기간이 지난 개인정보 정리 (수동 실행 도구). 운영에서는 Vercel Cron 이 api/purge.js 로 매일 같은 작업을 합니다.
// 규칙은 api/_lib/retention.js 와 RETENTION.md 를 보세요.
//
// 사용법:
//   node scripts/purge-retention.js            미리보기(기본). READ ONLY 트랜잭션에서 대상 건수만 셉니다. 아무것도 바꾸지 않습니다.
//   node scripts/purge-retention.js --apply    실제로 삭제·분리 보관합니다. (되돌릴 수 없습니다)
//   옵션: --batch=500 (한 번에 처리할 건수), --max-batches=10 (단계마다 최대 반복 횟수)
// 연결 주소: 환경변수 POSTGRES_URL (없으면 프로젝트 루트의 .env.local). 값은 화면에 출력하지 않습니다.
// 출력에는 건수만 나옵니다 (이름·번호·예약번호 없음).
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { runRetention, STEPS } = require('../api/_lib/retention');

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
const redact = (text) => String(text || '').replace(/postgres(?:ql)?:\/\/\S+/gi, '[연결 주소 숨김]');

function parseArgs(argv) {
  const opt = { apply: false, batchSize: undefined, maxBatches: undefined };
  for (const a of argv) {
    if (a === '--apply') opt.apply = true;
    else if (a === '--dry-run') opt.apply = false;
    else if (a.startsWith('--batch=')) opt.batchSize = Number(a.slice(8));
    else if (a.startsWith('--max-batches=')) opt.maxBatches = Number(a.slice(14));
    else if (a === '-h' || a === '--help') opt.help = true;
    else { console.error(`알 수 없는 옵션: ${a}`); process.exit(2); }
  }
  return opt;
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  if (opt.help) {
    console.log('node scripts/purge-retention.js [--dry-run(기본) | --apply] [--batch=500] [--max-batches=10]');
    return;
  }
  loadEnvLocal();
  const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('POSTGRES_URL 환경변수(또는 .env.local)가 없습니다.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString, max: 1 });
  let result;
  try {
    if (!opt.apply) {
      // 미리보기: 한 연결에서 READ ONLY 트랜잭션으로 count 만 실행합니다 (쓰기가 거부됩니다).
      const client = await pool.connect();
      try {
        await client.query('BEGIN READ ONLY');
        result = await runRetention({ db: { query: (s, p) => client.query(s, p) }, now: Date.now(), dryRun: true });
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    } else {
      const withTx = async (fn) => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const out = await fn(client);
          await client.query('COMMIT');
          return out;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      };
      result = await runRetention({
        db: { query: (s, p) => pool.query(s, p), withTx },
        now: Date.now(), dryRun: false, batchSize: opt.batchSize, maxBatches: opt.maxBatches,
      });
    }
  } finally {
    await pool.end();
  }

  console.log(result.dryRun ? '미리보기 (아무것도 바꾸지 않았습니다)' : '정리 완료');
  for (const s of STEPS) {
    if (!(s.key in result.counts)) continue;
    const more = result.more && result.more[s.key] ? ' (남은 건은 다음 실행에서 처리)' : '';
    console.log(`  ${s.label}: ${result.counts[s.key]}건${result.dryRun ? ' 대상' : ''}${more}`);
  }
  if (result.error) {
    console.error(`실패한 단계: ${result.error.step} (${result.error.code})${result.error.hint ? ' - ' + result.error.hint : ''}`);
    process.exit(1);
  }
  if (result.dryRun) console.log('실제로 처리하려면 --apply 를 붙여 실행하세요.');
}

main().catch((err) => {
  console.error('실행 실패: ' + redact(err && err.message));
  process.exit(1);
});
