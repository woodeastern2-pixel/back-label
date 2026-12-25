'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShelfProduct } from '@/lib/snapshot';
import { productPath } from '@/lib/slug';
import { SITE_URL } from '@/lib/site';
import { buildShareCardModel, renderShareCardPng, downloadBlob } from '@/lib/shareCard';
import { buildIcs, downloadText } from '@/lib/ics';
import { addBasketItem, readBasket, removeBasketItem, BASKET_EVENT } from '@/lib/basket';
import { FlipStage } from './FlipStage';

interface DeskProps {
  products: ShelfProduct[];
  index: number;
  onIndexChange: (i: number) => void;
  week: string;
  nextWeek: string;
  mfdsShort: string;
  mode: 'shelf' | 'single';
}

type Status = { kind: 'ok' | 'warn' | 'err' | 'info'; text: string; retry?: 'png' | 'ics' | 'basket' };

const FLIP_EVENT = 'back-label:flip';

function FlipIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12a8 8 0 0 1 13.7-5.6" />
      <path d="M18 3v4h-4" />
      <path d="M20 12a8 8 0 0 1-13.7 5.6" />
      <path d="M6 21v-4h4" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12h15" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M21 16l-5-5-7 7" />
    </svg>
  );
}

function BasketIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18l-2 13H5L3 6z" />
      <path d="M8 6V4.5a4 4 0 0 1 8 0V6" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M3 10h18" />
      <path d="M8 3v4M16 3v4" />
    </svg>
  );
}

function TiltIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M2 9c0 2 .5 4 2 5.5M22 9c0 2-.5 4-2 5.5" />
    </svg>
  );
}

