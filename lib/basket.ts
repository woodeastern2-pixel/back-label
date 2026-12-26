/** 「우리 집 장바구니」 — 브라우저 localStorage 저장 (계정 없음). */

export const BASKET_KEY = 'back-label:basket:v1';
export const BASKET_EVENT = 'back-label:basket';

export interface BasketItem {
  slug: string;
  name: string;
  addedAt: string;
  /** v7 — 내가 고른 이유 (사용자가 적은 한 줄) */
  reason?: string;
  /** v7 — 담은 시점의 GenRank 측정 주. 새 측정 주가 오면 ‘다시 확인’ 표시의 기준이 된다. */
  savedWeek?: string;
}

export function parseBasket(raw: string | null): BasketItem[] {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('장바구니 형식이 올바르지 않습니다');
  return data
    .filter((x) => x && typeof x.slug === 'string' && typeof x.name === 'string')
    .map((x) => ({
      slug: x.slug,
      name: x.name,
      addedAt: typeof x.addedAt === 'string' ? x.addedAt : new Date(0).toISOString(),
      ...(typeof x.reason === 'string' && x.reason ? { reason: x.reason } : {}),
      ...(typeof x.savedWeek === 'string' && x.savedWeek ? { savedWeek: x.savedWeek } : {}),
    }));
}

/** localStorage 읽기 — 실패하면 던진다(화면에서 '읽기 실패 + 다시 시도' 상태로 받는다). */
export function readBasket(): BasketItem[] {
  if (typeof window === 'undefined') return [];
  return parseBasket(window.localStorage.getItem(BASKET_KEY));
}

export function writeBasket(items: BasketItem[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(BASKET_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(BASKET_EVENT, { detail: items }));
}

export function addBasketItem(item: BasketItem): BasketItem[] {
  const items = readBasket();
  const existing = items.find((x) => x.slug === item.slug);
  if (existing) {
    // 이미 담긴 제품이면 새로 적어 둔 이유·측정 주만 비어 있을 때 채운다.
    const merged = items.map((x) =>
      x.slug === item.slug
        ? { ...x, ...(x.reason ? {} : item.reason ? { reason: item.reason } : {}), ...(x.savedWeek ? {} : item.savedWeek ? { savedWeek: item.savedWeek } : {}) }
        : x,
    );
    writeBasket(merged);
    return merged;
  }
  const next = [...items, item];
  writeBasket(next);
  return next;
}

/** v7 — ‘내가 고른 이유’ 저장 (빈 문자열이면 지움). */
export function setBasketReason(slug: string, reason: string): BasketItem[] {
  const trimmed = reason.trim().slice(0, 80);
  const next = readBasket().map((x) => {
    if (x.slug !== slug) return x;
    const { reason: _drop, ...rest } = x;
    return trimmed ? { ...rest, reason: trimmed } : rest;
  });
  writeBasket(next);
  return next;
}

export function removeBasketItem(slug: string): BasketItem[] {
  const next = readBasket().filter((x) => x.slug !== slug);
  writeBasket(next);
  return next;
}

export function clearBasket(): BasketItem[] {
  writeBasket([]);
  return [];
}
