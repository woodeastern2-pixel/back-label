'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ShelfProduct } from '@/lib/snapshot';
import {
  CRITERIA,
  DECISION_LABEL,
  comparableLine,
  criterionDef,
  decisionHeadline,
  decisionTarget,
  defaultReason,
  openQuestion,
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

/**
 * v8 「뒷면 스티커로 선택하기」 — 기준 하나를 고르고, 스티커 빈칸을 눌러 뒤집어
 * 같은 질문·측정 주의 GenRank 원문 인용과 식약처 공개값을 확인한 뒤
 * 후보 변경 / 유지 / 확인 보류를 이유와 함께 장바구니에 저장한다.
 */
export function DecisionSticker({ pair, week, siteUrl, onSwap }: Props) {
  const [criterion, setCriterion] = useState<CriterionKey>('sugar');
  const [flipped, setFlipped] = useState<Record<Side, boolean>>({ A: false, B: false });
  const [choice, setChoice] = useState<DecisionChoice | null>(null);
  const [reason, setReason] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [copyMsg, setCopyMsg] = useState('');
  const [saved, setSaved] = useState<BasketItem | null>(null);

  const def = criterionDef(criterion);
  const cur = pair.cells[criterion];
  const a = cur.a;
  const b = cur.b;
  const anyFlipped = flipped.A || flipped.B;
  const slugKey = `${pair.questionSlug}|${a.slug}|${b.slug}`;

  // 질문·제품 짝이 바뀌면 빈칸과 결정을 처음 상태로 되돌린다.
  useEffect(() => {
    setFlipped({ A: false, B: false });
    setChoice(null);
    setReason('');
    setSaveMsg('');
    setCopyMsg('');
  }, [slugKey]);

  const syncSaved = useCallback(() => {
    try {
      const items = readBasket();
      const hit =
        items.find(
          (it) => it.decision && it.criterion === criterion && it.savedWeek === week && (it.slug === a.slug || it.slug === b.slug),
        ) ?? null;
      setSaved(hit);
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
    setCriterion(key);
    setFlipped({ A: false, B: false });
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

  const savedName = saved?.name ?? '';
  const genrankUrl = pair.genrankUrl || genrankQuestionUrl(pair.questionSlug);
  const revealHint = (s: DecisionSide) =>
    s.cell.state === 'ai-stated' ? 'AI가 말한 값 — 눌러서 확인' : `AI 답변에 ${def.short} 없음 — 눌러서 뒤집기`;

  const renderReveal = (s: DecisionSide) => {
    const side = s.side;
    const lower = side.toLowerCase();
    const badge = stateLabel(s);
    const needsScan = s.cell.scan || criterion === 'sweetener';
    return (
      <div className="v8-back" data-testid={`reveal-${lower}`} hidden={!flipped[side]} data-state={s.cell.state}>
        {s.cell.state === 'ai-stated' && s.aiValue ? (
          <p className="v8-back-ai">
            AI 답변 값 <b>{s.aiValue}</b> <span className="v8-stamp">{badge}</span>
          </p>
        ) : null}
        {s.dbValue ? (
          <>
            <p className="v8-back-val" data-testid={`value-${lower}`}>
              {s.dbValue} <span className="v8-stamp">식약처 확인됨</span>
            </p>
            <p className="v8-back-meta" data-testid={`meta-${lower}`}>
              {s.dbBasis ?? '기준량'} 기준 · 식약처 공개 DB {s.dbRows}건
              {s.dbConflicts ? ' · 값이 달라 범위로 표시' : ''} · {matchLabel(s)}
              {s.dbSourceDate ? ` · 기준일 ${s.dbSourceDate}` : ''}
            </p>
          </>
        ) : s.cell.state === 'scan-needed' ? (
          <>
            <p className="v8-back-val" data-testid={`value-${lower}`}>
              감미료 이름은 라벨에서 <span className="v8-stamp">{badge}</span>
            </p>
            <p className="v8-back-meta">
              {s.cell.value} — {s.cell.source}
            </p>
          </>
        ) : s.cell.state === 'ai-omitted' ? (
          <>
            <p className="v8-back-val" data-testid={`value-${lower}`}>
              공개 DB에도 없음 <span className="v8-stamp">{badge}</span>
            </p>
            <p className="v8-back-meta">{s.cell.source}</p>
          </>
        ) : null}
        {s.cell.state === 'ai-stated' && criterion === 'sweetener' ? (
          <p className="v8-back-meta">
            식약처 영양성분 공개 DB에는 감미료 이름이 없어 라벨 원재료명과 대조가 필요합니다.
          </p>
        ) : null}
        {s.aiValue && s.dbValue ? (
          <p className="v8-back-meta">AI 답변 값과 식약처 공개 DB 값은 기준량({s.dbBasis ?? '기준량'})이 다를 수 있습니다.</p>
        ) : null}
        {needsScan ? (
          <Link href={scanPath(s.slug)} className="v8-scan-link" data-testid={`scan-link-${lower}`}>
            {s.name} 뒷면 찍어서 확인 → /scan
          </Link>
        ) : null}
        <blockquote className="v8-quote" data-testid={`quote-${lower}`}>
          {s.quote ? (
            <>
              “{s.quote.text}”
              <cite>
                — {s.quote.model} · GenRank.com {week} 측정 · Q. {pair.questionText}
              </cite>
            </>
          ) : (
            <span>이 질문({pair.questionText})의 {week} 측정 응답에서 {s.name}을(를) 설명한 문장은 확인되지 않습니다.</span>
          )}
        </blockquote>
        <p className="v8-back-src">
          출처: GenRank.com {week} 측정 · 식약처 공개 DB ·{' '}
          <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link" data-testid={`side-genrank-${lower}`}>
            GenRank 원문 질문 보기 ↗
          </a>
        </p>
      </div>
    );
  };

  return (
    <div className="v8-ticket" data-testid="hero-card" data-slug={a.slug} data-b-slug={b.slug} data-criterion={criterion} data-comparable={pair.comparable ? '1' : '0'}>
      <div className="v8-ticket-head">
        <span className="v8-ticket-title">뒷면 스티커</span>
        <span className="v8-ticket-week" data-testid="hero-week">
          GenRank.com {week} 측정 · AI 6곳
        </span>
      </div>

      <p className="v8-q" data-testid="hero-question">
        <span className="v8-q-k">Q.</span> “{pair.questionText}”{' '}
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer" className="v7-gr-link" data-testid="hero-genrank">
          GenRank 원문 질문 보기 ↗
        </a>
      </p>
      <p className="v8-comparable" data-testid="comparable-line">
        {comparableLine(pair)}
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
                GenRank 원문 질문 보기 ↗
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
            const lower = side.toLowerCase();
            const isFlip = flipped[side];
            return (
              <div key={side} className={`v8-col v8-col--${lower}${isFlip ? ' is-flipped' : ''}`}>
                <div className="v8-col-head">
                  <SideTag side={side} />
                  <b>{s.name}</b>
                </div>
                <button
                  type="button"
                  className="v8-blank"
                  data-testid={`blank-${lower}`}
                  aria-expanded={isFlip}
                  onClick={() => toggle(side)}
                >
                  <span className="v8-blank-tag">뒷면 · {def.short}</span>
                  <span className="v8-blank-word">{isFlip ? '뒤집힘 ✓' : '빈칸'}</span>
                  <span className="v8-blank-hint">{isFlip ? '눌러서 빈칸으로 되돌리기' : revealHint(s)}</span>
                </button>
                {renderReveal(s)}
              </div>
            );
          })}
        </div>
      </div>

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
            장바구니에 저장됨 — <b>{saved.decision ? DECISION_LABEL[saved.decision] : '선택'}</b> · {savedName || saved.name}
            {saved.reason ? ` · 이유 “${saved.reason}”` : ''}{' '}
            <Link href="/basket" data-testid="decision-saved-link">
              장바구니 보기 →
            </Link>
          </p>
        ) : null}
      </div>

      <div className="v8-ticket-foot">
        <Link href={scanPath(a.slug)} className="v8-foot-cta" data-testid="hero-card-cta">
          {a.name} 뒷면 찍기 →
        </Link>
        <Link href={productPath(a.slug)} className="v8-foot-link" data-testid="hero-card-more">
          전체 뒷면 상세 →
        </Link>
        <button type="button" className="v8-mini-btn" data-testid="pin-swap" onClick={onSwap}>
          A ↔ B 바꾸기
        </button>
        <button type="button" className="v8-mini-btn" data-testid="pin-share-link" onClick={() => void copyShare()}>
          링크 복사
        </button>
      </div>
    </div>
  );
}
