// Postgres 연결 (Vercel Postgres / Neon). 연결 주소는 환경변수에서만 읽습니다.
// Vercel에서 Postgres를 프로젝트에 연결하면 POSTGRES_URL이 자동으로 설정됩니다.
// 로컬 개발은 .env.local에 POSTGRES_URL=... 을 넣으면 됩니다.
const { Pool } = require('pg');

let pool = null;

function getPool() {
  if (!pool) {
    const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('서버 설정 오류: POSTGRES_URL 환경변수가 없습니다.');
    }
    pool = new Pool({ connectionString, max: 3 });
  }
  return pool;
}

function query(text, params) {
  return getPool().query(text, params);
}

// 트랜잭션: fn(client) 안의 쿼리가 모두 성공하면 COMMIT, 하나라도 실패하면 ROLLBACK
async function withTx(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { query, withTx };
