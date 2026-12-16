// 개발용 인메모리 주문 저장소.
// 주의: Vercel 서버리스 함수는 인스턴스마다 메모리가 따로 있고, 재시작되면 데이터가 사라집니다.
// 실서비스 전에 반드시 DB(예: Vercel Postgres, Supabase)로 교체해야 합니다.
// 교체할 때는 이 파일의 export 형태(orders 배열)만 맞추면 orders.js를 크게 고치지 않아도 됩니다.
if (!globalThis.__bakeryOrders) globalThis.__bakeryOrders = [];

module.exports = { orders: globalThis.__bakeryOrders };
