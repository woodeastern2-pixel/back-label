'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GRAMS_PER_SUGAR_CUBE, sugarCubes, sugarDailyPct } from '@/lib/sugar';

export interface ScanXrayProps {
  previewUrl: string | null;
  kcal: number | null;
  sugar: number | null;
  sodium: number | null;
  origin: string;
  sweeteners: string[];
  missing: string[];
}

function fmt(n: number | null): string {
  if (n === null) return '—';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/** 각설탕 블록 — 1개 3g, 최대 20칸 */
function CubeRow({ blocks }: { blocks: number }) {
  if (blocks <= 0) {
    return (
      <div className="sc-xr-cubes" aria-hidden="true">
        <i className="sc-xr-cube sc-xr-cube--ghost" />
      </div>
    );
  }
  return (
    <div className="sc-xr-cubes" aria-hidden="true">
      {Array.from({ length: blocks }).map((_, i) => (
        <i className="sc-xr-cube" key={i} />
      ))}
    </div>
  );
}

/**
 * 촬영 라벨 위 원형 X-Ray 유리 렌즈 — 렌즈 안쪽에서만 라벨 껍데기가 벗겨져
 * 각설탕 스택·미입력 경고·추출값이 투시된다. (v3 X-Ray 돋보기와 같은 성수동 매트 톤)
 */
export function ScanXray({ previewUrl, kcal, sugar, sodium, origin, sweeteners, missing }: ScanXrayProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const [lensOn, setLensOn] = useState(true);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const drag = useRef(false);
  const cube = sugar !== null ? sugarCubes(sugar) : null;
  const pct = sugar !== null ? sugarDailyPct(sugar) : 0;

  useEffect(() => {
    const z = zoneRef.current;
    if (!z) return;
    const measure = () => {
      const r = z.getBoundingClientRect();
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
      setPos((p) => (p.x || p.y ? p : { x: Math.round(r.width / 2), y: Math.round(r.height * 0.4) }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(z);
    return () => ro.disconnect();
  }, []);

  const clamp = useCallback((x: number, y: number) => {
    const z = zoneRef.current;
    const r = z ? z.getBoundingClientRect() : null;
    if (!r) return { x, y };
    const rad = parseFloat(getComputedStyle(z!).getPropertyValue('--sc-r')) || 90;
    return {
      x: Math.min(r.width - 8, Math.max(8, x)),
      y: Math.min(r.height - 8, Math.max(8, y)),
    };
  }, []);

  const moveTo = useCallback(
    (clientX: number, clientY: number) => {
      const z = zoneRef.current;
      if (!z) return;
      const r = z.getBoundingClientRect();
      const next = clamp(clientX - r.left, clientY - r.top);
      setPos(next);
    },
    [clamp],
  );

  const onZoneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lensOn || e.pointerType === 'touch') return;
    // 마우스·펜으로 훑으면 렌즈가 따라온다 (터치는 손잡이 드래그만)
    moveTo(e.clientX, e.clientY);
  };

  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lensOn) return;
    e.stopPropagation();
    drag.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture 미지원 */
    }
    moveTo(e.clientX, e.clientY);
  };

  const onHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !lensOn) return;
    e.stopPropagation();
    moveTo(e.clientX, e.clientY);
  };

  const onHandleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    drag.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* 이미 해제 */
    }
  };

  const onHandleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!lensOn) return;
    const step = e.shiftKey ? 40 : 18;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    const next = clamp(pos.x + dx, pos.y + dy);
    setPos(next);
  };

  const reset = () => {
    setPos({ x: Math.round(size.w / 2), y: Math.round(size.h * 0.4) });
    setLensOn(true);
  };

  const readout = `X ${String(Math.round(pos.x)).padStart(3, '0')} Y ${String(Math.round(pos.y)).padStart(3, '0')}`;
  const warnings = missing.map((m) => `${m} 미입력·직접 입력 필요`);

  return (
    <div className={`sc-xr${lensOn ? ' is-on' : ''}`} data-testid="scan-xray" data-lens={lensOn ? 'on' : 'off'}>
      <div
        className="sc-xr-zone"
        ref={zoneRef}
        style={{ '--lx': `${pos.x}px`, '--ly': `${pos.y}px` } as React.CSSProperties}
        onPointerMove={onZoneMove}
        onPointerDown={(e) => {
          if (!lensOn || e.pointerType === 'touch') return;
          moveTo(e.clientX, e.clientY);
        }}
      >
        <div className="sc-xr-shell">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="sc-xr-img" src={previewUrl} alt="촬영한 라벨 미리보기" draggable={false} />
          ) : (
            <div className="sc-xr-placeholder">라벨 사진을 올리면 여기에 껍데기가 놓입니다</div>
          )}
          <div className="sc-xr-shell-tag" aria-hidden="true">
            SHELL · 촬영 라벨 사진
          </div>
        </div>

        {/* X-Ray 투시층 — clip-path: circle() 안쪽에서만 보인다 */}
        <div className="sc-xr-clip" aria-hidden={!lensOn}>
          <div className="sc-xr-plate">
            <div className="sc-xr-grid" />
            <div className="sc-xr-scan" />
            <div className="sc-xr-head">
              <span>X-RAY · 촬영 라벨 단면</span>
              <span>SCAN-OCR</span>
            </div>
            <div className="sc-xr-hero">
              <span className="sc-xr-k">당 류</span>
              <div className={`sc-xr-big${sugar === null ? ' is-none' : ''}`}>
                {sugar === null ? (
                  '미입력'
                ) : (
                  <>
                    {fmt(sugar)}
                    <small>g</small>
                  </>
                )}
              </div>
              <div className="sc-xr-sub">
                {cube ? (
                  <>
                    = {cube.label} <small>1개 {GRAMS_PER_SUGAR_CUBE}g · 1일 기준치 참고 {pct}%</small>
                  </>
                ) : (
                  <>
                    당류 수치 없음 <small>‘당류’ 칸을 직접 입력하면 각설탕으로 환산합니다</small>
                  </>
                )}
              </div>
              <CubeRow blocks={cube?.blocks ?? 0} />
              <div className="sc-xr-warns">
                {warnings.length > 0 ? (
                  warnings.map((w) => (
                    <span className="sc-xr-w" key={w}>
                      {w}
                    </span>
                  ))
                ) : (
                  <span className="sc-xr-w sc-xr-w--ok">입력된 항목만 투시 · 미인식 칸은 비워 둡니다</span>
                )}
              </div>
            </div>
            <div className="sc-xr-rows">
              <span>
                열량 <b>{kcal !== null ? `${fmt(kcal)} kcal` : '미입력'}</b>
              </span>
              <span>
                나트륨 <b>{sodium !== null ? `${fmt(sodium)} mg` : '미입력'}</b>
              </span>
              <span>
                원산지 <b>{origin.trim() || '미입력'}</b>
              </span>
              <span>
                감미료 <b>{sweeteners.length ? sweeteners.join('·') : '미검출'}</b>
              </span>
            </div>
          </div>
        </div>

        {/* 원형 유리 렌즈 — 얇은 아노다이즈드 그래파이트 베젤·십자선·절제된 굴절 하이라이트 */}
        <div className="sc-xr-glass" aria-hidden="true">
          <div className="sc-xr-cross" />
          <div className="sc-xr-glare" />
          <div className="sc-xr-glass-tag">X-RAY LENS · {readout}</div>
        </div>

        {/* 렌즈 손잡이 — 터치 드래그 전용 (여기만 touch-action: none) */}
        <div
          className="sc-xr-handle"
          tabIndex={0}
          role="button"
          aria-label="X-Ray 렌즈 이동 — 드래그하거나 방향키로 움직이세요"
          onPointerDown={onHandleDown}
          onPointerMove={onHandleMove}
          onPointerUp={onHandleUp}
          onPointerCancel={onHandleUp}
          onKeyDown={onHandleKey}
          data-testid="scan-xray-handle"
        />
      </div>

      <div className="sc-xr-controls">
        <button
          type="button"
          className={`sc-btn${lensOn ? ' is-on' : ''}`}
          aria-pressed={lensOn}
          onClick={() => setLensOn((v) => !v)}
          data-testid="scan-xray-toggle"
        >
          투시 {lensOn ? 'ON' : 'OFF'}
        </button>
        <button type="button" className="sc-btn" onClick={reset} data-testid="scan-xray-reset">
          렌즈 리셋
        </button>
        <span className="sc-xr-readout" data-testid="scan-xray-readout">
          {readout}
        </span>
      </div>
    </div>
  );
}
