'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import {
  changeEvidence,
  contrastQuotes,
  discoveryFromBaseline,
  discoveryFromRows,
  discoveryHeadline,
  evidenceLines,
  honestCases,
  sourceLine,
  type DiscoveryInitial,
  type DiscoverySummary,
  type HonestMeta,
} from '@/lib/liveDiscovery';
import { pinCell, type PinProductLike } from '@/lib/safetyPin';
import { productPath, questionPath, scanPath } from '@/lib/slug';
import './live.css';

export interface DiscoveryFallback {
  answers: number;
  kcal: number;
  sugar: number;
  sodium: number;
  sweetener: number;
  origin: number;
}

/** PosterHome 이 한 번만 조회해서 결정 스티커와 함께 쓰는 실시간 조회 상태 (v8.1) */
export interface LiveDiscoveryState {
  live: WeeklyApiResult | null;
  /** '' | 'timeout' | 'unavailable' */
  failed: string;
  retry: () => void;
}

interface Props {
  questionSlug: string;
  questionText: string;
  genrankUrl: string;
  week: string;
  fallback: DiscoveryFallback;
  /**
   * v8 — 서버 컴포넌트가 data/snapshot.json 기준 실제 값·원문 인용·근거 문장으로 조립해 넘기는 첫 화면 데이터.
   * 첫 HTML(SSR)에 이 값이 그대로 있고, 클라이언트에서 /api/genrank 로 갱신한다.
   */
  initial?: DiscoveryInitial | null;
  /** 같은 질문에서 AI가 추천한 제품 중 식약처 공식값과 나란히 보여 줄 제품 (보통 A·B 2개) */
  pinProducts?: PinProductLike[];
  productSlug?: string;
  compact?: boolean;
  /** v8.1 — 부모가 조회를 맡길 때 넘긴다(홈). 없으면 이 컴포넌트가 직접 조회한다. */
  liveState?: LiveDiscoveryState;
}

const SOURCE_TEXT = {
  live: '실시간 조회',
  edition: '최근 정상 조회',
  cache: '최근 정상 조회',
  snapshot: '스냅샷 기준일',
} as const;

const REASON_TEXT: Record<string, string> = {
  unconfigured: '서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.',
  timeout: '응답이 늦어 기준 주 스냅샷으로 표시합니다.',
  unavailable: 'GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.',
  limited: '조회 한도에 도달해 잠시 후 다시 갱신합니다.',
  empty: '이번 응답에 읽을 수 있는 답변이 없어 기준 주 스냅샷으로 표시합니다.',
  invalid: '측정 주 또는 응답 형식을 확인할 수 없어 기준 주 스냅샷으로 표시합니다.',
  previous: '새 측정이 아직 도착하지 않아 기준 주 스냅샷을 표시합니다.',
};

/**
 * v8.1 「이 서비스 아니면 알 수 없는 발견」 — 스냅샷 기준 주 데이터를 SSR로 먼저 그리고,
 * 클라이언트에서 /api/genrank 실시간 응답으로 갱신한다.
 * 출처(스냅샷 / 최근 정상 조회 / 실시간)와 측정 주를 항상 함께 적고,
 * 지난 주 → 이번 주 변화는 모델·원문 근거가 확인된 항목만 표시한다.
 */
