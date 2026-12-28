'use client';

import { useEffect, useState } from 'react';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import { missingItemLabels } from '@/lib/liveDiscovery';

interface Props {
  productSlug: string;
  productName: string;
  questionSlug: string;
  questionText: string;
  genrankUrl: string;
  /** 스냅샷 기준 주 인용 (실시간 응답에 이 제품을 말한 답변이 있을 때만 실시간 값으로 갱신) */
  quoteText: string | null;
  quoteModel: string | null;
  week: string;
  genrankDate: string;
  missingText: string;
  mentionedText: string;
  questionCount: number;
  modelCount: number;
}

const SOURCE_LABEL = { live: '실시간 조회', cache: '최근 정상 조회', edition: '최근 정상 조회', snapshot: '스냅샷 기준일' } as const;

/**
 * v7 — 제품 상세 히어로의 AI 답변·모델명·측정일·누락 항목을 /api/genrank/[slug] 실시간 응답으로 갱신한다.
 * API가 실패하거나 이번 주 응답에 이 제품을 직접 언급한 답변이 없으면 기준 주 스냅샷 값을 그대로 두고 그렇다고 밝힌다.
 */
export function ProductLive({
  productSlug,
  productName,
  questionSlug,
  questionText,
  genrankUrl,
  quoteText,
  quoteModel,
  week,
  genrankDate,
  missingText,
  mentionedText,
  questionCount,
  modelCount,
}: Props) {
  const [live, setLive] = useState<WeeklyApiResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!questionSlug) return;
    const abort = new AbortController();
    let active = true;
    setFailed(false);
    const timer = setTimeout(() => abort.abort(), 7000);
    fetch('/api/genrank/' + encodeURIComponent(questionSlug), { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const payload: WeeklyApiResult = await r.json();
        if (payload.slug !== questionSlug || !payload.rows?.length) throw new Error();
        if (active) setLive(payload);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
    };
  }, [questionSlug, attempt]);

  const view = live?.slug === questionSlug ? live : null;
  const row = view?.rows.find((r) => r.entities.includes(productSlug)) ?? null;
  const liveQuote = row ? row.quotes?.[productSlug] ?? row.excerpt : null;
  const quote = row ? liveQuote : quoteText;
  const model = row ? row.model : quoteModel ?? 'GenRank.com 측정 응답';
  const date = view ? view.week : genrankDate;
  const missing = row ? missingItemLabels(row.stated).join(' · ') || '없음' : missingText;
  const mentioned = row ? ['당류', '열량', '나트륨', '감미료 이름', '원산지'].filter((x) => row.stated.includes(x)).join(' · ') : mentionedText;
  const liveUsed = Boolean(view && row && (view.source === 'live' || view.source === 'cache' || view.source === 'edition'));
  const stage = view ? `${SOURCE_LABEL[view.source]} ${view.week}` : failed ? `스냅샷 기준일 ${week}` : null;

  return (
    <>
      <blockquote className="v5-pd-quote" data-testid="product-quote" data-live={liveUsed ? '1' : '0'}>
        {quote
          ? `“${quote}”`
          : 'AI 답변의 추천 목록에 이름이 올랐지만, 이 제품을 설명한 문장은 찾지 못했습니다.'}
        <cite>
          — {model} · Q. {questionText}
          {stage ? (
            <span className="v7-live-badge v7-pd-live" data-source={view?.source ?? 'snapshot'} data-testid="product-live">
              {stage}
            </span>
          ) : null}
        </cite>
      </blockquote>

      <p className="v5-pd-question" data-testid="product-question">
        <span className="v5-pd-q-k">실제 질문</span>
        <b>“{questionText}”</b>
        <span className="v5-pd-src">출처: GenRank.com ·</span>
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v5-pd-genrank" data-testid="product-genrank">
          GenRank 원문 질문 보기 ↗
        </a>
        <em className="v5-pd-date" data-testid="product-date">
          측정일 {date}
        </em>
      </p>
      <p className="v5-pd-missing" data-testid="product-missing">
        <span>
          {row ? '이 답변에서 빠진 항목' : 'AI 답변에 없는 정보'}: <b>{missing}</b>
        </span>
        {mentioned ? <em>AI가 말한 항목: {mentioned}</em> : null}
      </p>
      {failed ? (
        <p className="v7-pd-note">
          실시간 응답을 불러오지 못해 기준 주({week}) 스냅샷 인용을 표시합니다.{' '}
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            다시 조회
          </button>
        </p>
      ) : view && !row && (view.source === 'live' || view.source === 'cache') ? (
        <p className="v7-pd-note">
          이번 주 실시간 응답 {view.rows.length}곳 중 {productName}을(를) 직접 언급한 답변이 없어 기준 주({week}) 인용을 유지합니다. AI 언급{' '}
          {modelCount}곳 · 질문 {questionCount}개.
        </p>
      ) : null}
    </>
  );
}
