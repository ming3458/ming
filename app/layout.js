import './globals.css';
import Link from 'next/link';

export const metadata = {
  title: '아틀리에 드 수아 크리스마스 케이크 사전 예약',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>
        <header>
          <Link className="brand" href="/">아틀리에 드 수아</Link>
          <nav>
            <Link href="/lookup">예약 조회</Link>
            <Link href="/admin">관리자</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
