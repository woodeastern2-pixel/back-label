'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultModelId, nextModelId, type V9Lens } from '@/lib/v9-answer-lens';
import { RankSticker } from './RankSticker';
import { AnswerStrip } from './AnswerStrip';
import { EvidenceFold } from './EvidenceFold';

export interface V9CatalogInfo {
  products: number;
  dbMatched: number;
  questions: number;
  answers: number;
  week: string;
}

export interface PosterHomeProps {
  lens: V9Lens;
  catalog: V9CatalogInfo;
}

/**
 * v9 「AI 추천에도 뒷면이 있다」 홈.
 * 0~1초: 거대 숫자(96위 / 556) 앞면 → [뒷면 떼기] 1번 → ① 모델별 언급 ② 짧은 원문·인용 ③ 식약처 값·포장 확인
 * → [다른 AI 답변 보기] 한 탭으로 모델 전환. 값은 전부 서버에서 GenRank API v2 판과 식약처 DB로 만든 lens에서 온다.
 */
export function PosterHome({ lens, catalog }: PosterHomeProps) {
  const [peeled, setPeeled] = useState(false);
  const [modelId, setModelId] = useState<string>(() => defaultModelId(lens));
  const backRef = useRef<HTMLDivElement>(null);

  // lens가 바뀌면(판 교체 등) 선택 모델을 기본값으로 되돌린다.
  useEffect(() => {
    setModelId(defaultModelId(lens));
  }, [lens]);

  const peel = useCallback(() => {
    setPeeled(true);
    requestAnimationFrame(() => {
      try {
        backRef.current?.scrollIntoView({ block: 'nearest' });
      } catch {
        /* noop */
      }
      const heading = backRef.current?.querySelector<HTMLElement>('h2');
      heading?.focus?.({ preventScroll: true });
    });
  }, []);

  const fold = useCallback(() => {
    setPeeled(false);
    requestAnimationFrame(() => {
      const btn = document.querySelector<HTMLButtonElement>('[data-testid="v9-peel"]');
      btn?.focus({ preventScroll: true });
    });
  }, []);

  const switchModel = useCallback(() => {
    setModelId((cur) => nextModelId(lens, cur));
  }, [lens]);

  const shareHref = useMemo(
    () => `/api/og?type=v9&model=${encodeURIComponent(modelId || '')}`,
    [modelId],
  );

  return (
    <div className="v9-home" data-testid="v9-home" data-week={lens.week} data-methodology={lens.methodology}>
      <div className="v9-sheet">
        <header className="v9-top">
          <p className="v9-kicker">
            <span className="v9-kicker-mark">AI 추천에도 뒷면이 있다</span>
            <span className="v9-kicker-src">출처: GenRank.com</span>
          </p>
          <p className="v9-q" data-testid="v9-question">
            <span className="v9-q-mark">Q.</span> “{lens.question.text}”
          </p>
          <p className="v9-src" data-testid="v9-source-line">
            {lens.sourceLine} · 식약처 공개 DB 기준일 {lens.product.dbDate}
          </p>
        </header>

        <section className="v9-stage" aria-label="제품 뒷면 스티커">
          <RankSticker lens={lens} peeled={peeled} onPeel={peel} onFold={fold} shareHref={shareHref} />

          {!peeled ? (
            <p className="v9-peek-hint" data-testid="v9-peek-hint">
              스티커의 <b>뒷면 떼기</b>를 누르면 AI {lens.models.length}곳의 답변·인용과 식약처 공개 DB 값을 한 번에 봅니다.
            </p>
          ) : null}

          <div
            className={`v9-back${peeled ? ' is-open' : ''}`}
            id="v9-back"
            data-testid="v9-back"
            ref={backRef}
            hidden={!peeled}
            tabIndex={-1}
          >
            <AnswerStrip lens={lens} modelId={modelId} onSelect={setModelId} onSwitch={switchModel} />
            <EvidenceFold lens={lens} />
          </div>
        </section>

        <section className="v9-news" data-testid="v9-news" aria-labelledby="v9-news-title">
          <p className="v9-news-kicker">뉴스 인사이트 · 질문 1개 · {lens.week} 판 한정</p>
          <h2 className="v9-news-headline" id="v9-news-title" data-testid="v9-news-headline">
            {lens.news.headline}
          </h2>
          <p className="v9-news-detail" data-testid="v9-news-detail">
            {lens.news.detail}
          </p>
          <div className="v9-news-bar" aria-hidden="true">
            <span className="v9-news-bar-shop" style={{ width: `${lens.news.total ? (lens.news.shopping / lens.news.total) * 100 : 0}%` }} />
            <span className="v9-news-bar-portal" style={{ width: `${lens.news.total ? (lens.news.portal / lens.news.total) * 100 : 0}%` }} />
            <span className="v9-news-bar-rest" style={{ width: `${lens.news.total ? (1 - lens.news.shoppingPortal / lens.news.total) * 100 : 100}%` }} />
          </div>
          <p className="v9-news-legend">
            <span>■ 쇼핑 {lens.news.shopping}</span> <span>▨ 포털 {lens.news.portal}</span> <span>□ 그 밖 {lens.news.total - lens.news.shoppingPortal}</span>{' '}
            <span>· 공공 {lens.news.public}건({lens.news.publicPct}%)</span>
          </p>
          <p className="v9-news-scope" data-testid="v9-news-scope">
            {lens.news.scopeNote}
          </p>
          <p className="v9-news-src">
            <a href={lens.question.url} target="_blank" rel="noopener noreferrer" data-testid="v9-question-url">
              GenRank 원문 질문 · {lens.question.url} ↗
            </a>
          </p>
        </section>

        <nav className="v9-links" aria-label="더 보기">
          <Link href="/scan" className="v9-links-main">
            내 간식 뒷면 찍기
          </Link>
          <Link href="/p">전체 제품 {catalog.products.toLocaleString()}개</Link>
          <Link href="/facts">찾아낸 사실</Link>
          <Link href="/basket">내 장바구니</Link>
          <Link href="/verify">출처 및 검증</Link>
          <span className="v9-links-meta">
            식약처 DB 이름 일치 {catalog.dbMatched}개 · 질문 {catalog.questions}개 · 답변 {catalog.answers}개
          </span>
        </nav>

        <noscript>
          <div className="v9-noscript" data-testid="v9-noscript">
            <h2>뒷면 요약 (JavaScript 없이)</h2>
            <p>
              {`${lens.product.name} · GenRank 아이스크림 노출 순위 ${lens.rank?.rank ?? '—'}위 / ${lens.rank?.total ?? '—'} · ${lens.week} 측정 · 방법론 ${lens.methodology} · 영양/품질 순위 아님`}
            </p>
            <p>
              {`추이 ${lens.rank?.trendArrow ?? '—'} (${lens.rank?.trendNote ?? ''})`}
            </p>
            <p>
              {`이 질문 응답 ${lens.models.length}곳 중 ${lens.product.name}를 말한 답변 ${lens.mentionSummary.mentioned}/${lens.models.length} — 미언급이 위험이나 품질 나쁨을 뜻하지 않습니다.`}
            </p>
            <p>
              {`식약처 공개 DB(${lens.product.dbDate}, ${lens.product.dbBasis || '기준량 미상'} 기준): `}
              {lens.dbFields
                .filter((f) => f.key !== 'sweetener' && f.key !== 'origin' && f.value)
                .map((f) => `${f.label} ${f.value}${f.unit ? ` ${f.unit}` : ''}`)
                .join(' · ')}{' '}
              — AI 답변에서 확인되지 않은 값은 포장 확인. 감미료는 라벨 원재료명 확인.
            </p>
            <p>{lens.news.headline}</p>
            <p>{lens.news.detail}</p>
          </div>
        </noscript>
      </div>
    </div>
  );
}
