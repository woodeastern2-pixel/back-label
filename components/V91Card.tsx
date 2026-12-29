'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { addBasketItem, BASKET_EVENT, readBasket } from '@/lib/basket';
import { addCompare, itemFromCard, readCompare, subscribeCompare } from '@/lib/v10-compare';
import {
  cardProfileHints,
  readProfile,
  subscribeProfile,
  type ChildProfile,
  type ProfileHint,
} from '@/lib/v10-profile';
import type { V91CardData } from '@/lib/v91-types';

interface Props {
  card: V91CardData;
  week: string;
}

function rankText(rank: number | null): string {
  return rank ? `답변에서 ${rank}번째로 소개` : '답변에 등장';
}

/** 점 옆에 보이는 모델 이름 — 'Claude Haiku 5.5만' / 'Google AI Overviews·Naver AI Tab' */
function modelSummary(card: V91CardData): string {
  const said = card.dots.filter((d) => d.mentioned).map((d) => d.modelName);
  if (!said.length) return '언급한 모델 없음';
  return said.join('·') + (said.length === 1 ? '만' : '');
}

/** 점 N개의 접근성 레이블 — 말한 모델 / 언급 안 한 모델 / 응답 실패·누락을 구분 */
function dotsLabel(card: V91CardData): string {
  const said = card.dots.filter((d) => d.mentioned).map((d) => d.modelName);
  const okNotSaid = card.dots.filter((d) => !d.mentioned && d.status === 'ok').map((d) => d.modelName);
  const failed = card.dots.filter((d) => d.status === 'failed').map((d) => d.modelName);
  const missing = card.dots.filter((d) => d.status === 'missing').map((d) => d.modelName);
  const parts: string[] = [`${card.totalModels}곳 중 ${card.mentionCount}곳 언급`];
  parts.push(said.length ? `말한 모델: ${said.join(', ')}` : '말한 모델 없음');
  if (okNotSaid.length) parts.push(`언급 안 함: ${okNotSaid.join(', ')}`);
  if (failed.length) parts.push(`응답 실패(언급 안 함 아님): ${failed.join(', ')}`);
  if (missing.length) parts.push(`응답 누락(언급 안 함 아님): ${missing.join(', ')}`);
  return parts.join('. ') + '.';
}

/**
 * v10 제품 카드 — 질문 아래 첫 블록.
 * 접힌 상태: 제품명 · 「N곳 중 M곳」 점 + 모델명 라벨 · 식약처 당류·열량(100ml당 · 포장 1개 분량 아님) / 맛 묶음은 중립 배지 + 뒷면 찍기·맛별 검색.
 * 누르면: 내 아이 기준 하이라이트 · AI 답변 원문 경고 바로 위 · 완전한 문장 발췌(없으면 '관련 원문 발췌 없음') · 인용 도메인 · 영양표 · 내 목록 담기 · 비교 담기.
 */
