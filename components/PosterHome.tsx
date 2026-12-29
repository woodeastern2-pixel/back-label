'use client';

import Link from 'next/link';
import { V91Search } from './V91Search';
import { V91Card } from './V91Card';
import type { V91HomeModel } from '@/lib/v91-types';
import type { V10Chip } from '@/lib/v10-categories';

export interface PosterHomeProps {
  model: V91HomeModel | null;
  /** 「내가 든 제품 찾기」 이름 검색용 압축 목록 [slug, name, 압축 영양값] — 1,413개 */
  searchIndex: [string, string, string][];
  /** v10 — 간식 카테고리 칩(실제 데이터가 있는 질문만) */
  chips: V10Chip[];
}

/** ISO 시각 → KST 'YYYY-MM-DD HH:MM' */
function capturedLabel(iso: string): string {
  const t = Date.parse(String(iso ?? ''));
  if (!Number.isFinite(t)) return '';
  const k = new Date(t + 9 * 3600 * 1000).toISOString();
  return `${k.slice(0, 10)} ${k.slice(11, 16)} KST`;
}

/**
 * v10 첫 화면 「AI 6곳, 어떤 ○○을/를 말했을까?」.
 * 질문 한 줄(주인공) → 다정한 설명 한 줄 + ⓘ(부모용 3줄 요약 → 출처·방법론·한계·뉴스)
 * → 간식 카테고리 칩 → 「내가 든 제품 찾기」 검색·뒷면 찍기
 * → 「이 질문에서 AI가 말한 N개 중 3개를 먼저 보여 드려요」 + 선정 기준 + 카드 3개 + 「나머지 N개 모두 보기」
 * → 카드를 누르면 AI 원문(경고 문구 위)·인용·영양(100ml당 표시)·내 목록 담기·비교 담기·내 아이 기준 하이라이트.
 * 값은 전부 서버에서 판별 JSON/스냅샷과 식약처 공개 DB로 만든 model에서 온다(지어낸 값 0).
 */
