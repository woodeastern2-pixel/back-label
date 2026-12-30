import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="err-wrap">
      <div className="err-card" data-testid="not-found">
        <div className="err-code">404 · 찾는 제품 없음</div>
        <h1>찾는 스티커가 스냅샷에 없습니다</h1>
        <p>
          GenRank.com이 이번 측정({`2026-12-20`})에서 추출한 제품 엔티티나 질문 목록에 그 주소가 없습니다. 없는 제품의 뒷면을 지어내지
          않고, 있는 것만 보여 줍니다.
        </p>
        <p className="muted">
          주소의 한글 slug를 다시 확인하거나 아래에서 찾아보세요.
        </p>
        <div className="btn-row">
          <Link href="/" className="btn btn--red">
            뒷면 스티커 홈으로
          </Link>
          <Link href="/p" className="btn">
            전체 제품 보기
          </Link>
          <Link href="/facts" className="btn">
            찾아낸 사실
          </Link>
        </div>
      </div>
    </div>
  );
}
