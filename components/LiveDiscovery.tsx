'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import {
  contrastQuotes,
  discoveryFromBaseline,
  discoveryFromRows,
  discoveryHeadline,
  type DiscoverySummary,
} from '@/lib/liveDiscovery';
import { pinCell, type PinProductLike } from '@/lib/safetyPin';
import { productPath, questionPath } from '@/lib/slug';
import './live.css';

export interface DiscoveryFallback {
  answers: number;
  kcal: number;
  sugar: number;
  sodium: number;
  sweetener: number;
  origin: number;
}

interface Props {
  questionSlug: string;
  questionText: string;
  genrankUrl: string;
  week: string;
  fallback: DiscoveryFallback;
  /** 같은 질문에서 AI가 추천한 제품 중 식약처 공식값과 나란히 보여 줄 제품 (보통 A·B 2개) */
  pinProducts?: PinProductLike[];
  productSlug?: string;
  compact?: boolean;
}

const SOURCE_TEXT = {
  live: '실시간 조회',
  cache: '최근 정상 조회',
  snapshot: '스냅샷 기준일',
} as const;

const REASON_TEXT: Record<string, string> = {
  unconfigured: '서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.',
  timeout: '응답이 늦어 기준 주 스냅샷으로 표시합니다.',
  unavailable: 'GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.',
  limited: '조회 한도에 도달해 잠시 후 다시 갱신합니다.',
  empty: '이번 응답에 읽을 수 있는 답변이 없습니다.',
  invalid: '측정 주 또는 응답 형식을 확인할 수 없습니다.',
  previous: '새 측정이 아직 도착하지 않아 이전 자료를 표시합니다.',
};

