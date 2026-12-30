'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  clearBasket,
  readBasket,
  removeBasketItem,
  setBasketCheck,
  setBasketReason,
  updateBasketDecision,
  type BasketDecision,
  type BasketItem,
} from '@/lib/basket';
import { buildIcs, downloadText, nextReminderDay } from '@/lib/ics';
import { nextWeekStart } from '@/lib/facts';
import { diffFromBaseline, type ChangeNote } from '@/lib/liveDiscovery';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import { productPath, scanPath } from '@/lib/slug';
import { QuestionSource } from './QuestionSource';
import { DECISION_LABEL, criterionDef } from '@/lib/decision';
import { pairAction, validApiRows, validMeasurementWeek } from '@/lib/pairAction';
import { detailLines, detailText, kstStamp, recheckDecision, type RecheckFetchError } from '@/lib/recheck';

export interface CatalogEntry {
  slug: string;
  name: string;
  group: string;
  questionSlug: string;
  line: string;
  /** v7 — 선택 전 안전핀 확인 상태: 확인 완료(AI 말함 + 식약처 확인됨) / 직접 촬영 필요 */
  confirmed: number;
  scanNeeded: number;
  verified: boolean;
  /** v8.2 — 재확인 비교용 식약처 공개 DB 메타 */
  dbSourceDate?: string | null;
  dbMatch?: 'exact' | 'contains' | null;
  dbBasis?: string | null;
  values?: { sugar: string | null; kcal: string | null };
  /** 이 제품 엔티티가 붙은 기준 주 답변의 질문 내 번호 */
  baselineRows: Record<string, number[]>;
}

export interface QuestionBaseline {
  week: string;
  answers: number;
  sugar: number;
  kcal: number;
  sodium: number;
  sweetener: number;
  origin: number;
}

interface Props {
  catalog: Record<string, CatalogEntry>;
  week: string;
  siteUrl: string;
  /** v8.2 — /api 조회가 실패해도 기준 주 통계로 비교할 수 있게 서버에서 넘긴다 */
  questionBaseline: Record<string, QuestionBaseline>;
}

const SOURCE_LABEL = { live: '실시간 조회', cache: '최근 정상 조회', snapshot: '스냅샷 기준일' } as const;

/** 제출 당시의 질문이 제품 대표 질문과 다를 수 있다. 구형 저장에만 대표 질문을 쓴다. */
function savedQuestion(item: BasketItem, catalog: Props['catalog']) {
  const entry = catalog[item.slug];
  const q = item.questionSlug ?? entry?.questionSlug;
  return q && Object.hasOwn(entry?.baselineRows ?? {}, q) ? q : '';
}

function savedPair(item: BasketItem, catalog: Props['catalog'], q: string) {
  const a = item.pairSlugs ? catalog[item.pairSlugs[0]] : undefined;
  const b = item.pairSlugs ? catalog[item.pairSlugs[1]] : undefined;
  const key = item.criterion;
  const sameQuestion = a && b && Object.hasOwn(a.baselineRows ?? {}, q) && Object.hasOwn(b.baselineRows ?? {}, q);
  const comparable = Boolean(
    sameQuestion && a.dbMatch === 'exact' && b.dbMatch === 'exact' && a.dbBasis && a.dbBasis === b.dbBasis &&
    key && key !== 'sweetener' && a.values?.[key] && b.values?.[key],
  );
  return { a, b, comparable };
}

