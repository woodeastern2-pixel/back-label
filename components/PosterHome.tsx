'use client';

import Link from 'next/link';
import { V91Search } from './V91Search';
import { V91Card } from './V91Card';
import type { V91HomeModel } from '@/lib/v91-types';

export interface PosterHomeProps {
  model: V91HomeModel | null;
  /** 「내가 든 제품 찾기」 이름 검색용 압축 목록 [slug, name] — 1,413개 */
  searchIndex: [string, string][];
}

function capturedLabel(iso: string): string {
  const m = String(iso ?? '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]} KST` : '';
}

/**
 * v9.1 「AI 6곳, 어떤 아이스크림을 말했을까?」 첫 화면.
 * 질문 한 줄(주인공) → 다정한 설명 한 줄 + ⓘ(출처·한계·뉴스) → 「내가 든 제품 찾기」 검색·뒷면 찍기
 * → 실측 후보 제품 카드 3개(6곳 중 N곳 · 점 6개 · 식약처 당류·열량) → 카드를 누르면 AI 원문·인용·영양·내 목록 담기.
 * 값은 전부 서버에서 GenRank API v2 2026-12-27 판과 식약처 공개 DB로 만든 model에서 온다(지어낸 값 0).
 */
export function PosterHome({ model, searchIndex }: PosterHomeProps) {
  if (!model) {
    return (
      <div className="v91-home" data-testid="v9-home">
        <div className="v91-sheet">
          <h1 className="v91-q">AI 6곳, 어떤 아이스크림을 말했을까?</h1>
          <p className="v91-lede">지금 표시할 2026-12-27 판 응답을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</p>
        </div>
      </div>
    );
  }

  const { question, cards, news, catalog, rankExample } = model;
  const captured = capturedLabel(model.capturedAt);
  const exactDb = cards.find((c) => c.db.exact)?.db ?? null;

  return (
    <div
      className="v91-home"
      data-testid="v9-home"
      data-variant="v9.1"
      data-week={model.week}
      data-methodology={model.methodology}
    >
      <div className="v91-sheet">
        <header className="v91-hero">
          <p className="v91-kicker">아이 간식 · AI 추천 관찰</p>
          <h1 className="v91-q" data-testid="v91-question">
            AI {model.totalModels}곳, 어떤 아이스크림을 말했을까?
          </h1>
          <div className="v91-lede-row">
            <p className="v91-lede" data-testid="v91-lede">
              AI가 말한 횟수예요. 건강 순위는 아니에요.
            </p>
            <details className="v91-info" data-testid="v91-info">
              <summary data-testid="v91-info-toggle" aria-label="출처와 주의사항 보기">
                <span className="v91-info-mark" aria-hidden="true">
                  ⓘ
                </span>{' '}
                자세히
              </summary>
              <div className="v91-info-body" data-testid="v91-info-body">
                <div className="v91-info-grid">
                  <section>
                    <h2>출처와 기준</h2>
                    <p>
                      GenRank.com API v2 · 질문 “{question.text}”
                    </p>
                    <p className="v91-info-url">
                      <a href={question.url} target="_blank" rel="noopener noreferrer" data-testid="v91-question-url">
                        {question.url} ↗
                      </a>
                    </p>
                    <p>
                      {model.week} 판 · 방법론 {model.methodology} · 응답 {model.okModels}개{captured ? ` · ${captured} 실측` : ''} ·
                      출처: GenRank.com
                    </p>
                    <p>
                      식약처 공개 DB(전국통합식품영양성분정보) · 기준일 {model.dbDate}
                      {exactDb?.basis ? ` · ${exactDb.basis} 기준` : ''} · 이름이 정확히 일치할 때만 숫자로 보여 줘요.
                    </p>
                    {rankExample ? (
                      <p>
                        GenRank 노출 순위(예: {rankExample.productName} {rankExample.rank}위/{rankExample.total} ·{' '}
                        {rankExample.categoryName})는 영양·품질 순위가 아니고, 판마다 분모와 방법론이 달라요.
                      </p>
                    ) : null}
                  </section>

                  <section>
                    <h2>알아 두세요</h2>
                    <ul>
                      <li>
                        숫자는 AI {model.totalModels}곳이 이 질문의 답변에서 제품 이름을 말한 횟수예요. 영양·품질·건강 순위가
                        아니에요.
                      </li>
                      <li>안 나온 제품이 위험하거나 품질이 나쁘다는 뜻은 아니에요.</li>
                      <li>등장 순번은 답변 안 순서일 뿐, 추천 1순위(선호)가 아니에요.</li>
                      <li>인용은 질문 전체 답변에 붙은 인용이에요. 특정 제품 하나의 근거로만 보지 않아요.</li>
                      <li>
                        이름이 정확히 맞지 않으면(맛 묶음 등) 숫자 대신 “맛별 상이 · 포장 확인”으로 적어요.
                      </li>
                    </ul>
                  </section>

                  <section>
                    <h2>뉴스 인사이트</h2>
                    <p className="v91-info-news-head">{news.headline}</p>
                    <p>{news.detail}</p>
                    <p className="v91-info-scope">{news.scopeNote}</p>
                  </section>
                </div>
                <p className="v91-info-foot">
                  더 보기 — <Link href="/verify">출처 및 검증</Link> · <Link href="/states">상태 안내 7종</Link> ·{' '}
                  <Link href="/p">전체 제품 {catalog.products.toLocaleString('ko-KR')}개</Link> ·{' '}
                  <Link href="/facts">찾아낸 사실</Link> · 식약처 DB 이름 일치 {catalog.dbMatched}개 · 질문{' '}
                  {catalog.questions}개 · 답변 {catalog.answers}개
                </p>
              </div>
            </details>
          </div>
        </header>

        <section className="v91-find" aria-label="내가 든 제품 찾기">
          <V91Search index={searchIndex} />
        </section>

        <section className="v91-cards" aria-labelledby="v91-cards-title">
          <div className="v91-cards-head">
            <h2 id="v91-cards-title" data-testid="v91-cards-title">
              이 질문에서 AI가 말한 아이스크림
            </h2>
            <p>{cards.length}개 · 2026-12-27 판</p>
          </div>
          <ul className="v91-card-list">
            {cards.map((c) => (
              <li key={c.slug}>
                <V91Card card={c} week={model.week} />
              </li>
            ))}
          </ul>
        </section>

        <p className="v91-news-line" data-testid="v91-news-line">
          <b>뉴스 인사이트</b> — 이 질문 인용 {news.total}건 중 쇼핑·포털 {news.shoppingPortal}건({news.shoppingPortalPct}%) ·
          질문 1개 · {model.week} 판 한정
        </p>

        <nav className="v91-links" aria-label="더 보기">
          <Link href="/p">전체 제품 {catalog.products.toLocaleString('ko-KR')}개</Link>
          <Link href="/facts">찾아낸 사실</Link>
          <Link href="/basket">내 목록</Link>
          <Link href="/verify">출처 및 검증</Link>
          <a href="/api/og?type=v9" data-testid="v91-share-png" download="back-label-v9_1.png">
            공유 이미지
          </a>
        </nav>

        <noscript>
          <div className="v91-noscript" data-testid="v91-noscript">
            <h2>AI {model.totalModels}곳이 말한 아이스크림 (JavaScript 없이)</h2>
            <p>
              {`AI ${model.totalModels}곳, 어떤 아이스크림을 말했을까? — AI가 말한 횟수예요. 건강 순위는 아니에요.`}
            </p>
            <p>
              {`질문: ${question.text} · ${question.url} · ${model.week} 판 · 방법론 ${model.methodology} · 출처: GenRank.com`}
            </p>
            <ul>
              {cards.map((c) => (
                <li key={c.slug}>
                  {`${c.name} — ${c.totalModels}곳 중 ${c.mentionCount}곳`}
                  {c.mentions.length ? ` (${c.mentions.map((m) => m.modelName).join(' · ')})` : ''}
                  {c.db.exact
                    ? ` · 식약처 공개 DB ${c.db.basis ?? ''} 기준 · 당류 ${c.db.sugar} g · 열량 ${c.db.kcal} kcal · 나트륨 ${c.db.sodium} mg (기준일 ${c.db.date})`
                    : ` · 식약처 공개 DB 정확 일치 없음 · 당류·열량 ${c.db.notExactNote ?? '포장 확인'}`}
                </li>
              ))}
            </ul>
            <p>
              {`뉴스 인사이트: ${news.headline} — ${news.detail} ${news.scopeNote}`}
            </p>
            <p>
              {`식약처 공개 DB 기준일 ${model.dbDate} · ${model.week} 판 한정 · 뒷면 스티커`}
            </p>
          </div>
        </noscript>
      </div>
    </div>
  );
}