/** v7 「이 서비스 아니면 알 수 없는 발견」 — 실시간 GenRank 응답에서 런타임에 다시 센 수치·원문 인용·모델별 매트릭스. */
export function LiveDiscovery({ questionSlug, questionText, genrankUrl, week, fallback, pinProducts, productSlug, compact }: Props) {
  const [data, setData] = useState<WeeklyApiResult | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!questionSlug) return;
    const abort = new AbortController();
    let active = true;
    setError('');
    const timer = setTimeout(() => abort.abort(), 7000);
    fetch('/api/genrank/' + encodeURIComponent(questionSlug), { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const payload: WeeklyApiResult = await r.json();
        if (payload.slug !== questionSlug || !payload.rows?.length) throw new Error();
        if (active) setData(payload);
      })
      .catch(() => {
        if (active) setError(abort.signal.aborted ? REASON_TEXT.timeout : REASON_TEXT.unavailable);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
    };
  }, [questionSlug, attempt]);

  const view = data?.slug === questionSlug ? data : null;
  const discovery: DiscoverySummary | null = useMemo(() => {
    if (view) return discoveryFromRows(view.rows);
    if (error) return discoveryFromBaseline(fallback);
    return null;
  }, [view, error, fallback]);

  const contrast = useMemo(() => (view && discovery ? contrastQuotes(view.rows, discovery.split) : { yes: null, no: null }), [view, discovery]);
  const shownProducts = (pinProducts ?? []).slice(0, compact ? 2 : 3);
  const headline = discovery ? discoveryHeadline(discovery) : '';

  return (
    <section className="v7-disc" id="discovery" data-testid="discovery" aria-label="이 서비스 아니면 알 수 없는 발견">
      <div className="v7-disc-top">
        <h2 className="v7-disc-kicker">이 서비스 아니면 알 수 없는 발견</h2>
        {view ? (
          <span className="v7-live-badge" data-source={view.source} data-testid="discovery-live">
            {SOURCE_TEXT[view.source]} {view.week}
          </span>
        ) : error ? (
          <button type="button" className="v7-live-badge" data-source="snapshot" onClick={() => setAttempt((n) => n + 1)}>
            스냅샷 기준일 {week} · 다시 조회
          </button>
        ) : (
          <span className="v7-live-badge" data-source="loading">
            실시간 조회 확인 중…
          </span>
        )}
      </div>

      <p className="v7-disc-q">
        <span className="v5-hc-q-k">Q.</span>
        <b>“{view?.question ?? questionText}”</b>
        {genrankUrl ? (
          <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link" data-testid="discovery-genrank">
            GenRank 원문 질문 보기 ↗
          </a>
        ) : null}
      </p>

      {discovery && discovery.total > 0 ? (
        <>
          <p className="v7-disc-head" data-testid="discovery-headline">
            {headline}
          </p>
          <ol className="v7-disc-tiles" data-testid="discovery-tiles">
            {discovery.items.map((it) => (
              <li key={it.key} data-key={it.key}>
                <span className="k">{it.label}</span>
                <b className={it.statedCount === 0 ? 'is-zero' : ''}>
                  {it.statedCount}
                  <small>/{it.total}</small>
                </b>
                <em>빠뜨림 {it.omittedCount}곳</em>
              </li>
            ))}
          </ol>
          {discovery.matrix.length > 0 ? (
            <div className="v7-disc-matrix" data-testid="discovery-matrix">
              <table>
                <thead>
                  <tr>
                    <th scope="col">말한 항목 ↓ · 모델 →</th>
                    {discovery.matrix.map((m) => (
                      <th scope="col" key={m.model} title={m.model} aria-label={m.model}>
                        {m.short}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {discovery.items.map((it) => (
                    <tr key={it.key}>
                      <th scope="row">{it.short}</th>
                      {discovery.matrix.map((m) => {
                        const ok = m.stated.includes(it.stated);
                        return (
                          <td key={m.model} data-ok={ok ? '1' : '0'} aria-label={`${m.model} · ${it.label} ${ok ? '말함' : '빠뜨림'}`}>
                            {ok ? '✓' : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="v7-disc-legend">
                ✓ 말함 · — 빠뜨림 · 답변 {discovery.total}개 각각의 원문에서 규칙으로 다시 센 값
                {view && view.omitted > 0 ? ` · 빈 응답 ${view.omitted}건 제외` : ''}
              </p>
            </div>
          ) : null}

          {discovery.split && (contrast.yes || contrast.no) ? (
            <div className="v7-disc-quotes" data-testid="discovery-quotes">
              <p className="v7-disc-quotes-k">
                엇갈린 원문 — {discovery.split.label}를 말한 모델 {discovery.split.statedCount}/{discovery.split.total} · 빠뜨린 모델{' '}
                {discovery.split.omittedCount}/{discovery.split.total}
              </p>
              {contrast.yes ? (
                <blockquote className="is-yes">
                  <b>{contrast.yes.model}</b>
                  <span>“{contrast.yes.text}”</span>
                </blockquote>
              ) : null}
              {contrast.no ? (
                <blockquote className="is-no">
                  <b>{contrast.no.model}</b>
                  <span>“{contrast.no.text}”</span>
                  <em> — {discovery.split.label} 없음</em>
                </blockquote>
              ) : null}
              <p className="v7-disc-src">출처: GenRank.com · {view?.week ?? week} 측정 응답 원문</p>
            </div>
          ) : null}
        </>
      ) : (
        <p className="v7-disc-loading">{error || '이번 주 AI 답변을 불러오는 중…'}</p>
      )}

      {shownProducts.length > 0 && discovery ? (
        <div className="v7-disc-db" data-testid="discovery-db">
          <p className="v7-disc-db-k">같은 질문에서 AI가 추천한 제품 — AI가 한 말 vs 식약처 공식값</p>
          <ul>
            {shownProducts.map((p) => {
              const sugar = pinCell(p, 'sugar');
              const kcal = pinCell(p, 'kcal');
              const isFocus = productSlug === p.slug;
              return (
                <li key={p.slug} className={isFocus ? 'is-focus' : undefined}>
                  <Link href={productPath(p.slug)} className="v7-disc-db-name" prefetch={false}>
                    {p.name}
                  </Link>
                  <span className="v7-disc-db-row" data-state={sugar.state}>
                    당류 <b>{sugar.value}</b>{' '}
                    <i className={`v7-state v7-state--${sugar.state}`}>{sugar.badge}</i>
                  </span>
                  <span className="v7-disc-db-row" data-state={kcal.state}>
                    열량 <b>{kcal.value}</b> <i className={`v7-state v7-state--${kcal.state}`}>{kcal.badge}</i>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="v7-disc-links">
        {questionSlug ? <Link href={questionPath(questionSlug)}>기준 주 답변 전문 →</Link> : null}
        {genrankUrl ? (
          <a href={genrankUrl} target="_blank" rel="noopener noreferrer">
            출처: GenRank.com · GenRank 원문 질문 보기 ↗
          </a>
        ) : null}
      </div>
    </section>
  );
}
