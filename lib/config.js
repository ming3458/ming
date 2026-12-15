// 설정: "결정 필요" 항목은 placeholder입니다.
export const CONFIG = {
  brand: '아틀리에 드 수아',
  products: [
    {
      code: 'CAKE_A', name: '다크체리 쇼콜라 케이크', price: 165000, perPerson: 1,
      image: '/images/cake-a.png',
      desc: '진한 초콜릿과 상큼한 다크체리가 조화롭게 어우러진 케이크.',
    },
    {
      code: 'CAKE_B', name: '레드벨벳 루미너스 레드', price: 243000, perPerson: 1,
      image: '/images/cake-b.png',
      desc: '은은한 코코아 풍미와 부드러운 크림이 어우러진 레드벨벳 케이크.',
    },
    {
      code: 'CAKE_C', name: '화이트스완', price: 324000, perPerson: 1,
      image: '/images/cake-c.png',
      desc: '새하얀 크림과 섬세한 장식이 돋보이는 케이크.',
      // 체크 시 특별가. 본인 확인 없이 고객이 스스로 체크하며 다른 할인과 중복되지 않음
      special: { price: 240000, label: '[HAPPY EVE DAY] 12월 24일 출생자 한정 240,000원' },
    },
  ],
  promo: {
    id: 'xmas-20',
    name: '크리스마스 케이크 사전예약 20% 할인',
    rate: 0.2,
    targets: ['CAKE_A', 'CAKE_B', 'CAKE_C'],
    start: '2026-12-01T00:00:00+09:00', // 예약 오픈일: 결정 필요 (placeholder)
    end: '2026-12-24T23:59:59+09:00',   // 할인 마감: 12월 24일 23:59:59 KST
  },
  pickupDates: Array.from({ length: 10 }, (_, i) => `2026-12-${15 + i}`),  // 12/15 ~ 12/24
  slots: Array.from({ length: 12 }, (_, i) => `${10 + i}:00-${11 + i}:00`), // 10:00 ~ 22:00
  slotCapacity: 10,
  maxPerOrder: 5,
};

export const STATUSES = ['결제 대기', '결제 완료', '준비 중', '픽업 가능', '픽업 완료', '취소', '환불 완료'];
export const STORAGE_KEY = 'bakery-preorder-v1';
