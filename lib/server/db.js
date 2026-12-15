// Postgres(Supabase) 연결. 서버 코드에서만 import하세요.
import { Pool } from 'pg';

let pool;

function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }, // Supabase 연결용. 인증서 검증 설정은 배포 전 점검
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