export function PosterHome({ model, searchIndex, chips }: PosterHomeProps) {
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

  const { question, cards, news, catalog, rankExample, entities, totalEntities } = model;
  const restCount = Math.max(0, totalEntities - cards.length);
  const captured = capturedLabel(model.capturedAt);
  const exactDb = cards.find((c) => c.db.exact)?.db ?? null;
  const basisWord = exactDb?.basis ? `${exactDb.basis}당` : '100ml당';
  const hasTypeBreakdown = news.shoppingPortal + news.public > 0;
  const isSnapshot = model.sourceKind === 'snapshot';

  return (
    <div
      className="v91-home"
      data-testid="v9-home"
      data-variant="v10"
      data-category={model.categoryKey}
      data-source={model.sourceKind}
      data-week={model.week}
      data-methodology={model.methodology}
    >
      <div className="v91-sheet">
        <header className="v91-hero">
          <p className="v91-kicker">아이 간식 · AI 추천 관찰</p>
          <h1 className="v91-q" data-testid="v91-question">
            {model.title}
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
                <section className="v91-tldr" data-testid="v91-tldr">
                  <h2>부모용 3줄 요약</h2>
                  <ol>
                    <li data-testid="v91-tldr-1">
                      AI {model.totalModels}곳에 “{question.text}”라고 물었어요.
                    </li>
                    <li data-testid="v91-tldr-2">
                      이 질문의 AI 답변에 제품 이름 {totalEntities}개가 나왔고, 그중 {cards.length}개({model.selectionBasis})를 먼저
                      보여 드려요. 나머지 {restCount}개는 아래 ‘모두 보기’에서 볼 수 있어요.
                    </li>
                    <li data-testid="v91-tldr-3">
                      영양 숫자는 식약처 공개 DB(기준일 {model.dbDate})의 {basisWord} 값(포장 1개 분량 아님)이고, AI가 말한
                      당알코올·건강 관련 주장은 확인하지 않았어요.
                    </li>
                  </ol>
                </section>

                <div className="v91-info-grid">
                  <section>
                    <h2>출처와 기준</h2>
                    <p>
                      GenRank.com {isSnapshot ? '스냅샷' : 'API v2'} · 질문 “{question.text}”
                    </p>
                    <p className="v91-info-url">
                      <a href={question.url} target="_blank" rel="noopener noreferrer" data-testid="v91-question-url">
                        {question.url} ↗
                      </a>
                    </p>
                    <ul className="v91-date-list" data-testid="v91-date-labels">
                      <li>
                        <b>GenRank 판</b> {model.week}
                      </li>
                      <li>
                        <b>방법론</b> {model.methodology}
                      </li>
                      <li>
                        <b>식약처 DB 기준일</b> {model.dbDate}
                      </li>
                    </ul>
                    <p>
                      응답 {model.okModels}/{model.totalModels}곳 정상
                      {captured ? ` · ${isSnapshot ? '스냅샷 JSON 빌드' : '실측'} ${captured}` : ''} · 출처: GenRank.com
                    </p>
                    <p>
                      식약처 공개 DB(전국통합식품영양성분정보) · 이름이 정확히 일치할 때만 숫자로 보여 주고,
                      {basisWord} 기준이며 포장 1개 분량이 아니에요.
                    </p>
                    {isSnapshot ? (
                      <p className="v91-info-scope" data-testid="v91-snapshot-note">
                        이 간식 카테고리 질문은 배포에 포함된 {model.week} GenRank 판 스냅샷(방법론 {model.methodology})이에요. 아이스크림
                        질문만 2026-12-27 판(방법론 7.3) 실측이에요.
                      </p>
                    ) : (
                      <p className="v91-info-scope" data-testid="v91-other-category-note">
                        다른 간식 카테고리 칩은 배포에 포함된 이전 판 스냅샷으로 보여 주며, 각 화면에 GenRank 판·방법론을 나눠 표시해요.
                      </p>
                    )}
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
                      <li>
                        이 질문에서 나온 제품 이름 {totalEntities}개는 답변 속 엔티티예요. 같은 규격의 포장 제품 {totalEntities}개라는
                        뜻은 아니에요.
                      </li>
                      <li>안 나온 제품이 위험하거나 품질이 나쁘다는 뜻은 아니에요.</li>
                      <li>등장 순번은 답변 안 순서일 뿐, 추천 1순위(선호)가 아니에요.</li>
                      <li>인용은 질문 전체 답변에 붙은 인용이에요. 특정 제품 하나의 근거로만 보지 않아요.</li>
                      <li>
                        AI 인용은 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요. 이름이 정확히 맞지 않으면(맛 묶음 등)
                        숫자 대신 “맛별 상이 · 포장 확인”으로 적어요.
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
                  <Link href="/facts">찾아낸 사실</Link> · <Link href="/compare">두 제품 비교</Link> · 식약처 DB 이름 일치{' '}
                  {catalog.dbMatched}개 · 질문 {catalog.questions}개 · 답변 {catalog.answers}개
                </p>
              </div>
            </details>
          </div>
        </header>

        <nav className="v10-chips" aria-label="간식 카테고리" data-testid="v10-chips">
          {chips.map((c) => (
            <Link
              key={c.key}
              href={c.href}
              className={`v10-chip${c.active ? ' is-active' : ''}`}
              aria-current={c.active ? 'page' : undefined}
              data-testid={`v10-chip-${c.key}`}
            >
              {c.label}
            </Link>
          ))}
        </nav>

        <section className="v91-find" aria-label="내가 든 제품 찾기">
          <V91Search index={searchIndex} />
        </section>

        <section className="v91-cards" aria-labelledby="v91-cards-title">
          <div className="v91-cards-head">
            <h2 id="v91-cards-title" data-testid="v91-cards-title">
              이 질문에서 AI가 말한 {totalEntities}개 중 {cards.length}개를 먼저 보여 드려요
            </h2>
            <p className="v91-cards-sub" data-testid="v91-cards-sub">
              <span data-testid="v91-selection-basis">{model.selectionBasis}</span>
              <span aria-hidden="true"> · </span>
              <span>{`GenRank 판 ${model.week} · 방법론 ${model.methodology}`}</span>
            </p>
          </div>
          <ul className="v91-card-list">
            {cards.map((c) => (
              <li key={c.slug}>
                <V91Card card={c} week={model.week} />
              </li>
            ))}
          </ul>

          {restCount > 0 ? (
            <details className="v91-all" data-testid="v91-all-entities">
              <summary data-testid="v91-all-toggle">
                <span>나머지 {restCount}개 모두 보기 →</span>
                <span className="v91-all-count">{`전체 ${totalEntities}개`}</span>
              </summary>
              <div className="v91-all-body">
                <p className="v91-all-note" data-testid="v91-all-note">
                  이 질문에서 AI {model.okModels}곳의 답변에 이름이 나온 제품 엔티티 {totalEntities}개(총{' '}
                  {model.totalEntityMentions}회 언급) 전체 목록이에요. 위 카드 {cards.length}개를 포함하며, 같은 규격의 포장 제품{' '}
                  {totalEntities}개라는 뜻은 아니에요.
                </p>
                <ol className="v91-all-list">
                  {entities.map((e, i) => (
                    <li
                      key={e.slug}
                      className={`v91-all-row${e.selected ? ' is-selected' : ''}`}
                      data-testid={`v91-entity-row-${i}`}
                      data-selected={e.selected ? '1' : '0'}
                    >
                      <span className="v91-all-idx" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div className="v91-all-main">
                        <span className="v91-all-name">
                          {e.name}
                          {e.selected ? <em className="v91-all-picked">위 카드</em> : null}
                        </span>
                        <span className="v91-all-meta">
                          {`${model.totalModels}곳 중 ${e.mentionCount}곳 · ${e.modelNames.join(' · ')}`}
                        </span>
                        <span className="v91-all-meta">
                          {e.dbExact
                            ? `식약처 이름 일치${e.dbBasis ? ` · ${e.dbBasis}` : ''}`
                            : e.grouped
                              ? '식약처 이름 일치 없음 · 묶음 이름'
                              : '식약처 이름 일치 없음'}
                          {e.productHref ? (
                            <>
                              {' · '}
                              <Link href={e.productHref} className="v91-all-link" data-testid={`v91-entity-link-${i}`}>
                                제품 페이지 →
                              </Link>
                            </>
                          ) : null}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </details>
          ) : null}
        </section>

        <p className="v91-news-line" data-testid="v91-news-line">
          {hasTypeBreakdown ? (
            <>
              <b>뉴스 인사이트</b> — 이 질문 인용 {news.total}건 중 쇼핑·포털 {news.shoppingPortal}건({news.shoppingPortalPct}%) ·
              질문 1개 · {model.week} 판 한정
            </>
          ) : (
            <>
              <b>뉴스 인사이트</b> — 이 질문 인용 {news.total}건 · 질문 1개 · {model.week} 판 한정 (이 스냅샷에는 인용 유형 분류가
              없어요)
            </>
          )}
        </p>

        <nav className="v91-links" aria-label="더 보기">
          <Link href="/p">전체 제품 {catalog.products.toLocaleString('ko-KR')}개</Link>
          <Link href="/facts">찾아낸 사실</Link>
          <Link href="/compare" data-testid="v10-compare-link">
            두 제품 비교
          </Link>
          <Link href="/basket">내 목록</Link>
          <Link href="/verify">출처 및 검증</Link>
          <a href="/api/og?type=v9" data-testid="v91-share-png" download="back-label-v10.png">
            공유 이미지
          </a>
        </nav>

        <noscript>
          <div className="v91-noscript" data-testid="v91-noscript">
            <h2>{model.title} (JavaScript 없이)</h2>
            <p>
              AI가 말한 횟수예요. 건강 순위는 아니에요. — 이 질문에서 AI가 말한 {totalEntities}개 중 {cards.length}개(
              {model.selectionBasis})를 먼저 보여 드려요.
            </p>
            <p>
              질문: {question.text} · {question.url} · GenRank 판 {model.week} · 방법론 {model.methodology} · 출처: GenRank.com
            </p>
            <ul>
              {cards.map((c) => (
                <li key={c.slug}>
                  {`${c.name} — ${c.totalModels}곳 중 ${c.mentionCount}곳`}
                  {c.mentions.length ? ` (${c.mentions.map((m) => m.modelName).join(' · ')})` : ''}
                  {c.db.exact
                    ? ` · 식약처 공개 DB ${c.db.basis ?? ''}당 · 당류 ${c.db.sugar} g · 열량 ${c.db.kcal} kcal · 나트륨 ${c.db.sodium} mg · 포장 1개 분량 아님 (기준일 ${c.db.date})`
                    : ` · 식약처 공개 DB 정확 일치 없음 · 당류·열량 ${c.db.notExactNote ?? '포장 확인'} · ${c.groupedNote ?? '포장에서 확인해 주세요'}`}
                </li>
              ))}
            </ul>
            {restCount > 0 ? (
              <p data-testid="v91-noscript-rest">
                {`나머지 ${restCount}개: ${entities
                  .filter((e) => !e.selected)
                  .map((e) => `${e.name}(${e.mentionCount}곳)`)
                  .join(', ')}`}
              </p>
            ) : null}
            <p>
              {`뉴스 인사이트: ${news.headline} — ${news.detail} ${news.scopeNote}`}
            </p>
            <p>{`식약처 공개 DB 기준일 ${model.dbDate} · ${model.week} 판 한정 · 뒷면 스티커`}</p>
          </div>
        </noscript>
      </div>
    </div>
  );
}
