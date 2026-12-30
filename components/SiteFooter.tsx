import Link from 'next/link';
import { snapshot } from '@/lib/snapshot';
import { EVIDENCE } from '@/lib/evidence';

export function SiteFooter() {
  const t = snapshot.meta.totals;
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div>
          <b>뒷면 스티커</b> — 앞면은 AI가 말한 것, 뒷면은 AI가 말하지 않은 것 · GenRank.com {snapshot.meta.measuredWeek} 측정 응답 {t.answers}개(질문{' '}
          {t.questions}개 · 제품 엔티티 {t.products.toLocaleString()}개) · 식약처 공공데이터 전수 대조
        </div>
        <div className="footer-links">
          <Link href="/scan">뒷면 찍기</Link>
          <Link href="/facts">찾아낸 사실</Link>
          <Link href="/p">전체 제품 {t.products.toLocaleString()}개</Link>
          <Link href="/basket">내 장바구니</Link>
          <Link href="/verify" data-testid="footer-verify">
            출처 및 검증
          </Link>
          <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener noreferrer">
            출처: GenRank.com
          </a>
        </div>
      </div>
      <div className="site-footer-inner site-footer-second">
        <details className="footer-states" data-testid="footer-states">
          <summary data-testid="footer-states-toggle">상태 안내 7종 (접기 · v{EVIDENCE.version.slice(1)})</summary>
          <p>
            정상 · 빈 검색 · 지연 · API 실패(429) · 키 없음 · 카메라 권한 거부 · 손상 OCR 실패 — 화면 문구·캡처·재현법은{' '}
            <Link href="/states" data-testid="footer-states-link">
              상태 도움말 /states
            </Link>
            에 있습니다. 정상 화면에는 오류·로딩 문구를 그리지 않습니다.
          </p>
        </details>
      </div>
    </footer>
  );
}
