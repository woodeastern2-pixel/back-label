'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ShelfProduct } from '@/lib/snapshot';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import {
  CRITERIA,
  DECISION_LABEL,
  LOWER_DISCLAIMER,
  comparableLine,
  criterionDef,
  dbDateOf,
  decisionHeadline,
  decisionTarget,
  defaultReason,
  lowerLine,
  lowerSide,
  nextWeekLine,
  openQuestion,
  reversalText,
  stateLabel,
  type CriterionKey,
  type DecisionChoice,
  type DecisionPair,
  type DecisionSide,
  type Side,
} from '@/lib/decision';
import { BASKET_EVENT, readBasket, saveDecision, type BasketItem } from '@/lib/basket';
import { genrankQuestionUrl, productPath, scanPath } from '@/lib/slug';

interface Props {
  pair: DecisionPair;
  week: string;
  siteUrl: string;
  onSwap: () => void;
  /** v8.1 — PosterHome이 조회한 이번 주 실시간 응답(있으면 이번 주 엔티티 언급 횟수를 스티커에 표시) */
  live?: WeeklyApiResult | null;
  /** v8.1 — 이번 주 응답을 불러오지 못했는지 */
  liveFailed?: boolean;
}

async function copyText(text: string): Promise<boolean> {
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

function matchLabel(side: DecisionSide): string {
  if (side.dbMatch === 'exact') return '이름 정확 일치';
  if (side.dbMatch === 'contains') return '이름 포함 일치 · 제조사 확인';
  return '공개 DB 미확인';
}

function SideTag({ side }: { side: 'A' | 'B' }) {
  return <span className={`v8-side-tag v8-side-tag--${side.toLowerCase()}`}>{side}</span>;
}

function whenSaved(item: BasketItem): string {
  const d = new Date(item.addedAt);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(d);
  } catch {
    return '';
  }
}

/**
 * v8.1 「뒤집으면 내 선택이 달라진다」 — 기준 하나를 고르고, 스티커 빈칸을 눌러 뒤집어
 * 같은 질문·측정 주의 GenRank 원문 인용과 식약처 공개값을 확인한 뒤
 * 후보 변경 / 유지 / 확인 보류를 이유와 함께 장바구니에 저장한다.
 *
 * v8.1 변경: 기준을 바꿔도 뒤집힌 칸은 그대로 두고 값만 바꿔 보여 주어 '수치가 낮은 쪽'이
 * 실제로 뒤집히는 순간을 강조한다. 저장하면 첫 화면에 '내 결정 카드'가 드러난다.
 */
