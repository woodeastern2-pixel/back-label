'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import type { GroupKey } from '@/lib/types';
import type { ShelfProduct } from '@/lib/snapshot';
import type { FactLine, ShelfTabKey } from '@/lib/aisle';
import { heroView, type SafetyTotals } from '@/lib/parentCheck';
import { productPath, scanPath } from '@/lib/slug';
import { SaveProduct } from './SaveProduct';
import { LiveAnswers } from '@/components/LiveAnswers';
import { HomeSearch, type Review } from './HomeSearch';
import { AisleShelf } from './AisleShelf';

export interface PosterHomeProps {
  products: ShelfProduct[];
  tabCounts: Record<ShelfTabKey, number>;
  week: string;
  factsByGroup: Record<GroupKey, FactLine>;
  totals: { models: number; questions: number; answers: number };
  dbNote: string;
  examples: { slug: string; short: string }[];
  questions: Record<string, { text: string; genrankUrl: string }>;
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

/** 히어로 카드 인용은 길면 문장 끝에서 줄여 카드가 한 화면을 넘지 않게 한다 (원문 전체는 /p/[slug]). */
function clipQuote(text: string, max = 84): string {
  const t = String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,])/g, '$1')
    .trim();
  if (t.length <= max) return t;
  const head = t.slice(0, max);
  const lastStop = Math.max(head.lastIndexOf('다.'), head.lastIndexOf('요.'), head.lastIndexOf('음.'));
  if (lastStop >= Math.floor(max * 0.45)) return head.slice(0, lastStop + 2);
  const cut = head.lastIndexOf(' ');
  return `${(cut > 20 ? head.slice(0, cut) : head).trimEnd()}…`;
}

