import Link from 'next/link';
import { snapshot } from '@/lib/snapshot';

export function SiteFooter() {
  const t = snapshot.meta.totals;
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <b>뒷면 스티커</b> — AI 추천 간식, 뒷면 먼저 보세요 · GenRank.com {snapshot.meta.measuredWeek} 측정 응답 {t.answers}개(질문{' '}
          {t.questions}개 · 제품 엔티티 {t.products.toLocaleString()}개) · 식약처 공공데이터 전수 대조
        </div>
        <div className="footer-links">
          <Link href="/scan">뒷면 찍기</Link>
          <Link href="/facts">찾아낸 사실</Link>
          <Link href="/p">전체 제품 {t.products.toLocaleString()}개</Link>
          <Link href="/basket">내 장바구니</Link>
          <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener noreferrer">
            출처: GenRank.com
          </a>
        </div>
      </div>
    </footer>
  );
}
