// 2단계 전까지 쓰는 브라우저 저장소. 반드시 클라이언트에서만 호출하세요.
import { STORAGE_KEY } from './config';

export function loadDb() {
  try {
    return { orders: [], soldOut: {}, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return { orders: [], soldOut: {} };
  }
}

export function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}
