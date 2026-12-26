'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GroupKey } from '@/lib/types';
import type { ShelfProduct } from '@/lib/snapshot';
import type { FactLine, ShelfTabKey } from '@/lib/aisle';
import type { SafetyTotals } from '@/lib/parentCheck';
import { pickPartner } from '@/lib/safetyPin';
import { HomeSearch, type Review } from './HomeSearch';
import { AisleShelf } from './AisleShelf';
import { SafetyPinCard, type PinQuestion } from './SafetyPinCard';
import { LiveDiscovery, type DiscoveryFallback } from './LiveDiscovery';

export interface PosterHomeProps {
  products: ShelfProduct[];
  tabCounts: Record<ShelfTabKey, number>;
  week: string;
  factsByGroup: Record<GroupKey, FactLine>;
  totals: { models: number; questions: number; answers: number };
  dbNote: string;
  examples: { slug: string; short: string }[];
  questions: Record<string, PinQuestion>;
  /** 질문별 제품 순서(GenRank 응답 순) — A의 맞짱 상대(B)를 같은 질문 안에서 고르는 데 쓴다 */
  questionProducts: Record<string, string[]>;
  /** 질문별 스냅샷 집계 — 실시간 응답 실패 시 폴백 표기용 */
  questionStats: Record<string, DiscoveryFallback>;
  siteUrl: string;
  review: Review;
  safetyTotals: SafetyTotals;
}

