'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ShelfProduct } from '@/lib/snapshot';
import { fmtNum, productDims, shortNameParts } from '@/lib/aisle';
import { nutritionSummaryText } from '@/lib/publicDb';
import { aiBasisHint, aiNutrientText, aiNutrients, dbBasis, dbNutrients, missingEvidenceText } from '@/lib/parentCheck';
import { PackArt } from './PackArt';

export interface XRayStageProps {
  product: ShelfProduct;
  week: string;
  fact: { head: string; line: string };
  totals: { models: number; questions: number; answers: number };
  variant: 'focus' | 'detail';
  labelHref?: string;
}

/* 설계 좌표계: 560×690 스펙시먼 · 렌즈 반지름 160 */
const DW = 560;
const DH = 690;
const R = 160;
const HERO = { x: 280, y: 335 };
const QUOTE = { x: 280, y: 555 };
const LIMIT = { minX: 150, maxX: 410, minY: 140, maxY: 530 };

function clampLens(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(LIMIT.maxX, Math.max(LIMIT.minX, x)),
    y: Math.min(LIMIT.maxY, Math.max(LIMIT.minY, y)),
  };
}

export function XRayStage({ product, week, fact, totals, variant, labelHref }: XRayStageProps) {
  const dims = productDims(product);
  const shellScale = Math.min(500 / dims.w, 620 / dims.h);
  const shortParts = shortNameParts(product.name);
  const quoteShort = product.quote ? product.quote.text.replace(/\s+/g, ' ').slice(0, 32) : '';

  /* ---------- 식약처 공개 DB 영양성분 — AI 원문과 나란히 대조 (숫자 그대로) ---------- */
  const nut = product.mfds.nutrition;
  const ai = aiNutrients(product);
  const db = dbNutrients(product);
  const basis = dbBasis(product);
  const aiBasis = aiBasisHint(product.quote?.text ?? null);
  const dbText = (v: string | null, unit: string) => (v ? `${v}${unit}` : '—');
  const dbLine = nut
    ? `열량 ${dbText(db.kcal, 'kcal')} · 당류 ${dbText(db.sugar, 'g')} · 나트륨 ${dbText(db.sodium, 'mg')}${basis ? ` (${basis} 기준)` : ''}`
    : '공개 DB 이름 일치 없음';

  const compareLine = `AI 답변 원문: 당류 ${ai.sugar ? `${ai.sugar}g` : '— 답변에 없음'} · 식약처 DB: 당류 ${dbText(db.sugar, 'g')} · 열량 ${dbText(db.kcal, 'kcal')} · 나트륨 ${dbText(db.sodium, 'mg')}${basis ? ` (${basis} 기준)` : ''}`;
  const readoutQuote = product.quote ? `AI 답변 원문 — “${quoteShort}${quoteShort.length >= 32 ? '…' : ''}”` : 'AI 답변 원문 없음';
  const warningsText = missingEvidenceText(product) || '없음';

  const [lensOn, setLensOn] = useState(true);
  const [scale, setScale] = useState(variant === 'detail' ? 0.92 : 0.72);

  const fitRef = useRef<HTMLDivElement | null>(null);
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const roMainRef = useRef<HTMLDivElement | null>(null);
  const pos = useRef({ lx: HERO.x, ly: HERO.y, tx: HERO.x, ty: HERO.y });
  const dragging = useRef(false);
  const handleRef = useRef<HTMLDivElement | null>(null);

  // 크기 맞춤 — 컨테이너 크기를 재어 560×690 설계 도면을 비율 그대로 줄인다.
  useEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      const s = Math.min(r.width / DW, r.height / DH, 1);
      setScale(Math.max(0.2, s));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const applyDom = useCallback(() => {
    const z = zoneRef.current;
    if (!z) return;
    const p = pos.current;
    z.style.setProperty('--lx', `${p.lx.toFixed(1)}px`);
    z.style.setProperty('--ly', `${p.ly.toFixed(1)}px`);
    z.style.setProperty('--lr', `${R}px`);
    if (roMainRef.current) {
      const dHero = Math.hypot(p.lx - HERO.x, p.ly - HERO.y);
      const dQuote = Math.hypot(p.lx - QUOTE.x, p.ly - QUOTE.y);
      roMainRef.current.textContent = dQuote < dHero ? readoutQuote : compareLine;
    }
  }, [readoutQuote, compareLine]);

  // 부드러운 렌즈 추적 (0.24 lerp)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const p = pos.current;
      p.lx += (p.tx - p.lx) * 0.24;
      p.ly += (p.ty - p.ly) * 0.24;
      if (Math.abs(p.tx - p.lx) < 0.05) p.lx = p.tx;
      if (Math.abs(p.ty - p.ly) < 0.05) p.ly = p.ty;
      applyDom();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [applyDom]);

  // 제품이 바뀌면 렌즈를 히어로(두 출처 대조) 위치로 되돌린다
  useEffect(() => {
    pos.current = { lx: HERO.x, ly: HERO.y, tx: HERO.x, ty: HERO.y };
    applyDom();
  }, [product.slug, applyDom]);

  const pointFromEvent = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const z = zoneRef.current;
    if (!z) return null;
    const r = z.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    const x = ((clientX - r.left) / r.width) * DW;
    const y = ((clientY - r.top) / r.height) * DH;
    return clampLens(x, y);
  };

  const handleFitMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lensOn) return;
    if (e.pointerType === 'touch') return; // 터치는 렌즈 손잡이를 잡고 드래그할 때만
    const pt = pointFromEvent(e.clientX, e.clientY);
    if (!pt) return;
    pos.current.tx = pt.x;
    pos.current.ty = pt.y;
  };

  const handleFitDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lensOn) return;
    if (e.pointerType === 'touch') return;
    if (e.target === handleRef.current) return;
    const pt = pointFromEvent(e.clientX, e.clientY);
    if (!pt) return;
    pos.current.tx = pt.x;
    pos.current.ty = pt.y;
  };

  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lensOn) return;
    e.stopPropagation();
    dragging.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture 미지원 브라우저 */
    }
    const pt = pointFromEvent(e.clientX, e.clientY);
    if (pt) {
      pos.current.tx = pt.x;
      pos.current.ty = pt.y;
    }
  };

  const onHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current || !lensOn) return;
    e.stopPropagation();
    const pt = pointFromEvent(e.clientX, e.clientY);
    if (pt) {
      pos.current.tx = pt.x;
      pos.current.ty = pt.y;
    }
  };

  const onHandleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* 이미 해제됨 */
    }
  };

  const onHandleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!lensOn) return;
    const step = e.shiftKey ? 48 : 20;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    const p = pos.current;
    const next = clampLens(p.tx + dx, p.ty + dy);
    p.tx = next.x;
    p.ty = next.y;
  };

  const resetLens = () => {
    pos.current.tx = HERO.x;
    pos.current.ty = HERO.y;
  };

  const dbTag = nut ? (nut.match === 'exact' ? '이름 완전일치' : '이름 포함일치') : '미등록';

  return (
    <div
      className={`xr-stage xr-stage--${variant}`}
      data-testid={`xray-stage-${variant}`}
      data-lens={lensOn ? 'on' : 'off'}
      data-slug={product.slug}
    >
      {variant === 'detail' ? (
        <>
          <div className="xr-stage-grid" aria-hidden="true" />
          <span className="xr-crop tl" aria-hidden="true" />
          <span className="xr-crop tr" aria-hidden="true" />
          <span className="xr-crop bl" aria-hidden="true" />
          <span className="xr-crop br" aria-hidden="true" />
          <div className="xr-plate-ui">
            <div className="xr-plate-k">{product.name} 뒷면 · 두 출처 대조</div>
            <div className="xr-plate-name">{product.name}</div>
            <div className="xr-plate-rows">
              <span>AI 답변</span>
              <b>{quoteShort ? `“${quoteShort}${quoteShort.length >= 32 ? '…' : ''}”` : '설명 문장 없음'}</b>
              <span>질문</span>
              <b>{product.quote ? product.quote.questionText : `질문 ${product.questionCount}개`}</b>
              <span>측정</span>
              <b>
                {week} · GenRank.com · AI {totals.models}곳
              </b>
              <span>식약처 DB</span>
              <b data-testid="pd-db-line">
                {nut
                  ? `${nutritionSummaryText(nut)} · ${nut.basis ?? '—'} 기준${nut.rows > 1 ? ` · 공식 ${nut.rows}건 범위` : ''}`
                  : '이름 일치 없음 · 공식 행에서 미확인'}
              </b>
            </div>
            <p className="xr-plate-fact">
              <b>{fact.head}</b> — {fact.line}
            </p>
          </div>
          <div className="xr-legend" aria-hidden="true">
            <div>
              <span>앞면 · 제품 포장</span>
              <i />
            </div>
            <div>
              <span>렌즈 안 · AI 답변 vs 식약처 공식 DB</span>
              <i className="fill" />
            </div>
            <div>
              <span>손잡이 · 렌즈를 끌어 옮기기</span>
              <i className="dash" />
            </div>
          </div>
          <div className="xr-readout">
            <div className="xr-ro-l">렌즈가 보여 주는 것</div>
            <div className="xr-ro-main" ref={roMainRef}>
              {compareLine}
            </div>
            <div className="xr-ro-sub">
              AI 답변에 없는 항목: {warningsText} — 숫자는 AI 답변 원문과 식약처 공식 DB에서 그대로 옮겼습니다.
            </div>
          </div>
          <div className="xr-hint">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="6.6" stroke="currentColor" strokeWidth="1.8" />
              <path d="M9 5.2v7.6M5.2 9h7.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span>렌즈를 움직여 보세요 — 마우스 · 터치 드래그</span>
          </div>
        </>
      ) : null}

      <div className="xr-fit" ref={fitRef} onPointerMove={handleFitMove} onPointerDown={handleFitDown}>
        <div className="xr-design" style={{ width: DW * scale, height: DH * scale }}>
          <div className="xr-zone" ref={zoneRef} style={{ transform: `scale(${scale})` }}>
            {/* 껍데기 — 투시 밖에서는 평범한 패키지 */}
            <div className="xr-shell">
              <div className="xr-sc-plate" style={{ opacity: variant === 'focus' ? 1 : 0.96 }} aria-hidden="true">
                <div className="xr-shell-art" style={{ width: dims.w, height: dims.h, transform: `scale(${shellScale})` }}>
                  <PackArt product={{ slug: product.slug, name: product.name, type: product.type }} />
                </div>
              </div>
            </div>

            {/* X-Ray 투시층 — clip-path: circle() 안쪽에서만 껍데기가 벗겨진다 */}
            <div className="xr-xray" aria-hidden={!lensOn}>
              <div className="xr-plate">
                <div className="xr-grid" />
                <div className="xr-glow" />
                <div className="xr-corners">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <div className="xr-head">
                  <span>식약처 공식 DB vs AI 답변</span>
                  <span>{product.name} 뒷면</span>
                </div>

                {/* 두 출처 대조 — 렌즈 기본 위치(HERO) 안에 들어온다. 숫자 그대로, 환산 없음 */}
                <div className="xr-compare">
                  <div className="xr-cmp-k">당류</div>
                  <div className="xr-big" data-testid="xr-src-db">
                    {db.sugar ? (
                      <>
                        {db.sugar}
                        <small>g</small>
                      </>
                    ) : (
                      <span className="xr-big-none">미등록</span>
                    )}
                  </div>
                  <div className="xr-db-tag">
                    식약처 공식 DB · {dbTag}
                    {basis ? ` · ${basis} 기준` : ''}
                  </div>
                  <div className="xr-mini-row">
                    열량 <b>{db.kcal ? `${db.kcal}kcal` : '—'}</b> · 나트륨 <b>{db.sodium ? `${db.sodium}mg` : '—'}</b>
                  </div>
                  <div className="xr-divider" />
                  <div className="xr-ai-line" data-testid="xr-src-ai">
                    <span className="xr-ai-tag">AI 답변 원문{aiBasis ? ` · ${aiBasis}` : ''}</span>
                    열량 <b>{aiNutrientText(ai.kcal, 'kcal')}</b> · 당류 <b>{aiNutrientText(ai.sugar, 'g')}</b> · 나트륨{' '}
                    <b>{aiNutrientText(ai.sodium, 'mg')}</b>
                  </div>
                </div>

                <div className="xr-quote">
                  <div className="xr-quote-k">AI 답변 원문 · {product.quote ? product.quote.modelName : 'GenRank.com 측정 응답'}</div>
                  <p className="xr-quote-t">
                    “{product.quote ? product.quote.text : 'AI 답변의 추천 목록에 이름이 올랐지만, 이 제품을 설명한 문장은 찾지 못했습니다.'}”
                  </p>
                  <div className="xr-quote-q">
                    Q. {product.quote ? product.quote.questionText : `질문 ${product.questionCount}개 · AI ${product.modelCount}곳`}
                  </div>
                </div>

                <div className="xr-stat">
                  <span data-testid="xr-db-stat">
                    식약처 DB {nut ? `일치(${dbTag}) · ${dbLine}` : '미등록 · 이름 일치 없음'}
                  </span>
                  <span>
                    AI 원문 {shortParts.brand} · 열량 {aiNutrientText(ai.kcal, ' kcal')} · 당류 {aiNutrientText(ai.sugar, ' g')} · 원산지{' '}
                    {product.claims.origin ? '언급' : '답변에 없음'} · 감미료 {product.claims.sweeteners.join('·') || (product.claims.genericSweetener ? '뭉뚱그림' : '답변에 없음')}
                  </span>
                </div>

                <span className="xr-anchor" style={{ left: HERO.x, top: HERO.y }} aria-hidden="true" />
                <span className="xr-anchor" style={{ left: QUOTE.x, top: QUOTE.y }} aria-hidden="true" />
              </div>
            </div>

            {/* 광학 렌즈 — 얇은 아노다이즈드 그래파이트 베젤 + 깨끗한 유리 하이라이트 */}
            <div className="xr-lens" aria-hidden="true">
              <div className="xr-lens-bezel" />
              <div className="xr-lens-inner" />
              <div className="xr-lens-glass">
                <div className="xr-lg-cross" />
                <div className="xr-lg-ret" />
                <div className="xr-lg-vignette" />
                <div className="xr-lg-glare" />
                <div className="xr-lg-arc" />
              </div>
            </div>

            {/* 렌즈 손잡이 — 여기만 touch-action: none (터치 드래그 전용) */}
            <div
              className="xr-handle"
              ref={handleRef}
              tabIndex={0}
              role="button"
              aria-label="렌즈 이동 — 드래그하거나 방향키로 움직이세요"
              onPointerDown={onHandleDown}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleUp}
              onKeyDown={onHandleKey}
            />
          </div>
        </div>
      </div>

      {variant === 'focus' ? (
        <div className="xr-readout xr-readout--focus" data-testid="focus-readout">
          <div className="xr-ro-main" ref={roMainRef}>
            {compareLine}
          </div>
          <div className="xr-ro-sub">
            AI 답변에 없는 항목: {warningsText}
          </div>
        </div>
      ) : null}

      <div className="xr-controls" data-testid="xray-controls">
        <button
          type="button"
          className={`xr-ctl-btn${lensOn ? ' is-on' : ''}`}
          aria-pressed={lensOn}
          onClick={() => {
            setLensOn((v) => !v);
          }}
          data-testid="xray-toggle"
        >
          {lensOn ? '투시 끄기' : '투시 켜기'}
        </button>
        <button
          type="button"
          className="xr-ctl-btn"
          onClick={() => {
            resetLens();
            setLensOn(true);
          }}
          data-testid="xray-reset"
        >
          렌즈 처음 자리로
        </button>
        {labelHref ? (
          <Link className="xr-ctl-btn xr-ctl-link" href={labelHref} data-testid="xray-full-label">
            이 제품 자세히 보기 →
          </Link>
        ) : null}
      </div>
    </div>
  );
}
