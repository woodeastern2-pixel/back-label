'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { ShelfProduct } from '@/lib/snapshot';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import {
  PIN_ITEMS,
  pinShareText,
  pinShareUrl,
  safetyPin,
  type PinCell,
  type SafetyPinView,
} from '@/lib/safetyPin';
import { discoveryFromRows, discoveryHeadline, missingItemLabels } from '@/lib/liveDiscovery';
import { evidenceTags } from '@/lib/parentCheck';
import { productPath, scanPath } from '@/lib/slug';
import { SaveProduct } from './SaveProduct';

export interface PinQuestion {
  text: string;
  genrankUrl: string;
}

interface Props {
  a: ShelfProduct;
  b: ShelfProduct | null;
  questions: Record<string, PinQuestion>;
  week: string;
  siteUrl: string;
  onSwap: () => void;
}

const SOURCE_LABEL = { live: '실시간 조회', cache: '최근 정상 조회', snapshot: '스냅샷 기준일' } as const;

function clipQuote(text: string, max = 120): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max).trimEnd()}…`;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 아래 대체 경로 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function CellBody({ cell, testid }: { cell: PinCell; testid?: string }) {
  return (
    <>
      <span className="v7-cell-val" data-testid={testid}>
        {cell.value}
      </span>
      <span className={`v7-state v7-state--${cell.state}`} data-state={cell.state}>
        {cell.badge}
      </span>
    </>
  );
}

function PinCellTd({ cell, slug, testid }: { cell: PinCell; slug: string; testid?: string }) {
  if (cell.scan) {
    return (
      <td className={`v7-td v7-td--scan v7-td--${cell.state}`} data-state={cell.state}>
        <Link href={scanPath(slug)} className="v7-cell v7-cell--scan" title={`${cell.label} · ${cell.source} — 눌러서 뒷면 찍기`}>
          <CellBody cell={cell} testid={testid} />
        </Link>
      </td>
    );
  }
  return (
    <td className={`v7-td v7-td--${cell.state}`} data-state={cell.state} title={cell.source}>
      <div className="v7-cell">
        <CellBody cell={cell} testid={testid} />
      </div>
    </td>
  );
}

/** v7 「선택 전 안전핀 — A vs B 반반 확인 스티커」 — 홈 히어로 카드. 실시간 GenRank 응답으로 AI 답변·모델명·측정일·누락 항목을 갱신한다. */
export function SafetyPinCard({ a, b, questions, week, siteUrl, onSwap }: Props) {
  const questionSlug = a.quote?.questionSlug ?? a.questions[0] ?? '';
  const qInfo = questions[questionSlug];
  const genrankUrl = qInfo?.genrankUrl ?? '';
  const questionText = qInfo?.text ?? a.quote?.questionText ?? '질문 원문 없음';

  const [live, setLive] = useState<WeeklyApiResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [copyMsg, setCopyMsg] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!questionSlug) return;
    const abort = new AbortController();
    let active = true;
    setFailed(false);
    setLive(null);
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
  const liveWeek = view?.week ?? week;
  const pinA = useMemo(() => safetyPin(a), [a]);
  const pinB = useMemo(() => safetyPin(b ?? a), [b, a]);

  /** 실시간 응답에서 이 제품을 직접 언급한 모델의 행 */
  const liveRow = (slug: string) => view?.rows.find((r) => r.entities.includes(slug)) ?? null;
  const rowA = liveRow(a.slug);
  const rowB = b ? liveRow(b.slug) : null;

  const snapshotTags = useMemo(() => evidenceTags(a), [a]);
  const liveTags = rowA
    ? [
        { key: 'kcal', text: rowA.stated.includes('열량') ? '열량 있음' : '열량 없음', tone: rowA.stated.includes('열량') ? 'emerald' : 'rose' },
        { key: 'sugar', text: rowA.stated.includes('당류') ? '당류 있음' : '당류 없음', tone: rowA.stated.includes('당류') ? 'emerald' : 'rose' },
        { key: 'sodium', text: rowA.stated.includes('나트륨') ? '나트륨 있음' : '나트륨 없음', tone: rowA.stated.includes('나트륨') ? 'emerald' : 'rose' },
        { key: 'sweetener', text: rowA.stated.includes('감미료 이름') ? '감미료 이름 있음' : '감미료 없음', tone: rowA.stated.includes('감미료 이름') ? 'emerald' : 'rose' },
        { key: 'origin', text: rowA.stated.includes('원산지') ? '원산지 있음' : '원산지 없음', tone: rowA.stated.includes('원산지') ? 'emerald' : 'rose' },
      ]
    : snapshotTags;

  const quoteText = view?.source === 'live' || view?.source === 'cache'
    ? (rowA ? (rowA.quotes?.[a.slug] ?? rowA.excerpt) : a.quote?.text ?? '')
    : a.quote?.text ?? '';
  const modelName = view && rowA ? rowA.model : a.quote?.modelName ?? 'GenRank.com 측정 응답';
  const fromLive = Boolean(view && rowA && (view.source === 'live' || view.source === 'cache'));

  const discovery = view ? discoveryFromRows(view.rows) : null;
  const stage = view ? `${view.source === 'snapshot' ? '스냅샷 기준일' : SOURCE_LABEL[view.source]} ${view.week}` : null;

  const shareUrl = pinShareUrl(siteUrl, a.slug, b?.slug ?? null);
  const doCopy = async (kind: 'url' | 'text') => {
    const url = shareUrl;
    const text =
      kind === 'url'
        ? url
        : pinShareText({
            question: questionText,
            week: liveWeek,
            genrankUrl,
            a: pinA,
            b: b ? pinB : null,
            url,
          });
    const ok = await copyToClipboard(text);
    setCopyMsg(ok ? (kind === 'url' ? '링크를 복사했어요' : '요약을 복사했어요') : '복사하지 못했어요 — 주소창의 링크를 복사해 주세요');
    if (ok) setTimeout(() => setCopyMsg(''), 2500);
  };

  return (
    <div
      className="v5-hero-card v7-pin-card"
      data-testid="hero-card"
      data-slug={a.slug}
      data-b-slug={b?.slug ?? ''}
      data-live={view ? view.source : failed ? 'error' : 'loading'}
      role="region"
      aria-label={`${a.name}${b ? ` vs ${b.name}` : ''} 뒷면 확인 스티커`}
    >
      <div className="v7-pin-top">
        <span className="v7-pin-kicker">선택 전 안전핀 · A vs B 확인 스티커</span>
        {view ? (
          <span className="v7-live-badge" data-source={view.source} data-testid="hero-live">
            {stage}
          </span>
        ) : failed ? (
          <button type="button" className="v7-live-badge" data-source="snapshot" data-testid="hero-live" onClick={() => setAttempt((n) => n + 1)}>
            스냅샷 기준일 {week} · 다시 조회
          </button>
        ) : (
          <span className="v7-live-badge" data-source="loading" data-testid="hero-live">
            실시간 조회 확인 중…
          </span>
        )}
      </div>

      <p className="v7-pin-q" data-testid="hero-question">
        <span className="v5-hc-q-k">Q.</span>
        <b>“{questionText}”</b>
        {genrankUrl ? (
          <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link" data-testid="hero-genrank">
            GenRank 원문 질문 보기 ↗
          </a>
        ) : null}
      </p>

      <table className="v7-pin-table" aria-label="A vs B 항목별 4상태 비교">
        <thead>
          <tr>
            <th scope="col" className="v7-pin-itemcol">
              <span className="v7-sr">항목</span>
            </th>
            <th scope="col" className="v7-col-a" data-testid="pin-a">
              <span className="v7-ab">A</span>
              <b className="v7-pin-name" data-testid="hero-card-name">
                {a.name}
              </b>
              {genrankUrl ? (
                <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link v7-gr-link--sm" data-testid="pin-genrank-a">
                  GenRank 원문 질문 <span className="v7-nb">보기 ↗</span>
                </a>
              ) : null}
            </th>
            <th scope="col" className="v7-col-b" data-testid="pin-b">
              {b ? (
                <>
                  <span className="v7-ab v7-ab--b">B</span>
                  <b className="v7-pin-name" data-testid="pin-b-name">
                    {b.name}
                  </b>
                  {genrankUrl ? (
                    <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link v7-gr-link--sm" data-testid="pin-genrank-b">
                      GenRank 원문 질문 <span className="v7-nb">보기 ↗</span>
                    </a>
                  ) : null}
                </>
              ) : (
                <span className="v7-pin-none">비교할 제품 없음</span>
              )}
            </th>
          </tr>
        </thead>
        <tbody>
          {PIN_ITEMS.map((it, idx) => {
            const ca = pinA.cells[idx];
            const cb = b ? pinB.cells[idx] : null;
            const testidA: Record<string, string> = { sugar: 'hero-sugar', kcal: 'hero-kcal', sodium: 'hero-sodium' };
            return (
              <tr key={it.key} data-item={it.key}>
                <th scope="row">{it.label}</th>
                <PinCellTd cell={ca} slug={a.slug} testid={testidA[it.key]} />
                {cb && b ? <PinCellTd cell={cb} slug={b.slug} /> : <td className="v7-td" />}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="v7-pin-legend">
        <span>
          <i className="v7-state v7-state--ai-stated">AI 말함</i>
          <i className="v7-state v7-state--db-verified">식약처 확인됨</i>
          <i className="v7-state v7-state--scan-needed">직접 촬영 필요</i>
          <i className="v7-state v7-state--ai-omitted">AI 빠뜨림</i>
        </span>
        <span data-testid="hero-basis">
          {a.mfds.nutrition?.basis ? `식약처 공개 DB · ${a.mfds.nutrition.basis} 기준` : '식약처 공개 DB 대조'}
          {b?.mfds.nutrition?.basis ? ` / B ${b.mfds.nutrition.basis} 기준` : ''}
        </span>
      </p>

      <div className="v7-ai" data-testid="hero-ai">
        <div className="v7-ai-head">
          <span className="v7-ai-k">AI가 한 말</span>
          <span className="v5-hc-model" data-testid="hero-model">
            {modelName}
          </span>
          <span className="v7-ai-src">{fromLive ? `실시간 응답 · ${liveWeek}` : `기준 주 인용 · ${week}`}</span>
        </div>
        <p className="v5-hc-quote" data-testid="hero-quote">
          {quoteText ? `“${clipQuote(quoteText)}”` : 'AI 추천 목록에 이름은 올랐지만 설명 문장은 없어요.'}
        </p>
        <ul className="v5-hc-tags" data-testid="hero-missing" aria-label="AI 답변에서 언급한 항목과 빠뜨린 항목">
          {liveTags.map((t) => (
            <li key={t.key} className={`v5-hc-tag v5-hc-tag--${t.tone}`} data-tone={t.tone}>
              {t.text}
            </li>
          ))}
        </ul>
        {view && !rowA && (view.source === 'live' || view.source === 'cache') ? (
          <p className="v7-ai-note">이번 주 응답 {view.rows.length}곳 중 이 제품을 직접 언급한 곳이 없어 기준 주 인용을 유지합니다.</p>
        ) : null}
        {view && rowA ? (
          <p className="v7-ai-note" data-testid="hero-live-missing">
            이 답변에서 빠진 항목 · <b>{missingItemLabels(rowA.stated).join(' · ') || '없음'}</b>
          </p>
        ) : null}
      </div>

      {discovery && view ? (
        <p className="v7-pin-discovery" data-testid="hero-discovery">
          <b>이 질문에서 {discoveryHeadline(discovery)}</b>{' '}
          <a href="#discovery">발견 전체 보기 ↓</a>
          {view.omitted > 0 ? <em> · 빈 응답 {view.omitted}건 제외</em> : null}
        </p>
      ) : failed ? (
        <p className="v7-pin-discovery">
          실시간 응답을 불러오지 못해 기준 주({week}) 자료를 표시합니다. <button type="button" onClick={() => setAttempt((n) => n + 1)}>다시 조회</button>
        </p>
      ) : null}

      <div className="v7-share" role="group" aria-label="결과 공유">
        <button type="button" onClick={() => doCopy('url')} data-testid="pin-share-link">
          링크 복사
        </button>
        <button type="button" onClick={() => doCopy('text')} data-testid="pin-share-text">
          요약 텍스트 복사
        </button>
        <button type="button" onClick={onSwap} data-testid="pin-swap" disabled={!b}>
          A ↔ B 맞바꾸기
        </button>
        <span role="status" className="v7-share-msg">
          {copyMsg}
        </span>
      </div>

      <p className="v5-hc-note" data-testid="hero-note">
        칸을 누르면 그 제품 뒷면 찍기로 — 원재료·알레르기·감미료 이름은 라벨 사진에서 확인
      </p>

      <div className="v5-hc-foot">
        <Link href={scanPath(a.slug)} className="v5-hc-cta" data-testid="hero-card-cta">
          이 제품 뒷면 찍기 →
        </Link>
        <Link href={productPath(a.slug)} className="v5-hc-more" data-testid="hero-card-more">
          전체 뒷면 상세 →
        </Link>
      </div>
      <div className="home-save" data-testid="home-save">
        <SaveProduct key={a.slug} slug={a.slug} name={a.name} week={week} />
        <span>담아 두면 매주 GenRank 새 측정일({week} → 다음 주) 기준으로 다시 확인할 수 있어요.</span>
      </div>
    </div>
  );
}