export function V91Card({ card, week }: Props) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [compared, setCompared] = useState(false);
  const [compareMsg, setCompareMsg] = useState('');
  const [profile, setProfile] = useState<ChildProfile | null>(null);
  const bodyId = `v91-card-body-${card.slug}`;

  useEffect(() => {
    const read = () => {
      try {
        setSaved(readBasket().some((it) => it.slug === card.slug));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    read();
    window.addEventListener('storage', read);
    window.addEventListener(BASKET_EVENT, read);
    return () => {
      window.removeEventListener('storage', read);
      window.removeEventListener(BASKET_EVENT, read);
    };
  }, [card.slug]);

  useEffect(() => {
    const sync = () => setCompared(readCompare().some((x) => x.slug === card.slug));
    sync();
    return subscribeCompare(sync);
  }, [card.slug]);

  useEffect(() => {
    const sync = () => setProfile(readProfile());
    sync();
    return subscribeProfile(sync);
  }, []);

  function save() {
    try {
      addBasketItem({ slug: card.slug, name: card.name, addedAt: new Date().toISOString(), savedWeek: week });
      setSaved(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  function addToCompare() {
    const res = addCompare(itemFromCard(card));
    if (res.ok) {
      setCompared(true);
      setCompareMsg('');
      return;
    }
    if (res.reason === 'full') {
      setCompareMsg('비교는 2개까지 담을 수 있어요. 하나를 빼고 다시 담아 주세요.');
    } else if (res.reason === 'storage') {
      setCompareMsg('브라우저 저장을 사용할 수 없어 비교함에 담지 못했어요.');
    }
  }

  function searchAgain() {
    try {
      window.dispatchEvent(new CustomEvent('v10:search', { detail: { query: card.searchQuery } }));
    } catch {
      /* noop */
    }
  }

  const hints: ProfileHint[] = profile ? cardProfileHints(profile, card) : [];
  const badDots = card.dots.filter((d) => d.status !== 'ok');

  return (
    <article
      className={`v91-card${open ? ' is-open' : ''}`}
      data-testid={`v91-card-${card.slug}`}
      data-open={open ? '1' : '0'}
      data-exact={card.db.exact ? '1' : '0'}
      data-grouped={card.grouped ? '1' : '0'}
      data-mentions={card.mentionCount}
      data-models={card.totalModels}
    >
      <div className="v91-card-head">
        <button
          type="button"
          className="v91-card-toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((v) => !v)}
          data-testid={`v91-card-toggle-${card.slug}`}
        >
          <span className="v91-card-top">
            <span className="v91-card-name">{card.name}</span>
            <span className="v91-card-count" data-testid={`v91-count-${card.slug}`}>
              {`${card.totalModels}곳 중 ${card.mentionCount}곳`}
            </span>
          </span>
          <span className="v91-card-meta">
            <span className="v91-dots-wrap">
              <span className="v91-dots" role="img" aria-label={dotsLabel(card)} data-testid={`v91-dots-${card.slug}`}>
                {card.dots.map((d) => (
                  <i
                    key={d.modelId}
                    className={d.mentioned ? 'is-on' : d.status === 'ok' ? '' : `is-${d.status}`}
                    title={d.modelName}
                  />
                ))}
              </span>
              <span className="v91-dot-label" data-testid={`v91-model-label-${card.slug}`}>
                {modelSummary(card)}
              </span>
            </span>
            <span className="v91-card-view" aria-hidden="true">
              {open ? '접기' : 'AI 답변 보기'}
              <span className="v91-chev">▾</span>
            </span>
          </span>
        </button>

        {badDots.length ? (
          <p className="v91-dot-warn" data-testid={`v91-dot-warn-${card.slug}`}>
            {`응답 실패·누락 ${badDots.length}곳(${badDots.map((d) => `${d.modelName}:${d.status === 'failed' ? '실패' : '누락'}`).join(', ')})은 언급 안 함이 아니에요.`}
          </p>
        ) : null}

        {card.db.exact ? (
          <div className="v91-card-nums" data-testid={`v91-nums-${card.slug}`}>
            <span className="v91-num">
              <small>당류</small>
              <b>
                {card.db.sugar}
                <i> g</i>
              </b>
            </span>
            <span className="v91-num">
              <small>열량</small>
              <b>
                {card.db.kcal}
                <i> kcal</i>
              </b>
            </span>
            <span className="v91-basis-note" data-testid={`v91-basis-note-${card.slug}`}>
              {`${card.db.basis ?? ''}당 · 포장 1개 분량 아님`}
            </span>
          </div>
        ) : (
          <div className="v91-card-nums v91-card-nums-none" data-testid={`v91-nums-${card.slug}`}>
            <span className="v91-badge-neutral" data-testid={`v91-badge-${card.slug}`}>
              {card.grouped ? '두 맛 묶음 · 확인 필요' : '영양 수치 없음 · 확인 필요'}
            </span>
            <p className="v91-grouped-note" data-testid={`v91-grouped-note-${card.slug}`}>
              {card.groupedNote}
            </p>
            <div className="v91-cta-row">
              <Link href={card.scanHref} className="v91-cta v91-cta-scan" data-testid={`v91-scan-${card.slug}`}>
                뒷면 찍기
              </Link>
              <button type="button" className="v91-cta" onClick={searchAgain} data-testid={`v91-search-again-${card.slug}`}>
                맛별 검색
              </button>
            </div>
          </div>
        )}
      </div>

      {hints.length ? (
        <ul className="v91-profile-hints" data-testid={`v91-profile-hints-${card.slug}`}>
          {hints.map((h) => (
            <li key={h.key} className={`v91-profile-hint is-${h.tone}`} data-hint={h.key}>
              {h.text}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="v91-card-body" id={bodyId} data-testid={`v91-card-body-${card.slug}`} hidden={!open}>
        <p className="v91-body-k">AI가 이 제품을 말한 답변</p>
        <p className="v91-quote-warn" data-testid={`v91-quote-warn-${card.slug}`}>
          AI 답변 원문이에요. 당알코올·건강 관련 주장은 확인하지 않았어요.
        </p>
        <ul className="v91-mentions">
          {card.mentions.map((m) => (
            <li key={m.modelId} className="v91-mention" data-testid={`v91-mention-${m.modelId}`}>
              <p className="v91-m-head">
                <b>{m.modelName}</b>
                <span>{rankText(m.mentionRank)}</span>
              </p>
              {m.excerpt ? (
                <blockquote className="v91-quote" data-testid={`v91-quote-${m.modelId}`}>
                  {`“${m.excerpt}”`}
                </blockquote>
              ) : (
                <p className="v91-quote-none" data-testid={`v91-quote-none-${m.modelId}`}>
                  관련 원문 발췌 없음
                </p>
              )}
              <p className="v91-cites" data-testid={`v91-cites-${m.modelId}`}>
                {m.citationCount
                  ? `이 답변의 인용 ${m.citationCount}건 — ${m.citationDomains.join(' · ')}`
                  : '이 답변의 인용 없음'}
              </p>
            </li>
          ))}
        </ul>
        <p className="v91-note">
          등장 순번은 답변 안 순서일 뿐 추천 1순위(선호)가 아니에요. 인용은 질문 전체 답변에 붙은 인용이에요.
        </p>

        <div className="v91-db" data-testid={`v91-db-${card.slug}`}>
          {card.db.exact ? (
            <>
              <p className="v91-db-head">
                {`식약처 공개 DB · ${card.db.basis ?? ''}당 · 기준일 ${card.db.date}`}
              </p>
              <dl className="v91-db-grid">
                <div>
                  <dt>당류</dt>
                  <dd>
                    {card.db.sugar}
                    <small> g</small>
                  </dd>
                </div>
                <div>
                  <dt>열량</dt>
                  <dd>
                    {card.db.kcal}
                    <small> kcal</small>
                  </dd>
                </div>
                <div>
                  <dt>나트륨</dt>
                  <dd>
                    {card.db.sodium}
                    <small> mg</small>
                  </dd>
                </div>
              </dl>
              <p className="v91-db-unit" data-testid={`v91-db-unit-${card.slug}`}>
                {`${card.db.basis ?? ''}당 · 포장 1개 분량 아님`}
              </p>
              <p className="v91-db-note">
                {card.db.conflict
                  ? `같은 이름의 공식 행 ${card.db.rows}건의 값이 달라 범위로 적었어요. 포장의 영양정보도 함께 확인해 주세요.`
                  : `공식 행 ${card.db.rows}건의 값이 같아 하나의 숫자로 적었어요.`}
              </p>
            </>
          ) : (
            <>
              <p className="v91-db-head">식약처 공개 DB · 이름 정확 일치 없음</p>
              <p className="v91-db-none" data-testid={`v91-db-none-${card.slug}`}>
                당류 · 열량 <b>{card.db.notExactNote ?? '포장 확인'}</b>
              </p>
              <p className="v91-db-note">{card.groupedNote}</p>
              <div className="v91-cta-row">
                <Link href={card.scanHref} className="v91-cta v91-cta-scan" data-testid={`v91-scan-body-${card.slug}`}>
                  뒷면 찍기
                </Link>
                <button
                  type="button"
                  className="v91-cta"
                  onClick={searchAgain}
                  data-testid={`v91-search-again-body-${card.slug}`}
                >
                  맛별 검색
                </button>
              </div>
            </>
          )}
        </div>

        <div className="v91-card-actions">
          {saved ? (
            <Link href="/basket" className="v91-saved" data-testid={`v91-saved-${card.slug}`}>
              담김 · 내 목록 보기 →
            </Link>
          ) : (
            <button type="button" className="v91-save" onClick={save} data-testid={`v91-save-${card.slug}`}>
              내 목록에 담기
            </button>
          )}
          {compared ? (
            <Link href="/compare" className="v91-compared" data-testid={`v91-compare-link-${card.slug}`}>
              비교 담김 · 비교 보기 →
            </Link>
          ) : (
            <button
              type="button"
              className="v91-compare-btn"
              onClick={addToCompare}
              data-testid={`v91-compare-add-${card.slug}`}
            >
              비교 담기
            </button>
          )}
          {card.productHref ? (
            <Link href={card.productHref} className="v91-detail" data-testid={`v91-detail-${card.slug}`}>
              제품 자세히 보기 →
            </Link>
          ) : null}
        </div>
        {compareMsg ? (
          <p role="alert" className="v91-alert" data-testid={`v91-compare-alert-${card.slug}`}>
            {compareMsg} <Link href="/compare">비교 화면으로 →</Link>
          </p>
        ) : null}
        {failed ? (
          <p role="alert" className="v91-alert">
            내 목록을 사용할 수 없어요. 브라우저의 저장 권한을 확인해 주세요.
          </p>
        ) : null}
      </div>
    </article>
  );
}
