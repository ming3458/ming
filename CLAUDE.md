# 아뜰리에 드 수아 (bakery-preorder) 작업 지침

## 배포 규칙
- "배포해줘"라는 요청을 받으면 Vercel CLI나 Vercel 대시보드로 직접 배포하지 않는다.
- 소스코드를 GitHub 저장소(`origin`, `ming3458/ming`)에 push해서 배포한다. Vercel이 이 저장소와 연동되어 있어서 push가 곧 배포다.
- 배포 전에 로컬에서 개발하고 테스트(`node --check`, 회귀 테스트, 브라우저 확인)를 통과시킨다.
- `.env.local`, 비밀 키, 개인정보는 커밋하지 않는다.
- 환경변수(`POSTGRES_URL`, `AUTH_SECRET`, `TOSS_SECRET_KEY`, `CRON_SECRET` 등)와 DB 스키마 SQL 실행은 사장님이 직접 하는 단계이므로, 배포 전에 안내한다.

## 도구
- 브라우저 확인은 ego-browser(ego lite)를 쓴다. 이 브라우저에 GitHub 계정이 연결되어 있다.