export function PosterHome({ products, tabCounts, week, factsByGroup, totals, dbNote, examples, questions, review, safetyTotals }: PosterHomeProps) {
  const [pick, setPick] = useState(examples[0]?.slug);
  const card = useRef<HTMLDivElement>(null);
  const selected = products.find((p) => p.slug === pick) ?? products[0];
  const questionSlug = selected.quote?.questionSlug ?? selected.questions[0];
  const question = questions[questionSlug];
  const h = heroView(selected, selected.name, safetyTotals, question?.genrankUrl);
  const reasons = Object.values(review);
  const candidates = reasons.filter((reason) => reason === 'candidate').length;
  const unmatched = products.length - tabCounts.db;
  const guardExample = products.find((p) => p.slug === '죠스바-제로' && !p.mfds.nutrition);
  const pickResult = (p: ShelfProduct) => {
    setPick(p.slug);
    requestAnimationFrame(() => {
      card.current?.focus({ preventScroll: true });
      card.current?.scrollIntoView({ block: 'nearest' });
    });
  };

  return (
    <div className="v5-home" data-testid="v5-home">
      <section className="v5-hero" data-testid="v5-hero" aria-labelledby="v5-hero-title">
        <div className="v5-hero-inner">
          <div className="v5-hero-copy">
            <p className="v5-hero-kicker">
              AI 추천 · 식약처 DB {tabCounts.db}개 일치 · 사진 전송 없이 분석
            </p>
            <h1 className="v5-hero-title" id="v5-hero-title" data-testid="v5-hero-title">어떤 간식인가요?</h1>
            <HomeSearch products={products} review={review} onPick={pickResult} />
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

          {/* 대표 제품과 검색 결과를 같은 양식으로 비교한다. */}
          <div className="v5-hero-card-wrap">
            <div className="v5-hero-card" ref={card} tabIndex={-1} role="region" aria-label={`${h.name} 뒷면 비교`} data-testid="hero-card" data-slug={h.slug}>
              <div className="v5-hc-top">
                <span className="v5-hc-kicker">AI가 한 말 vs 실제 뒷면</span>
                <div className="v5-hc-switch" role="group" aria-label="대표 제품 바꿔 보기">
                  {examples.map((p) => (
                    <button
                      key={p.slug}
                      type="button"
                      aria-pressed={p.slug === pick}
                      className={`v5-hc-pick${p.slug === pick ? ' is-on' : ''}`}
                      onClick={() => setPick(p.slug)}
                      data-testid={`hero-pick-${p.slug}`}
                    >
                      {p.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="v5-hc-head">
                <h2 className="v5-hc-name" aria-live="polite" data-testid="hero-card-name">
                  {h.name}
                </h2>
                <span className="v5-hc-qmeta">
                  {h.genrankUrl ? (
                    <a href={h.genrankUrl} target="_blank" rel="noopener noreferrer" className="v5-hc-genrank" data-testid="hero-genrank" aria-label={`${h.name} · GenRank.com 질문 원문 열기 (새 창)`}>
                      출처: GenRank.com ↗
                    </a>
                  ) : null}
                  <em className="v5-hc-date">측정일 {week}</em>
                </span>
              </div>

              <p className="v5-hc-question" data-testid="hero-question">
                <span className="v5-hc-q-k">Q.</span>
                <b>“{h.quoteQuestion || question?.text || '질문 원문 없음'}”</b>
              </p>

              <div className="v5-hc-split">
                {/* 왼쪽 반 — AI가 한 말 (차분한 흰/연회색) */}
                <div className="v5-hc-half v5-hc-half--ai" data-testid="hero-ai">
                  <div className="v5-hc-half-head">
                    <span className="v5-hc-half-k">AI가 한 말</span>
                    <span className="v5-hc-model" data-testid="hero-model">
                      {h.quoteModel}
                    </span>
                  </div>
                  <p className="v5-hc-quote" data-testid="hero-quote">
                    {h.quoteText ? `“${clipQuote(h.quoteText)}”` : 'AI 추천 목록에 이름은 올랐지만 설명 문장은 없어요.'}
                  </p>
                  {h.quoteText && (
                    <ul className="v5-hc-tags" data-testid="hero-missing" aria-label="AI 답변에서 언급한 항목과 빠뜨린 항목">
                      {h.tags.map((t) => (
                        <li key={t.key} className={`v5-hc-tag v5-hc-tag--${t.tone}`} data-tone={t.tone}>
                          {t.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 오른쪽 반 — 실제 뒷면 (식약처) (짙은 포레스트 그린 · 큰 숫자) */}
                <div className="v5-hc-half v5-hc-half--db" data-testid="hero-db">
                  <div className="v5-hc-half-head">
                    <span className="v5-hc-half-k">{h.dbMatch ? '실제 뒷면 (식약처)' : '식약처 공개 DB'}</span>
                    {h.basis ? (
                      <span className="v5-hc-basis" data-testid="hero-basis">
                        {h.basis} 기준
                      </span>
                    ) : null}
                  </div>
                  {h.dbMatch ? (
                    <>
                      <div className="v5-hc-nums">
                        <div className="v5-hc-num v5-hc-num--sugar">
                          <span className="v5-hc-num-k">당류</span>
                          <b data-testid="hero-sugar">
                            <span className="v5-hc-num-v">{h.db.sugar ?? '—'}</span>
                            <small>{h.db.sugar ? 'g' : ''}</small>
                          </b>
                        </div>
                        <div className="v5-hc-num">
                          <span className="v5-hc-num-k">열량</span>
                          <b data-testid="hero-kcal">
                            <span className="v5-hc-num-v">{h.db.kcal ?? '—'}</span>
                            <small>{h.db.kcal ? 'kcal' : ''}</small>
                          </b>
                        </div>
                        <div className="v5-hc-num">
                          <span className="v5-hc-num-k">나트륨</span>
                          <b data-testid="hero-sodium">
                            <span className="v5-hc-num-v">{h.db.sodium ?? '—'}</span>
                            <small>{h.db.sodium ? 'mg' : ''}</small>
                          </b>
                        </div>
                      </div>
                      <p className="v5-hc-dbsafety" data-testid="hero-db-safety">
                        {h.dbSafety}
                      </p>
                    </>
                  ) : (
                    <div className="home-unmatched">
                      <b>영양 수치 확인 보류</b>
                      <p>{h.slug === guardExample?.slug
                        ? '일반 죠스바는 이름에 ‘제로’가 없어 다른 제품으로 구분했어요.'
                        : review[h.slug] === 'candidate'
                          ? '비슷한 이름이 있지만 같은 제품인지 확인이 필요해요.'
                          : review[h.slug] === 'short'
                            ? '이름이 짧아 제품을 구별하기 어려워요.'
                            : '공개 DB에서 이 제품과 일치하는 이름을 찾지 못했어요.'}</p>
                      <p>포장지의 제품명과 영양정보를 찍어 확인하세요.</p>
                    </div>
                  )}
                </div>
              </div>

              <p className="v5-hc-note" data-testid="hero-note">
                원재료·알레르기는 뒷면 사진으로 확인
              </p>

              <div className="v5-hc-foot">
                <Link href={scanPath(h.slug)} className="v5-hc-cta" data-testid="hero-card-cta">
                  이 제품 뒷면 찍기 →
                </Link>
                <Link href={productPath(h.slug)} className="v5-hc-more" data-testid="hero-card-more">
                  전체 뒷면 상세 →
                </Link>
              </div>
              <div className="home-save" data-testid="home-save">
                <SaveProduct key={h.slug} slug={h.slug} name={h.name} />
                <span>다음 주 측정 알림도 설정할 수 있어요.</span>
              </div>
            </div>

            <p className="v5-hero-src" data-testid="v5-hero-source">
              출처: GenRank.com {week} 측정 · AI {totals.models}곳 답변 {totals.answers}개
            </p>
          </div>
        </div>
      </section>

      <div className="home-weekly">
        <LiveAnswers questionSlug={questionSlug} productSlug={selected.slug} />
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