/** AI 답변 근거, 식약처 기준 주 값, 실물 포장 중 해당하는 한 곳으로만 안내한다. */
function BasketAction({ item, catalog, baseline, live }: {
  item: BasketItem;
  catalog: Props['catalog'];
  baseline: QuestionBaseline;
  live: WeeklyApiResult | null;
}) {
  const { criterion, pairSlugs } = item;
  const questionSlug = savedQuestion(item, catalog);
  const { a, b, comparable } = savedPair(item, catalog, questionSlug);
  const action = pairAction({
    live, questionSlug, pairSlugs, criterion, comparable,
    baselineWeek: item.baselineWeek ?? item.savedWeek ?? baseline.week,
    expectedAnswers: baseline.answers,
  });
  if (!a || !b || !criterion) return null;
  const preferred = a.slug === item.slug ? 'A' : 'B';
  const missing = action.missing.includes(preferred) ? preferred : action.missing[0];
  const target = missing === 'A' ? a : b;
  const href = '/?' + new URLSearchParams({ a: a.slug, b: b.slug, criterion });
  return (
    <div className="basket83-action" data-testid="basket-action" data-kind={action.kind}>
      <p>{action.message}</p>
      {action.kind === 'evidence' ? (
        <details>
          <summary>{action.label}</summary>
          {action.evidence.map(({ side, model, text }, i) => (
            <p key={i}><strong>{side === 'A' ? a.name : b.name} · {model}</strong><br />“{text}”</p>
          ))}
          <QuestionSource slug={questionSlug} label="두 제품" />
        </details>
      ) : action.kind === 'flip' && criterion !== 'sweetener' ? (
        <details>
          <summary>{action.label} · {target.name}</summary>
          <p>식약처 공개 DB · {criterionDef(criterion).short} <strong>{target.values?.[criterion]}/{target.dbBasis}</strong></p>
          <Link href={href}>두 제품 다시 보기</Link>
        </details>
      ) : action.kind === 'baseline' ? (
        <Link href={href}>{action.label}</Link>
      ) : (
        <Link href={scanPath(item.slug)}>{action.label}</Link>
      )}
    </div>
  );
}

