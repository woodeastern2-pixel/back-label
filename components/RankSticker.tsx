'use client';

import type { V9Lens } from '@/lib/v9-answer-lens';

interface Props {
  lens: V9Lens;
  peeled: boolean;
  onPeel: () => void;
  onFold: () => void;
  shareHref: string;
}

/**
 * v9 앞면 — 제품 스티커의 거대 숫자(예: 96위 / 556)와 [뒷면 떼기] 한 번.
 * 숫자 아래에 반드시 「GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님」을 붙인다.
 */
export function RankSticker({ lens, peeled, onPeel, onFold, shareHref }: Props) {
  const r = lens.rank;
  const rank = r?.rank ?? null;
  const total = r?.total ?? null;
  return (
    <div
      className={`v9-sticker${peeled ? ' is-peeled' : ''}`}
      data-testid="v9-sticker"
      data-peeled={peeled ? 'true' : 'false'}
      data-rank={rank ?? ''}
      data-total={total ?? ''}
      data-week={lens.week}
      data-methodology={lens.methodology}
    >
      <div className="v9-sticker-front" aria-hidden={peeled ? true : undefined}>
        <div className="v9-sticker-head">
          <span className="v9-sticker-label">뒷면 스티커 · 앞면</span>
          <span className="v9-sticker-cat">{r?.categoryName ?? '카테고리'} 노출 순위</span>
        </div>

        <p className="v9-product" data-testid="v9-product">
          {lens.product.name}
        </p>

        <p className="v9-rank">
          <span className="v9-rank-num" data-testid="v9-rank-num">
            {`${rank ?? '—'}위`}
          </span>
          <span className="v9-rank-total" data-testid="v9-rank-total">
            {`/ ${total ?? '—'}`}
          </span>
        </p>
        <p className="v9-rank-disclaimer" data-testid="v9-rank-disclaimer">
          GenRank 아이스크림 노출 순위 · 영양/품질 순위 아님
        </p>
        <p className="v9-edition" data-testid="v9-edition">
          {`${lens.week} 측정 · 방법론 ${lens.methodology}`}
        </p>

        <div className="v9-trend" data-testid="v9-trend">
          <span className="v9-trend-k">3회 측정 추이</span>
          <span className="v9-trend-nums" data-testid="v9-trend-nums">
            {r?.trendArrow ?? '—'}
          </span>
          <span className="v9-trend-note" data-testid="v9-trend-note">
            {r?.trendNote ?? lens.disclaimers.trend}
          </span>
        </div>

        <div className="v9-actions">
          <button type="button" className="v9-peel-btn" data-testid="v9-peel" onClick={onPeel} disabled={peeled}>
            뒷면 떼기
          </button>
          <a className="v9-share-link" data-testid="v9-share-png" href={shareHref} download="back-label-v9.png">
            공유 PNG
          </a>
        </div>
        <p className="v9-front-foot">
          출처: GenRank.com · 식약처 공개 DB 기준일 {lens.product.dbDate} · 이 스티커는 한 번 떼면 뒷면이 보입니다
        </p>
      </div>

      {peeled ? (
        <div className="v9-peeled-bar" data-testid="v9-peeled-bar">
          <span className="v9-peeled-front">
            {`떼어낸 앞면 — `}
            <b>{lens.product.name}</b> {`${rank ?? '—'}위 / ${total ?? '—'} `}
            <i>노출 순위 · 영양/품질 순위 아님</i>
          </span>
          <button type="button" className="v9-fold-btn" data-testid="v9-fold" onClick={onFold}>
            앞면 보기
          </button>
        </div>
      ) : null}
    </div>
  );
}