function ArrowDown() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 3v13M4.5 10.5L10 16l5.5-5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PosterHome({
  products,
  tabCounts,
  week,
  factsByGroup,
  totals,
  dbNote,
  examples,
  questions,
  questionProducts,
  questionStats,
  siteUrl,
  review,
  safetyTotals,
}: PosterHomeProps) {
  const [aSlug, setASlug] = useState(examples[0]?.slug ?? products[0]?.slug ?? '');
  const [bSlug, setBSlug] = useState<string | null>(null);
  const cardWrap = useRef<HTMLDivElement>(null);

  // 공유 링크(?a=&b=)로 들어오면 그 짝을 그대로 연다.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const qa = sp.get('a');
    const qb = sp.get('b');
    if (qa && products.some((p) => p.slug === qa)) {
      setASlug(qa);
      setBSlug(qb && qb !== qa && products.some((p) => p.slug === qb) ? qb : null);
    }
  }, [products]);

  const a = products.find((p) => p.slug === aSlug) ?? products[0];
  const b = useMemo(() => {
    const picked = bSlug ? products.find((p) => p.slug === bSlug && p.slug !== a.slug) ?? null : null;
    return picked ?? pickPartner(products, a, questionProducts);
  }, [products, a, bSlug, questionProducts]);

  const questionSlug = a.quote?.questionSlug ?? a.questions[0] ?? '';
  const qInfo = questions[questionSlug];
  const questionText = qInfo?.text ?? a.quote?.questionText ?? '질문 원문 없음';
  const genrankUrl = qInfo?.genrankUrl ?? '';
  const fallback: DiscoveryFallback = questionStats[questionSlug] ?? { answers: totals.answers, kcal: 0, sugar: 0, sodium: 0, sweetener: 0, origin: 0 };

  const reasons = Object.values(review);
  const candidates = reasons.filter((reason) => reason === 'candidate').length;
  const unmatched = products.length - tabCounts.db;
  const guardExample = products.find((p) => p.slug === '죠스바-제로' && !p.mfds.nutrition);

  const revealCard = () => {
    requestAnimationFrame(() => {
      cardWrap.current?.focus({ preventScroll: true });
      cardWrap.current?.scrollIntoView({ block: 'nearest' });
    });
  };
  const pickResult = (p: ShelfProduct) => {
    setASlug(p.slug);
    setBSlug(null);
    revealCard();
  };
  const pickExample = (slug: string) => {
    setASlug(slug);
    setBSlug(null);
    revealCard();
  };
  const swap = () => {
    if (!b) return;
    const next = b.slug;
    setASlug(next);
    setBSlug(a.slug);
  };

  return (
    <div className="v5-home" data-testid="v5-home">
      <section className="v5-hero v7-hero" data-testid="v5-hero" aria-labelledby="v5-hero-title">
        <div className="v5-hero-inner v7-hero-grid">
          <div className="v7-hero-top">
            <p className="v5-hero-kicker">AI 추천 · 식약처 DB {tabCounts.db}개 일치 · 사진 전송 없이 분석</p>
            <h1 className="v5-hero-title" id="v5-hero-title" data-testid="v5-hero-title">
              어떤 간식인가요?
            </h1>
            <HomeSearch products={products} review={review} onPick={pickResult} />
            <div className="v7-examples" data-testid="example-chips" role="group" aria-label="예시 제품 — 눌러서 A vs B 비교">
              <span className="v7-examples-k">예시</span>
              {examples.map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  data-testid={`hero-pick-${p.slug}`}
                  aria-pressed={p.slug === a.slug}
                  className={`v7-ex-chip${p.slug === a.slug ? ' is-on' : ''}`}
                  onClick={() => pickExample(p.slug)}
                >
                  {p.short}
                </button>
              ))}
            </div>
          </div>

          <div className="v5-hero-card-wrap v7-card-wrap" ref={cardWrap} tabIndex={-1}>
            <SafetyPinCard a={a} b={b} questions={questions} week={week} siteUrl={siteUrl} onSwap={swap} />
            <p className="v5-hero-src" data-testid="v5-hero-source">
              출처: GenRank.com {week} 측정 · AI {totals.models}곳 답변 {totals.answers}개
            </p>
          </div>

          <div className="v7-hero-more">
            <p className="v5-hero-sub" data-testid="v5-hero-sub">
              AI가 놓친 영양 정보는 식약처에서, 알레르기 표시는 포장지에서 확인하세요.
            </p>
            <ol className="v5-hero-steps" data-testid="hero-steps" aria-label="3단계로 뒷면 확인">
              <li>
                <span className="v5-step-no">①</span> AI 추천 확인
              </li>
              <li>
                <span className="v5-step-no">②</span> 식약처 DB 대조
              </li>
              <li>
                <span className="v5-step-no">③</span> 뒷면 찍어 체크
              </li>
            </ol>
            <div className="v5-hero-actions">
              <Link href="/scan" className="v5-cta" data-testid="v5-hero-cta">
                <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" aria-hidden="true">
                  <path d="M8 6l2-3h4l2 3h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                간식 뒷면 찍어 확인하기
              </Link>
              <a href="#shelf" className="v5-hero-link">
                {products.length.toLocaleString()}개 매대 보기
                <ArrowDown />
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="home-weekly">
        <LiveDiscovery
          questionSlug={questionSlug}
          questionText={questionText}
          genrankUrl={genrankUrl}
          week={week}
          fallback={fallback}
          pinProducts={b ? [a, b] : [a]}
        />
      </div>

      <section className="v5-shelf" id="shelf" aria-labelledby="v5-shelf-title">
        <div className="v5-shelf-head">
          <h2 className="v5-shelf-title" id="v5-shelf-title">매대에서 골라 보세요</h2>
          <p className="v5-shelf-sub" data-testid="shelf-sub">
            식약처 DB와 이름이 일치한 <b data-testid="shelf-sub-db">{tabCounts.db.toLocaleString()}개</b>에만 초록색 ✓ 배지를 붙였어요.{' '}
            나머지 {unmatched.toLocaleString()}개는 영양 수치를 비워 두었습니다.
          </p>
          <div className="home-coverage">
            <span>유사한 이름 {candidates}개</span>
            <span>두 글자 이하 {reasons.length - candidates}개</span>
            <span>일치하는 이름 없음 {(unmatched - reasons.length).toLocaleString()}개</span>
            {guardExample && (
              <button type="button" onClick={() => pickResult(guardExample)}>
                죠스바 제로에 일반 죠스바 수치를 쓰지 않은 이유 →
              </button>
            )}
          </div>
        </div>
        <AisleShelf
          embedded
          products={products}
          tabCounts={tabCounts}
          week={week}
          factsByGroup={factsByGroup}
          totals={totals}
          dbNote={dbNote}
          safetyTotals={safetyTotals}
        />
      </section>
    </div>
  );
}
