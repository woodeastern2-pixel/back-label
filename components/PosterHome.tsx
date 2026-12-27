'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GroupKey } from '@/lib/types';
import type { ShelfProduct } from '@/lib/snapshot';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import type { FactLine, ShelfTabKey } from '@/lib/aisle';
import type { SafetyTotals } from '@/lib/parentCheck';
import { pickPartner } from '@/lib/safetyPin';
import { V81_COPY, buildDecisionPair } from '@/lib/decision';
import type { DiscoveryInitial } from '@/lib/liveDiscovery';
import { genrankQuestionUrl } from '@/lib/slug';
import { HomeSearch, type Review } from './HomeSearch';
import { AisleShelf } from './AisleShelf';
import { DecisionSticker } from './DecisionSticker';
import { LiveDiscovery, type DiscoveryFallback, type LiveDiscoveryState } from './LiveDiscovery';

export interface PinQuestion {
  text: string;
  genrankUrl: string;
}

export interface PosterHomeProps {
  products: ShelfProduct[];
  tabCounts: Record<ShelfTabKey, number>;
  week: string;
  factsByGroup: Record<GroupKey, FactLine>;
  totals: { models: number; questions: number; answers: number };
  dbNote: string;
  /** v8.1 — 식약처 공개 DB 영양성분 기준일 (snapshot 제품의 sourceDate) */
  dbSourceDate?: string | null;
  examples: { slug: string; short: string }[];
  questions: Record<string, PinQuestion>;
  /** 질문별 제품 순서(GenRank 응답 순) — A의 비교 상대(B)를 같은 질문 안에서 고르는 데 쓴다 */
  questionProducts: Record<string, string[]>;
  /** 질문별 스냅샷 집계 — 기준 주 스냅샷 폴백 표기용 */
  questionStats: Record<string, DiscoveryFallback>;
  /** v8 — 첫 HTML(SSR)에 바로 그릴 스냅샷 기준 주 발견 데이터 (기본 질문) */
  discoveryInitial: DiscoveryInitial | null;
  siteUrl: string;
  review: Review;
  safetyTotals: SafetyTotals;
}

