'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { addBasketItem, BASKET_EVENT, readBasket } from '@/lib/basket';

/** 사진·OCR 텍스트는 저장하지 않고 사용자가 선택한 제품만 담는다. v7 — 담은 시점의 측정 주(savedWeek)를 함께 남긴다. */
export function SaveProduct({ slug, name, week }: { slug: string; name: string; week?: string }) {
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const read = () => {
      try {
        setSaved(readBasket().some((it) => it.slug === slug));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    read();
    window.addEventListener('storage', read);
    window.addEventListener(BASKET_EVENT, read);
    return () => {
      window.removeEventListener('storage', read);
      window.removeEventListener(BASKET_EVENT, read);
    };
  }, [slug]);

  function save() {
    try {
      addBasketItem({ slug, name, addedAt: new Date().toISOString(), ...(week ? { savedWeek: week } : {}) });
      setSaved(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <span className="product-save" aria-live="polite">
      {saved ? (
        <Link href="/basket">담김 · 장바구니 보기 →</Link>
      ) : (
        <button type="button" onClick={save} aria-label={`${name} 장바구니에 담기`}>장바구니에 담기</button>
      )}
      {failed ? <span role="alert">장바구니를 사용할 수 없어요. 브라우저의 저장 권한을 확인해 주세요.</span> : null}
    </span>
  );
}