export function DecisionSticker({ pair, week, siteUrl, onSwap, live, liveFailed }: Props) {
  const [criterion, setCriterion] = useState<CriterionKey>('sugar');
  const [flipped, setFlipped] = useState<Record<Side, boolean>>({ A: false, B: false });
  const [choice, setChoice] = useState<DecisionChoice | null>(null);
  const [reason, setReason] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [copyMsg, setCopyMsg] = useState('');
  const [saved, setSaved] = useState<BasketItem | null>(null);
  const [reversal, setReversal] = useState<{ from: CriterionKey; to: CriterionKey } | null>(null);

  const def = criterionDef(criterion);
  const cur = pair.cells[criterion];
  const a = cur.a;
  const b = cur.b;
  const anyFlipped = flipped.A || flipped.B;
  const bothFlipped = flipped.A && flipped.B;
  const slugKey = `${pair.questionSlug}|${a.slug}|${b.slug}`;

  // 질문·제품 짝이 바뀌면 빈칸과 결정을 처음 상태로 되돌린다.
  useEffect(() => {
    setFlipped({ A: false, B: false });
    setChoice(null);
    setReason('');
    setSaveMsg('');
    setCopyMsg('');
    setReversal(null);
  }, [slugKey]);

  const syncSaved = useCallback(() => {
    try {
      const items = readBasket();
      const mine = items.filter(
        (it) => it.decision && it.savedWeek === week && (it.slug === a.slug || it.slug === b.slug),
      );
      const forCriterion = mine.find((it) => it.criterion === criterion) ?? null;
      const latest = [...mine].sort((x, y) => (x.addedAt < y.addedAt ? 1 : -1))[0] ?? null;
      setSaved(forCriterion ?? latest);
    } catch {
      setSaved(null);
    }
  }, [criterion, week, a.slug, b.slug]);

  useEffect(() => {
    syncSaved();
    window.addEventListener(BASKET_EVENT, syncSaved);
    window.addEventListener('storage', syncSaved);
    return () => {
      window.removeEventListener(BASKET_EVENT, syncSaved);
      window.removeEventListener('storage', syncSaved);
    };
  }, [syncSaved]);

  const changeCriterion = (key: CriterionKey) => {
    if (key === criterion) return;
    // v8.1 — 뒤집힘은 유지하고 값만 바꾼다. 수치가 낮은 쪽이 실제로 바뀌면 그 사실을 적는다.
    const rev = reversalText(pair, criterion, key);
    setReversal(rev ? { from: criterion, to: key } : null);
    setCriterion(key);
    setChoice(null);
    setReason('');
    setSaveMsg('');
    setCopyMsg('');
  };

  const toggle = (side: Side) => setFlipped((f) => ({ ...f, [side]: !f[side] }));

  const pickChoice = (c: DecisionChoice) => {
    setChoice(c);
    setReason(defaultReason(pair, c, 'A', criterion));
    setSaveMsg('');
  };

  const save = () => {
    if (!choice) return;
    const target = decisionTarget(pair, choice, 'A', criterion);
    const finalReason = (reason.trim() || defaultReason(pair, choice, 'A', criterion)).slice(0, 80);
    try {
      saveDecision({
        slug: target.slug,
        name: target.name,
        addedAt: new Date().toISOString(),
        savedWeek: week,
        reason: finalReason,
        decision: choice,
        criterion,
        // v8.2 — 「이번 주, 내 선택 다시 뒤집기」용 선택 필드 (질문·정확한 A/B·기준 주·식약처 DB 기준일)
        questionSlug: pair.questionSlug,
        pairSlugs: [a.slug, b.slug],
        baselineWeek: week,
        ...(dbDate ? { dbSourceDate: dbDate } : {}),
      });
      setReason(finalReason);
      setSaveMsg(`장바구니에 저장했어요 — ${DECISION_LABEL[choice]} · ${target.name}`);
      syncSaved();
    } catch {
      setSaveMsg('장바구니에 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.');
    }
  };

  const question = openQuestion(pair, criterion);
  const copyQuestion = async () => {
    const ok = await copyText(`아직 확인해야 할 질문: ${question}`);
    setCopyMsg(ok ? '질문을 복사했어요' : '복사하지 못했어요 — 문장을 길게 눌러 복사해 주세요');
    if (ok) window.setTimeout(() => setCopyMsg(''), 2500);
  };

  const shareUrl = `${siteUrl.replace(/\/$/, '')}/?${new URLSearchParams({ a: a.slug, b: b.slug }).toString()}`;
  const copyShare = async () => {
    const ok = await copyText(shareUrl);
    setCopyMsg(ok ? '링크를 복사했어요' : '복사하지 못했어요');
    if (ok) window.setTimeout(() => setCopyMsg(''), 2500);
  };

  const lower = lowerSide(pair, criterion);
  const revText = reversal && bothFlipped ? reversalText(pair, reversal.from, reversal.to) : null;
  const weekNote = useMemo(
    () =>
      nextWeekLine(
        pair,
        live && live.slug === pair.questionSlug ? { week: live.week, rows: live.rows } : null,
        Boolean(liveFailed),
      ),
    [pair, live, liveFailed],
  );

  const genrankUrl = pair.genrankUrl || genrankQuestionUrl(pair.questionSlug);
  const dbDate = dbDateOf(pair);
  const revealHint = (s: DecisionSide) =>
    s.cell.state === 'ai-stated' ? 'AI가 말한 값 — 눌러서 확인' : `AI 답변에 ${def.short} 없음 — 눌러서 뒤집기`;

  const renderReveal = (s: DecisionSide) => {
    const side = s.side;
    const lowerSideKey = side.toLowerCase();
    const badge = stateLabel(s);
    return (
      <div className="v8-back" data-testid={`reveal-${lowerSideKey}`} hidden={!flipped[side]} data-state={s.cell.state}>
        {s.cell.state === 'ai-stated' && s.aiValue ? (
          <p className="v8-back-ai">
            AI 답변 값 <b>{s.aiValue}</b> <span className="v8-stamp">{badge}</span>
          </p>
        ) : null}
        {s.dbValue ? (
          <>
            <p className="v8-back-val" data-testid={`value-${lowerSideKey}`}>
              {s.dbValue} <span className="v8-stamp">식약처 확인됨</span>
            </p>
            <p className="v8-back-meta" data-testid={`meta-${lowerSideKey}`}>
              {s.dbBasis ?? '기준량'} 기준 · 식약처 DB {s.dbRows}건
              {s.dbConflicts ? ' · 범위' : ''}
              {s.dbSourceDate ? ` · 식약처 DB 기준일 ${s.dbSourceDate}` : ''}
              {s.dbMatch !== 'exact' ? ` · ${matchLabel(s)}` : ''}
            </p>
          </>
        ) : s.cell.state === 'scan-needed' ? (
          <>
            <p className="v8-back-val" data-testid={`value-${lowerSideKey}`}>
              감미료 이름은 라벨에서 <span className="v8-stamp">{badge}</span>
            </p>
            <p className="v8-back-meta" data-testid={`meta-${lowerSideKey}`}>
              {s.cell.value} — {s.cell.source}
            </p>
          </>
        ) : s.cell.state === 'ai-omitted' ? (
          <>
            <p className="v8-back-val" data-testid={`value-${lowerSideKey}`}>
              공개 DB에도 없음 <span className="v8-stamp">{badge}</span>
            </p>
            <p className="v8-back-meta" data-testid={`meta-${lowerSideKey}`}>
              {s.cell.source}
            </p>
          </>
        ) : null}
        {s.aiValue && s.dbValue ? (
          <p className="v8-back-meta">AI 답변 값과 식약처 공개 DB 값은 기준량({s.dbBasis ?? '기준량'})이 다를 수 있습니다.</p>
        ) : null}
      </div>
    );
  };

  return (
    <div
      className="v8-ticket v81-ticket"
      data-testid="hero-card"
      data-slug={a.slug}
      data-b-slug={b.slug}
      data-criterion={criterion}
      data-comparable={pair.comparable ? '1' : '0'}
      data-lower={bothFlipped ? (lower?.side ?? '') : ''}
      data-reversed={revText ? '1' : '0'}
    >
      <div className="v8-ticket-head">
        <span className="v8-ticket-title">뒷면 스티커</span>
        <span className="v8-ticket-week" data-testid="hero-week">
          GenRank.com {week} 측정 · AI 6곳
        </span>
      </div>

      {/* v8.1 — 저장 후 첫 화면에 드러나는 「내 결정 카드」. 저장 전에는 선택처럼 보이지 않게 한 줄 안내만. */}
      {saved ? (
        <section className="v81-mycard" data-testid="my-decision-card" data-decision={saved.decision ?? ''} data-criterion={saved.criterion ?? ''} aria-label="내 결정 카드">
          <div className="v81-mycard-head">
            <span className="v81-mycard-k">내 결정 카드</span>
            <span className="v81-mycard-stamp">저장됨</span>
          </div>
          <p className="v81-mycard-title" data-testid="my-decision-title">
            {saved.decision ? DECISION_LABEL[saved.decision] : '선택'} · {saved.name}
          </p>
          <p className="v81-mycard-meta">
            기준: {criterionDef((saved.criterion as CriterionKey) ?? 'sugar').label}
            {saved.savedWeek ? ` · 비교 기준 주 ${saved.savedWeek}` : ''}
            {whenSaved(saved) ? ` · ${whenSaved(saved)} 저장` : ''}
          </p>
          {saved.reason ? (
            <p className="v81-mycard-reason" data-testid="my-decision-reason">
              이유: “{saved.reason}”
            </p>
          ) : null}
          <Link href="/basket" className="v81-mycard-link" data-testid="my-decision-card-link">
            장바구니에서 보기 →
          </Link>
        </section>
      ) : (
        <p className="v81-mycard-empty" data-testid="my-decision-empty">
          내 결정 카드 — 아직 저장한 결정이 없습니다. 빈칸을 뒤집고 아래에서 고르면 여기에 남습니다.
        </p>
      )}

      {/* v8.1 — 날짜 3분리: 비교 기준 주(12-20) / 이번 주 실시간 응답 언급 / 식약처 DB 기준일(12-23) */}
      <p className="v81-nextweek" data-testid="next-week-note" data-state={weekNote.state}>
        {weekNote.text}
      </p>
      <p className="v8-comparable" data-testid="comparable-line">
        {comparableLine(pair)}
      </p>

      {/* v8.2 — 수치/비교 카드 바로 옆 가시 절대 URL (모바일 줄바꿈 유지) */}
      <p className="v82-genrank-url" data-testid="hero-genrank-url">
        <span className="v82-genrank-k">GenRank 원문</span>{' '}
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer">
          {genrankUrl}
        </a>
      </p>

      <p className="v8-q" data-testid="hero-question">
        <span className="v8-q-k">Q.</span> “{pair.questionText}”{' '}
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link" data-testid="hero-genrank">
          GenRank 원문 질문 보기 ↗
        </a>
      </p>

      <div className="v8-pair" data-testid="pair">
        {[a, b].map((s) => (
          <div key={s.side} className={`v8-pair-side v8-pair-side--${s.side.toLowerCase()}`}>
            <SideTag side={s.side} />
            <div className="v8-pair-names">
              <b className="v8-pair-name" data-testid={s.side === 'A' ? 'hero-card-name' : 'pin-b-name'}>
                <Link href={productPath(s.slug)} prefetch={false}>
                  {s.name}
                </Link>
              </b>
              <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link v7-gr-link--sm" data-testid={`pair-genrank-${s.side.toLowerCase()}`}>
                GenRank 원문 ↗
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className="v8-criterion" data-testid="criterion-tabs" role="radiogroup" aria-label="내가 중요하게 보는 기준">
        <p className="v8-step-k">
          <span className="v8-step-no">1</span> 내가 중요하게 보는 기준은?
        </p>
        <div className="v8-criterion-btns">
          {CRITERIA.map((c) => (
            <button
              key={c.key}
              type="button"
              role="radio"
              aria-checked={criterion === c.key}
              data-testid={`criterion-${c.key}`}
              className={`v8-criterion-btn${criterion === c.key ? ' is-on' : ''}`}
              onClick={() => changeCriterion(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="v8-sticker" data-testid="sticker" data-flipped-a={flipped.A ? '1' : '0'} data-flipped-b={flipped.B ? '1' : '0'}>
        <p className="v8-step-k">
          <span className="v8-step-no">2</span> 스티커 빈칸을 눌러 뒤집어 보세요 — {def.label}
        </p>
        <div className="v8-sticker-cols">
          {[a, b].map((s) => {
            const side = s.side;
            const sideKey = side.toLowerCase();
            const isFlip = flipped[side];
            const isLower = bothFlipped && lower?.side === side;
            return (
              <div key={side} className={`v8-col v8-col--${sideKey}${isFlip ? ' is-flipped' : ''}${isLower ? ' is-lower' : ''}`} data-lower={isLower ? '1' : '0'}>
                <div className="v8-col-head">
                  <SideTag side={side} />
                  <b>{s.name}</b>
                </div>
                <button
                  type="button"
                  className="v8-blank"
                  data-testid={`blank-${sideKey}`}
                  aria-expanded={isFlip}
                  onClick={() => toggle(side)}
                >
                  <span className="v8-blank-tag">뒷면 · {def.short}</span>
                  <span className="v8-blank-word">{isFlip ? '뒤집힘 ✓' : '빈칸'}</span>
                  <span className="v8-blank-hint">{isFlip ? '눌러서 빈칸으로 되돌리기' : revealHint(s)}</span>
                </button>
                {renderReveal(s)}
                {isLower ? (
                  <span className="v81-lower-tag" data-testid={`lower-${sideKey}`}>
                    {def.short} 수치 낮은 쪽
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* v8.1 — 두 빈칸을 다 뒤집으면: 지금 기준에서 수치가 낮은 쪽 + 기준을 바꿔 역전된 사실 */}
      {bothFlipped ? (
        <div className="v81-lower" data-testid="lower-banner" data-lower={lower?.side ?? ''} data-reversed={revText ? '1' : '0'}>
          {revText ? (
            <p className="v81-reversal" data-testid="reversal-line">
              {revText}
            </p>
          ) : null}
          <p className="v81-lower-line" data-testid="lower-line">
            {lowerLine(pair, criterion)}
          </p>
          <p className="v81-lower-note">{LOWER_DISCLAIMER}</p>
        </div>
      ) : null}

      <div className="v8-decide" data-testid="decision">
        <p className="v8-step-k">
          <span className="v8-step-no">3</span> 뒤집어 본 뒤, 어떻게 할까요?
        </p>
        {!anyFlipped ? (
          <p className="v8-decide-hint" data-testid="decision-hint">
            먼저 위 빈칸을 눌러 A·B의 뒷면을 확인하세요.
          </p>
        ) : null}
        <div className="v8-decide-btns" role="group" aria-label="장보기 결정">
          <button
            type="button"
            className={`v8-decide-btn v8-decide-btn--change${choice === 'change' ? ' is-on' : ''}`}
            data-testid="decision-change"
            aria-pressed={choice === 'change'}
            disabled={!anyFlipped}
            onClick={() => pickChoice('change')}
          >
            후보 변경 → {b.name}
          </button>
          <button
            type="button"
            className={`v8-decide-btn${choice === 'keep' ? ' is-on' : ''}`}
            data-testid="decision-keep"
            aria-pressed={choice === 'keep'}
            disabled={!anyFlipped}
            onClick={() => pickChoice('keep')}
          >
            유지 → {a.name}
          </button>
          <button
            type="button"
            className={`v8-decide-btn${choice === 'hold' ? ' is-on' : ''}`}
            data-testid="decision-hold"
            aria-pressed={choice === 'hold'}
            disabled={!anyFlipped}
            onClick={() => pickChoice('hold')}
          >
            확인 보류
          </button>
        </div>

        {choice ? (
          <div className="v8-reason" data-testid="decision-form">
            <p className="v8-reason-head" data-testid="decision-headline">
              {decisionHeadline(pair, choice, 'A', criterion)}
            </p>
            <label htmlFor="v8-reason-input">이유 (한 줄 · 장바구니에 함께 저장)</label>
            <div className="v8-reason-row">
              <input
                id="v8-reason-input"
                data-testid="decision-reason"
                type="text"
                maxLength={80}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="예: 당류 4.29g(100ml) 확인하고 바꿈"
              />
              <button type="button" className="v8-save-btn" data-testid="decision-save" onClick={save}>
                장바구니에 저장
              </button>
            </div>
            <span role="status" className="v8-save-msg" data-testid="decision-save-msg">
              {saveMsg}
            </span>
          </div>
        ) : null}

        {saved ? (
          <p className="v8-saved" data-testid="decision-saved" role="status">
            장바구니에 저장됨 — <b>{saved.decision ? DECISION_LABEL[saved.decision] : '선택'}</b> · {saved.name}
            {saved.reason ? ` · 이유 “${saved.reason}”` : ''}{' '}
            <Link href="/basket" data-testid="decision-saved-link">
              장바구니 보기 →
            </Link>
          </p>
        ) : null}
      </div>

      {/* v8.1 — 같은 질문·측정 주의 GenRank 원문 인용과 출처 (첫 폴드 아래) */}
      {anyFlipped ? (
        <div className="v81-quotes" data-testid="quotes-block">
          <p className="v81-quotes-k">같은 질문 · GenRank.com {week} 측정 원문 인용 — AI가 {def.short}을 어떻게 말했나</p>
          {[a, b].map((s) => {
            const sideKey = s.side.toLowerCase();
            const needsScan = s.cell.scan || criterion === 'sweetener';
            return (
              <div key={s.side} className="v81-quote-row" data-side={s.side}>
                <p className="v81-quote-name">
                  <SideTag side={s.side} /> <b>{s.name}</b>
                </p>
                <blockquote className="v8-quote" data-testid={`quote-${sideKey}`}>
                  {s.quote ? (
                    <>
                      “{s.quote.text}”
                      <cite>
                        — {s.quote.model} · GenRank.com {week} 측정 · Q. {pair.questionText}
                      </cite>
                    </>
                  ) : (
                    <span>
                      이 질문({pair.questionText})의 {week} 측정 응답에서 {s.name}을(를) 설명한 문장은 확인되지 않습니다.
                    </span>
                  )}
                </blockquote>
                <p className="v8-back-src">
                  출처: GenRank.com {week} 측정 · 식약처 공개 DB{dbDate ? ` (기준일 ${dbDate})` : ''} ·{' '}
                  <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link" data-testid={`side-genrank-${sideKey}`}>
                    GenRank 원문 질문 보기 ↗
                  </a>
                </p>
                {needsScan ? (
                  <Link href={scanPath(s.slug)} className="v8-scan-link" data-testid={`scan-link-${sideKey}`}>
                    {s.name} 뒷면 찍어서 확인 → /scan
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="v8-openq" data-testid="open-question-box">
        <p className="v8-openq-text" data-testid="open-question">
          <span className="v8-openq-k">아직 확인해야 할 질문</span> {question}
        </p>
        <button type="button" className="v8-mini-btn" data-testid="open-question-copy" onClick={() => void copyQuestion()}>
          질문 복사
        </button>
        <span role="status" className="v8-copy-msg" data-testid="copy-msg">
          {copyMsg}
        </span>
      </div>

      <div className="v8-ticket-foot">
        <Link href={scanPath(a.slug)} className="v8-foot-cta" data-testid="hero-card-cta">
          {a.name} 뒷면 찍기 →
        </Link>
        <Link href={productPath(a.slug)} className="v8-foot-link" data-testid="hero-card-more">
          전체 뒷면 상세 →
        </Link>
        <button type="button" className="v8-mini-btn" data-testid="pin-share-link" onClick={() => void copyShare()}>
          링크 복사
        </button>
        <button type="button" className="v8-mini-btn pin-swap" data-testid="pin-swap" onClick={onSwap}>
          A ↔ B 바꾸기
        </button>
      </div>
    </div>
  );
}