function ArrowDown() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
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
  dbSourceDate,
  examples,
  questions,
  questionProducts,
  questionStats,
  discoveryInitial,
  siteUrl,
  review,
  safetyTotals,
}: PosterHomeProps) {
  const [aSlug, setASlug] = useState(examples[0]?.slug ?? products[0]?.slug ?? '');
  const [bSlug, setBSlug] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const ticketWrap = useRef<HTMLDivElement>(null);

  // 데스크톱은 첫 화면에 공간이 있어 검색·예시를 펼쳐 둔다. 모바일은 접힌 채로 시작(토글 44px).
  useEffect(() => {
    try {
      if (window.matchMedia('(min-width: 1081px)').matches) setToolsOpen(true);
    } catch {
      /* noop */
    }
  }, []);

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
  const genrankUrl = qInfo?.genrankUrl ?? (questionSlug ? genrankQuestionUrl(questionSlug) : '');
  const fallback: DiscoveryFallback = questionStats[questionSlug] ?? {
    answers: totals.answers,
    kcal: 0,
    sugar: 0,
    sodium: 0,
    sweetener: 0,
    origin: 0,
  };

  // v8.1 — 이번 주 실시간 응답은 홈에서 한 번만 조회해 발견 블록과 결정 스티커가 같이 쓴다.
  const [live, setLive] = useState<WeeklyApiResult | null>(null);
  const [liveFailed, setLiveFailed] = useState('');
  const [liveAttempt, setLiveAttempt] = useState(0);
  useEffect(() => {
    if (!questionSlug) return;
    const abort = new AbortController();
    let active = true;
    setLiveFailed('');
    const timer = setTimeout(() => abort.abort(), 7000);
    fetch('/api/genrank/' + encodeURIComponent(questionSlug), { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const payload: WeeklyApiResult = await r.json();
        if (payload.slug !== questionSlug || !payload.rows?.length) throw new Error();
        if (active) setLive(payload);
      })
      .catch(() => {
        if (active) setLiveFailed(abort.signal.aborted ? 'timeout' : 'unavailable');
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
    };
  }, [questionSlug, liveAttempt]);

  const liveState: LiveDiscoveryState = useMemo(
    () => ({ live, failed: liveFailed, retry: () => setLiveAttempt((n) => n + 1) }),
    [live, liveFailed],
  );
  const liveForQuestion = live && live.slug === questionSlug ? live : null;

  const pair = useMemo(
    () => (b ? buildDecisionPair({ a, b, week, questionSlug, questionText, genrankUrl }) : null),
    [a, b, week, questionSlug, questionText, genrankUrl],
  );

  const reasons = Object.values(review);
  const candidates = reasons.filter((reason) => reason === 'candidate').length;
  const unmatched = products.length - tabCounts.db;
  const guardExample = products.find((p) => p.slug === '죠스바-제로' && !p.mfds.nutrition);

  const revealTicket = () => {
    requestAnimationFrame(() => {
      ticketWrap.current?.focus({ preventScroll: true });
      ticketWrap.current?.scrollIntoView({ block: 'nearest' });
    });
  };
  const closeToolsIfMobile = () => {
    try {
      if (window.matchMedia('(max-width: 1080px)').matches) setToolsOpen(false);
    } catch {
      /* noop */
    }
  };
  const pickResult = (p: ShelfProduct) => {
    setASlug(p.slug);
    setBSlug(null);
    closeToolsIfMobile();
    revealTicket();
  };
  const pickExample = (slug: string) => {
    setASlug(slug);
    setBSlug(null);
    closeToolsIfMobile();
    revealTicket();
  };
  const swap = () => {
    if (!b) return;
    const next = b.slug;
    setASlug(next);
    setBSlug(a.slug);
  };

  return (
    <div className="v8-home v5-home v81-home" data-testid="v5-home">
      <section className="v8-hero" data-testid="v5-hero" aria-labelledby="v5-hero-title">
        <div className="v8-paper">
          <div className="v8-lead">
            <p className="v8-overline">
              GenRank.com {week} 측정 · 식약처 DB{dbSourceDate ? ` 기준일 ${dbSourceDate}` : ''}
            </p>
            <h1 className="v8-title" id="v5-hero-title" data-testid="v5-hero-title">
              뒤집으면,{' '}
              <br className="v81-br" />
              내 선택이 달라진다
            </h1>
            <p className="v8-sub v81-copy" data-testid="v5-hero-sub">
              {V81_COPY}
            </p>

            {/* v8.1 — 390×844 첫 폴드에는 설명 한 줄·기준 탭·빈칸 둘·결정 CTA만. 검색·예시는 접기(토글 44px) */}
            <details
              className="v81-more"
              data-testid="more-tools"
              open={toolsOpen}
              onToggle={(e) => setToolsOpen(e.currentTarget.open)}
            >
              <summary className="v81-more-toggle" data-testid="more-toggle">
                <span className="v81-more-label">
                  다른 간식 찾기 <i>검색 · 예시 {examples.length}개 · 매대 {products.length.toLocaleString()}개</i>
                </span>
                <span className="v81-more-caret" aria-hidden="true">
                  ▾
                </span>
              </summary>
              <div className="v81-more-body">
                <HomeSearch products={products} review={review} onPick={pickResult} />
                <div className="v8-examples" data-testid="example-chips" role="group" aria-label="검증된 예시 간식 — 눌러서 비교">
                  <span className="v8-examples-k">검증된 예시</span>
                  {examples.map((p) => (
                    <button
                      key={p.slug}
                      type="button"
                      data-testid={`hero-pick-${p.slug}`}
                      aria-pressed={p.slug === a.slug}
                      className={`v8-ex-chip${p.slug === a.slug ? ' is-on' : ''}`}
                      onClick={() => pickExample(p.slug)}
                    >
                      {p.short}
                    </button>
                  ))}
                </div>
                <ol className="v8-how" data-testid="hero-steps" aria-label="뒷면 스티커로 고르는 순서">
                  <li>
                    <span className="v8-step-no">1</span> 기준 하나 고르기
                  </li>
                  <li>
                    <span className="v8-step-no">2</span> 빈칸 눌러 뒤집기
                  </li>
                  <li>
                    <span className="v8-step-no">3</span> 후보 변경 · 유지 · 확인 보류
                  </li>
                </ol>
                <div className="v8-lead-links">
                  <Link href="/scan" className="v8-lead-cta" data-testid="v5-hero-cta">
                    내 간식 뒷면 찍기
                  </Link>
                  <a href="#shelf" className="v8-lead-link">
                    {products.length.toLocaleString()}개 매대 보기 <ArrowDown />
                  </a>
                </div>
              </div>
            </details>
          </div>

          <div className="v8-ticket-wrap" ref={ticketWrap} tabIndex={-1}>
            {pair ? (
              <DecisionSticker
                pair={pair}
                week={week}
                siteUrl={siteUrl}
                onSwap={swap}
                live={liveForQuestion}
                liveFailed={Boolean(liveFailed)}
              />
            ) : (
              <p className="v8-empty">비교할 제품을 찾지 못했습니다. 위에서 다른 간식을 검색해 보세요.</p>
            )}
          </div>
        </div>
      </section>

      <div className="v8-discovery-band">
        <div className="home-weekly v8-weekly">
          <LiveDiscovery
            questionSlug={questionSlug}
            questionText={questionText}
            genrankUrl={genrankUrl}
            week={week}
            fallback={fallback}
            initial={discoveryInitial}
            pinProducts={b ? [a, b] : [a]}
            liveState={liveState}
          />
        </div>
      </div>

      <section className="v5-shelf v8-shelf" id="shelf" aria-labelledby="v5-shelf-title">
        <div className="v5-shelf-head">
          <h2 className="v5-shelf-title" id="v5-shelf-title">
            매대에서 골라 보세요
          </h2>
          <p className="v5-shelf-sub" data-testid="shelf-sub">
            식약처 DB와 이름이 일치한 <b data-testid="shelf-sub-db">{tabCounts.db.toLocaleString()}개</b>에만 확인 배지를 붙였어요. 나머지{' '}
            {unmatched.toLocaleString()}개는 영양 수치를 비워 두었습니다.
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
