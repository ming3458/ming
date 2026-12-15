import './globals.css';
import Header from '../components/Header';

export const metadata = {
  title: '아틀리에 드 수아 크리스마스 케이크 사전 예약',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>
        <Header />
        <main>{children}</main>
      </body>
    </html>
  );
}