export function LiveDiscovery({
  questionSlug,
  questionText,
  genrankUrl,
  week,
  fallback,
  initial,
  pinProducts,
  productSlug,
  compact,
  liveState,
}: Props) {
  const controlled = Boolean(liveState);
  const [innerLive, setInnerLive] = useState<WeeklyApiResult | null>(null);
  const [innerFailed, setInnerFailed] = useState('');
  const [attempt, setAttempt] = useState(0);

  // v8 — 첫 렌더(SSR 포함)에는 서버에서 넘어온 스냅샷 행을 그대로 쓴다. 대기 문구 없음.
  const snap = useMemo<DiscoveryInitial | null>(() => (initial && initial.slug === questionSlug ? initial : null), [initial, questionSlug]);

  useEffect(() => {
    if (controlled || !questionSlug) return;
    const abort = new AbortController();
    let active = true;
    setInnerFailed('');
    const timer = setTimeout(() => abort.abort(), 7000);
    fetch('/api/genrank/' + encodeURIComponent(questionSlug), { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const payload: WeeklyApiResult = await r.json();
        if (payload.slug !== questionSlug || !payload.rows?.length) throw new Error();
        if (active) setInnerLive(payload);
      })
      .catch(() => {
        if (active) setInnerFailed(abort.signal.aborted ? 'timeout' : 'unavailable');
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
    };
  }, [questionSlug, attempt, controlled]);

  const live = controlled ? liveState!.live : innerLive;
  const failed = controlled ? liveState!.failed : innerFailed;
  const retry = () => (controlled ? liveState!.retry() : setAttempt((n) => n + 1));

  const view = live?.slug === questionSlug ? live : null;
  const rows = view ? view.rows : snap ? snap.rows : null;
  const source: 'live' | 'cache' | 'edition' | 'snapshot' = view ? view.source : 'snapshot';
  const shownWeek = view ? view.week : snap ? snap.week : week;
  const shownQuestion = view?.question ?? (snap ? snap.question : questionText);

  const discovery: DiscoverySummary = useMemo(() => {
    if (rows) return discoveryFromRows(rows);
    return discoveryFromBaseline(fallback);
  }, [rows, fallback]);

  const contrast = useMemo(
    () => (rows ? contrastQuotes(rows, discovery.split) : { yes: null, no: null }),
    [rows, discovery],
  );
  const evidence = useMemo(() => (rows ? evidenceLines(rows, discovery) : []), [rows, discovery]);

  // v8.1 — 지난 주(스냅샷 기준 주) → 이번 주(실시간 응답) 변화. 모델·원문 근거가 확인된 항목만.
  const baselineWeek = view?.baseline?.week ?? week;
  const baselineCounts = view?.baseline ?? fallback;
  const changes = useMemo(() => {
    if (!view || !rows || shownWeek === baselineWeek) return [];
    return changeEvidence(rows, baselineCounts);
  }, [view, rows, shownWeek, baselineWeek, baselineCounts]);

  // v8.1 — AI는 말했지만 식약처 공개 DB에 없는 제품(정직 사례)
  const honest = useMemo(
    () =>
      view && rows
        ? honestCases(rows as unknown as Parameters<typeof honestCases>[0])
        : [],
    [view, rows],
  );

  const shownProducts = (pinProducts ?? []).slice(0, compact ? 2 : 3);
  const headline = discoveryHeadline(discovery);
  const reasonNote = failed
    ? REASON_TEXT[failed] ?? REASON_TEXT.unavailable
    : view && view.source === 'snapshot' && view.reason
      ? REASON_TEXT[view.reason]
      : '';
  const apiLine = view ? sourceLine(source, shownWeek) : `기준 주 ${shownWeek} 스냅샷 · GenRank.com API`;

  return (
    <section className="v7-disc v8-disc v81-disc" id="discovery" data-testid="discovery" aria-label="이 서비스 아니면 알 수 없는 발견">
      <div className="v7-disc-top">
        <h2 className="v7-disc-kicker">이 서비스 아니면 알 수 없는 발견</h2>
        <span className="v7-live-badge" data-source={source} data-testid="discovery-live" data-week={shownWeek}>
          {SOURCE_TEXT[source]} {shownWeek}
        </span>
      </div>

      {/* v8.1 — 세 날짜 분리: 기준 주 스냅샷 / 이번 주 실시간 조회 / (스티커의) 식약처 DB 기준일 */}
      <p className="v81-source-line" data-testid="discovery-source-line" data-source={source} data-week={shownWeek}>
        {apiLine}
      </p>

      {/* v8.1 — 실패·지연·키 없음 안내는 블록 맨 위에서 바로 보이게 */}
      {reasonNote ? (
        <p className="v8-disc-note v81-disc-note" data-testid="discovery-note" role="status">
          {reasonNote}{' '}
          <button type="button" onClick={retry}>
            다시 조회
          </button>
        </p>
      ) : null}

      {view && view.source !== 'snapshot' && view.week !== week ? (
        <p className="v8-disc-note v81-disc-note" data-testid="discovery-newer">
          기준 주 스냅샷({week})보다 새 측정 {view.week}이(가) 도착해 실시간 응답 기준으로 표시합니다.
        </p>
      ) : null}

      <p className="v7-disc-q">
        <span className="v5-hc-q-k">Q.</span>
        <b>“{shownQuestion}”</b>
        {genrankUrl ? (
          <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link v82-gr-with-url" data-testid="discovery-genrank">
            GenRank 원문 질문 보기 ↗{' '}
            <span className="v82-url-text" data-testid="discovery-genrank-url">
              {genrankUrl}
            </span>
          </a>
        ) : null}
      </p>

      {discovery.total > 0 ? (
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

          {changes.length > 0 ? (
            <div className="v81-change" data-testid="discovery-change" data-week={shownWeek}>
              <p className="v81-change-k">
                지난 주({baselineWeek}) → 이번 주({shownWeek}) 변화 · 응답 원문에서 다시 센 값 · 모델·근거 문장 확인됨
              </p>
              <ul>
                {changes.map((c) => (
                  <li key={c.key} data-key={c.key} data-testid={`change-${c.key}`}>
                    <div className="v81-change-head">
                      <span className="v81-change-name">{c.label}</span>
                      <b className="v81-change-num">
                        지난 주 {c.before}/{c.total} → 이번 주 {c.after}/{c.total}
                      </b>
                    </div>
                    <div className="v81-change-models">말한 모델: {c.models.join(' · ')}</div>
                    <ul className="v81-change-quotes">
                      {c.quotes.map((q) => (
                        <li key={q.model}>
                          <em>{q.model}</em> “{q.text}”
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {honest.length > 0 ? (
            <div className="v81-honest" data-testid="discovery-honest">
              <p className="v81-honest-k">이번 주 AI 답변에 수치가 나왔지만 식약처 공개 DB에는 없는 제품 — 확인된 척하지 않습니다</p>
              <ul>
                {honest.map((h) => (
                  <li key={h.slug} data-slug={h.slug} data-testid={`honest-${h.slug}`}>
                    <div className="v81-honest-head">
                      <Link href={productPath(h.slug)} className="v7-disc-db-name" prefetch={false}>
                        {h.name}
                      </Link>
                      <span className="v81-honest-values">
                        {h.serving ? <i>{h.serving} 기준</i> : null}
                        {h.sugar ? <b>당류 {h.sugar}</b> : null}
                        {h.kcal ? <b>열량 {h.kcal}</b> : null}
                      </span>
                    </div>
                    <div className="v81-honest-badges">
                      <span className="v81-badge" data-kind="ai">
                        AI 말함 · {h.model}
                      </span>
                      <span className="v81-badge" data-kind="db">
                        식약처 DB 미수록
                      </span>
                      <span className="v81-badge" data-kind="scan">
                        직접 촬영 필요
                      </span>
                    </div>
                    <p className="v81-honest-quote">“{h.quote}”</p>
                    <Link href={scanPath(h.slug)} className="v8-scan-link" data-testid={`honest-scan-${h.slug}`}>
                      {h.name} 뒷면 찍어 확인 → /scan
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="v8-ev" data-testid="discovery-evidence">
            <p className="v8-ev-k">응답 원문에서 찾은 근거 문장 — 규칙으로 다시 센 값의 원문</p>
            {evidence.length > 0 ? (
              <ul>
                {evidence.map((e) => (
                  <li key={e.key}>
                    <b>
                      {e.label} {e.count}/{e.total}
                    </b>{' '}
                    <span>— {e.model}</span> “{e.text}”
                  </li>
                ))}
              </ul>
            ) : (
              <p className="v8-ev-none">이 질문의 응답 {discovery.total}개에는 이 5개 항목을 말한 문장이 없습니다(0/{discovery.total}).</p>
            )}
          </div>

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

          {contrast.yes || contrast.no ? (
            <div className="v7-disc-quotes" data-testid="discovery-quotes">
              <p className="v7-disc-quotes-k">
                엇갈린 원문 — {discovery.split?.label}를 말한 모델 {discovery.split?.statedCount}/{discovery.split?.total} · 빠뜨린 모델{' '}
                {discovery.split?.omittedCount}/{discovery.split?.total}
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
                  <em> — {discovery.split?.label} 없음</em>
                </blockquote>
              ) : null}
              <p className="v7-disc-src">출처: GenRank.com · {shownWeek} 측정 응답 원문</p>
            </div>
          ) : null}
        </>
      ) : (
        <p className="v7-disc-loading" data-testid="discovery-empty">
          이 질문의 응답에서 읽을 수 있는 값이 없습니다.
        </p>
      )}

      {shownProducts.length > 0 ? (
        <div className="v7-disc-db" data-testid="discovery-db">
          <p className="v7-disc-db-k">같은 질문에서 AI가 추천한 제품 — AI가 한 말 vs 식약처 공개값</p>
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
                    당류 <b>{sugar.value}</b> <i className={`v7-state v7-state--${sugar.state}`}>{sugar.badge}</i>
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
            출처: GenRank.com · GenRank 원문 질문 보기 ↗{' '}
            <span className="v82-url-text">{genrankUrl}</span>
          </a>
        ) : null}
      </div>
    </section>
  );
}