export function Desk({ products, index, onIndexChange, week, nextWeek, mfdsShort, mode }: DeskProps) {
  const product = products[index] ?? products[0];
  const [flipped, setFlipped] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [saving, setSaving] = useState(false);
  const [inBasket, setInBasket] = useState(false);
  const [tilt, setTilt] = useState<'idle' | 'listening' | 'unavailable'>('idle');
  const tiltCleanup = useRef<(() => void) | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggle = useCallback(() => setFlipped((f) => !f), []);

  // 헤더 「뒤집기」 → 카드 뒤집기
  useEffect(() => {
    const handler = () => setFlipped((f) => !f);
    window.addEventListener(FLIP_EVENT, handler);
    return () => window.removeEventListener(FLIP_EVENT, handler);
  }, []);

  // 제품이 바뀌면 앞면부터
  useEffect(() => {
    setFlipped(false);
    setStatus(null);
  }, [product?.slug]);

  // 장바구니 상태
  const syncBasket = useCallback(() => {
    try {
      const items = readBasket();
      setInBasket(items.some((x) => x.slug === product.slug));
    } catch {
      setStatus({ kind: 'err', text: '장바구니를 읽지 못했어요. 저장 공간 권한을 확인하고 다시 시도해 주세요.', retry: 'basket' });
    }
  }, [product.slug]);

  useEffect(() => {
    syncBasket();
    const onChange = () => syncBasket();
    window.addEventListener(BASKET_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(BASKET_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [syncBasket]);

  useEffect(
    () => () => {
      tiltCleanup.current?.();
      if (slowTimer.current) clearTimeout(slowTimer.current);
    },
    [],
  );

  const handleFlipButton = () => {
    setStatus(null);
    toggle();
  };

  const handleNext = () => {
    if (products.length < 2) return;
    onIndexChange((index + 1) % products.length);
  };

  const savePng = async () => {
    if (!product) return;
    setSaving(true);
    setStatus({ kind: 'info', text: '뒷면 카드를 그리는 중…' });
    slowTimer.current = setTimeout(() => {
      setStatus({ kind: 'warn', text: '조금 느려지고 있어요… 카드를 그리는 중입니다.' });
    }, 600);
    try {
      const model = buildShareCardModel(product, week);
      const blob = await renderShareCardPng(model);
      downloadBlob(`${product.slug}-뒷면스티커.png`, blob);
      setStatus({ kind: 'ok', text: '뒷면 카드 PNG를 저장했어요. (앞면 vs 뒷면 3줄 대조 + 각설탕)' });
    } catch {
      setStatus({ kind: 'err', text: '카드를 저장하지 못했어요. 다시 시도해 주세요.', retry: 'png' });
    } finally {
      if (slowTimer.current) clearTimeout(slowTimer.current);
      setSaving(false);
    }
  };

  const toggleBasket = () => {
    if (!product) return;
    try {
      const items = readBasket();
      const has = items.some((x) => x.slug === product.slug);
      if (has) removeBasketItem(product.slug);
      else addBasketItem({ slug: product.slug, name: product.name, addedAt: new Date().toISOString() });
      setInBasket(!has);
      setStatus({
        kind: 'ok',
        text: has ? '장바구니에서 뺐어요.' : '우리 집 장바구니에 담았어요. 내 장바구니에서 모아 볼 수 있어요.',
      });
    } catch {
      setStatus({ kind: 'err', text: '장바구니에 저장하지 못했어요. 다시 시도해 주세요.', retry: 'basket' });
    }
  };

  const saveIcs = () => {
    if (!product) return;
    try {
      const ics = buildIcs({
        names: [product.name],
        url: `${SITE_URL}${productPath(product.slug)}`,
        nextDate: nextWeek,
        titleSuffix: product.name.slice(0, 24),
      });
      downloadText(`뒷면스티커-다음측정-${nextWeek}.ics`, ics);
      setStatus({ kind: 'ok', text: `다음 측정일(${nextWeek} 09:00) 주간 리마인더 .ics를 저장했어요.` });
    } catch {
      setStatus({ kind: 'err', text: '캘린더 파일을 만들지 못했어요. 다시 시도해 주세요.', retry: 'ics' });
    }
  };

  const handleTilt = async () => {
    if (tilt === 'listening') {
      tiltCleanup.current?.();
      tiltCleanup.current = null;
      setTilt('idle');
      setStatus(null);
      return;
    }
    const W = window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } };
    if (typeof W.DeviceOrientationEvent === 'undefined') {
      setTilt('unavailable');
      setStatus({ kind: 'warn', text: '이 기기에서는 기울이기 센서를 쓸 수 없어요. 버튼으로 뒤집어 주세요.' });
      return;
    }
    try {
      if (typeof W.DeviceOrientationEvent.requestPermission === 'function') {
        const res = await W.DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') {
          setTilt('unavailable');
          setStatus({ kind: 'warn', text: '기울이기 센서 권한이 허용되지 않았어요. 버튼으로 뒤집어 주세요.' });
          return;
        }
      }
    } catch {
      setTilt('unavailable');
      setStatus({ kind: 'warn', text: '이 기기에서는 기울이기 센서를 쓸 수 없어요. 버튼으로 뒤집어 주세요.' });
      return;
    }
    setTilt('listening');
    setStatus({ kind: 'info', text: '기기를 좌우로 기울여 뒤집어 보세요…' });
    let gotEvent = false;
    let last = 0;
    const onOrient = (e: DeviceOrientationEvent) => {
      // 실제 센서 값이 있는 이벤트만 센다 (헤드리스·센서 없는 기기는 gamma가 null로 온다)
      if (typeof e.gamma !== 'number' || !Number.isFinite(e.gamma)) return;
      gotEvent = true;
      const gamma = e.gamma;
      if (Math.abs(gamma) > 28 && Date.now() - last > 900) {
        last = Date.now();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    const timer = setTimeout(() => {
      if (!gotEvent) {
        window.removeEventListener('deviceorientation', onOrient);
        setTilt('unavailable');
        setStatus({ kind: 'warn', text: '이 기기에서는 기울이기 센서를 쓸 수 없어요. 버튼으로 뒤집어 주세요.' });
      }
    }, 1200);
    tiltCleanup.current = () => {
      window.removeEventListener('deviceorientation', onOrient);
      clearTimeout(timer);
    };
  };

  const retry = () => {
    if (status?.retry === 'png') void savePng();
    else if (status?.retry === 'basket') toggleBasket();
    else if (status?.retry === 'ics') saveIcs();
  };

  if (!product) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <FlipStage product={product} flipped={flipped} onToggle={toggle} week={week} mfdsShort={mfdsShort} />

      <button
        type="button"
        className="flip-btn"
        onClick={handleFlipButton}
        aria-pressed={flipped}
        data-testid="flip-btn"
      >
        <FlipIcon />
        <span>{flipped ? '앞면으로 돌아가기' : '뒤집어서 영양정보 보기'}</span>
        <span className="flip-btn-sub">탭 · 스와이프</span>
      </button>

      <div className="actions">
        {products.length > 1 ? (
          <button type="button" className="act-btn act-btn--next" onClick={handleNext} data-testid="next-btn">
            다른 제품 넘기기 <ArrowIcon />
          </button>
        ) : null}
        <button type="button" className="act-btn" onClick={() => void savePng()} disabled={saving} data-testid="png-btn">
          <ImageIcon /> {saving ? '그리는 중…' : '이미지 카드 저장'}
        </button>
        <button
          type="button"
          className={`act-btn${inBasket ? ' act-btn--on' : ''}`}
          onClick={toggleBasket}
          aria-pressed={inBasket}
          data-testid="basket-btn"
        >
          <BasketIcon /> {inBasket ? '장바구니에 담김' : '장바구니에 담기'}
        </button>
        <button
          type="button"
          className="act-btn"
          onClick={saveIcs}
          data-testid="ics-btn"
          aria-label="다음 측정일 캘린더(.ics) 저장"
          title="다음 측정일 캘린더(.ics) 저장"
        >
          <CalendarIcon /> 캘린더 저장
        </button>
      </div>

      <div className="act-meta">
        <button type="button" className="tilt-btn" onClick={() => void handleTilt()} data-testid="tilt-btn">
          <TiltIcon /> {tilt === 'listening' ? '기울이기 끄기' : '기울여서 뒤집기'}
        </button>
        {mode === 'shelf' ? (
          <Link href={productPath(product.slug)}>이 제품 뒷면 페이지만 보기 →</Link>
        ) : (
          <Link href="/">← 뒤집기 홈으로</Link>
        )}
      </div>

      <p className="status-line" role="status" aria-live="polite" data-kind={status?.kind ?? ''} data-testid="status-line">
        {status ? (
          <>
            {status.text}
            {status.kind === 'err' && status.retry ? (
              <>
                {' '}
                <button type="button" className="tilt-btn" onClick={retry} data-testid="retry-btn">
                  다시 시도
                </button>
              </>
            ) : null}
          </>
        ) : null}
      </p>
    </div>
  );
}
