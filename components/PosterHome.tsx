'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { GroupKey } from '@/lib/types';
import type { ShelfProduct } from '@/lib/snapshot';
import type { FactLine, ShelfTabKey } from '@/lib/aisle';
import type { HeroProductView, SafetyTotals } from '@/lib/parentCheck';
import { productPath } from '@/lib/slug';
import { AisleShelf } from './AisleShelf';

export interface PosterHomeProps {
  products: ShelfProduct[];
  tabCounts: Record<ShelfTabKey, number>;
  week: string;
  factsByGroup: Record<GroupKey, FactLine>;
  totals: { models: number; questions: number; answers: number };
  dbNote: string;
  heroProducts: HeroProductView[];
  kidsFact: { answers: number; kcal: number; origin: number; sweetener: number; none: number; nonePct: number };
  signatures: string[];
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

/** v5.2 첫 화면 — 3초 직관 히어로(딥 포레스트 그린 색면) + ‘AI가 한 말 vs 실제 뒷면’ 반반 대비 카드 1장 + 아래 매대(1,413제품 검색·묶음 필터). */
export function PosterHome({ products, tabCounts, week, factsByGroup, totals, dbNote, heroProducts, signatures, safetyTotals }: PosterHomeProps) {
  const [pick, setPick] = useState(0);
  const h = heroProducts[Math.min(pick, Math.max(0, heroProducts.length - 1))];

  return (
    <div className="v5-home" data-testid="v5-home">
      {/* ================= 포스터 히어로 ================= */}
      <section className="v5-hero" data-testid="v5-hero" aria-labelledby="v5-hero-title">
        <div className="v5-hero-inner">
          <div className="v5-hero-copy">
            <p className="v5-hero-kicker">
              <span className="v5-kick-full">
                GenRank.com {week} 측정 · AI {totals.models}곳 답변 {totals.answers}개 · 제품 {products.length.toLocaleString()}개
              </span>
              <span className="v5-kick-short">
                GenRank.com {week} 측정 · AI {totals.models}곳 · 제품 {products.length.toLocaleString()}개
              </span>
            </p>
            <h1 className="v5-hero-title" id="v5-hero-title" data-testid="v5-hero-title">
              AI 추천 간식,
              <br />
              뒷면 먼저 보세요.
            </h1>
            <p className="v5-hero-sub" data-testid="v5-hero-sub">
              맛있다는 AI 말만 믿지 마세요. 당류·원산지·알레르기를 식약처 DB와 사진 한 장으로 바로 확인해요.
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
                간식 뒷면 찍어 확인하기
              </Link>
              <a href="#shelf" className="v5-hero-link">
                {products.length.toLocaleString()}개 제품 검색
                <ArrowDown />
              </a>
            </div>
          </div>

          {/* ---------- 대표 대비 카드 1장 (v5.2 — ‘AI가 한 말 vs 실제 뒷면’ 반반 쪼개기) ---------- */}
          <div className="v5-hero-card-wrap">
            <div className="v5-hero-card" data-testid="hero-card" data-slug={h.slug}>
              <div className="v5-hc-top">
                <span className="v5-hc-kicker">AI가 한 말 vs 실제 뒷면</span>
                <div className="v5-hc-switch" role="tablist" aria-label="대표 제품 바꿔 보기">
                  {heroProducts.map((p, i) => (
                    <button
                      key={p.slug}
                      type="button"
                      role="tab"
                      aria-selected={i === pick}
                      className={`v5-hc-pick${i === pick ? ' is-on' : ''}`}
                      onClick={() => setPick(i)}
                      data-testid={`hero-pick-${p.slug}`}
                    >
                      {p.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="v5-hc-head">
                <h2 className="v5-hc-name" data-testid="hero-card-name">
                  {h.name}
                </h2>
                <span className="v5-hc-qmeta">
                  {h.genrankUrl ? (
                    <a href={h.genrankUrl} target="_blank" rel="noopener noreferrer" className="v5-hc-genrank" data-testid="hero-genrank">
                      GenRank 원문 ↗
                    </a>
                  ) : null}
                  <em className="v5-hc-date">측정일 {week}</em>
                </span>
              </div>

              <p className="v5-hc-question" data-testid="hero-question">
                <span className="v5-hc-q-k">Q.</span>
                <b>“{h.quoteQuestion || '질문 원문 없음'}”</b>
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
                  <ul className="v5-hc-tags" data-testid="hero-missing" aria-label="AI가 한 말 점검 — 빠뜨린 항목과 말한 항목">
                    {h.tags.map((t) => (
                      <li key={t.key} className={`v5-hc-tag v5-hc-tag--${t.tone}`} data-tone={t.tone}>
                        {t.text}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 오른쪽 반 — 실제 뒷면 (식약처) (짙은 포레스트 그린 · 큰 숫자) */}
                <div className="v5-hc-half v5-hc-half--db" data-testid="hero-db">
                  <div className="v5-hc-half-head">
                    <span className="v5-hc-half-k">실제 뒷면 (식약처)</span>
                    {h.basis ? (
                      <span className="v5-hc-basis" data-testid="hero-basis">
                        {h.basis} 기준
                      </span>
                    ) : null}
                  </div>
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
                </div>
              </div>

              <p className="v5-hc-note" data-testid="hero-note">
                원재료·알레르기는 뒷면 사진으로 확인
              </p>

              <div className="v5-hc-foot">
                <Link href="/scan" className="v5-hc-cta" data-testid="hero-card-cta">
                  내 간식도 뒷면 찍어 보기 →
                </Link>
                <Link href={productPath(h.slug)} className="v5-hc-more" data-testid="hero-card-more">
                  전체 뒷면 상세 →
                </Link>
              </div>
            </div>

            <p className="v5-hero-src" data-testid="v5-hero-source">
              출처 · GenRank.com {week} 측정 · 식약처 공식 DB
            </p>
          </div>
        </div>
      </section>

      {/* ================= 1,413개 제품 검색 & 묶음 필터 (매대) ================= */}
      <section className="v5-shelf" id="shelf" aria-labelledby="v5-shelf-title">
        <div className="v5-shelf-head">
          <p className="v5-shelf-kicker">전체 매대</p>
          <h2 className="v5-shelf-title" id="v5-shelf-title">
            {products.length.toLocaleString()}개 제품 검색 &amp; 묶음 필터
          </h2>
          <p className="v5-shelf-sub" data-testid="shelf-sub">
            제품을 누르면 렌즈 안에서 AI 답변 원문과 식약처 공식 DB를 한눈에 대조합니다. 식약처 공식 DB와 이름이 맞은{' '}
            <b data-testid="shelf-sub-db">{tabCounts.db.toLocaleString()}개</b> 제품(초록색 ✓ 배지 · 식약처 DB 확인됨)을 먼저 보여 드리고, 나머지{' '}
            {Math.max(0, products.length - tabCounts.db).toLocaleString()}개는 누르면 ‘미등록’을 그대로 밝힙니다. {signatures.length}개 대표 제품과 아이 먹거리 · 제로·저당 · 수입 과자 · 단백질·건강 ·
            커피·차 · 편의점 간편식까지 {products.length.toLocaleString()}개 전수 검색됩니다.
          </p>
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
