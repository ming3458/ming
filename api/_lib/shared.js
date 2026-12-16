// 서버 공용 설정. js/config.js와 js/pricing.js를 브라우저와 같은 코드로 불러옵니다.
const { CONFIG, STATUSES } = require('../../js/config.js');

// js/pricing.js는 전역 CONFIG를 참조하므로 서버에서도 전역으로 올려 둡니다.
global.CONFIG = CONFIG;

const pricing = require('../../js/pricing.js');

module.exports = { CONFIG, STATUSES, ...pricing };
