// Postgres(Supabase) 연결. 서버 코드에서만 import하세요.
import pg from 'pg';
const { Pool } = pg;

let pool;

function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // 로컬 테스트 DB는 SSL 없이, 원격(Supabase)은 SSL로 연결합니다.
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)
        ? false
        : { rejectUnauthorized: false }, // 배포 전 인증서 검증 설정 점검
      max: 5,
    });
  }
  return pool;
}

export const query = (text, params) => getPool().query(text, params);

// 트랜잭션 헬퍼. fn이 throw하면 롤백합니다.
export async function tx(fn) {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

// 테스트 종료 시 연결 풀을 닫습니다.
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
