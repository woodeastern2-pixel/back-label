'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StickerPair } from './StickerPair';
import { pairAction } from '@/lib/pairAction';
import type { WeeklyApiResult } from '@/lib/genrankApi';
import {
  CRITERIA,
  DECISION_LABEL,
  comparableLine,
  criterionDef,
  dbDateOf,
  decisionHeadline,
  decisionTarget,
  choiceReason,
  lowerLine,
  lowerSide,
  openQuestion,
  reversalText,
  type CriterionKey,
  type DecisionChoice,
  type DecisionPair,
  type Side,
} from '@/lib/decision';
import { BASKET_EVENT, readBasket, saveDecision, type BasketItem } from '@/lib/basket';
import { genrankQuestionUrl, productPath, scanPath } from '@/lib/slug';

interface Props {
  pair: DecisionPair;
  week: string;
  siteUrl: string;
  initialCriterion: CriterionKey;
  expectedAnswers: number;
  onSwap: () => void;
  /** 검색과 스티커가 같은 주간 조회 한 건을 공유한다. */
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

function whenSaved(item: BasketItem): string {
  const d = new Date(item.addedAt);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(d);
  } catch {
    return '';
  }
}

/** PosterHome keys this component by question, ordered pair and shared entry criterion. */
export function DecisionSticker({ pair, week, siteUrl, onSwap, live, liveFailed, initialCriterion, expectedAnswers }: Props) {
  const [criterion, setCriterion] = useState<CriterionKey>(initialCriterion);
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
  const sourceRef = useRef<HTMLDetailsElement>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const syncSaved = useCallback(() => {
    try {
      const items = readBasket();
      const mine = items.filter(
        (it) => it.decision && it.savedWeek === week && (it.slug === a.slug || it.slug === b.slug) &&
          (!it.questionSlug || it.questionSlug === pair.questionSlug) &&
          (!it.pairSlugs || (it.pairSlugs[0] === a.slug && it.pairSlugs[1] === b.slug)),
      );
      const forCriterion = mine.find((it) => it.criterion === criterion) ?? null;
      const latest = [...mine].sort((x, y) => (x.addedAt < y.addedAt ? 1 : -1))[0] ?? null;
      setSaved(forCriterion ?? latest);
    } catch {
      setSaved(null);
    }
  }, [criterion, week, a.slug, b.slug, pair.questionSlug]);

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
    // 두 칸을 이미 확인한 경우에만 이전 기준과 지금 기준을 비교한다.
    const rev = bothFlipped && reversalText(pair, criterion, key);
    setEvidenceOpen(false);
    setReversal(rev ? { from: criterion, to: key } : null);
    setCriterion(key);
    setChoice(null);
    setReason('');
    setSaveMsg('');
    setCopyMsg('');
  };

  const toggle = (side: Side) => {
    setFlipped((f) => ({ ...f, [side]: !f[side] }));
    setReversal(null);
    setChoice(null);
    setReason('');
    setSaveMsg('');
  };

  const draft = (c: DecisionChoice) =>
    choiceReason(pair, c, 'A', criterion, flipped[decisionTarget(pair, c, 'A', criterion).side]);

  const pickChoice = (c: DecisionChoice) => {
    setChoice(c);
    setReason(draft(c));
    setSaveMsg('');
  };

  const save = () => {
    if (!choice) return;
    const target = decisionTarget(pair, choice, 'A', criterion);
    const finalReason = (reason.trim() || draft(choice)).slice(0, 80);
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
      setChoice(null);
      setReason(finalReason);
      setSaveMsg('');
      requestAnimationFrame(() => document.getElementById('next-shop')?.focus({ preventScroll: true }));
      syncSaved();
    } catch {
      setSaveMsg('장바구니에 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.');
    }
  };

  const question = bothFlipped ? openQuestion(pair, criterion) :
    (criterion === 'sweetener' ? '포장 원재료명에 감미료 이름이 있나요?' : '두 제품의 영양정보가 같은 기준량으로 적혀 있나요?');
  const copyQuestion = async () => {
    const ok = await copyText(`아직 확인해야 할 질문: ${question}`);
    setCopyMsg(ok ? '질문을 복사했어요' : '복사하지 못했어요 — 문장을 길게 눌러 복사해 주세요');
    if (ok) window.setTimeout(() => setCopyMsg(''), 2500);
  };

  const shareUrl = `${siteUrl.replace(/\/$/, '')}/?${new URLSearchParams({ a: a.slug, b: b.slug, criterion }).toString()}`;
  const copyShare = async () => {
    const ok = await copyText(shareUrl);
    setCopyMsg(ok ? '링크를 복사했어요' : '복사하지 못했어요');
    if (ok) window.setTimeout(() => setCopyMsg(''), 2500);
  };

  const lower = lowerSide(pair, criterion);
  const revText = reversal && bothFlipped ? reversalText(pair, reversal.from, reversal.to) : null;
  const dbDate = dbDateOf(pair);
  const genrankUrl = pair.genrankUrl || genrankQuestionUrl(pair.questionSlug);
  const action = pairAction({
    live: liveFailed ? null : live, questionSlug: pair.questionSlug, pairSlugs: [a.slug, b.slug],
    criterion, comparable: pair.comparable && !!a.dbValue && !!b.dbValue,
    expectedAnswers, baselineWeek: week,
  });
  const pending = !live && !liveFailed;
  const next = criterion === 'sugar' ? 'kcal' : 'sugar';
  const missing = action.missing.find((s) => !flipped[s]);
  const swapCriterion = bothFlipped && lower && lowerSide(pair, next);
  const originalPair = lowerSide(pair, 'sugar')?.name === '라라스윗 저당 멜론바' && lowerSide(pair, 'kcal')?.name === '빠삐코';
  const showBaseline = () => {
    const panel = sourceRef.current;
    if (!panel) return;
    panel.open = true;
    panel.querySelector('summary')?.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'nearest' });
  };
  const selectMissing = (side: Side) => {
    if (flipped[side]) return;
    toggle(side);
    document.getElementById('peel-toggle-' + side)?.focus();
  };

  return (
    <section className="peel-sheet" aria-label="두 제품의 뒷면 비교" data-testid="hero-card"
      data-slug={a.slug} data-b-slug={b.slug} data-criterion={criterion}
      data-comparable={pair.comparable ? '1' : '0'}
      data-lower={bothFlipped ? (lower?.side ?? '') : ''} data-reversed={revText ? '1' : '0'}>
      <div className="peel-options" data-testid="criterion-tabs" role="radiogroup" aria-label="확인할 기준">
        {CRITERIA.map((c, index) => (
          <button key={c.key} type="button" role="radio" aria-checked={criterion === c.key}
            data-testid={`criterion-${c.key}`} onClick={() => changeCriterion(c.key)}
            onKeyDown={(e) => {
              const step = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              const idx = (index + step + CRITERIA.length) % CRITERIA.length;
              changeCriterion(CRITERIA[idx].key);
              e.currentTarget.parentElement?.querySelectorAll('button')[idx]?.focus();
            }}>
            {c.label}
          </button>
        ))}
      </div>
      <StickerPair pair={pair} criterion={criterion} flipped={flipped} toggle={toggle} />
      <div className="peel-result" aria-live="polite" aria-atomic="true"
        data-testid={bothFlipped ? 'lower-banner' : 'flip-hint'}>
        {!bothFlipped ? (
          <span>{!anyFlipped
            ? 'AI 답변과 식약처 DB를 대조해 보세요.'
            : `${flipped.A ? 'B' : 'A'}도 뒤집어 ${def.short} 표기를 확인해 보세요.`}</span>
        ) : revText && originalPair ? (
          <strong data-testid="reversal-line">당류가 낮은 건 라라스윗, 열량이 낮은 건 빠삐코예요.</strong>
        ) : lower ? (
          <strong data-testid="lower-caption">{def.short}{criterion === 'sugar' ? '가' : '이'} 낮은 쪽은 {lower.side} · {lower.name}</strong>
        ) : (
          <span>{criterion === 'sweetener' ? '감미료 이름은 포장 원재료명에서 확인하세요.' : '값이 겹치거나 비교 기준이 달라 낮은 쪽을 표시할 수 없어요.'}</span>
        )}
        {swapCriterion && (
          <button type="button" className="peel-switch" data-testid="criterion-switch" onClick={() => changeCriterion(next)}>
            {next === 'kcal' ? '열량으로 보면?' : '당류로 보면?'} <span aria-hidden="true">↔</span>
          </button>
        )}
      </div>
      <noscript>
        <p>비교 기준 주 {week} · 식약처 공개 DB{dbDate && ` 기준일 ${dbDate}`}</p>
        {(['a','b'] as const).map((side) => (
          <p key={side}>{pair[side].name} · {pair.cells.sugar[side].dbBasis}당 당류 {pair.cells.sugar[side].dbValue ?? '포장 확인'} ·
            열량 {pair.cells.kcal[side].dbValue ?? '포장 확인'}</p>
        ))}
        <p>감미료는 포장 원재료명에서 확인하세요. 뒤집기와 저장은 자바스크립트를 켜면 사용할 수 있어요.</p>
      </noscript>

      <div className="peel-decide" data-testid="decision">
        <h2 id="choice-heading">무슨 기준으로 남길까요?</h2>
        <div className="peel-choices" role="group" aria-labelledby="choice-heading">
          {(['change', 'keep', 'hold'] as const).map((c) => (
            <button type="button" key={c} data-testid={`decision-${c}`}
              disabled={!anyFlipped} aria-pressed={choice === c} onClick={() => pickChoice(c)}>
              {c === 'change' ? 'B로 변경' : c === 'keep' ? 'A 유지' : '보류'}
            </button>
          ))}
        </div>
        {choice && (
          <div className="peel-form" data-testid="decision-form">
            <label htmlFor="peel-reason" data-testid="decision-headline">{decisionHeadline(pair, choice, 'A', criterion)} · 이유 수정</label>
            <textarea id="peel-reason" rows={2} data-testid="decision-reason" maxLength={80}
              value={reason} onChange={(e) => setReason(e.target.value)} />
            {choice === 'hold' && <Link href={scanPath(a.slug)}>포장 확인하기 →</Link>}
            <button type="button" data-testid="decision-save" onClick={save}>장바구니에 저장</button>
            <span role="status" data-testid="decision-save-msg">{saveMsg}</span>
          </div>
        )}
        {saved && !choice ? (
          <section className="peel-saved" data-testid="my-decision-card" data-decision={saved.decision}
            data-criterion={saved.criterion} aria-label="내 결정 카드" role="status">
            <b>내 결정 카드 · {whenSaved(saved)} 저장</b>
            <p data-testid="decision-saved">
              <strong data-testid="my-decision-title">{saved.decision && DECISION_LABEL[saved.decision]} · {saved.decision === 'hold' ? '포장 확인' : saved.name}</strong>
              <span data-testid="my-decision-reason">{saved.decidedAgainAt && '처음 고른 이유 · '}{saved.reason}</span>
            </p>
            <small>기준: {criterionDef((saved.criterion as CriterionKey) ?? 'sugar').label} · 비교 기준 주 {saved.savedWeek}</small>
            <Link id="next-shop" href="/basket" data-testid="my-decision-card-link">다음 장보기 때 이 기준 다시 확인 →</Link>
          </section>
        ) : !saved && !choice && <p data-testid="my-decision-empty" className="peel-note">
          {anyFlipped ? '고른 기준과 이유를 이 기기에 저장해요.' : '한쪽을 뒤집으면 직접 고를 수 있어요.'}
        </p>}
      </div>

      <div className="peel-week" data-testid="weekly-action" data-action={pending ? 'pending' : action.kind}>
        <div className="peel-week-row">
          <p data-testid="next-week-note" role="status">
            {pending ? 'GenRank 기준 주 답변으로 비교해요.' : action.kind === 'unavailable' && criterion !== 'sweetener' && pair.comparable ? '이번 주 응답으로 비교할 수 없어 기준 주를 유지해요.' : action.message}
          </p>
          {!pending && (action.kind === 'unavailable' ? (
            <Link href={scanPath(a.slug)} data-testid="weekly-cta">{action.label}</Link>
          ) : action.kind === 'evidence' ? (
            <button type="button" data-testid="weekly-cta" aria-expanded={evidenceOpen}
              onClick={() => setEvidenceOpen((open) => !open)}>{evidenceOpen ? '근거 접기' : action.label}</button>
          ) : action.kind === 'flip' && missing ? (
            <button type="button" data-testid="weekly-cta" aria-label={`${action.label} · ${missing} ${def.short}`}
              onClick={() => selectMissing(missing)}>{action.label} · {missing}</button>
          ) : (
            <button type="button" data-testid="weekly-cta" onClick={showBaseline}>기준 주 비교 보기</button>
          ))}
        </div>
        {action.kind === 'evidence' && evidenceOpen && (
          <div data-testid="current-quotes">
            <p>GenRank.com {live?.week} 응답 · 식약처 DB와 기준량이 다를 수 있어요.</p>
            {action.evidence.map((entry) => (
              <blockquote key={`${entry.model}-${entry.side}`}>{entry.side} · {entry.model} “{entry.text}”</blockquote>
            ))}
          </div>
        )}
      </div>
      <div className="peel-dates" data-testid="hero-week">
        <span>{`GenRank 비교 기준 주 ${week}`}</span>{dbDate && <span>{`식약처 DB 기준일 ${dbDate}`}</span>}
      </div>
      <p className="peel-url" data-testid="hero-genrank-url">
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer">{genrankUrl}</a>
      </p>
      <details className="peel-source" ref={sourceRef} data-testid="source-details">
        <summary>AI 원문과 비교 기준 확인</summary>
        <p data-testid="hero-question">“{pair.questionText}” <a href={genrankUrl} target="_blank" rel="noopener noreferrer" data-testid="hero-genrank">GenRank 원문 질문 보기 ↗</a></p>
        <p data-testid="comparable-line">{comparableLine(pair)}</p>
        {action.mentions && <p>{live?.week} 답변에서 {a.name} {action.mentions.a}/{action.mentions.total} · {b.name} {action.mentions.b}/{action.mentions.total} · 함께 {action.mentions.together}/{action.mentions.total}</p>}
        {bothFlipped && <p data-testid="lower-line">{lowerLine(pair, criterion)}</p>}
        <p>수치 한 항목만 비교합니다. 건강이나 품질에 대한 판단은 포함하지 않아요.</p>
        <div data-testid="quotes-block">
          {[a, b].map((s) => {
            const id = s.side.toLowerCase();
            return (
              <div key={s.side}>
                <b>{s.side} · {s.name}</b>
                {flipped[s.side] && s.dbValue && <p data-testid={`source-${id}`}>
                  {s.dbExact ? '식약처 확인됨' : '제조사 확인 필요'} · {s.dbBasis} 기준 · 식약처 DB {s.dbRows}건
                  {s.dbValue.includes('~') && ' · 범위'}{s.dbSourceDate && ` · 식약처 DB 기준일 ${s.dbSourceDate}`}
                </p>}
                <blockquote data-testid={`quote-${id}`}>
                  {s.quote ? <>“{s.quote.text}” <cite>{s.quote.model} · GenRank.com {week} 측정</cite></> : '기준 주 해당 제품의 인용문을 확인할 수 없어요.'}
                </blockquote>
                <a href={genrankUrl} target="_blank" rel="noopener noreferrer" data-testid={`pair-genrank-${id}`}>{s.name} · 질문 원문 ↗</a>
                {(s.cell.scan || criterion === 'sweetener') && <Link href={scanPath(s.slug)} data-testid={`scan-link-${id}`}>{s.name} 포장 확인 →</Link>}
              </div>
            );
          })}
        </div>
        <p data-testid="open-question"><b>아직 확인해야 할 질문</b> {question}</p>
        <button type="button" onClick={() => void copyQuestion()} data-testid="open-question-copy">질문 복사</button>
      </details>
      <div className="peel-tools">
        <Link href={scanPath(a.slug)} data-testid="hero-card-cta">{a.name} 뒷면 찍기</Link>
        <Link href={productPath(a.slug)} data-testid="hero-card-more">상세 보기</Link>
        <button type="button" data-testid="pin-share-link" onClick={() => void copyShare()}>링크 복사</button>
        <button type="button" data-testid="pin-swap" onClick={onSwap}>A ↔ B 바꾸기</button>
      </div>
      <span role="status" data-testid="copy-msg">{copyMsg}</span>
    </section>
  );
}
