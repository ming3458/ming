// 테스트용 인프로세스 Postgres(PGlite)와 토스 API 모킹
import { readFileSync } from 'fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

export const TEST_SECRET = 'test_sk_unit_dummy_key';

const SCHEMA = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');

// TEST_DATABASE_URL이 있으면 실제 Postgres를 초기화해 씁니다 (동시성 테스트 포함).
// 없으면 인프로세스 PGlite를 씁니다. 이 경우 동시 트랜잭션 테스트는 건너뜁니다.
export async function startDb() {
  if (process.env.TEST_DATABASE_URL) {
    const { default: pg } = await import('pg');
    const admin = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.connect();
    await admin.query('drop schema public cascade; create schema public;');
    await admin.query(SCHEMA);
    await admin.end();
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.PAYMENT_SECRET_KEY = TEST_SECRET;
    process.env.SESSION_SECRET = 'test-session-secret';
    process.env.ADMIN_EMAILS = 'admin@example.com';
    return { real: true, async stop() {} };
  }

  const db = new PGlite();
  await db.exec(SCHEMA);
  const port = 54400 + Math.floor(Math.random() * 500);
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
  await server.start();
  process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${port}/postgres`;
  process.env.PAYMENT_SECRET_KEY = TEST_SECRET;
  process.env.SESSION_SECRET = 'test-session-secret';
  process.env.ADMIN_EMAILS = 'admin@example.com';
  return {
    real: false,
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}

// 토스 API 호출을 가로채 응답을 지정합니다. 실제 네트워크로 나가지 않습니다.
export function mockToss(handler) {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    if (!String(url).startsWith('https://api.tosspayments.com/')) return realFetch(url, opts);
    const body = JSON.parse(opts.body);
    calls.push({ url: String(url), body, auth: opts.headers?.Authorization });
    const r = handler(String(url), body);
    return new Response(JSON.stringify(r.body), {
      status: r.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  return {
    calls,
    restore() {
      globalThis.fetch = realFetch;
    },
  };
}