/** 장바구니 — localStorage에만 저장 (계정 없음). 읽기 실패 시 [다시 시도] 안내. */
export function BasketView({ catalog, week, siteUrl, questionBaseline }: Props) {
  const [items, setItems] = useState<BasketItem[] | null>(null);
  const [readError, setReadError] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [live, setLive] = useState<Record<string, WeeklyApiResult | null>>({});
  const [checked, setChecked] = useState<Record<string, WeeklyApiResult | null>>({});
  const [recheckLoading, setRecheckLoading] = useState<Record<string, boolean>>({});

  const load = useCallback(() => {
    try {
      setItems(readBasket());
      setReadError(false);
    } catch {
      setReadError(true);
      setItems(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 이유를 편집할 때마다 실시간 API를 다시 부르지 않는다.
  const questionKey = [...new Set(items?.map((it) => savedQuestion(it, catalog)).filter(Boolean))].sort().join(',');

  // v7 — 매주 GenRank 새 측정일 기준 재확인: 담긴 제품의 질문을 실시간 /api/genrank 로 다시 조회해 기준 주와 달라진 항목을 표시한다.
  useEffect(() => {
    if (!questionKey) return;
    const questionSlugs = questionKey.split(',');
    const abort = new AbortController();
    let active = true;
    const timer = setTimeout(() => abort.abort(), 8000);
    (async () => {
      const next: Record<string, WeeklyApiResult | null> = {};
      await Promise.all(
        questionSlugs.map(async (slug) => {
          try {
            const r = await fetch('/api/genrank/' + encodeURIComponent(slug), { signal: abort.signal });
            if (!r.ok) throw new Error();
            const payload: WeeklyApiResult = await r.json();
            const expected = questionBaseline[slug];
            next[slug] =
              expected && payload.slug === slug && (payload.source === 'live' || payload.source === 'cache') &&
              !payload.reason && payload.omitted === 0 && validMeasurementWeek(payload.week) && payload.week >= expected.week && payload.baseline?.week === expected.week &&
              payload.rows?.length === expected.answers && validApiRows(payload.rows) ? payload : null;
          } catch {
            next[slug] = null;
          }
        }),
      );
      if (active) setLive(next);
    })().finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
    };
  }, [questionKey, questionBaseline]);

  const remove = (slug: string) => {
    try {
      setItems(removeBasketItem(slug));
      setStatus('장바구니에서 뺐어요.');
    } catch {
      setStatus('장바구니에서 빼지 못했어요. 다시 시도해 주세요.');
    }
  };

  const clear = () => {
    try {
      setItems(clearBasket());
      setStatus('장바구니를 비웠어요.');
    } catch {
      setStatus('장바구니를 비우지 못했어요. 다시 시도해 주세요.');
    }
  };

  const saveAllIcs = () => {
    try {
      const nextWeek = nextReminderDay();
      const names = (items ?? []).map((x) => catalog[x.slug]?.name ?? x.name);
      const ics = buildIcs({ names, url: `${siteUrl}/basket`, nextDate: nextWeek });
      downloadText(`뒷면스티커-다음측정-${nextWeek}.ics`, ics);
      setStatus(`다음 측정일(${nextWeek} 09:00) 주간 리마인더 .ics를 저장했어요.`);
    } catch {
      setStatus('캘린더 파일을 만들지 못했어요. 다시 시도해 주세요.');
    }
  };

  const changeReason = (slug: string, value: string) => {
    try {
      setItems(setBasketReason(slug, value));
    } catch {
      setStatus('고른 이유를 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.');
    }
  };

  /** v8.2 — 「이번 주, 내 선택 다시 뒤집기」: /api/genrank/{slug} 를 그대로 호출해 같은 기준으로 다시 대조한다. */
  const runRecheck = async (it: BasketItem) => {
    const entry = catalog[it.slug];
    const qSlug = savedQuestion(it, catalog);
    setRecheckLoading((prev) => ({ ...prev, [it.slug]: true }));
    let livePayload: WeeklyApiResult | null = null;
    let fetchError: RecheckFetchError = null;
    if (!qSlug) {
      fetchError = 'http';
    } else {
      const abort = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        abort.abort();
      }, 8000);
      try {
        const r = await fetch('/api/genrank/' + encodeURIComponent(qSlug), { signal: abort.signal, cache: 'no-store' });
        if (r.status === 429) fetchError = 'limited';
        else if (!r.ok) fetchError = 'http';
        else {
          const payload = (await r.json()) as WeeklyApiResult;
          if (payload?.slug !== qSlug || !payload.baseline || !Number.isInteger(payload.omitted)) fetchError = 'http';
          else livePayload = payload;
        }
      } catch {
        fetchError = timedOut ? 'timeout' : 'http';
      } finally {
        clearTimeout(timer);
      }
    }

    const base =
      questionBaseline[qSlug] ?? {
        week: it.baselineWeek ?? it.savedWeek ?? week,
        answers: 0,
        sugar: 0,
        kcal: 0,
        sodium: 0,
        sweetener: 0,
        origin: 0,
      };
    const pairSlugs = it.pairSlugs;
    const { a: ca, b: cb, comparable } = savedPair(it, catalog, qSlug);
    const aRows = ca?.baselineRows?.[qSlug];
    const bRows = cb?.baselineRows?.[qSlug];
    const baselineMentions = aRows && bRows
      ? { a: aRows.length, b: bRows.length, together: aRows.filter(row => bRows.includes(row)).length }
      : null;

    const result = recheckDecision({
      item: {
        slug: it.slug,
        name: it.name,
        criterion: it.criterion,
        savedWeek: it.savedWeek,
        baselineWeek: it.baselineWeek,
        questionSlug: qSlug,
        pairSlugs,
        dbSourceDate: it.dbSourceDate,
      },
      pair: {
        aName: ca?.name ?? pairSlugs?.[0] ?? '',
        bName: cb?.name ?? pairSlugs?.[1] ?? '',
        comparable: pairSlugs ? comparable : null,
        dbSourceDate: ca?.dbSourceDate ?? cb?.dbSourceDate ?? entry?.dbSourceDate ?? null,
        baselineMentions,
      },
      baseline: base,
      live: livePayload,
      fetchError,
      checkedAt: new Date().toISOString(),
    });

    try {
      setItems(
        setBasketCheck(it.slug, {
          lastCheckedWeek: result.outcome === 'incomparable' ? null : result.checkedWeek,
          lastCheckedAt: result.checkedAt,
          lastCheckOutcome: result.outcome,
          lastCheckSummary: result.headline,
          lastCheckDetail: detailText(result),
          lastCheckFingerprint: result.fingerprint,
        }),
      );
      setChecked((prev) => ({ ...prev, [it.slug]: result.outcome === 'incomparable' ? null : livePayload }));
      setStatus(
        result.outcome === 'changed'
          ? '재확인 필요 — 바뀐 근거를 보고 변경·유지·보류를 직접 저장해 주세요.'
          : result.headline,
      );
    } catch {
      setStatus('확인 결과를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    } finally {
      setRecheckLoading((prev) => {
        const next = { ...prev };
        delete next[it.slug];
        return next;
      });
    }
  };

  /** v8.2 — 재확인에서 사용자가 직접 고른 결정을 저장 (이유·확인일 보존, 새로고침 유지). */
  const applyRecheckDecision = (it: BasketItem, choice: BasketDecision) => {
    const other = it.pairSlugs?.find((slug) => slug !== it.slug);
    const target = choice === 'change' && other ? catalog[other] : undefined;
    if (target && items?.some((item) => item.slug === target.slug)) {
      setStatus('이미 장바구니에 있는 제품이에요. 두 기록을 그대로 두었어요.');
      return;
    }
    try {
      setItems(
        updateBasketDecision(it.slug, choice, {
          at: new Date().toISOString(),
          checkedWeek: it.lastCheckedWeek,
          target,
        }),
      );
      if (target) setChecked((prev) => ({ ...prev, [target.slug]: prev[it.slug] ?? null }));
      setStatus(`${target?.name ?? it.name} · ${DECISION_LABEL[choice]}로 저장했어요.`);
    } catch {
      setStatus('결정을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    }
  };

  const otherName = (it: BasketItem): string => {
    const pair = it.pairSlugs;
    if (!pair) return '반대 후보';
    const other = pair[0] === it.slug ? pair[1] : pair[0];
    return catalog[other]?.name ?? other;
  };

  if (readError) {
    return (
      <div className="empty-box" role="alert" data-testid="basket-read-error">
        <h2>장바구니를 읽지 못했어요</h2>
        <p>브라우저 저장 공간을 읽는 중 문제가 생겼습니다. 시크릿 모드이거나 저장 공간이 막혀 있으면 이렇게 될 수 있어요.</p>
        <button type="button" className="btn btn--red" onClick={load} data-testid="basket-retry">
          다시 시도
        </button>
      </div>
    );
  }

  if (items === null) {
    return (
      <p className="muted" data-testid="basket-loading">
        내 결정과 이유는 이 브라우저에만 저장돼요.
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty-box" data-testid="basket-empty">
        <h2>장바구니가 비어 있어요</h2>
        <p>두 제품의 빈칸을 뒤집고 변경·유지·보류 중 하나를 저장해 보세요. 다음 장보기 때 같은 기준을 다시 확인할 수 있어요.</p>
        <Link href="/" className="btn btn--dark">
          뒷면 스티커 보러 가기
        </Link>
      </div>
    );
  }

  const nextWeek = nextWeekStart(week);
  const confirmedSum = items.reduce((n, it) => n + (catalog[it.slug]?.confirmed ?? 0), 0);
  const scanSum = items.reduce((n, it) => n + (catalog[it.slug]?.scanNeeded ?? 0), 0);

  return (
    <div data-testid="basket-filled">
      <ul className="basket-list">
        {items.map((it) => {
          const entry = catalog[it.slug];
          const qSlug = savedQuestion(it, catalog);
          const view = live[qSlug];
          const baseline = questionBaseline[qSlug];
          const checkedPayload = Object.hasOwn(checked, it.slug) ? checked[it.slug]
            : view && view.week === it.lastCheckedWeek && it.lastCheckOutcome !== 'incomparable' ? view : null;
          const changes: ChangeNote[] = view ? diffFromBaseline(view.baseline, view.rows) : [];
          const freshWeek = view && it.savedWeek && view.week !== it.savedWeek ? view.week : null;
          const baselineWeek = it.baselineWeek ?? it.savedWeek ?? week;
          const dbDate =
            it.dbSourceDate ??
            (it.pairSlugs ? catalog[it.pairSlugs[0]]?.dbSourceDate ?? catalog[it.pairSlugs[1]]?.dbSourceDate : null) ??
            entry?.dbSourceDate ??
            null;
          const checkedWeek = it.lastCheckedAt ? it.lastCheckedWeek : view?.week;
          const loading = Boolean(recheckLoading[it.slug]);
          return (
            <li className="basket-item basket-item--v7" key={it.slug}>
              <div className="b-main">
                <Link className="b-name" href={productPath(it.slug)}>
                  {entry?.name ?? it.name}
                </Link>
                {!it.decision || !entry ? (
                  <div className="b-sub">{entry ? entry.line : `GenRank.com ${week} 측정 · 이 스냅샷에 없는 제품`}</div>
                ) : it.pairSlugs ? (
                  <div className="b-sub">A · {catalog[it.pairSlugs[0]]?.name ?? it.pairSlugs[0]}　 B · {catalog[it.pairSlugs[1]]?.name ?? it.pairSlugs[1]}</div>
                ) : null}

                {entry ? (
                  <>
                    <div className="v7-basket-extra" data-testid="basket-check">
                      <span className="v7-check-chips" aria-label="확인 상태">
                        {it.decision ? (
                          <span className="v8-decision-chip" data-testid="basket-decision">
                            {DECISION_LABEL[it.decision]}
                            {it.decidedAgainAt ? ' ✓' : ''}
                          </span>
                        ) : null}
                        {it.criterion ? (
                          <span className="v8-decision-crit" data-testid="basket-criterion">
                            {criterionDef(it.criterion).label}
                          </span>
                        ) : null}
                        {!it.decision ? (
                          <>
                            <span className="v7-chip v7-chip--ok" data-testid="basket-confirmed">확인 완료 {entry.confirmed}</span>
                            <span className="v7-chip v7-chip--scan" data-testid="basket-scan-needed">직접 촬영 필요 {entry.scanNeeded}</span>
                          </>
                        ) : null}
                      </span>
                      <div className="v7-reason">
                        <label htmlFor={`reason-${it.slug}`}>{it.decidedAgainAt ? '처음 고른 이유' : it.decision === 'hold' ? '확인할 내용' : '내가 고른 이유'}</label>
                        <textarea
                          id={`reason-${it.slug}`}
                          data-testid={`basket-reason-${it.slug}`}
                          placeholder="내가 고른 이유를 적어 보세요."
                          value={it.reason ?? ''}
                          maxLength={80}
                          rows={2}
                          onChange={(e) => changeReason(it.slug, e.target.value)}
                        />
                      </div>
                      {it.decision === 'hold' ? (
                        <Link className="basket83-hold" href={scanPath(entry.slug)} data-testid="basket-hold-scan">
                          포장에서 {it.criterion === 'sweetener' ? '원재료명' : '영양정보'} 확인하기
                        </Link>
                      ) : null}
                      {it.decision ? (
                        /* v8.2 — 저장 결정 카드: 세 날짜 분리 + 「이번 주 다시 확인」 */
                        <div className="v82-recheck" data-testid={`recheck-panel-${it.slug}`}>
                          <p className="v82-recheck-dates" data-testid={`basket-dates-${it.slug}`}>
                            비교 기준 주 {baselineWeek} GenRank 비교 · 식약처 DB 기준일 {dbDate ?? '미표기'} · 이번 주 API {it.lastCheckOutcome === 'incomparable' ? '비교 불가' : checkedWeek ?? '확인 전'}
                          </p>
                          <button
                            type="button"
                            className="v82-recheck-btn"
                            data-testid={`recheck-${it.slug}`}
                            onClick={() => void runRecheck(it)}
                            disabled={loading}
                            aria-busy={loading}
                          >
                            {loading ? '이번 주 다시 확인 중…' : '이번 주 다시 확인'}
                          </button>
                          {it.lastCheckSummary && !loading ? (
                            <div
                              className="v82-recheck-result"
                              data-testid={`recheck-result-${it.slug}`}
                              data-outcome={it.lastCheckOutcome ?? ''}
                              role="status"
                            >
                              {baseline && it.pairSlugs ? (
                                <BasketAction item={it} catalog={catalog} baseline={baseline} live={checkedPayload} />
                              ) : null}
                              <b className="v82-recheck-headline" data-testid={`recheck-headline-${it.slug}`}>
                                {it.lastCheckSummary}
                              </b>
                              {detailLines(it.lastCheckDetail).length ? (
                                <details>
                                  <summary>질문 전체의 변화와 확인 근거</summary>
                                  <ul data-testid={`recheck-detail-${it.slug}`}>
                                    {detailLines(it.lastCheckDetail).map((line, idx) => (
                                      <li key={idx}>{line}</li>
                                    ))}
                                  </ul>
                                </details>
                              ) : null}
                              <p className="v82-recheck-date">
                                확인 시각 {kstStamp(it.lastCheckedAt ?? '')} KST · 기준 주 {baselineWeek} 유지 · 결론 자동 변경 없음
                              </p>
                              {it.lastCheckOutcome === 'changed' && it.pairSlugs ? (
                                <div className="v82-recheck-actions" data-testid={`recheck-actions-${it.slug}`}>
                                  <p>저장한 결정을 바꾸시겠어요?</p>
                                  <div className="v82-recheck-actions-btns">
                                    <button
                                      type="button"
                                      data-choice="change"
                                      data-testid={`recheck-change-${it.slug}`}
                                      onClick={() => applyRecheckDecision(it, 'change')}
                                    >
                                      변경 → {otherName(it)}
                                    </button>
                                    <button
                                      type="button"
                                      data-choice="keep"
                                      data-testid={`recheck-keep-${it.slug}`}
                                      onClick={() => applyRecheckDecision(it, 'keep')}
                                    >
                                      유지 → {it.name}
                                    </button>
                                    <button
                                      type="button"
                                      data-choice="hold"
                                      data-testid={`recheck-hold-${it.slug}`}
                                      onClick={() => applyRecheckDecision(it, 'hold')}
                                    >
                                      보류
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <>
                          <span className="v7-chip v7-chip--recheck" data-testid="basket-recheck">
                            매주 GenRank 새 측정일 기준 재확인 · 다음 {nextWeek}
                          </span>
                          {freshWeek ? (
                            <span className="v7-chip v7-chip--changed" data-testid="basket-new-week">
                              새 측정 {freshWeek} 도착 — 다시 확인
                            </span>
                          ) : view ? (
                            changes.length ? (
                              <span className="v7-chip v7-chip--changed" data-testid="basket-change">
                                변경 {changes.length}건 · {changes.map((c) => `${c.label} ${c.before}→${c.after}`).join(' · ')}
                              </span>
                            ) : (
                              <span className="v7-chip v7-chip--same" data-testid="basket-change">
                                ✓ 기준 주({view.baseline.week}) 대비 변경 없음 · {SOURCE_LABEL[view.source]} {view.week}
                              </span>
                            )
                          ) : null}
                        </>
                      )}
                    </div>

                    <div className="basket-next">
                      <Link href={scanPath(entry.slug)}>뒷면 찍기</Link>
                      {qSlug ? <QuestionSource slug={qSlug} label={entry.name} /> : null}
                    </div>
                  </>
                ) : null}
              </div>
              <button type="button" className="rm" onClick={() => remove(it.slug)} aria-label={`${entry?.name ?? it.name} 빼기`}>
                빼기
              </button>
            </li>
          );
        })}
      </ul>
      <p className="status-line" role="status" style={{ textAlign: 'left', width: 'auto', margin: '10px 0 0' }}>
        {status}
      </p>
      <div className="basket-bar">
        <button type="button" className="btn btn--dark" onClick={saveAllIcs} data-testid="basket-ics">
          다음 측정일 캘린더(.ics) 저장
        </button>
        <button type="button" className="btn" onClick={clear} data-testid="basket-clear">
          장바구니 비우기
        </button>
        <Link href="/" className="btn">
          제품 더 보기
        </Link>
      </div>

      <div className="v7-basket-summary" data-testid="basket-summary">
        <span className="v7-chip v7-chip--ok">확인 완료 {confirmedSum}칸</span>
        <span className="v7-chip v7-chip--scan">직접 촬영 필요 {scanSum}칸</span>
        <span className="v7-chip v7-chip--recheck">매주 GenRank 새 측정일({nextWeek}) 기준 재확인</span>
      </div>

      <p className="safety-line" style={{ textAlign: 'left', padding: 0, marginTop: 14 }}>
        장바구니는 이 브라우저(localStorage)에만 저장됩니다. 아이디·이메일은 받지 않습니다. 담긴 제품의 최신 뒷면은 각 제품 페이지에서
        다시 확인하세요.
      </p>
    </div>
  );
}
