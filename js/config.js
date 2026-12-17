/* ============ 설정 ============
   "결정 필요" 항목은 placeholder입니다. 이미지는 images/ 폴더에 있습니다. */
// 캠페인 연도: 한국 시간 기준 올해 (연도가 바뀌면 자동으로 따라갑니다)
const CAMPAIGN_YEAR = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }).slice(0, 4);

const CONFIG = {
  brand: '아뜰리에 드 수아',
  products: [
    { code: 'CAKE_A', name: '노엘 루즈', price: 165000, perPerson: 1, image: 'images/cake-a.webp', desc: '진한 초콜릿과 상큼한 다크체리가 조화롭게 어우러진 홀리데이 케이크' },
    { code: 'CAKE_B', name: '뤼방 루즈', price: 243000, perPerson: 1, image: 'images/cake-b.webp', desc: '은은한 코코아 풍미와 부드러운 크림이 어우러진 레드벨벳 케이크' },
    {
      code: 'CAKE_C', name: '화이트 스완', price: 324000, perPerson: 1, image: 'images/cake-c.webp', desc: '새하얀 크림과 섬세한 장식이 돋보이는 케이크',
      // 체크 시 특별가 적용. 본인 확인 없이 고객이 스스로 체크하며, 다른 할인과 중복되지 않음
      special: { price: 240000, label: '[HAPPY EVE DAY] 12월 24일 출생자 한정 240,000원' },
    },
  ],
  // 12월 한시 판매 캠페인. 이 기간 밖에서는 홈의 캠페인 배너와 '예약하기' 버튼이 숨겨집니다.
  // 기간(start/end)과 문구는 결정 필요(placeholder)입니다. 기본값은 올해 12월 1일 ~ 12월 31일(KST)입니다.
  campaign: {
    start: `${CAMPAIGN_YEAR}-12-01T00:00:00+09:00`,
    end: `${CAMPAIGN_YEAR}-12-31T23:59:59+09:00`,
    title: '12월 한정 크리스마스 케이크 사전 예약',
    deadlineNote: '(마감일 결정 필요)', // 고객 화면의 주문 마감 문구 뒤에 붙는 placeholder 표기
  },
  promo: {
    id: 'xmas-20',
    name: '크리스마스 케이크 사전예약 20% 할인',
    rate: 0.2,
    targets: ['CAKE_A', 'CAKE_B', 'CAKE_C'],
    start: '2026-12-01T00:00:00+09:00', // 예약 오픈일: 결정 필요 (placeholder)
    end: '2026-12-24T23:59:59+09:00',   // 할인 마감: 12월 24일 23:59:59 KST
  },
  pickupDates: Array.from({ length: 10 }, (_, i) => `2026-12-${15 + i}`),  // 12/15 ~ 12/24
  slots: Array.from({ length: 12 }, (_, i) => `${10 + i}:00-${11 + i}:00`), // 10:00 ~ 22:00, 1시간 단위
  // 수량 제한은 상품별 1인 한도(perPerson)만 있습니다. 시간대별 수용량·1회 최대 수량 제한은 없습니다.
  // 사업자 정보 (전자상거래법 표시사항). 비워 두면 화면 하단과 개인정보처리방침·이용약관에 "[입력 필요]" 표시가 나옵니다.
  // 사업자 정보와 개인정보 보호책임자는 여기 한 곳만 채우면 됩니다. 값에는 대괄호([ ])를 넣지 마세요.
  business: {
    name: '',               // 상호 (사업자등록증의 상호)
    representative: '',     // 대표자 성명
    businessNumber: '',     // 사업자등록번호
    mailOrderNumber: '',    // 통신판매업 신고번호
    address: '',            // 사업장 주소 (불만 처리 장소 포함)
    phone: '',              // 고객센터 전화번호
    email: '',              // 고객센터 전자우편주소
    privacyOfficerName: '', // 개인정보 보호책임자 성명
    privacyOfficerTitle: '',// 개인정보 보호책임자 직위 또는 부서
    privacyOfficerPhone: '',// 개인정보 보호책임자 연락처
    privacyOfficerEmail: '',// 개인정보 보호책임자 이메일
  },
  // 개인정보처리방침·이용약관 시행일 (예: '2026년 12월 20일'). 비워 두면 "[시행일 입력 필요]"로 표시됩니다.
  legal: {
    privacyEffectiveDate: '',
    termsEffectiveDate: '',
  },
  // 관리자 비밀번호는 여기(브라우저 코드)에 두지 않습니다. 서버 환경변수로만 설정합니다 (ADMIN.md).
  // 토스페이먼츠 테스트 클라이언트 키(test_ck_...). 공개해도 되는 키이지만 개발자센터에서 발급받아 넣으세요. 시크릿 키는 여기에 넣지 않습니다.
  tossClientKey: 'test_ck_c19EVxx1GCHt7ovsPrHmtOPy5iJLdra8eX',
};

const STATUSES = ['예약 접수', '준비 중', '픽업 가능', '픽업 완료', '취소', '환불 완료'];
const KEY = 'bakery-preorder-v1';

// 서버(api/)에서 require할 때만 실행됩니다. 브라우저에서는 무시됩니다.
if (typeof module !== 'undefined') module.exports = { CONFIG, STATUSES };
